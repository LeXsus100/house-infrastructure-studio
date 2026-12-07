import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import JSZip from 'jszip';
import { Camera, Copy, Download, FilePlus2, PanelLeftClose, PanelLeftOpen, PanelRightClose, PanelRightOpen, Pencil, ScanEye, Trash2, Upload } from 'lucide-react';
import type { Device, DevicePort, DeviceType, Floor, Measurement, PhotoCategory, PhotoMarker, ProjectPhoto, ProjectSnapshot, Room, RoomCategory, Route, Selection, ServiceCategory, ThemeMode, ToolMode, Vec2, Vec3, ViewMode, Wall } from '../shared/types';
import { SOFTWARE_NAME } from '../shared/branding';
import { api, type ProjectBackup, type ProjectSummary } from './api';
import { categoryIdForService, ROUTE_SERVICE_COMPATIBILITY } from './catalog';
import { ElevationDialog, type SchemeSheetType } from './components/ElevationDialog';
import { DiagnosticsDialog } from './components/DiagnosticsDialog';
import { CustomDeviceTypeDialog } from './components/CustomDeviceTypeDialog';
import { FloorTransitionDialog } from './components/FloorTransitionDialog';
import { FloorCopyDialog } from './components/FloorCopyDialog';
import { RoomCreateDialog, type NewRoomDetails } from './components/RoomCreateDialog';
import { copySelectionToFloors } from './lib/floorCopy';
import { buildRoomDrawingPlan, roomBoundaryWallIds, validRoomBoundary } from './lib/roomDrawing';
import { LevelManagerDialog } from './components/LevelManagerDialog';
import { OpeningWidthDialog } from './components/OpeningWidthDialog';
import { columnBase } from './lib/columnBase';
import { nudgeWalls } from './lib/wallMovement';
import { toolInstruction } from './lib/toolInstructions';
import { LeftSidebar } from './components/LeftSidebar';
import { LightingPanel } from './components/LightingPanel';
import { LightingSidebar } from './components/LightingSidebar';
import { OverviewPage } from './components/OverviewPage';
import { PhotoMarkerDialog } from './components/PhotoMarkerDialog';
import { PhotoPointCreateDialog } from './components/PhotoPointCreateDialog';
import { PHOTO_CATEGORIES } from './lib/photos';
import { PropertiesPanel } from './components/PropertiesPanel';
import { ProjectTutorial } from './components/ProjectTutorial';
import { SettingsDialog } from './components/SettingsDialog';
import { TopToolbar } from './components/TopToolbar';
import { ViewSnapshotDialog } from './components/ViewSnapshotDialog';
import { HouseViewport, type ViewCommand } from './editor/HouseViewport';
import { deviceVerticalHalfExtentMm, addVerticalClearanceAtCrossings, confineRouteToAssociatedWalls, constrainRoutePointToWallLining, deviceRouteEndpointWorldPosition, distance3, enforceRackCableExitRoute, findRouteIntersections, mountingRotation, orderWallBoundaryWithGaps, orthogonalizeWallRoutePoints, pointInPolygon, polygonArea, polygonEdgesCross, preferredDevicePort, projectDevicePositionOntoWall, proposeRouteClearanceSolution, reattachDeviceToWall, reattachRouteEndpointsToDevice, resolveRouteConflicts, routeDisplayDiameterMm, routeEndpointShellCrossing, routePairClearanceMm, routePointsKeepDeviceClearance, routeSurfaceBounds, stackFloorRoutes, wallAtPlanPoint, wallBackFaceRecessMm, wallCenterDepthForBackFaceRecess, wallLength, wallLocalToWorld, wallMountedPosition, wallServiceDepthMm, worldToWallLocal, verticalTransitionBounds } from './lib/geometry';
import { commitHistory, createDefaultProject, createHistory, normalizeConcealedRouteSurfaces, redoHistory, removeDevicesAndConnectedRoutes, startingFloorId, undoHistory, upgradeProject, type HistoryState } from './lib/project';
import { ETHERNET_PAIR_COLORS, ITALIAN_CONDUCTOR_COLORS } from './lib/italianColors';
import { useI18n } from './lib/i18n';
import { formatRouteName } from './lib/routeNaming';
import { createDefaultRackConfiguration, createRackSystemFromConfiguration, synchronizeRackExternalPorts } from './lib/rack';
import { reassignRouteDevicePort, routeEndpointDirectionsCoherent, routeFlowFromEndpointPorts, type RouteEndpointRole } from './lib/ports';
import { validRiserRouteLinks } from './lib/riser';
import { dimensionsForDevicePorts } from './lib/devicePorts';
import { analyzeLightingNetwork, lightingVisibleDeviceIds } from './lib/lightingNetwork';
import { findRouteLayoutIssues, type RouteLayoutIssue } from './lib/routeLayout';
import { loadLocalAppIcon, readLocalAppIcon, resetLocalAppIcon, saveLocalAppIcon } from './lib/appBranding';
import { applyAppPalette, loadLocalAppPalette, saveLocalAppPalette, type AppPaletteId } from './lib/appPalette';

type SaveState = 'saved' | 'saving' | 'error';

function selectionIsLocked(project: ProjectSnapshot, selection: Selection) {
  const ids = new Set(selection.ids);
  return [...project.walls, ...project.rooms, ...project.devices, ...project.routes, ...project.measurements]
    .some((item) => ids.has(item.id) && item.locked);
}

function downloadBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob); const anchor = document.createElement('a'); anchor.href = url; anchor.download = fileName; anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const backupPhotos = (backup: unknown): ProjectPhoto[] => {
  if (!backup || typeof backup !== 'object' || !('project' in backup)) return [];
  const project = (backup as { project?: { photoMarkers?: Array<{ photos?: ProjectPhoto[] }> } }).project;
  if (!Array.isArray(project?.photoMarkers)) return [];
  return project.photoMarkers.flatMap((marker) => Array.isArray(marker.photos) ? marker.photos : []);
};

const blobToDataUrl = (blob: Blob) => new Promise<string>((resolve, reject) => {
  const reader = new FileReader(); reader.onload = () => typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('Photo backup data is invalid.')); reader.onerror = () => reject(reader.error ?? new Error('Photo backup data could not be read.')); reader.readAsDataURL(blob);
});

export default function App() {
  const { t, language } = useI18n();
  const [appIconUrl, setAppIconUrl] = useState(loadLocalAppIcon);
  const [appPalette, setAppPalette] = useState<AppPaletteId>(loadLocalAppPalette);
  const [history, setHistory] = useState<HistoryState<ProjectSnapshot> | null>(null);
  const [selection, setSelection] = useState<Selection | null>(null);
  const [floorCopySelection,setFloorCopySelection]=useState<Selection|null>(null);
  const [pendingRoom,setPendingRoom]=useState<{boundary:Vec2[];wallIds:string[];floorId:string}|null>(null);
  const [tool, setTool] = useState<ToolMode>('select');
  const [workspaceMode, setWorkspaceMode] = useState<'edit' | 'view'>('edit');
  const [leftSidebarCollapsed, setLeftSidebarCollapsed] = useState(false);
  const [propertiesPanelCollapsed, setPropertiesPanelCollapsed] = useState(false);
  const [lightingLeftCollapsed, setLightingLeftCollapsed] = useState(false);
  const [lightingRightCollapsed, setLightingRightCollapsed] = useState(false);
  const [activeFloorId, setActiveFloorId] = useState('');
  const [openingWidthId,setOpeningWidthId]=useState<string>();
  const [placementType, setPlacementType] = useState<DeviceType>();
  const [routeKind, setRouteKind] = useState<Route['kind'] | 'junction' | 'transition'>('cable');
  const [routeService, setRouteService] = useState<ServiceCategory>('electrical');
  const [viewMode, setViewMode] = useState<ViewMode>('normal');
  const [isolatedRoomId, setIsolatedRoomId] = useState<string>();
  const [projection, setProjection] = useState<'perspective' | 'orthographic'>('perspective');
  const [showAllFloors, setShowAllFloors] = useState(false);
  const [showAdjacentBlueprint, setShowAdjacentBlueprint] = useState(false);
  const [cancelToken, setCancelToken] = useState(0);
  const [viewCommand, setViewCommand] = useState<{ command: ViewCommand; nonce: number; focusPoint?: Vec3; radius?: number }>({ command: 'reset', nonce: 0 });
  const [pendingProjectionView, setPendingProjectionView] = useState<'top' | 'iso'>();
  const [visibleServices, setVisibleServices] = useState<Set<ServiceCategory>>(new Set());
  const [saveState, setSaveState] = useState<SaveState>('saved');
  const [lastSavedAt, setLastSavedAt] = useState<string>();
  const [saveErrorMessage, setSaveErrorMessage] = useState<string>();
  const [elevation, setElevation] = useState<{ open: boolean; batch: boolean; sheetType?: SchemeSheetType; roomId?: string }>({ open: false, batch: false });
  const [projectManager, setProjectManager] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [diagnosticsOpen, setDiagnosticsOpen] = useState(false);
  const [conflictReview, setConflictReview] = useState<{ items: ReturnType<typeof findRouteIntersections>; index: number; solution: boolean }>();
  const [layoutReview, setLayoutReview] = useState<{ items: RouteLayoutIssue[]; index: number; solution: boolean }>();
  const [customTypeOpen, setCustomTypeOpen] = useState(false);
  const [levelManagerOpen, setLevelManagerOpen] = useState(false);
  const [pendingTransition, setPendingTransition] = useState<{ position: Vec3; wallId?: string }>();
  const [projectList, setProjectList] = useState<ProjectSummary[]>([]);
  const [firstRun, setFirstRun] = useState(false);
  const [status, setStatus] = useState({ x: 0, y: 0, z: 0 });
  const [notice, setNotice] = useState('Ready');
  const [page, setPage] = useState<'editor' | 'overview' | 'light'>('editor');
  const [photoPlacementActive, setPhotoPlacementActive] = useState(false);
  const [photoCategory, setPhotoCategory] = useState<PhotoCategory>('finished-house');
  const [pendingPhotoPosition, setPendingPhotoPosition] = useState<Vec3>();
  const [visiblePhotoCategories, setVisiblePhotoCategories] = useState<Set<PhotoCategory>>(new Set());
  const [openPhotoMarkerId, setOpenPhotoMarkerId] = useState<string>();
  const [snapshotSource, setSnapshotSource] = useState<string>();
  const [snapshotPreparing, setSnapshotPreparing] = useState(false);
  const [snapshotNorthAngleRad, setSnapshotNorthAngleRad] = useState(0);
  const [snapshotPixelRatio, setSnapshotPixelRatio] = useState(5);
  const [resolvedTheme, setResolvedTheme] = useState<'light' | 'dark'>('light');
  const clipboard = useRef<Selection | null>(null);
  const importInput = useRef<HTMLInputElement>(null);
  const viewportRef = useRef<HTMLElement>(null);
  const project = history?.present;
  useEffect(() => { setVisiblePhotoCategories(new Set()); setPhotoPlacementActive(false); setPendingPhotoPosition(undefined); }, [project?.id]);
  const lightingAnalysis = useMemo(() => project ? analyzeLightingNetwork(project) : undefined, [project]);
  const lightingDeviceIds = useMemo(() => project && lightingAnalysis ? lightingVisibleDeviceIds(project, lightingAnalysis) : new Set<string>(), [lightingAnalysis, project]);
  const lightingRouteIds = useMemo(() => new Set(lightingAnalysis?.routeIds ?? []), [lightingAnalysis]);
  const selectedLightId = selection?.type === 'device' && lightingAnalysis?.lightIds.includes(selection.ids[0]) ? selection.ids[0] : undefined;
  const blinkingLightingSwitchIds = useMemo(() => new Set(selectedLightId && lightingAnalysis ? lightingAnalysis.controlsByLight[selectedLightId] ?? [] : []), [lightingAnalysis, selectedLightId]);
  useEffect(() => {
    if (pendingProjectionView === 'top' && projection === 'orthographic' || pendingProjectionView === 'iso' && projection === 'perspective') {
      setViewCommand({ command: pendingProjectionView, nonce: Date.now() }); setPendingProjectionView(undefined);
    }
  }, [pendingProjectionView, projection]);
  const selectedLocked = !!project && !!selection && selectionIsLocked(project, selection);
  const routeIntersections = useMemo(() => project ? findRouteIntersections(project.routes, project.preferences.routeOverlapPriorities, project.preferences.routeSeparationMm, project.preferences.routeDiameterMm) : [], [project?.routes, project?.preferences.routeOverlapPriorities, project?.preferences.routeSeparationMm, project?.preferences.routeDiameterMm]);
  const routeLayoutIssues = useMemo(() => project && diagnosticsOpen ? findRouteLayoutIssues(project) : [], [project, diagnosticsOpen]);
  const activeConflict = conflictReview?.items[conflictReview.index];
  const activeLayoutIssue = layoutReview?.items[layoutReview.index];
  const proposedConflictRoute = useMemo(() => { if (!project || !activeConflict) return undefined; const route = project.routes.find((item) => item.id === activeConflict.routeBId); const other = project.routes.find((item) => item.id === activeConflict.routeAId); return route ? proposeRouteClearanceSolution(route, activeConflict.point, other ? routePairClearanceMm(route, other, project.preferences.routeSeparationMm, project.preferences.routeDiameterMm) : Math.max(project.preferences.routeSeparationMm[route.serviceCategory] ?? 30, routeDisplayDiameterMm(route, project.preferences.routeDiameterMm)), project.routes, project.walls, undefined, { bendRadiusMm: project.preferences.routeBendRadiusMm[route.serviceCategory] ?? 0, diameterMm: routeDisplayDiameterMm(route, project.preferences.routeDiameterMm), surfaceBounds: routeSurfaceBounds(project.floors, route.floorId), turnPenaltyMm: project.preferences.routeTurnPenaltyMm }) : undefined; }, [activeConflict, project]);
  const viewportProject = useMemo(() => {
    if (!project) return project;
    if (layoutReview?.solution && activeLayoutIssue) { const replacements = new Map(activeLayoutIssue.proposedRoutes.map((route) => [route.id, route])); return { ...project, routes: project.routes.map((route) => replacements.get(route.id) ?? route) }; }
    return conflictReview?.solution && proposedConflictRoute ? { ...project, routes: project.routes.map((route) => route.id === proposedConflictRoute.id ? proposedConflictRoute : route) } : project;
  }, [activeLayoutIssue, conflictReview?.solution, layoutReview?.solution, project, proposedConflictRoute]);

  useEffect(() => { if (activeFloorId) setShowAllFloors(false); }, [activeFloorId]);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        await api.waitUntilReady();
        const list = await api.listProjects();
        if (!list.length) {
          if (!active) return;
          setProjectList([]);
          setFirstRun(true);
          setNotice('Create your first local project.');
          return;
        }
        const loaded = upgradeProject(await api.getProject(list[0].id));
        if (!active) return;
        setFirstRun(false);
        setHistory(createHistory(loaded)); setActiveFloorId(startingFloorId(loaded)); setVisibleServices(new Set(loaded.categories.map((category) => category.serviceCategory)));
        setLastSavedAt(loaded.updatedAt); setSaveState('saved'); setSaveErrorMessage(undefined);
        setProjectList(list.map((item) => item.id === loaded.id ? { ...item, title: loaded.title } : item));
      } catch (error) { setNotice(error instanceof Error ? error.message : 'Could not start the local project.'); }
    })();
    return () => { active = false; };
  }, []);

  const createProject = async (title: string, description = '') => {
    const name = title.trim() || 'Untitled house project';
    setNotice('Creating local project…');
    try {
      const created = upgradeProject(await api.saveProject({ ...createDefaultProject(name), description: description.trim() }));
      setHistory(createHistory(created));
      setActiveFloorId(startingFloorId(created));
      setVisibleServices(new Set(created.categories.map((category) => category.serviceCategory)));
      setProjectList(await api.listProjects());
      setLastSavedAt(created.updatedAt); setSaveState('saved'); setSaveErrorMessage(undefined);
      setFirstRun(false);
      setNotice('Local project created.');
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Could not create the local project.');
      throw error;
    }
  };

  const saveNow = useCallback(async (snapshot?: ProjectSnapshot) => {
    const target = snapshot ?? history?.present; if (!target) return;
    setSaveState('saving'); setSaveErrorMessage(undefined);
    try { const saved = await api.saveProject(target); setSaveState('saved'); setLastSavedAt(saved.updatedAt); }
    catch (error) { setSaveState('error'); setSaveErrorMessage(error instanceof Error ? error.message : 'Local save failed.'); }
  }, [history?.present]);

  useEffect(() => {
    if (!project) return;
    setSaveState('saving');
    const timer = window.setTimeout(() => saveNow(project), 800);
    return () => window.clearTimeout(timer);
  }, [project, saveNow]);

  useEffect(() => {
    if (!project || saveState !== 'error') return;
    const timer = window.setTimeout(() => saveNow(project), 5000);
    return () => window.clearTimeout(timer);
  }, [project, saveNow, saveState]);

  const commit = useCallback((updater: (current: ProjectSnapshot) => ProjectSnapshot) => {
    setHistory((state) => state ? commitHistory(state, { ...updater(state.present), updatedAt: new Date().toISOString() }) : state);
  }, []);
  const undo = useCallback(() => setHistory((state) => { if (!state?.past.length) return state; const next = undoHistory(state); return { ...next, present: { ...next.present, updatedAt: new Date().toISOString() } }; }), []);
  const redo = useCallback(() => setHistory((state) => { if (!state?.future.length) return state; const next = redoHistory(state); return { ...next, present: { ...next.present, updatedAt: new Date().toISOString() } }; }), []);

  const select = useCallback((next: Selection | null, additive = false) => {
    if (next?.type === 'room' && !additive) {
      const room = project?.rooms.find((item) => item.id === next.ids[0]);
      if (room) {
        setActiveFloorId(room.floorId);
        setShowAllFloors(false);
        setIsolatedRoomId(room.id);
        setViewCommand({ command: 'fit-selection', nonce: Date.now() });
      }
    }
    if (!next) setIsolatedRoomId(undefined);
    setSelection((current) => {
      if (!next || !additive || !current || current.type !== next.type) return next;
      return { type: next.type, ids: [...new Set([...current.ids, ...next.ids])] };
    });
  }, [project]);
  const chooseTool = useCallback((next: ToolMode) => {
    setTool(next);
    if(next==='device'){setPlacementType(undefined);setLeftSidebarCollapsed(false);}
    if(next==='room'){setSelection(null);setIsolatedRoomId(undefined);}
    if (next === 'route') {
      setSelection((current) => current?.type === 'device' ? current : null);
    }
    if (next === 'structure') {
      const door = project?.deviceTypes.find((type) => type.id === 'door-opening');
      if (door) setPlacementType(door);
    }
    if (next === 'container') {
      const container = project?.deviceTypes.find((type) => type.serviceCategory === 'storage');
      if (container) setPlacementType(container);
    }
  }, [project]);
  const changeWorkspaceMode = useCallback((mode: 'edit' | 'view') => {
    setWorkspaceMode(mode);
    if (mode === 'view') { setTool('select'); setCancelToken((value) => value + 1); }
    setNotice(mode === 'view' ? t('View mode enabled. Creation tools and editor panels are hidden.') : t('Ready'));
  }, [t]);
  const choosePlacementType = useCallback((type: DeviceType) => {
    setPlacementType(type);
    if (type.serviceCategory !== 'structural') setVisibleServices((current) => new Set(current).add(type.serviceCategory));
    setTool(type.family==='structure'?'structure':type.serviceCategory === 'storage' ? 'container' : 'device');
  }, []);
  useEffect(() => {
    if (viewMode !== 'xray' && selection?.type === 'route') setSelection(null);
  }, [viewMode, selection?.type]);

  const updateWall = (id: string, patch: Partial<Wall>) => commit((current) => {
    const previous = current.walls.find((wall) => wall.id === id);
    const walls = current.walls.map((wall) => {
      if (wall.id !== id) return wall;
      const next = { ...wall, ...patch };
      const structuralThicknessMm = Math.max(10, Math.round(patch.structuralThicknessMm ?? next.structuralThicknessMm));
      const liningLeftMm = Math.max(0, Math.round(patch.liningLeftMm ?? next.liningLeftMm)); const liningRightMm = Math.max(0, Math.round(patch.liningRightMm ?? next.liningRightMm));
      return { ...next, structuralThicknessMm, liningLeftMm, liningRightMm, thicknessMm: structuralThicknessMm + liningLeftMm + liningRightMm };
    });
    const changed = walls.find((wall) => wall.id === id)!;
    const routes = previous ? current.routes.map((route) => {
      if (!route.wallIds.includes(id)) return route;
      let routeChanged = false;
      const points = route.points.map((point) => {
        const local = worldToWallLocal(previous, point); const attached = local.heightMm >= 0 && local.heightMm <= previous.heightMm && local.distanceAlongMm >= -5 && local.distanceAlongMm <= wallLength(previous) + 5 && Math.abs(local.depthMm) <= previous.thicknessMm / 2 + 5;
        if (!attached) return point;
        routeChanged = true; const side: -1 | 1 = local.depthMm < 0 ? -1 : 1;
        return { ...point, ...wallLocalToWorld(changed, Math.max(0, Math.min(wallLength(changed), local.distanceAlongMm)), Math.min(changed.heightMm, local.heightMm), wallServiceDepthMm(changed, side)) };
      });
      return routeChanged ? { ...route, points } : route;
    }) : current.routes;
    const devices = current.devices.map((device) => {
      if (!previous || device.wallId !== id || device.distanceAlongWallMm == null) return device;
      if (['door-opening', 'window-opening'].includes(device.typeId)) return reattachDeviceToWall({ ...device, depthInsideWallMm: 0 }, changed);
      const direction: -1 | 1 = device.depthInsideWallMm != null && device.depthInsideWallMm < 0 || device.wallSide === 'right' ? -1 : 1;
      const recess = wallBackFaceRecessMm(previous, device.dimensions, device.backFace, device.depthInsideWallMm ?? 0);
      return reattachDeviceToWall({ ...device, depthInsideWallMm: wallCenterDepthForBackFaceRecess(changed, device.dimensions, device.backFace, recess, direction) }, changed);
    });
    return { ...current, walls, routes, devices };
  });
  const updateRoom = (id: string, patch: Partial<Room>) => commit((current) => ({ ...current, rooms: current.rooms.map((room) => room.id === id ? { ...room, ...patch } : room) }));
  const updateDevice = (id: string, patch: Partial<Device>) => {
    const selectedDevice = project?.devices.find((device) => device.id === id);
    if (patch.associationType === 'wall' && selectedDevice && !selectedDevice.wallId) { setNotice('Place the device on a wall before changing its association to wall.'); return; }
    commit((current) => {
      const existing = current.devices.find((device) => device.id === id); if (!existing) return current;
      const association = patch.associationType ?? existing.associationType; const backFace = patch.backFace ?? existing.backFace; const dimensions = patch.dimensions ?? existing.dimensions; const wall = existing.wallId ? current.walls.find((item) => item.id === existing.wallId) : undefined;
      let adjustedPatch: Partial<Device> = { ...patch, rotationDeg: patch.rotationDeg ?? (patch.associationType || patch.backFace ? mountingRotation(backFace, association, wall, existing.wallSide) : existing.rotationDeg) };
      const opening = ['door-opening', 'window-opening'].includes(existing.typeId);
      if(association==='wall'&&wall&&!opening&&(patch.backFace||patch.associationType||patch.dimensions)&&patch.depthInsideWallMm==null){
        const recess=wallBackFaceRecessMm(wall,existing.dimensions,existing.backFace,existing.depthInsideWallMm??worldToWallLocal(wall,existing.position).depthMm);
        const direction=existing.wallSide==='right'?-1:1;
        const depthInsideWallMm=wallCenterDepthForBackFaceRecess(wall,dimensions,backFace,recess,direction);
        const local=worldToWallLocal(wall,patch.position??existing.position);
        adjustedPatch={...adjustedPatch,depthInsideWallMm,position:wallLocalToWorld(wall,local.distanceAlongMm,local.heightMm,depthInsideWallMm)};
      }
      if (association === 'wall' && wall && adjustedPatch.position) adjustedPatch = { ...adjustedPatch, ...projectDevicePositionOntoWall(wall, adjustedPatch.position, opening) };
      else if (association === 'wall' && wall && opening && (adjustedPatch.distanceAlongWallMm != null || adjustedPatch.depthInsideWallMm != null || adjustedPatch.heightFromFloorMm != null)) adjustedPatch = { ...adjustedPatch, depthInsideWallMm: 0 };
      if (association === 'ceiling' || association === 'floor') {
        const floor = current.floors.find((item) => item.id === existing.floorId); const room = current.rooms.find((item) => item.id === existing.roomId); const halfHeight = deviceVerticalHalfExtentMm(dimensions,adjustedPatch.rotationDeg??existing.rotationDeg); const height = association === 'ceiling' ? Math.max(halfHeight, (room?.ceilingHeightMm ?? floor?.ceilingHeightMm ?? 2700) - halfHeight) : halfHeight;
        adjustedPatch = { ...adjustedPatch, wallId: undefined, distanceAlongWallMm: undefined, depthInsideWallMm: undefined, wallSide: undefined, mounting: 'surface', position: { ...(patch.position ?? existing.position), y: Math.round(height) }, heightFromFloorMm: Math.round(height) };
      }
      let devices = current.devices.map((device) => device.id === id ? { ...device, ...adjustedPatch } : device); let updatedDevice = devices.find((item) => item.id === id)!;
      if (updatedDevice.wallId && (adjustedPatch.distanceAlongWallMm != null || adjustedPatch.depthInsideWallMm != null || adjustedPatch.heightFromFloorMm != null) && !adjustedPatch.position) {
        const attachedWall = current.walls.find((item) => item.id === updatedDevice.wallId); if (attachedWall) { devices = devices.map((item) => item.id === id ? { ...item, position: wallLocalToWorld(attachedWall, item.distanceAlongWallMm ?? 0, item.heightFromFloorMm, item.depthInsideWallMm ?? 0) } : item); updatedDevice = devices.find((item) => item.id === id)!; }
      }
      const deviceFloorElevation = current.floors.find((item) => item.id === updatedDevice.floorId)?.elevationMm ?? 0; const routes = current.routes.map((route) => reattachRouteEndpointsToDevice(route, updatedDevice, deviceFloorElevation, current.floors.find((item) => item.id === route.floorId)?.elevationMm ?? 0));
      return { ...current, devices, routes };
    });
  };
  const updateRoute = (id: string, patch: Partial<Route>) => commit((current) => { const routes = current.routes.map((route) => { if (route.id !== id) return route; const updated = { ...route, ...patch }; if (!patch.points) return updated; const walls = current.walls.filter((wall) => updated.wallIds.includes(wall.id)); const points = orthogonalizeWallRoutePoints(updated.points, walls).map((point, order) => ({ ...point, id: 'id' in point && typeof point.id === 'string' ? point.id : crypto.randomUUID(), order })); return { ...updated, points }; }); return { ...current, routes, devices: current.devices.map((device) => device.typeId === 'floor-transition' ? { ...device, riserRouteLinks: validRiserRouteLinks(routes, device.id, device.riserRouteLinks) } : device) }; });
  const addDevicePort = (deviceId: string, port: DevicePort) => commit((current) => ({ ...current, devices: current.devices.map((device) => {
    if (device.id !== deviceId) return device;
    const ports = [...device.ports, port]; const type = current.deviceTypes.find((item) => item.id === device.typeId);
    return { ...device, ports, dimensions: type ? dimensionsForDevicePorts(device, type, ports) : device.dimensions };
  }) }));
  const reassignRoutePort = (routeId: string, deviceId: string, role: RouteEndpointRole, portId: string) => commit((current) => ({ ...current, routes: current.routes.map((route) => route.id === routeId ? reassignRouteDevicePort(route, deviceId, role, portId) : route) }));
  const updateMeasurement = (id: string, patch: Partial<Measurement>) => commit((current) => ({ ...current, measurements: current.measurements.map((item) => item.id === id ? { ...item, ...patch } : item) }));

  const createWall = (start: Vec2, end: Vec2) => {
    if (!project || start.x === end.x && start.z === end.z) return;
    const floor = project.floors.find((item) => item.id === activeFloorId)!;
    if (start.x === end.x && start.z === end.z) return;
    const structuralThicknessMm = project.preferences.newWallStructuralThicknessMm; const liningLeftMm = project.preferences.newWallLiningLeftMm; const liningRightMm = project.preferences.newWallLiningRightMm;
    const wall: Wall = { id: crypto.randomUUID(), floorId: floor.id, name: `Wall-${String(project.walls.length + 1).padStart(2, '0')}`, start: { ...start }, end: { ...end }, heightMm: floor.ceilingHeightMm, thicknessMm: structuralThicknessMm + liningLeftMm + liningRightMm, structuralThicknessMm, liningLeftMm, liningRightMm, locked: false, hidden: false };
    commit((current) => ({ ...current, walls: [...current.walls, wall] })); setSelection({ type: 'wall', ids: [wall.id] }); setNotice(`${wall.name} created. Enter exact dimensions in Properties.`);
  };
  const createRoom = (boundary: Vec2[], wallIds: string[] = []) => {
    if (!project) return;
    boundary=boundary.filter((p,i)=>!i||Math.hypot(p.x-boundary[i-1].x,p.z-boundary[i-1].z)>2).map(p=>({x:Math.round(p.x),z:Math.round(p.z)}));
    if(boundary.length>1&&Math.hypot(boundary[0].x-boundary.at(-1)!.x,boundary[0].z-boundary.at(-1)!.z)<2)boundary=boundary.slice(0,-1);
    if(!validRoomBoundary(boundary)){setNotice(t('Choose at least three corners without crossing the room boundary.'));return;}
    const floor = project.floors.find((item) => item.id === activeFloorId)!;
    if(!wallIds.length)wallIds=roomBoundaryWallIds(buildRoomDrawingPlan(project.walls.filter(w=>w.floorId===floor.id&&!w.hidden)),boundary);
    setPendingRoom({boundary,wallIds,floorId:floor.id});
  };
  const confirmCreateRoom = (details:NewRoomDetails) => {
    if(!project||!pendingRoom)return;
    const floor=project.floors.find(f=>f.id===pendingRoom.floorId);if(!floor){setPendingRoom(null);return;}
    const room:Room={...pendingRoom,...details,id:crypto.randomUUID(),areaMm2:polygonArea(pendingRoom.boundary),ceilingHeightMm:floor.ceilingHeightMm,locked:false,hidden:false};
    commit(current=>({...current,rooms:[...current.rooms,room],devices:current.devices.map(device=>!device.roomId&&device.floorId===room.floorId&&pointInPolygon(device.position,room.boundary)?{...device,roomId:room.id}:device)}));
    setPendingRoom(null);setSelection({type:'room',ids:[room.id]});setTool('select');
  };
  const createRoomFromWalls = () => {
    if (!project || selection?.type !== 'wall') return; const walls = project.walls.filter((wall) => selection.ids.includes(wall.id)); const boundary = orderWallBoundaryWithGaps(walls);
    if (!boundary) { setNotice('Select at least three walls that can form a room boundary.'); return; }
    if (project.rooms.some((room) => room.floorId === activeFloorId && polygonEdgesCross(boundary, room.boundary))) { setNotice('The straight gap connectors would cross an existing room boundary. Adjust the wall selection.'); return; }
    createRoom(boundary, walls.map((wall) => wall.id));
  };
  const createStaircase = (path: Vec3[]) => {
    if (!project || path.length < 2) return; const type = project.deviceTypes.find((item) => item.id === 'staircase'); const floor = project.floors.find((item) => item.id === activeFloorId); if (!type || !floor) return;
    const upperFloor = [...project.floors].filter((item) => item.elevationMm > floor.elevationMm).sort((a, b) => a.elevationMm - b.elevationMm)[0]; const rise = upperFloor ? upperFloor.elevationMm - floor.elevationMm : floor.ceilingHeightMm;
    const length = Math.max(500, Math.round(path.slice(1).reduce((sum, point, index) => sum + Math.hypot(point.x - path[index].x, point.z - path[index].z), 0))); const minX = Math.min(...path.map((point) => point.x)); const maxX = Math.max(...path.map((point) => point.x)); const minZ = Math.min(...path.map((point) => point.z)); const maxZ = Math.max(...path.map((point) => point.z)); const id = crypto.randomUUID(); const center = { x: Math.round((minX + maxX) / 2), y: Math.round(rise / 2), z: Math.round((minZ + maxZ) / 2) }; const stepCount = Math.max(3, Math.ceil(rise / 180), Math.round(length / 270));
    const device: Device = { id, typeId: type.id, name: `Staircase ${project.devices.filter((item) => item.typeId === type.id).length + 1}`, categoryId: type.categoryId, serviceCategory: 'structural', manufacturer: '', model: '', description: 'Simple generated staircase reference', floorId: floor.id, associationType: 'floor', position: center, heightFromFloorMm: center.y, rotationDeg: { x: 0, y: 0, z: 0 }, dimensions: { width: type.defaultDimensions.width, height: rise, depth: length }, accessibleFloorIds: upperFloor ? [floor.id, upperFloor.id] : undefined, mounting: 'surface', backFace: 'bottom', powerRequirements: '', networkRequirements: '', notes: '', installationStatus: 'planned', colorSource: 'projectConvention', showLabel: false, ports: [], customProperties: [{ key: 'Step count', value: String(stepCount) }, { key: 'Path', value: JSON.stringify(path.map(({ x, z }) => ({ x, z }))) }, ...(upperFloor ? [{ key: 'Upper floor', value: upperFloor.id }] : [])], locked: false, hidden: false };
    commit((current) => ({ ...current, devices: [...current.devices, device] })); setSelection({ type: 'device', ids: [id] }); setTool('select');
  };
  const placeDevice = (position: Vec3, wallId?: string, pointedWallSide?: Device['wallSide'], transitionToFloorId?: string, polygonPoints?: Vec2[]) => {
    if (!project) return; const type = placementType ?? project.deviceTypes[0]; if (!type) return;
    if (type.family === 'transition' && !transitionToFloorId) { setPendingTransition({ position, wallId }); return; }
    const activeFloor = project.floors.find((item) => item.id === activeFloorId)!; const requestedWall = wallId ? project.walls.find((item) => item.id === wallId) : undefined; const isContainer = type.serviceCategory === 'storage';
    const isDoor = type.id === 'door-opening'; const isTransition = type.family === 'transition'; const isOpening = isDoor || type.id === 'window-opening';
    const isColumn = type.id === 'column' || type.id === 'chimney';
    const base=polygonPoints?columnBase(polygonPoints):undefined;
    const requiresWall = !isColumn && !isContainer && (type.defaultAssociation === 'wall' || isOpening);
    const footprintWall = requiresWall && !requestedWall
      ? wallAtPlanPoint(project.walls.filter((item) => item.floorId === activeFloor.id && !item.hidden), position)
      : undefined;
    const wall = isContainer || isColumn ? undefined : requestedWall ?? footprintWall;
    if (requiresWall && !wall) { setNotice(`${type.name} is wall-associated. Click the exact wall where it must be placed.`); return; }
    if (wall && wall.floorId !== activeFloor.id) { setNotice('Switch to that floor before placing an object on its wall.'); return; }
    const floor = wall ? project.floors.find((item) => item.id === wall.floorId)! : activeFloor;
    const room = project.rooms.find((item) => item.floorId === floor.id && pointInPolygon({ x: position.x, z: position.z }, item.boundary));
    if (isOpening && !wall) { setNotice('Door and window openings must be placed on a wall.'); return; }
    const targetFloor = transitionToFloorId ? project.floors.find((item) => item.id === transitionToFloorId) : undefined;
    const associationType = isContainer || isColumn ? 'floor' : isOpening ? 'wall' : type.defaultAssociation;
    const columnHeight = isColumn ? activeFloor.ceilingHeightMm : type.defaultDimensions.height;
    const mountedHalfHeight=deviceVerticalHalfExtentMm(type.defaultDimensions,mountingRotation(type.defaultBackFace,associationType));
    const defaultY = associationType === 'ceiling' ? floor.ceilingHeightMm - mountedHalfHeight : type.id === 'window-opening' ? 1700 : isColumn?columnHeight/2:mountedHalfHeight;
    const lowerFloor = targetFloor && targetFloor.elevationMm < floor.elevationMm ? targetFloor : floor;
    const upperFloor = targetFloor && targetFloor.elevationMm > floor.elevationMm ? targetFloor : floor;
    const lowerCeilingAbs = lowerFloor.elevationMm + lowerFloor.ceilingHeightMm;
    const upperSlabAbs = upperFloor.elevationMm;
    const transitionGapStartAbs = Math.min(lowerCeilingAbs, upperSlabAbs);
    const transitionGapEndAbs = Math.max(lowerCeilingAbs, upperSlabAbs);
    const transitionBounds = verticalTransitionBounds(transitionGapStartAbs, transitionGapEndAbs, project.preferences.ceilingRouteOffsetMm);
    const transitionCenterAbs = transitionBounds.centerMm;
    const transitionHeight = transitionBounds.heightMm;
    const boundaryForFloor = (candidate: Floor) => candidate.id === lowerFloor.id ? transitionBounds.startMm : transitionBounds.endMm;
    const attachedWall = associationType === 'wall' ? wall : undefined;
    const clickedLocal = attachedWall ? worldToWallLocal(attachedWall, position) : undefined; const wallSide: Device['wallSide'] = pointedWallSide ?? (clickedLocal && clickedLocal.depthMm < 0 ? 'right' : 'left');
    const placedPosition = (() => {
      if (isTransition) return { ...position, y: transitionCenterAbs - floor.elevationMm };
      if (!attachedWall) return { ...position, y: Math.round(defaultY) };
      if (isOpening) {
        const local = worldToWallLocal(attachedWall, position);
        const halfHeight = type.defaultDimensions.height / 2; const preferredHeight = isDoor ? halfHeight : type.id === 'window-opening' ? 1700 : local.heightMm; const height = Math.max(halfHeight, Math.min(attachedWall.heightMm - halfHeight, preferredHeight));
        return wallLocalToWorld(attachedWall, Math.max(0, Math.min(wallLength(attachedWall), local.distanceAlongMm)), height, 0);
      }
      return wallMountedPosition(attachedWall, position, type.defaultDimensions, type.defaultBackFace, wallSide);
    })();
    const placedLocal = attachedWall ? worldToWallLocal(attachedWall, placedPosition) : undefined;
    const fallbackPorts = isTransition ? [{ name: floor.name, portType: 'vertical transition', direction: 'bidirectional' as const, serviceCategory: 'custom' as const, connectorType: 'floor sleeve', notes: '', position: { x: 0, y: boundaryForFloor(floor) - transitionCenterAbs, z: 0 }, face: (floor.id === lowerFloor.id ? 'bottom' : 'top') as 'bottom' | 'top', required: false }, { name: targetFloor?.name ?? 'Adjacent floor', portType: 'vertical transition', direction: 'bidirectional' as const, serviceCategory: 'custom' as const, connectorType: 'floor sleeve', notes: '', position: { x: 0, y: targetFloor ? boundaryForFloor(targetFloor) - transitionCenterAbs : 0, z: 0 }, face: (targetFloor?.id === lowerFloor.id ? 'bottom' : 'top') as 'bottom' | 'top', required: false }] : [];
    const deviceId = crypto.randomUUID(); const rackSystem = type.id === 'rack' ? createRackSystemFromConfiguration(type.defaultRackConfiguration ?? createDefaultRackConfiguration(), deviceId) : undefined;
    const device: Device = {
      id: deviceId, typeId: type.id, name: `${type.name} ${project.devices.filter((item) => item.typeId === type.id).length + 1}`, categoryId: type.categoryId,
      serviceCategory: type.serviceCategory, manufacturer: '', model: '', description: '', roomId: room?.id, floorId: floor.id, wallId: attachedWall?.id,
      associationType, position: placedPosition, heightFromFloorMm: placedPosition.y, rotationDeg: isColumn ? {x:0,y:0,z:0} : mountingRotation(type.defaultBackFace, associationType, attachedWall, wallSide), dimensions: isTransition ? { ...type.defaultDimensions, height: transitionHeight } : { ...type.defaultDimensions,...(isColumn?{height:columnHeight}:{}),...(base?{width:base.width,depth:base.depth}:{}) },
      distanceAlongWallMm: placedLocal?.distanceAlongMm, depthInsideWallMm: isOpening ? 0 : placedLocal?.depthMm, wallSide: attachedWall ? wallSide : undefined, mounting: attachedWall && isOpening ? 'recessed' : 'surface',
      backFace: type.defaultBackFace, accessibleFloorIds: isTransition ? [floor.id, targetFloor!.id] : undefined, transitionToFloorId: targetFloor?.id,
      powerRequirements: '', networkRequirements: '', notes: '', installationStatus: 'planned', ports: [...(type.defaultPorts.length ? type.defaultPorts : fallbackPorts).map((port) => ({ ...structuredClone(port), id: crypto.randomUUID(), deviceId })), ...(rackSystem?.externalPorts ?? [])], rackConfiguration: rackSystem?.configuration, customProperties: isContainer ? [{ key: type.id === 'solar-battery-storage' ? 'Capacity (kWh)' : 'Capacity (L)', value: '' }] : type.id === 'column' ? [{ key: 'Shape', value: base ? 'polygon' : type.polygonSides ? 'polygon' : type.shape }, ...(type.polygonSides ? [{key:'Polygon sides',value:String(type.polygonSides)}] : [])] : [], colorSource: 'projectConvention', showLabel: false, locked: false, hidden: false
    };
    if(isOpening && projection==='orthographic')setOpeningWidthId(device.id);
    if(base)device.customProperties.push({key:'Column footprint',value:JSON.stringify(base.normalized)});
    device.ports = device.ports.map((port) => ({ ...port, deviceId: device.id }));
    if (rackSystem) device.ports = synchronizeRackExternalPorts(device, rackSystem.configuration);
    device.dimensions = dimensionsForDevicePorts(device, type, device.ports);
    if(!isTransition&&!isOpening&&!isColumn){
      if(attachedWall){device.position=wallMountedPosition(attachedWall,device.position,device.dimensions,device.backFace,wallSide);const local=worldToWallLocal(attachedWall,device.position);device.distanceAlongWallMm=local.distanceAlongMm;device.depthInsideWallMm=local.depthMm;}
      else if(associationType==='floor'||associationType==='ceiling'){const half=deviceVerticalHalfExtentMm(device.dimensions,device.rotationDeg);device.position={...device.position,y:associationType==='floor'?half:(room?.ceilingHeightMm??floor.ceilingHeightMm)-half};}
      device.heightFromFloorMm=device.position.y;
    }
    commit((current) => ({ ...current, devices: [...current.devices, device] })); setSelection({ type: 'device', ids: [device.id] }); setNotice(`${device.name} placed${wall ? ` in ${wall.name}` : ''}.`);
  };
  const createRoute = (draftPoints: Vec3[], wallIds: string[] = [], initialSourceDeviceId?: string, initialDestinationDeviceId?: string, initialSourcePortId?: string, initialDestinationPortId?: string): boolean => {
    if (!project || !['cable','pipe','duct'].includes(routeKind)) return false; const kind = routeKind as Route['kind'];
    const sourceDeviceId = initialSourceDeviceId; const destinationDeviceId = initialDestinationDeviceId; let points = draftPoints.map((point) => ({ ...point }));
    const source = project.devices.find((device) => device.id === sourceDeviceId); const destination = project.devices.find((device) => device.id === destinationDeviceId);
    const sourcePort = source?.ports.find((port) => port.id === initialSourcePortId) ?? (source ? preferredDevicePort(source, routeService, 'source') : undefined);
    const destinationPort = destination?.ports.find((port) => port.id === initialDestinationPortId) ?? (destination ? preferredDevicePort(destination, routeService, 'destination') : undefined);
    if (sourcePort && destinationPort && !routeEndpointDirectionsCoherent(sourcePort, destinationPort)) { setNotice(`The second endpoint must use an ${sourcePort.direction === 'output' ? 'input' : 'output'} or bidirectional port.`); return false; }
    const activeElevation = project.floors.find((item) => item.id === activeFloorId)?.elevationMm ?? 0;
    if (source && sourcePort) { const point = deviceRouteEndpointWorldPosition(source, sourcePort); point.y += (project.floors.find((item) => item.id === source!.floorId)?.elevationMm ?? activeElevation) - activeElevation; points[0] = point; }
    if (destination && destinationPort) { const point = deviceRouteEndpointWorldPosition(destination, destinationPort); point.y += (project.floors.find((item) => item.id === destination!.floorId)?.elevationMm ?? activeElevation) - activeElevation; points[points.length - 1] = point; }
    const existingRoutes = project.routes.filter((route) => route.floorId === activeFloorId); const clearance = Math.max(project.preferences.routeSeparationMm[routeService] ?? 30, project.preferences.routeDiameterMm[routeService] ?? 20); const concealedPoints = points.map((point) => ({ ...point })); const floorDevices = project.devices.filter((device) => device.floorId === activeFloorId);
    if (wallIds.length) points = points.map((point) => {
      const candidates = project.walls.filter((wall) => wallIds.includes(wall.id)).map((wall) => ({ wall, local: worldToWallLocal(wall, point) })).filter(({ wall, local }) => local.distanceAlongMm > 5 && local.distanceAlongMm < wallLength(wall) - 5 && local.heightMm >= 0 && local.heightMm <= wall.heightMm && Math.abs(local.depthMm) <= wall.thicknessMm / 2 + 5).sort((a, b) => Math.abs(a.local.depthMm) - Math.abs(b.local.depthMm));
      return candidates[0] ? constrainRoutePointToWallLining(candidates[0].wall, point) : point;
    });
    const endpointDeviceIds = [sourceDeviceId, destinationDeviceId].filter((id): id is string => !!id);
    if (!routePointsKeepDeviceClearance(points, floorDevices, endpointDeviceIds, 100)) points = concealedPoints;
    const activeFloor = project.floors.find((item) => item.id === activeFloorId); let wallTop = activeFloor?.ceilingHeightMm ?? 2700;
    if (wallIds.length) {
      const wallHeights = project.walls.filter((wall) => wallIds.includes(wall.id)).map((wall) => wall.heightMm); wallTop = Math.min(...wallHeights); const wallMaximum = Math.max(100, wallTop - 100);
      points = points.map((point, index) => index === 0 || index === points.length - 1 || point.y < 0 || point.y >= wallTop ? point : { ...point, y: Math.max(0, Math.min(wallMaximum, point.y)) });
    }
    const bounds = routeSurfaceBounds(project.floors, activeFloorId);
    points = addVerticalClearanceAtCrossings(points, existingRoutes, clearance, bounds.floorMinimumY, bounds.ceilingMaximumY, { bendRadiusMm: project.preferences.routeBendRadiusMm[routeService] ?? 0, diameterMm: project.preferences.routeDiameterMm[routeService] ?? 20, wallTopMm: wallTop, surfaceBounds: bounds });
    const route: Route = {
      id: crypto.randomUUID(), kind, name: formatRouteName(project, routeService, kind, activeFloorId),
      serviceCategory: routeService, subtype: kind === 'cable' ? 'Custom cable' : kind === 'pipe' ? 'Custom pipe' : 'Custom duct', standard: '', manufacturer: '', productCode: '', floorId: activeFloorId,
      roomIds: project.rooms.filter((room) => points.some((point) => pointInPolygon(point, room.boundary))).map((room) => room.id), wallIds,
      sourceDeviceId, destinationDeviceId, sourcePortId: sourcePort?.id, destinationPortId: destinationPort?.id,
      points: points.map((point, order) => ({ ...point, id: crypto.randomUUID(), order })), installationMethod: 'concealed', physicalIdentification: '', labelAtSource: '', labelAtDestination: '',
      installationStatus: 'planned', testStatus: 'not tested', flowDirection: routeFlowFromEndpointPorts(sourcePort, destinationPort), colorSource: 'projectConvention',
      conductorConfiguration: kind === 'cable' && routeService === 'electrical' ? 'single-phase' : undefined,
      conductorColors: kind === 'cable' && routeService === 'electrical' ? structuredClone(ITALIAN_CONDUCTOR_COLORS['single-phase']) : undefined,
      ethernetTerminationStandard: kind === 'cable' && routeService === 'data' ? 'T568B' : undefined,
      ethernetPairColors: kind === 'cable' && routeService === 'data' ? structuredClone(ETHERNET_PAIR_COLORS.T568B) : undefined,
      conduit: kind === 'cable' ? { serviceType: routeService, displayColor: project.categories.find((category) => category.serviceCategory === routeService)?.color ?? '#6b747b', label: '', containsCableIds: [], material: '', installationType: 'concealed' } : undefined,
      notes: '', customProperties: [], pipe: kind === 'pipe' ? { material: '' } : undefined, duct: kind === 'duct' ? { material: '' } : undefined, locked: false, hidden: false
    };
    const candidate = resolveRouteConflicts(route, project.preferences.avoidRouteOverlaps ? existingRoutes : [], project.preferences.routeOverlapPriorities, project.preferences.routeSeparationMm, project.preferences.routeDiameterMm, 10, project.walls, project.preferences.routeBendRadiusMm, routeSurfaceBounds(project.floors, activeFloorId), project.preferences.routeTurnPenaltyMm, floorDevices);
    const resolved = routePointsKeepDeviceClearance(candidate.route.points, floorDevices, endpointDeviceIds, 100) ? candidate : { route, remainingConflicts: candidate.remainingConflicts };
    const confinedRoute = confineRouteToAssociatedWalls(resolved.route, project.walls, 300, routeEndpointShellCrossing(resolved.route, project.devices));
    const normalizedRoute = normalizeConcealedRouteSurfaces({ ...project, routes: [confinedRoute] }, [confinedRoute])[0] ?? confinedRoute;
    const finalRoute = enforceRackCableExitRoute(normalizedRoute, project.devices);
    commit((current) => {
      const stacked = stackFloorRoutes([...current.routes, finalRoute], activeFloorId, current.preferences.floorRouteOffsetMm, current.preferences.routeVerticalOrder, current.preferences.routeSeparationMm);
      let routes = stacked;
      if (current.preferences.avoidRouteOverlaps) {
        const inserted = stacked.find((item) => item.id === finalRoute.id);
        if (inserted) {
          const others = stacked.filter((item) => item.id !== inserted.id && item.floorId === inserted.floorId);
          const conflictResolved = resolveRouteConflicts(inserted, others, current.preferences.routeOverlapPriorities, current.preferences.routeSeparationMm, current.preferences.routeDiameterMm, 10, current.walls, current.preferences.routeBendRadiusMm, routeSurfaceBounds(current.floors, inserted.floorId), current.preferences.routeTurnPenaltyMm, current.devices.filter((device) => device.floorId === inserted.floorId)).route;
          const confined = confineRouteToAssociatedWalls(conflictResolved, current.walls, 300, routeEndpointShellCrossing(conflictResolved, current.devices));
          const normalizedBase = normalizeConcealedRouteSurfaces({ ...current, routes: [confined] }, [confined])[0] ?? confined;
          const normalized = enforceRackCableExitRoute(normalizedBase, current.devices);
          routes = stacked.map((item) => item.id === normalized.id ? normalized : item);
        }
      }
      const devices = current.devices.map((device) => {
        const type = current.deviceTypes.find((item) => item.id === device.typeId);
        return type?.unlimitedPorts ? { ...device, dimensions: dimensionsForDevicePorts(device, type, device.ports, routes, current.preferences.routeDiameterMm) } : device;
      });
      return { ...current, routes, devices };
    }); setSelection(viewMode === 'xray' ? { type: 'route', ids: [finalRoute.id] } : null); setTool('select');
    const hiddenHint = viewMode === 'xray' ? '' : ' Turn on X-ray to inspect the concealed route.';
    const conflictHint = resolved.remainingConflicts ? ` ${resolved.remainingConflicts} clearance conflict${resolved.remainingConflicts === 1 ? '' : 's'} remain; review them in Settings.` : '';
    setNotice(`${finalRoute.name} created between ${source?.name ?? 'the first endpoint'} and ${destination?.name ?? 'the second endpoint'}.${conflictHint}${hiddenHint}`);
    return true;
  };
  const createRouteJunction = (position: Vec3, routeId?: string, requestedWallId?: string) => {
    if (!project) return; const id = crypto.randomUUID(); const floorId = project.routes.find((route) => route.id === routeId)?.floorId ?? activeFloorId;
    let junctionPosition = { ...position }; let splitIndex = -1;
    const targetRoute = project.routes.find((route) => route.id === routeId);
    if (targetRoute) {
      let best = Number.POSITIVE_INFINITY;
      targetRoute.points.slice(1).forEach((end, index) => { const start = targetRoute.points[index]; const dx = end.x - start.x; const dy = end.y - start.y; const dz = end.z - start.z; const lengthSquared = dx * dx + dy * dy + dz * dz || 1; const raw = ((position.x - start.x) * dx + (position.y - start.y) * dy + (position.z - start.z) * dz) / lengthSquared; const t = Math.max(.05, Math.min(.95, raw)); const projected = { x: Math.round(start.x + dx * t), y: Math.round(start.y + dy * t), z: Math.round(start.z + dz * t) }; const distance = distance3(position, projected); if (distance < best) { best = distance; junctionPosition = projected; splitIndex = index; } });
    }
    const wall = project.walls.find((item) => item.id === requestedWallId) ?? project.walls.filter((item) => item.floorId === floorId).find((item) => { const local = worldToWallLocal(item, junctionPosition); return Math.abs(local.depthMm) <= item.thicknessMm / 2 + 100 && local.distanceAlongMm >= 0 && local.distanceAlongMm <= wallLength(item); });
    const local = wall ? worldToWallLocal(wall, junctionPosition) : undefined; const portIds = [crypto.randomUUID(), crypto.randomUUID(), crypto.randomUUID()];
    const junction: Device = { id, typeId: 'route-junction', name: `Junction ${project.devices.filter((device) => device.typeId === 'route-junction').length + 1}`, categoryId: categoryIdForService(routeService), serviceCategory: routeService, manufacturer: '', model: '', description: 'Route merge / split point', floorId, wallId: wall?.id, associationType: wall ? 'wall' : junctionPosition.y <= 100 ? 'floor' : 'free', position: junctionPosition, heightFromFloorMm: junctionPosition.y, rotationDeg: { x: 0, y: 0, z: 0 }, dimensions: { width: 140, height: 140, depth: 140 }, distanceAlongWallMm: local?.distanceAlongMm, depthInsideWallMm: local?.depthMm, wallSide: wall ? 'center' : undefined, mounting: wall ? 'concealed' : 'surface', backFace: 'back', powerRequirements: '', networkRequirements: '', notes: '', installationStatus: 'planned', displayColor: project.categories.find((category) => category.serviceCategory === routeService)?.color, colorSource: 'projectConvention', showLabel: false, ports: portIds.map((portId, index) => ({ id: portId, deviceId: id, name: `Branch ${index + 1}`, portType: 'route junction', direction: 'bidirectional', serviceCategory: routeService, connectorType: '', notes: '', position: { x: index === 0 ? -70 : index === 1 ? 70 : 0, y: 0, z: index === 2 ? 70 : 0 }, face: index === 0 ? 'left' : index === 1 ? 'right' : 'front', required: false })), customProperties: [], locked: false, hidden: false };
    commit((current) => {
      if (!targetRoute || splitIndex < 0) return { ...current, devices: [...current.devices, junction] };
      const splitPoint = { ...junctionPosition, id: crypto.randomUUID(), order: splitIndex + 1 }; const firstPoints = [...targetRoute.points.slice(0, splitIndex + 1), splitPoint].map((point, order) => ({ ...point, id: crypto.randomUUID(), order })); const secondPoints = [splitPoint, ...targetRoute.points.slice(splitIndex + 1)].map((point, order) => ({ ...point, id: crypto.randomUUID(), order }));
      const first: Route = { ...targetRoute, id: crypto.randomUUID(), name: `${targetRoute.name} A`, destinationDeviceId: id, destinationPortId: portIds[0], points: firstPoints, installedLengthMm: undefined };
      const second: Route = { ...targetRoute, id: crypto.randomUUID(), name: `${targetRoute.name} B`, sourceDeviceId: id, sourcePortId: portIds[1], points: secondPoints, installedLengthMm: undefined };
      return { ...current, devices: [...current.devices, junction], routes: [...current.routes.filter((route) => route.id !== targetRoute.id), first, second] };
    });
    setSelection({ type: 'device', ids: [id] }); setNotice(targetRoute ? `${targetRoute.name} split at ${junction.name}. New routes can branch from its ports.` : `${junction.name} placed.`);
  };
  const createMeasurement = (start: Vec3, end: Vec3, referencedObjectIds: string[] = []) => {
    if (!project) return; const wallId = referencedObjectIds.find((id) => project.walls.some((wall) => wall.id === id));
    const measurement: Measurement = { id: crypto.randomUUID(), projectId: project.id, type: 'point-to-point', name: `Dimension ${project.measurements.length + 1}`, start, end, wallId, referencedObjectIds, text: '', visible: true, locked: false };
    commit((current) => ({ ...current, measurements: [...current.measurements, measurement] })); setSelection({ type: 'measurement', ids: [measurement.id] }); setTool('select');
  };

  const deleteSelection = useCallback(() => {
    if (!selection) return;
    if (project && selectionIsLocked(project, selection)) { setNotice('Unlock the selection in Properties before deleting it.'); return; }
    commit((current) => {
      const ids = new Set(selection.ids);
      const structuralTypeIds = new Set(current.deviceTypes.filter((type) => type.family === 'structure').map((type) => type.id));
      const attachedStructureIds = new Set(selection.type === 'wall' ? current.devices.filter((device) => device.wallId && ids.has(device.wallId) && structuralTypeIds.has(device.typeId)).map((device) => device.id) : []);
      const deletedDeviceIds = new Set([...(selection.type === 'device' ? ids : []), ...attachedStructureIds]);
      const withoutConnectedRoutes = removeDevicesAndConnectedRoutes(current, deletedDeviceIds, selection.type === 'route' ? ids : []);
      return { ...withoutConnectedRoutes,
        walls: current.walls.filter((item) => !ids.has(item.id)), rooms: current.rooms.filter((item) => !ids.has(item.id)).map((room) => ({ ...room, wallIds: room.wallIds.filter((id) => !ids.has(id)) })),
        measurements: current.measurements.filter((item) => !ids.has(item.id)) };
    }); setSelection(null);
  }, [selection, project, commit]);
  const duplicateObjects = useCallback((target: Selection) => {
    if (project && selectionIsLocked(project, target)) { setNotice('Unlock the selection in Properties before duplicating it.'); return; }
    commit((current) => {
      if (target.type === 'wall') { const copies = current.walls.filter((item) => target.ids.includes(item.id)).map((item) => ({ ...item, id: crypto.randomUUID(), name: `${item.name} copy`, start: { x: item.start.x + 200, z: item.start.z + 200 }, end: { x: item.end.x + 200, z: item.end.z + 200 } })); setSelection({ type: 'wall', ids: copies.map((item) => item.id) }); return { ...current, walls: [...current.walls, ...copies] }; }
      if (target.type === 'device') { const copies = current.devices.filter((item) => target.ids.includes(item.id)).map((item) => {
        const id = crypto.randomUUID(); const portMap = new Map(item.ports.map((port) => [port.id, crypto.randomUUID()]));
        const internalPortMap = new Map(item.rackConfiguration?.modules.flatMap((module) => module.ports).map((port) => [port.id, crypto.randomUUID()]) ?? []);
        const shelfGroupMap = new Map<string,string>(); item.rackConfiguration?.modules.forEach((module) => { if (module.shelfGroupId && !shelfGroupMap.has(module.shelfGroupId)) shelfGroupMap.set(module.shelfGroupId, crypto.randomUUID()); });
        return { ...item, id, name: `${item.name} copy`, position: { ...item.position, x: item.position.x + 200 }, ports: item.ports.map((port) => ({ ...port, id: portMap.get(port.id)!, deviceId: id })), riserRouteLinks: undefined, rackConfiguration: item.rackConfiguration ? { ...structuredClone(item.rackConfiguration), modules: item.rackConfiguration.modules.map((module) => ({ ...structuredClone(module), id: crypto.randomUUID(), shelfGroupId: module.shelfGroupId ? shelfGroupMap.get(module.shelfGroupId) : undefined, ports: module.ports.map((port) => ({ ...structuredClone(port), id: internalPortMap.get(port.id)!, pairedPortId: port.pairedPortId ? internalPortMap.get(port.pairedPortId) : undefined, connectedPortId: port.connectedPortId ? internalPortMap.get(port.connectedPortId) : undefined, externalPortId: port.externalPortId ? portMap.get(port.externalPortId) : undefined })) })) } : undefined };
      }); setSelection({ type: 'device', ids: copies.map((item) => item.id) }); return { ...current, devices: [...current.devices, ...copies] }; }
      if (target.type === 'route') { const copies = current.routes.filter((item) => target.ids.includes(item.id)).map((item) => ({ ...item, id: crypto.randomUUID(), name: `${item.name} copy`, points: item.points.map((point) => ({ ...point, id: crypto.randomUUID(), x: point.x + 200 })) })); setSelection({ type: 'route', ids: copies.map((item) => item.id) }); return { ...current, routes: [...current.routes, ...copies] }; }
      return current;
    });
  }, [commit, project]);
  const duplicateSelection = useCallback(() => { if (selection) duplicateObjects(selection); }, [selection, duplicateObjects]);
  const setSelectionLocked = (locked: boolean) => {
    if (!selection) return; const ids = new Set(selection.ids);
    commit((current) => ({ ...current,
      walls: current.walls.map((item) => ids.has(item.id) ? { ...item, locked } : item),
      rooms: current.rooms.map((item) => ids.has(item.id) ? { ...item, locked } : item),
      devices: current.devices.map((item) => ids.has(item.id) ? { ...item, locked } : item),
      routes: current.routes.map((item) => ids.has(item.id) ? { ...item, locked } : item),
      measurements: current.measurements.map((item) => ids.has(item.id) ? { ...item, locked } : item)
    }));
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const input = event.target instanceof HTMLInputElement ? event.target : undefined;
      const editing = event.target instanceof HTMLTextAreaElement || event.target instanceof HTMLSelectElement || !!input && !['checkbox', 'radio', 'button'].includes(input.type);
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') { event.preventDefault(); void saveNow(); return; }
      if (floorCopySelection) { if(event.key==='Escape')setFloorCopySelection(null); return; }
      if (pendingRoom) { if(event.key==='Escape')setPendingRoom(null); return; }
      if (page === 'light' && event.key === 'Escape') {
        event.preventDefault();
        if (diagnosticsOpen) setDiagnosticsOpen(false);
        else if (settingsOpen) setSettingsOpen(false);
        else if (levelManagerOpen) setLevelManagerOpen(false);
        else { setPage('editor'); setSelection(null); setShowAllFloors(false); }
        return;
      }
      if (editing || page === 'light') return;
      if (event.key.toLowerCase() === 'x') { setViewMode((current) => current === 'xray' ? 'normal' : 'xray'); return; }
      if (page !== 'editor' || workspaceMode === 'view') return;
      if (tool === 'select' && selection?.type === 'wall' && ['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(event.key) && !event.ctrlKey && !event.metaKey && !event.altKey && !(event.target instanceof HTMLElement && (event.target.isContentEditable || event.target.closest('[role="dialog"], [role="slider"], input, textarea, select')))) {
        if (document.querySelector('[role="dialog"]')) return;
        event.preventDefault();
        const delta = { x: event.key === 'ArrowLeft' ? -5 : event.key === 'ArrowRight' ? 5 : 0, z: event.key === 'ArrowUp' ? -5 : event.key === 'ArrowDown' ? 5 : 0 };
        commit((current) => { try { return nudgeWalls(current, selection.ids, delta); } catch (error) { setNotice(t(error instanceof Error ? error.message : 'Wall movement failed.')); return current; } });
        return;
      }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z') { event.preventDefault(); event.shiftKey ? redo() : undo(); }
      else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'y') { event.preventDefault(); redo(); }
      else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'd') { event.preventDefault(); duplicateSelection(); }
      else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'c') { clipboard.current = selection; }
      else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'v') { if (clipboard.current) duplicateObjects(clipboard.current); }
      else if (event.key === 'Delete' || event.key === 'Backspace') { event.preventDefault(); if (tool !== 'select') { setCancelToken((value) => value + 1); setNotice('Current drawing cancelled.'); } else deleteSelection(); }
      else if (event.key === 'Escape') { setSelection(null); setCancelToken((value) => value + 1); }
      else if (event.key.toLowerCase() === 's') chooseTool('select'); else if (event.key.toLowerCase() === 'w') chooseTool('wall'); else if (event.key.toLowerCase() === 'r') chooseTool('room'); else if (event.key.toLowerCase() === 't') chooseTool('structure'); else if (event.key.toLowerCase() === 'd') chooseTool('device'); else if (event.key.toLowerCase() === 'c') chooseTool('container'); else if (event.key.toLowerCase() === 'm') chooseTool('measure'); else if (event.key.toLowerCase() === 'e') chooseTool('route');
    };
    window.addEventListener('keydown', onKey); return () => window.removeEventListener('keydown', onKey);
  }, [chooseTool, commit, deleteSelection, diagnosticsOpen, duplicateObjects, duplicateSelection, floorCopySelection, pendingRoom, levelManagerOpen, page, redo, saveNow, selection, settingsOpen, t, tool, undo, workspaceMode]);

  const theme = (localStorage.getItem('casa-theme') as ThemeMode | null) ?? project?.preferences.theme ?? 'system';
  const [themeMode, setThemeMode] = useState<ThemeMode>(theme);
  useEffect(() => { const media = matchMedia('(prefers-color-scheme: dark)'); const apply = () => { const next = themeMode === 'system' ? media.matches ? 'dark' : 'light' : themeMode; document.documentElement.dataset.theme = next; applyAppPalette(appPalette); setResolvedTheme(next); }; apply(); media.addEventListener('change', apply); localStorage.setItem('casa-theme', themeMode); saveLocalAppPalette(appPalette); return () => media.removeEventListener('change', apply); }, [appPalette, themeMode]);
  const changeTheme = (mode: ThemeMode) => { setThemeMode(mode); commit((current) => ({ ...current, preferences: { ...current.preferences, theme: mode } })); };

  const addFloor = () => {
    if (!project) return; const name = window.prompt('Floor name', `Floor ${project.floors.length + 1}`); if (!name) return;
    const ordered = [...project.floors].sort((a, b) => a.sortOrder - b.sortOrder); const previous = ordered.at(-1)!; const floor: Floor = { id: crypto.randomUUID(), name, sortOrder: ordered.length, elevationMm: previous.elevationMm + previous.ceilingHeightMm + 300, ceilingHeightMm: 2700 };
    commit((current) => ({ ...current, floors: [...current.floors, floor] })); setActiveFloorId(floor.id); setShowAllFloors(false); setShowAdjacentBlueprint(false); setSelection(null);
  };
  const reorderFloor = (id: string, direction: -1 | 1) => commit((current) => { const ordered = [...current.floors].sort((a, b) => a.sortOrder - b.sortOrder); const index = ordered.findIndex((floor) => floor.id === id); const target = index + direction; if (index < 0 || target < 0 || target >= ordered.length) return current; [ordered[index], ordered[target]] = [ordered[target], ordered[index]]; const orderById = new Map(ordered.map((floor, order) => [floor.id, order])); return { ...current, floors: current.floors.map((floor) => ({ ...floor, sortOrder: orderById.get(floor.id)! })) }; });
  const deleteFloor = (id: string) => {
    if (!project || project.floors.length === 1) return; const floor = project.floors.find((item) => item.id === id); if (!floor || !window.confirm(`Delete “${floor.name}” and its walls, rooms, routes, and attached structures?`)) return;
    const remaining = [...project.floors.filter((item) => item.id !== id)].sort((a, b) => a.sortOrder - b.sortOrder); const nextFloor = remaining[0];
    void Promise.all(project.photoMarkers.filter((marker) => marker.floorId === id).flatMap((marker) => marker.photos.map((photo) => api.deletePhoto(project.id, photo.storedFileName).catch(() => undefined))));
    commit((current) => { const wallIds = new Set(current.walls.filter((wall) => wall.floorId === id).map((wall) => wall.id)); const roomIds = new Set(current.rooms.filter((room) => room.floorId === id).map((room) => room.id)); const deviceIds = new Set(current.devices.filter((device) => device.floorId === id || device.accessibleFloorIds?.includes(id)).map((device) => device.id)); return { ...current, floors: current.floors.filter((item) => item.id !== id).map((item, index) => ({ ...item, sortOrder: index })), walls: current.walls.filter((wall) => wall.floorId !== id), rooms: current.rooms.filter((room) => room.floorId !== id), devices: current.devices.filter((device) => !deviceIds.has(device.id)).map((device) => ({ ...device, roomId: device.roomId && roomIds.has(device.roomId) ? undefined : device.roomId, wallId: device.wallId && wallIds.has(device.wallId) ? undefined : device.wallId })), routes: current.routes.filter((route) => route.floorId !== id && !deviceIds.has(route.sourceDeviceId ?? '') && !deviceIds.has(route.destinationDeviceId ?? '')), measurements: current.measurements.filter((measurement) => !measurement.wallId || !wallIds.has(measurement.wallId)), lightingControls: current.lightingControls.filter((control) => !deviceIds.has(control.switchDeviceId)).map((control) => ({ ...control, lightDeviceIds: control.lightDeviceIds.filter((deviceId) => !deviceIds.has(deviceId)) })), photoMarkers: current.photoMarkers.filter((marker) => marker.floorId !== id) }; });
    setActiveFloorId(nextFloor.id); setSelection(null);
  };
  const changeRouteKind = (kind: typeof routeKind) => {
    setRouteKind(kind); setTool('route');
    setSelection((current) => current?.type === 'device' ? current : null);
    if (kind === 'transition') { const transition = project?.deviceTypes.find((type) => type.id === 'floor-transition'); if (transition) setPlacementType(transition); return; }
    if (kind === 'junction') return;
    if (!ROUTE_SERVICE_COMPATIBILITY[kind].includes(routeService)) setRouteService(ROUTE_SERVICE_COMPATIBILITY[kind][0]);
  };
  const addCustomType = () => setCustomTypeOpen(true);
  const roomCategoryColors = ['#4f8cff', '#c970ff', '#28a987', '#e58c36', '#df5f78', '#74838b'];
  const addRoomCategory = () => {
    if (!project) return;
    const name = window.prompt('Room category name', 'Parents Apartment')?.trim(); if (!name) return;
    const category: RoomCategory = { id: crypto.randomUUID(), name, description: '', color: roomCategoryColors[(project.roomCategories.length) % roomCategoryColors.length] };
    commit((current) => ({ ...current, roomCategories: [...current.roomCategories, category] }));
  };
  const editRoomCategory = (id: string) => {
    if (!project) return;
    const category = project.roomCategories.find((item) => item.id === id); if (!category) return;
    const name = window.prompt('Room category name', category.name)?.trim(); if (!name) return;
    const description = window.prompt('Room category description (optional)', category.description) ?? category.description;
    commit((current) => ({ ...current, roomCategories: current.roomCategories.map((item) => item.id === id ? { ...item, name, description } : item) }));
  };
  const deleteRoomCategory = (id: string) => {
    if (!project) return;
    const category = project.roomCategories.find((item) => item.id === id); if (!category || !window.confirm(`Delete room category “${category.name}”? Rooms will become uncategorized.`)) return;
    commit((current) => ({ ...current, roomCategories: current.roomCategories.filter((item) => item.id !== id), rooms: current.rooms.map((room) => room.categoryId === id ? { ...room, categoryId: undefined } : room) }));
  };
  const preparePhotoMarker = (position: Vec3) => { setPhotoPlacementActive(false); setPendingPhotoPosition({ x: Math.round(position.x), y: Math.round(position.y), z: Math.round(position.z) }); };
  const createPhotoMarker = (position: Vec3, values: { title: string; description: string; category: PhotoCategory }) => {
    if (!project) return; const id = crypto.randomUUID(); const marker: PhotoMarker = { id, projectId: project.id, floorId: activeFloorId, title: values.title, description: values.description, category: values.category, position, createdAt: new Date().toISOString(), photos: [] };
    setPhotoCategory(values.category); setPendingPhotoPosition(undefined);
    commit((current) => ({ ...current, photoMarkers: [...current.photoMarkers, marker] })); setPhotoPlacementActive(false); setOpenPhotoMarkerId(id); setNotice(t('Photo point placed. Add one or more local pictures.'));
  };
  const updatePhotoMarker = (id: string, patch: Partial<PhotoMarker>) => commit((current) => ({ ...current, photoMarkers: current.photoMarkers.map((marker) => marker.id === id ? { ...marker, ...patch } : marker) }));
  const addMarkerPhotos = (id: string, photos: ProjectPhoto[]) => commit((current) => ({ ...current, photoMarkers: current.photoMarkers.map((marker) => marker.id === id ? { ...marker, photos: [...marker.photos, ...photos] } : marker) }));
  const removeMarkerPhoto = async (markerId: string, photo: ProjectPhoto) => { if (!project) return; try { await api.deletePhoto(project.id, photo.storedFileName); } catch { /* The metadata removal still prevents a broken project reference. */ } commit((current) => ({ ...current, photoMarkers: current.photoMarkers.map((marker) => marker.id === markerId ? { ...marker, photos: marker.photos.filter((item) => item.id !== photo.id) } : marker) })); };
  const deletePhotoMarker = async (id: string) => { if (!project) return; const marker = project.photoMarkers.find((item) => item.id === id); if (!marker || !window.confirm(t('Delete this photo point and its local pictures?'))) return; await Promise.all(marker.photos.map((photo) => api.deletePhoto(project.id, photo.storedFileName).catch(() => undefined))); commit((current) => ({ ...current, photoMarkers: current.photoMarkers.filter((item) => item.id !== id) })); setOpenPhotoMarkerId(undefined); };
  const photoCounts = useMemo(() => project ? Object.fromEntries(PHOTO_CATEGORIES.map((category) => [category.id, project.photoMarkers.filter((marker) => marker.category === category.id).length])) as Partial<Record<PhotoCategory, number>> : {}, [project]);
  const changePage = (next: 'editor' | 'overview' | 'light') => { setPage(next); setPhotoPlacementActive(false); setPendingPhotoPosition(undefined); if (next === 'light') { setSelection(null); setIsolatedRoomId(undefined); setShowAllFloors(false); } else if (page === 'light') { setSelection(null); setShowAllFloors(false); } };
  const toolbarViewMode: ViewMode = page === 'light' ? 'xray' : viewMode;
  const changeToolbarViewMode = (mode: ViewMode) => { if (page !== 'light') setViewMode(mode); };
  const exportBackup = async (id: string) => {
    try {
      const backup = await api.getProjectBackup(id); const name = backup.project.title.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '') || 'house-project';
      const archive = new JSZip(); archive.file('project.json', JSON.stringify(backup, null, 2));
      for (const photo of backupPhotos(backup)) archive.file(`assets/photos/${photo.storedFileName}`, await api.getPhotoFile(backup.project.id, photo.storedFileName));
      downloadBlob(await archive.generateAsync({ type: 'blob', compression: 'DEFLATE', compressionOptions: { level: 6 } }), `${name}-backup.zip`); setNotice(t('Project backup exported.'));
    } catch (error) { setNotice(error instanceof Error ? error.message : t('Backup export failed.')); }
  };
  const importBackup = async (file: File) => {
    let importedId: string | undefined;
    try {
      const zipped = file.name.toLocaleLowerCase().endsWith('.zip'); const archive = zipped ? await JSZip.loadAsync(file) : undefined;
      const manifest = archive?.file('project.json');
      if (archive && !manifest) throw new Error(t('The backup archive does not contain project.json.'));
      const backup = JSON.parse(archive ? await manifest!.async('text') : await file.text()) as ProjectBackup;
      const sourcePhotos = backupPhotos(backup);
      if (!archive && sourcePhotos.length) throw new Error(t('This JSON backup references photos. Use the ZIP backup so the image files are included.'));
      if (archive) for (const photo of sourcePhotos) if (!archive.file(`assets/photos/${photo.storedFileName}`)) throw new Error(t('The backup archive is missing one or more project photos.'));
      const loaded = upgradeProject(await api.importBackup(backup)); importedId = loaded.id;
      const targetPhotos = loaded.photoMarkers.flatMap((marker) => marker.photos);
      if (sourcePhotos.length !== targetPhotos.length) throw new Error(t('The restored photo metadata does not match the backup.'));
      if (archive) for (let index = 0; index < sourcePhotos.length; index += 1) {
        const source = sourcePhotos[index]; const bytes = await archive.file(`assets/photos/${source.storedFileName}`)!.async('uint8array');
        const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
        await api.restorePhotoFile(loaded.id, targetPhotos[index].storedFileName, await blobToDataUrl(new Blob([buffer], { type: source.mimeType })));
      }
      setHistory(createHistory(loaded)); setActiveFloorId(startingFloorId(loaded)); setSelection(null); setLastSavedAt(loaded.updatedAt); setSaveState('saved'); setSaveErrorMessage(undefined); await refreshProjects(); setProjectManager(false); setNotice(t('Project backup imported and validated.'));
    } catch (error) {
      if (importedId) await api.deleteProject(importedId).catch(() => undefined);
      setNotice(error instanceof Error ? error.message : t('Backup import failed.'));
    }
  };
  const refreshProjects = async () => setProjectList(await api.listProjects());
  const openManager = () => { void refreshProjects(); setProjectManager(true); };
  const activateProject = (loaded: ProjectSnapshot) => { const upgraded = upgradeProject(loaded); setHistory(createHistory(upgraded)); setActiveFloorId(startingFloorId(upgraded)); setSelection(null); setIsolatedRoomId(undefined); setShowAllFloors(false); setLastSavedAt(upgraded.updatedAt); setSaveState('saved'); setSaveErrorMessage(undefined); };
  const openManagedProject = async (id: string) => { activateProject(await api.getProject(id)); setProjectManager(false); };
  const createManagedProject = async (title: string, description: string) => { const created = await api.saveProject({ ...createDefaultProject(title.trim() || 'Untitled house project'), description: description.trim() }); activateProject(created); await refreshProjects(); setProjectManager(false); setNotice(t('Local project created.')); };
  const updateManagedProject = async (id: string, title: string, description: string) => {
    const source = project?.id === id ? project : upgradeProject(await api.getProject(id)); if (!source) return;
    const saved = upgradeProject(await api.saveProject({ ...source, title: title.trim() || source.title, description: description.trim(), updatedAt: new Date().toISOString() }));
    if (project?.id === id) { setHistory((state) => state ? { ...state, present: saved } : state); setLastSavedAt(saved.updatedAt); setSaveState('saved'); setSaveErrorMessage(undefined); }
    await refreshProjects(); setNotice(t('Project details updated.'));
  };
  const duplicateManagedProject = async (id: string) => { await api.duplicateProject(id); await refreshProjects(); setNotice(t('Project duplicated.')); };
  const deleteManagedProject = async (id: string) => { if (id === project?.id) { setNotice(t('Open another project before deleting the current one.')); return; } if (!window.confirm(t('Delete this local project? This cannot be undone.'))) return; await api.deleteProject(id); await refreshProjects(); setNotice(t('Project deleted.')); };

  const beginSnapshotCapture = () => {
    const canvas = viewportRef.current?.querySelector('canvas'); const longestSide = Math.max(canvas?.clientWidth ?? 0, canvas?.clientHeight ?? 0, 1);
    // Five times the live viewport is already print-grade for the default A4
    // layout. Avoid rendering beyond that scale on smaller screens: the extra
    // pixels made opening the export dialog noticeably slower without adding
    // visible detail to the generated sheet.
    setSnapshotPixelRatio(Math.max(1, Math.min(5, 7200 / longestSide))); setSnapshotPreparing(true);
  };

  useEffect(() => {
    if (!snapshotPreparing) return;
    let cancelled = false; let secondFrame = 0; let thirdFrame = 0; const firstFrame = requestAnimationFrame(() => { secondFrame = requestAnimationFrame(() => { thirdFrame = requestAnimationFrame(() => {
      const canvas = viewportRef.current?.querySelector('canvas');
      const compassTransform = viewportRef.current?.querySelector<HTMLElement>('.compass-rose')?.style.transform ?? '';
      const compassAngle = Number(compassTransform.match(/rotate\(([-+\d.eE]+)rad\)/)?.[1] ?? 0);
      if (!canvas) { setNotice('The current 3D view could not be captured.'); setSnapshotPreparing(false); return; }
      canvas.toBlob((blob) => {
        if (cancelled || !blob) { if (!cancelled) { setNotice('The current 3D view could not be captured.'); setSnapshotPreparing(false); } return; }
        const reader = new FileReader(); reader.onload = () => { if (cancelled || typeof reader.result !== 'string') return; setSnapshotNorthAngleRad(Number.isFinite(compassAngle) ? compassAngle : 0); setSnapshotSource(reader.result); setSnapshotPreparing(false); }; reader.onerror = () => { if (!cancelled) { setNotice('The current 3D view could not be captured.'); setSnapshotPreparing(false); } }; reader.readAsDataURL(blob);
      }, 'image/png');
    }); }); });
    return () => { cancelled = true; cancelAnimationFrame(firstFrame); cancelAnimationFrame(secondFrame); cancelAnimationFrame(thirdFrame); };
  }, [snapshotPreparing]);

  const focusIntersection = (item: (typeof routeIntersections)[number], solution: boolean) => {
    if (!project) return; const route = project.routes.find((candidate) => candidate.id === item.routeAId); const floor = project.floors.find((candidate) => candidate.id === route?.floorId); if (!route || !floor) return;
    setPage('editor'); setActiveFloorId(floor.id); setShowAllFloors(false); setIsolatedRoomId(undefined); setViewMode('xray'); setSelection({ type: 'route', ids: [item.routeAId, item.routeBId] });
    setViewCommand({ command: 'focus-point', nonce: Date.now(), focusPoint: { x: item.point.x, y: floor.elevationMm + item.point.y, z: item.point.z }, radius: 2.3 }); setConflictReview((current) => current ? { ...current, solution } : current);
  };
  const startIntersectionReview = (intersectionId?: string) => {
    if (!routeIntersections.length) { setNotice('No route conflicts are available to review.'); return; } const index = Math.max(0, intersectionId ? routeIntersections.findIndex((item) => item.id === intersectionId) : 0); const item = routeIntersections[index];
    setDiagnosticsOpen(false); setLayoutReview(undefined); setConflictReview({ items: routeIntersections, index, solution: false }); focusIntersection(item, false);
  };
  const advanceIntersectionReview = () => {
    if (!conflictReview) return; const nextIndex = conflictReview.index + 1; if (nextIndex >= conflictReview.items.length) { setConflictReview(undefined); setSelection(null); setDiagnosticsOpen(true); return; }
    const next = conflictReview.items[nextIndex]; setConflictReview({ ...conflictReview, index: nextIndex, solution: false }); focusIntersection(next, false);
  };
  const closeIntersectionReview = () => { setConflictReview(undefined); setSelection(null); setDiagnosticsOpen(true); };
  const focusRouteLayout = (item: RouteLayoutIssue, solution: boolean) => {
    const floor = project?.floors.find((candidate) => candidate.id === item.floorId); if (!floor) return;
    setPage('editor'); setActiveFloorId(floor.id); setShowAllFloors(false); setIsolatedRoomId(undefined); setViewMode('xray'); setSelection({ type: 'route', ids: item.affectedRouteIds });
    setViewCommand({ command: 'focus-point', nonce: Date.now(), focusPoint: { x: item.focusPoint.x, y: floor.elevationMm + item.focusPoint.y, z: item.focusPoint.z }, radius: 4 });
    setLayoutReview((current) => current ? { ...current, solution } : current);
  };
  const startRouteLayoutReview = (issueId?: string) => {
    if (!routeLayoutIssues.length) { setNotice(t('No coordinated route improvements are available.')); return; }
    const index = Math.max(0, issueId ? routeLayoutIssues.findIndex((item) => item.id === issueId) : 0); const item = routeLayoutIssues[index];
    setDiagnosticsOpen(false); setConflictReview(undefined); setLayoutReview({ items: routeLayoutIssues, index, solution: false }); focusRouteLayout(item, false);
  };
  const advanceRouteLayoutReview = () => {
    if (!layoutReview) return; const nextIndex = layoutReview.index + 1;
    if (nextIndex >= layoutReview.items.length) { setLayoutReview(undefined); setSelection(null); setDiagnosticsOpen(true); return; }
    const next = layoutReview.items[nextIndex]; setLayoutReview({ ...layoutReview, index: nextIndex, solution: false }); focusRouteLayout(next, false);
  };
  const closeRouteLayoutReview = () => { setLayoutReview(undefined); setSelection(null); setDiagnosticsOpen(true); };

  const selectedWallId = selection?.type === 'wall' && selection.ids.length === 1 ? selection.ids[0] : undefined;
  const selectedRoomId = selection?.type === 'room' && selection.ids.length === 1 ? selection.ids[0] : undefined;
  const selectedRoomName = project?.rooms.find((room) => selection?.ids.includes(room.id))?.name ?? '—';
  const editorLeftCollapsed = workspaceMode === 'view' || leftSidebarCollapsed;
  const editorRightCollapsed = workspaceMode === 'view' || !selection || propertiesPanelCollapsed;
  if (!project || !history) {
    if (firstRun) return <FirstRunScreen appIconUrl={appIconUrl} notice={notice} onCreate={createProject} />;
    return <div className="loading-screen"><img src={appIconUrl} alt="" /><strong>{SOFTWARE_NAME}</strong><span>{notice === 'Ready' ? 'Starting the local desktop service…' : notice}</span></div>;
  }
  const lastEditDate = new Date(project.updatedAt);
  const lastEditLabel = Number.isNaN(lastEditDate.getTime()) ? '—' : new Intl.DateTimeFormat(language === 'it' ? 'it-IT' : 'en-GB', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }).format(lastEditDate);
  const focusLightingItem = (deviceId?: string, routeId?: string) => {
    const device = deviceId ? project.devices.find((item) => item.id === deviceId) : undefined; const route = routeId ? project.routes.find((item) => item.id === routeId) : undefined;
    const targetFloorId = device?.accessibleFloorIds?.includes(activeFloorId) ? activeFloorId : device?.floorId ?? route?.floorId; if (targetFloorId && !showAllFloors) setActiveFloorId(targetFloorId);
    if (device) setSelection({ type: 'device', ids: [device.id] }); else if (route) setSelection({ type: 'route', ids: [route.id] });
    setViewCommand({ command: 'fit-selection', nonce: Date.now() });
  };
  const focusDiagnosticDevice = (deviceId: string) => {
    const device = project.devices.find((item) => item.id === deviceId); if (!device) return;
    setDiagnosticsOpen(false); setPage('editor'); setActiveFloorId(device.floorId); setShowAllFloors(false); setViewMode('xray'); setSelection({ type: 'device', ids: [device.id] }); setViewCommand({ command: 'fit-selection', nonce: Date.now() });
  };
  const focusDiagnosticRoute = (routeId: string) => {
    const route = project.routes.find((item) => item.id === routeId); if (!route) return;
    setDiagnosticsOpen(false); setPage('editor'); setActiveFloorId(route.floorId); setShowAllFloors(false); setViewMode('xray'); setSelection({ type: 'route', ids: [route.id] }); setViewCommand({ command: 'fit-selection', nonce: Date.now() });
  };

  return <div className="app-shell">
    <TopToolbar project={project} appIconUrl={appIconUrl} page={page} onPage={changePage} onOpenDiagnostics={() => setDiagnosticsOpen(true)} onOpenSettings={() => setSettingsOpen(true)} saveState={saveState} lastSavedAt={lastSavedAt} saveErrorMessage={saveErrorMessage} viewMode={toolbarViewMode} projection={projection} theme={themeMode} workspaceMode={workspaceMode} onWorkspaceMode={changeWorkspaceMode} canUndo={workspaceMode === 'edit' && history.past.length > 0} canRedo={workspaceMode === 'edit' && history.future.length > 0}
      onSave={() => void saveNow()} onUndo={undo} onRedo={redo} onViewMode={changeToolbarViewMode} onToggle2D={() => { const enable = projection !== 'orthographic'; setPendingProjectionView(enable ? 'top' : 'iso'); setProjection(enable ? 'orthographic' : 'perspective'); }} onView={(command) => setViewCommand({ command, nonce: Date.now() })}
      onTheme={changeTheme} onOpenProjectManager={openManager}
      onOpenElevation={() => selectedWallId ? setElevation({ open: true, batch: false, sheetType: 'wall' }) : setNotice('Select one wall before opening its wall scheme.')} onBatchExport={() => setElevation({ open: true, batch: true, sheetType: 'wall' })} />
    {page === 'overview' ? <OverviewPage project={project} onAddRoomCategory={addRoomCategory} onEditRoomCategory={editRoomCategory} onDeleteRoomCategory={deleteRoomCategory} /> : page === 'light' && lightingAnalysis ? <div className="workspace-grid lighting-workspace">
      {!lightingLeftCollapsed && <LightingSidebar floors={project.floors} activeFloorId={activeFloorId} showAllFloors={showAllFloors} onActiveFloor={(id) => { setActiveFloorId(id); setSelection(null); }} onShowAllFloors={(show) => { setShowAllFloors(show); setSelection(null); if (show) setViewCommand({ command: 'fit-house', nonce: Date.now() }); }} onManageFloors={() => setLevelManagerOpen(true)} />}
      <main className="viewport-column lighting-viewport" onContextMenu={(event) => event.preventDefault()}>
        <HouseViewport project={project} activeFloorId={activeFloorId} selection={selection} tool="select" viewMode="xray" visibleServices={new Set(project.categories.map((category) => category.serviceCategory))} projection={projection} viewCommand={viewCommand} showAllFloors={showAllFloors} showAdjacentBlueprint={false} cancelToken={cancelToken} sceneTheme={resolvedTheme} lightingMode visibleDeviceIds={lightingDeviceIds} visibleRouteIds={lightingRouteIds} blinkingDeviceIds={blinkingLightingSwitchIds} suppressRouteMotion routeKind="cable" routeService="lighting" onSelect={(next) => { if (!next) { setSelection(null); return; } if (next.type === 'device' && lightingAnalysis.lightIds.includes(next.ids[0])) setSelection(next); }} onCreateWall={() => undefined} onCreateRoom={() => undefined} onCreateStaircase={() => undefined} onPlaceDevice={() => undefined} onCreateRoute={() => false} onCreateRouteJunction={() => undefined} onCreateMeasurement={() => undefined} onAddDevicePort={() => undefined} onReassignRoutePort={() => undefined} onStatus={setStatus} onNotice={setNotice} onNorth={() => setViewCommand({ command: 'front', nonce: Date.now() })} />
        <button className={`workspace-panel-toggle left-panel-toggle${lightingLeftCollapsed ? '' : ' panel-open'}`} title={t(lightingLeftCollapsed ? 'Show level sidebar' : 'Collapse level sidebar')} aria-label={t(lightingLeftCollapsed ? 'Show level sidebar' : 'Collapse level sidebar')} onClick={() => setLightingLeftCollapsed((current) => !current)}>{lightingLeftCollapsed ? <PanelLeftOpen size={15} /> : <PanelLeftClose size={15} />}</button>
        <button className={`workspace-panel-toggle properties-panel-toggle${lightingRightCollapsed ? '' : ' panel-open'}`} title={t(lightingRightCollapsed ? 'Show lighting panel' : 'Collapse lighting panel')} aria-label={t(lightingRightCollapsed ? 'Show lighting panel' : 'Collapse lighting panel')} onClick={() => setLightingRightCollapsed((current) => !current)}>{lightingRightCollapsed ? <PanelRightOpen size={15} /> : <PanelRightClose size={15} />}</button>
      </main>
      {!lightingRightCollapsed && <LightingPanel project={project} activeFloorId={activeFloorId} showAllFloors={showAllFloors} analysis={lightingAnalysis} selectedLightId={selectedLightId} onSelectLight={(id) => { setSelection({ type: 'device', ids: [id] }); setViewCommand({ command: 'fit-selection', nonce: Date.now() }); }} onLocateIssue={focusLightingItem} onReturnToEditor={() => changePage('editor')} />}
    </div> : <div className={`workspace-grid editor-workspace${editorLeftCollapsed ? ' left-panel-collapsed' : ''}${editorRightCollapsed ? ' right-panel-collapsed' : ''}`}>{!editorLeftCollapsed && <LeftSidebar project={project} activeFloorId={activeFloorId} tool={tool} selection={selection} placementType={placementType} routeKind={routeKind} routeService={routeService} visibleServices={visibleServices}
      onActiveFloor={(id) => { setActiveFloorId(id); setShowAllFloors(false); setSelection(null); setIsolatedRoomId(undefined); }} onTool={chooseTool} onPlacementType={choosePlacementType} onRouteKind={changeRouteKind} onRouteService={setRouteService}
      onUpdateFloor={(id, patch) => commit((current) => ({ ...current, floors: current.floors.map((floor) => floor.id === id ? { ...floor, ...patch } : floor) }))}
      onNewWallLayers={(layers) => commit((current) => { const preferences = { ...current.preferences, ...layers }; return { ...current, preferences: { ...preferences, newWallThicknessMm: preferences.newWallStructuralThicknessMm + preferences.newWallLiningLeftMm + preferences.newWallLiningRightMm } }; })}
      showAllFloors={showAllFloors} onShowAllFloors={setShowAllFloors}
      onToggleService={(service) => setVisibleServices((current) => { const next = new Set(current); next.has(service) ? next.delete(service) : next.add(service); return next; })} onSetAllServices={(visible) => setVisibleServices(visible ? new Set(project.categories.filter((category) => category.serviceCategory !== 'structural').map((category) => category.serviceCategory)) : new Set())}
      visiblePhotoCategories={visiblePhotoCategories} photoCounts={photoCounts} photoPlacementActive={photoPlacementActive}
      onTogglePhotoCategory={(category) => setVisiblePhotoCategories((current) => { const next = new Set(current); next.has(category) ? next.delete(category) : next.add(category); return next; })}
      onSetAllPhotoCategories={(visible) => { setVisiblePhotoCategories(visible ? new Set(PHOTO_CATEGORIES.map((item) => item.id)) : new Set()); if (!visible) setPhotoPlacementActive(false); }} onPhotoPlacementActive={(active) => { if (active && !visiblePhotoCategories.size) setVisiblePhotoCategories(new Set(PHOTO_CATEGORIES.map((item) => item.id))); setPhotoPlacementActive(active); if (active) { setTool('select'); setSelection(null); } }}
      onSelect={select} onManageFloors={() => setLevelManagerOpen(true)} onCreateCustomType={addCustomType} onCreateRoomFromWalls={createRoomFromWalls}
      onAddRoomCategory={addRoomCategory} onEditRoomCategory={editRoomCategory} onDeleteRoomCategory={deleteRoomCategory} />}
      <main ref={viewportRef} className="viewport-column" onContextMenu={(event) => event.preventDefault()}>
        <HouseViewport project={viewportProject ?? project} activeFloorId={activeFloorId} selection={workspaceMode === 'edit' ? selection : null} isolatedRoomId={isolatedRoomId} conflictFocus={activeLayoutIssue ? { floorId: activeLayoutIssue.floorId, point: activeLayoutIssue.focusPoint, solution: !!layoutReview?.solution, label: t('Coordinated route layout') } : activeConflict ? { floorId: project.routes.find((route) => route.id === activeConflict.routeAId)?.floorId ?? activeFloorId, point: activeConflict.point, solution: !!conflictReview?.solution, label: t('Route conflict') } : undefined} tool={workspaceMode === 'edit' ? tool : 'select'} viewMode={viewMode} visibleServices={visibleServices} projection={projection} viewCommand={viewCommand} showAllFloors={showAllFloors} showAdjacentBlueprint={showAdjacentBlueprint} cancelToken={cancelToken} sceneTheme={snapshotPreparing ? 'light' : resolvedTheme} suppressSceneLabels={elevation.open || snapshotPreparing || !!snapshotSource} suppressRouteMotion={snapshotPreparing} snapshotMode={snapshotPreparing} snapshotPixelRatio={snapshotPixelRatio}
          showPhotoMarkers={visiblePhotoCategories.size > 0} photoPlacementActive={workspaceMode === 'edit' && photoPlacementActive} visiblePhotoCategories={visiblePhotoCategories} onPlacePhotoMarker={preparePhotoMarker} onOpenPhotoMarker={setOpenPhotoMarkerId}
          onCreateColumn={(points)=>{const base=columnBase(points);if(base)placeDevice({...base.center,y:0},undefined,undefined,undefined,points);else setNotice('The column base must be a non-crossing polygon.');}} placementType={placementType} routeKind={routeKind} routeService={routeService} onSelect={workspaceMode === 'edit' ? select : () => undefined} onCreateWall={createWall} onCreateRoom={createRoom} onCreateStaircase={createStaircase} onPlaceDevice={placeDevice} onCreateRoute={createRoute} onCreateRouteJunction={createRouteJunction} onCreateMeasurement={createMeasurement} onAddDevicePort={addDevicePort} onReassignRoutePort={reassignRoutePort} onStatus={setStatus} onNotice={setNotice} onNorth={() => setViewCommand({ command: 'front', nonce: Date.now() })} />
        {workspaceMode === 'edit' && <><button className={`workspace-panel-toggle left-panel-toggle${editorLeftCollapsed ? '' : ' panel-open'}`} title={t(editorLeftCollapsed ? 'Show creation sidebar' : 'Collapse creation sidebar')} aria-label={t(editorLeftCollapsed ? 'Show creation sidebar' : 'Collapse creation sidebar')} onClick={() => setLeftSidebarCollapsed((current) => !current)}>{editorLeftCollapsed ? <PanelLeftOpen size={15} /> : <PanelLeftClose size={15} />}</button><button data-tutorial="properties-toggle" className={`workspace-panel-toggle properties-panel-toggle${editorRightCollapsed ? '' : ' panel-open'}`} disabled={!selection} title={t(!selection ? 'Select an object to open Properties' : editorRightCollapsed ? 'Show Properties' : 'Collapse Properties')} aria-label={t(!selection ? 'Select an object to open Properties' : editorRightCollapsed ? 'Show Properties' : 'Collapse Properties')} onClick={() => selection && setPropertiesPanelCollapsed((current) => !current)}>{editorRightCollapsed ? <PanelRightOpen size={15} /> : <PanelRightClose size={15} />}</button></>}
        {workspaceMode === 'view' && <div className="view-mode-tools"><div className="view-mode-badge"><ScanEye size={14} /><span>{t('View mode')}</span></div><button className="view-mode-capture" disabled={snapshotPreparing} title={t('Capture current view')} onClick={beginSnapshotCapture}><Camera size={15} /><span>{t(snapshotPreparing ? 'Preparing image…' : 'Capture current view')}</span></button></div>}
        {conflictReview && activeConflict && proposedConflictRoute && <IntersectionModelReview index={conflictReview.index} count={conflictReview.items.length} item={activeConflict} solution={conflictReview.solution} clearanceMm={project.preferences.routeSeparationMm[proposedConflictRoute.serviceCategory] ?? 30} onToggleSolution={() => { const solution = !conflictReview.solution; setConflictReview({ ...conflictReview, solution }); focusIntersection(activeConflict, solution); }} onNext={advanceIntersectionReview} onApply={() => { commit((current) => ({ ...current, routes: current.routes.map((route) => route.id === proposedConflictRoute.id ? proposedConflictRoute : route) })); advanceIntersectionReview(); }} onClose={closeIntersectionReview} />}
        {layoutReview && activeLayoutIssue && <RouteLayoutModelReview index={layoutReview.index} count={layoutReview.items.length} item={activeLayoutIssue} solution={layoutReview.solution} onToggleSolution={() => { const solution = !layoutReview.solution; setLayoutReview({ ...layoutReview, solution }); focusRouteLayout(activeLayoutIssue, solution); }} onNext={advanceRouteLayoutReview} onApply={() => { const replacements = new Map(activeLayoutIssue.proposedRoutes.map((route) => [route.id, route])); commit((current) => ({ ...current, routes: current.routes.map((route) => replacements.get(route.id) ?? route) })); setNotice(t('Coordinated route layout applied.')); closeRouteLayoutReview(); }} onClose={closeRouteLayoutReview} />}
      </main>
      {!editorRightCollapsed && <PropertiesPanel project={project} selection={selection} locked={selectedLocked} onSetLocked={setSelectionLocked} onUpdateWall={updateWall} onUpdateRoom={updateRoom} onUpdateDevice={updateDevice} onUpdateRoute={updateRoute} onUpdateMeasurement={updateMeasurement} onDelete={deleteSelection} onDuplicate={duplicateSelection} onCopyToFloors={()=>selection&&setFloorCopySelection(structuredClone(selection))} onOpenElevation={() => setElevation({ open: true, batch: false, sheetType: 'wall' })} onOpenRoomScheme={(sheetType) => selectedRoomId && setElevation({ open: true, batch: false, sheetType, roomId: selectedRoomId })} />}
    </div>}
    <footer className="status-bar"><span>XYZ <strong>{(status.x / 1000).toFixed(2)}, {(status.z / 1000).toFixed(2)}, {(status.y / 1000).toFixed(2)} m</strong></span><span>{t('Tool')} <strong>{tool}</strong></span><span>{t('Room')} <strong>{selectedRoomName}</strong></span><span>{t('Grid')} <strong>{(project.preferences.gridSizeMm / 1000).toFixed(2)} m</strong></span><span>{t('Snapping')} <strong>{project.preferences.snapToGrid || project.preferences.snapToEndpoints ? 'ON' : 'OFF'}</strong></span><span className="status-notice">{notice}</span><span className="status-last-edit">{t('Last edit')} <strong>{lastEditLabel}</strong></span>{page === 'editor' && workspaceMode === 'edit' && <span className="status-tool-instruction">{t(toolInstruction(tool, routeKind))}</span>}</footer>
    {pendingRoom&&<RoomCreateDialog suggestedName={`${t('Room')} ${project.rooms.length+1}`} areaMm2={polygonArea(pendingRoom.boundary)} categories={project.roomCategories} onCreate={confirmCreateRoom} onClose={()=>setPendingRoom(null)}/>}
    {floorCopySelection && <FloorCopyDialog project={project} selection={floorCopySelection} onClose={()=>setFloorCopySelection(null)} onCopy={(ids,createChimneyRisers)=>{try {const result=copySelectionToFloors(project,floorCopySelection,ids,{createChimneyRisers});commit(()=>result.project);setFloorCopySelection(null);setNotice(t('Copied {count} objects to selected levels.',{count:result.copiedCount}));}catch(error){setNotice(t(error instanceof Error?error.message:'The selection cannot be copied.'));}}}/>}
    {elevation.open && <ElevationDialog project={project} selectedWallId={selectedWallId} selectedRoomId={elevation.roomId} initialSheetType={elevation.sheetType} batch={elevation.batch} onClose={() => setElevation({ open: false, batch: false })} />}
    {snapshotSource && <ViewSnapshotDialog source={snapshotSource} projectName={project.title} floorName={showAllFloors ? t('Full house view') : project.floors.find((floor) => floor.id === activeFloorId)?.name ?? 'House'} northAngleRad={snapshotNorthAngleRad} onClose={() => setSnapshotSource(undefined)} />}
    {settingsOpen && <SettingsDialog project={project} appIconUrl={appIconUrl} appPalette={appPalette} onAppPalette={setAppPalette} onApplicationIconFile={async (file) => { const next = await readLocalAppIcon(file); saveLocalAppIcon(next); setAppIconUrl(next); }} onResetApplicationIcon={() => setAppIconUrl(resetLocalAppIcon())} onChange={(patch) => commit((current) => { const next = { ...current, ...patch }; if (!patch.preferences) return next; return { ...next, routes: next.floors.reduce((routes, floor) => stackFloorRoutes(routes, floor.id, next.preferences.floorRouteOffsetMm, next.preferences.routeVerticalOrder, next.preferences.routeSeparationMm), next.routes) }; })} onClose={() => setSettingsOpen(false)} />}
    {diagnosticsOpen && lightingAnalysis && <DiagnosticsDialog project={project} lightingAnalysis={lightingAnalysis} routeLayoutIssues={routeLayoutIssues} onReviewIntersections={startIntersectionReview} onReviewRouteLayout={startRouteLayoutReview} onFocusDevice={focusDiagnosticDevice} onFocusRoute={focusDiagnosticRoute} onOpenLighting={() => { setDiagnosticsOpen(false); changePage('light'); }} onClose={() => setDiagnosticsOpen(false)} />}
    {levelManagerOpen && <LevelManagerDialog floors={project.floors} activeFloorId={activeFloorId} showAdjacentBlueprint={showAdjacentBlueprint} onShowAdjacentBlueprint={setShowAdjacentBlueprint} onActiveFloor={(id) => { setActiveFloorId(id); setSelection(null); setIsolatedRoomId(undefined); }} onUpdate={(id, patch) => commit((current) => ({ ...current, floors: current.floors.map((floor) => floor.id === id ? { ...floor, ...patch } : floor) }))} onUpdateBlueprints={(updates)=>commit((current)=>({...current,floors:current.floors.map((floor)=>{const updated=updates.find((item)=>item.id===floor.id);return updated?{...floor,blueprint:updated.blueprint}:floor;})}))} onAdd={addFloor} onDelete={deleteFloor} onReorder={reorderFloor} onNotice={setNotice} onClose={() => setLevelManagerOpen(false)} />}
    {openingWidthId && project.devices.find((device)=>device.id===openingWidthId) && <OpeningWidthDialog widthMm={project.devices.find((device)=>device.id===openingWidthId)!.dimensions.width} onConfirm={(width)=>{const device=project.devices.find((item)=>item.id===openingWidthId);if(device)updateDevice(device.id,{dimensions:{...device.dimensions,width}});setOpeningWidthId(undefined);}} />}
    {pendingTransition && <FloorTransitionDialog activeFloor={project.floors.find((floor) => floor.id === activeFloorId)!} floors={project.floors} onClose={() => setPendingTransition(undefined)} onChoose={(floorId) => { const placement = pendingTransition; setPendingTransition(undefined); placeDevice(placement.position, placement.wallId, undefined, floorId); }} />}
    {customTypeOpen && <CustomDeviceTypeDialog project={project} onClose={() => setCustomTypeOpen(false)} onCreate={(type) => { commit((current) => ({ ...current, deviceTypes: [...current.deviceTypes, type] })); setPlacementType(type); setCustomTypeOpen(false); }} />}
    {openPhotoMarkerId && project.photoMarkers.find((marker) => marker.id === openPhotoMarkerId) && <PhotoMarkerDialog projectId={project.id} marker={project.photoMarkers.find((marker) => marker.id === openPhotoMarkerId)!} onUpdate={(patch) => updatePhotoMarker(openPhotoMarkerId, patch)} onAddPhotos={(photos) => addMarkerPhotos(openPhotoMarkerId, photos)} onRemovePhoto={(photo) => void removeMarkerPhoto(openPhotoMarkerId, photo)} onDeleteMarker={() => void deletePhotoMarker(openPhotoMarkerId)} onClose={() => setOpenPhotoMarkerId(undefined)} onNotice={setNotice} />}
    {pendingPhotoPosition && <PhotoPointCreateDialog position={pendingPhotoPosition} initialCategory={photoCategory} suggestedName={`${t('Photo point')} ${project.photoMarkers.length + 1}`} onCreate={(values) => createPhotoMarker(pendingPhotoPosition, values)} onClose={() => setPendingPhotoPosition(undefined)} />}
    {projectManager && <ProjectManager appIconUrl={appIconUrl} projects={projectList} activeId={project.id} onClose={() => setProjectManager(false)} onOpen={openManagedProject} onNew={createManagedProject} onUpdate={updateManagedProject} onDuplicate={duplicateManagedProject} onExport={exportBackup} onImport={() => importInput.current?.click()} onDelete={deleteManagedProject} />}
    <ProjectTutorial projectId={project.id} />
    <input ref={importInput} type="file" accept="application/zip,.zip,application/json,.json" hidden onChange={(event) => { const file = event.target.files?.[0]; if (file) void importBackup(file); event.target.value = ''; }} />
  </div>;
}

function IntersectionModelReview({ index, count, item, solution, clearanceMm, onToggleSolution, onNext, onApply, onClose }: { index: number; count: number; item: { label: string; severity: number; point: Vec3 }; solution: boolean; clearanceMm: number; onToggleSolution: () => void; onNext: () => void; onApply: () => void; onClose: () => void }) {
  return <aside className="model-conflict-review" aria-label="Route conflict review"><header><span><strong>Conflict {index + 1} of {count}</strong><small>{item.label}</small></span><button aria-label="Close conflict review" onClick={onClose}>×</button></header><div className="model-conflict-status" data-solution={solution}><i /><span><strong>{solution ? 'Proposed route in model' : 'Current conflict in model'}</strong><small>{solution ? `${clearanceMm / 10} cm clearance · shortest clean candidate` : `Severity ${item.severity} · camera centered on the clash`}</small></span></div><p>X {(item.point.x / 1000).toFixed(2)} m · Y {(item.point.z / 1000).toFixed(2)} m · Z {(item.point.y / 1000).toFixed(2)} m</p><footer><button className={solution ? 'active' : ''} onClick={onToggleSolution}>{solution ? 'Show original' : 'Show solution'}</button><button onClick={onNext}>Skip / next</button><button className="primary" disabled={!solution} onClick={onApply}>Apply</button></footer></aside>;
}

function RouteLayoutModelReview({ index, count, item, solution, onToggleSolution, onNext, onApply, onClose }: { index: number; count: number; item: RouteLayoutIssue; solution: boolean; onToggleSolution: () => void; onNext: () => void; onApply: () => void; onClose: () => void }) {
  const { t } = useI18n(); const turnsSaved = item.current.turns - item.proposed.turns; const conflictsSaved = item.current.conflicts - item.proposed.conflicts; const lengthDelta = item.proposed.lengthMm - item.current.lengthMm;
  return <aside className="model-conflict-review route-layout-review" aria-label={t('Coordinated route layout review')}><header><span><strong>{t('Layout proposal')} {index + 1} / {count}</strong><small>{item.affectedRouteNames.join(' · ')}</small></span><button aria-label={t('Close route layout review')} onClick={onClose}>×</button></header><div className="model-conflict-status" data-solution={solution}><i /><span><strong>{solution ? t('Coordinated proposal in model') : t('Current route layout in model')}</strong><small>{t('The complete affected route set is previewed and applied together.')}</small></span></div><div className="route-layout-metrics"><span><strong>{item.current.turns}</strong><small>{t('Current turns')}</small></span><b>→</b><span><strong>{item.proposed.turns}</strong><small>{t('Proposed turns')}</small></span><span><strong>{turnsSaved}</strong><small>{t('Fewer turns')}</small></span><span><strong>{conflictsSaved}</strong><small>{t('Conflicts removed')}</small></span><span><strong>{lengthDelta >= 0 ? '+' : '−'}{Math.abs(lengthDelta / 1000).toFixed(2)} m</strong><small>{t('Length change')}</small></span></div><p>{item.affectedRouteIds.length} {t('routes coordinated on this floor')}</p><footer><button className={solution ? 'active' : ''} onClick={onToggleSolution}>{solution ? t('Show original') : t('Show coordinated solution')}</button><button onClick={onNext}>{t('Skip / next')}</button><button className="primary" disabled={!solution} onClick={onApply}>{t('Apply all routes')}</button></footer></aside>;
}

function ProjectManager({ appIconUrl, projects, activeId, onClose, onOpen, onNew, onUpdate, onDuplicate, onExport, onImport, onDelete }: {
  appIconUrl: string;
  projects: ProjectSummary[];
  activeId: string;
  onClose: () => void;
  onOpen: (id: string) => Promise<void>;
  onNew: (title: string, description: string) => Promise<void>;
  onUpdate: (id: string, title: string, description: string) => Promise<void>;
  onDuplicate: (id: string) => Promise<void>;
  onExport: (id: string) => Promise<void>;
  onImport: () => void;
  onDelete: (id: string) => Promise<void>;
}) {
  const { language, t } = useI18n();
  const [creating, setCreating] = useState(false); const [editingId, setEditingId] = useState<string>();
  const [title, setTitle] = useState(''); const [description, setDescription] = useState(''); const [busy, setBusy] = useState<string>(); const [error, setError] = useState('');
  const dateFormatter = useMemo(() => new Intl.DateTimeFormat(language === 'it' ? 'it-IT' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short' }), [language]);
  const beginCreate = () => { setCreating(true); setEditingId(undefined); setTitle(''); setDescription(''); setError(''); };
  const beginEdit = (project: ProjectSummary) => { setEditingId(project.id); setCreating(false); setTitle(project.title); setDescription(project.description); setError(''); };
  const stopEditing = () => { setCreating(false); setEditingId(undefined); setTitle(''); setDescription(''); setError(''); };
  const run = async (key: string, action: () => Promise<void>) => { setBusy(key); setError(''); try { await action(); } catch (caught) { setError(caught instanceof Error ? caught.message : t('The project action could not be completed.')); } finally { setBusy(undefined); } };
  const submit = (event: FormEvent) => { event.preventDefault(); const cleanTitle = title.trim(); if (!cleanTitle) { setError(t('Enter a project name.')); return; } void run(creating ? 'create' : `edit-${editingId}`, async () => { if (creating) await onNew(cleanTitle, description); else if (editingId) { await onUpdate(editingId, cleanTitle, description); stopEditing(); } }); };
  return <div className="modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && onClose()}><div className="project-dialog project-manager-dialog" role="dialog" aria-modal="true" aria-label={t('Project management')}>
    <header><div><strong>{t('Project management')}</strong><span>{projects.length} {t(projects.length === 1 ? 'local project' : 'local projects')}</span></div><button className="dialog-close" aria-label={t('Close dialog')} onClick={onClose}>×</button></header>
    <div className="project-manager-toolbar"><div><strong>{t('Projects')}</strong><span>{t('Create, describe, duplicate, back up, or restore local projects.')}</span></div><div><button onClick={onImport}><Upload size={15} />{t('Import backup')}</button><button className="primary" onClick={beginCreate}><FilePlus2 size={15} />{t('New project')}</button></div></div>
    {(creating || editingId) && <form className="project-details-form" onSubmit={submit}><div><strong>{t(creating ? 'Create project' : 'Edit project details')}</strong><span>{t(creating ? 'Start a separate local infrastructure project.' : 'Update the name and description shown in this list.')}</span></div><label><span>{t('Project name')}</span><input autoFocus value={title} maxLength={120} onChange={(event) => setTitle(event.target.value)} /></label><label><span>{t('Project description')}</span><textarea value={description} maxLength={2000} onChange={(event) => setDescription(event.target.value)} /></label>{error && <p className="project-manager-error">{error}</p>}<footer><button type="button" onClick={stopEditing}>{t('Cancel')}</button><button className="primary" disabled={!!busy} type="submit">{t(creating ? 'Create project' : 'Save details')}</button></footer></form>}
    {!creating && !editingId && error && <p className="project-manager-error standalone">{error}</p>}
    <div className="project-list project-card-list">{projects.map((project) => { const active = project.id === activeId; return <article key={project.id} className={active ? 'active' : ''}>
      <div className="project-card-icon"><img src={appIconUrl} alt="" /></div><div className="project-card-copy"><div><strong>{project.title}</strong>{active && <em>{t('Active')}</em>}</div><p>{project.description || t('No description')}</p><span>{t('Updated')} {dateFormatter.format(new Date(project.updatedAt))}</span></div>
      <div className="project-card-actions"><button className={active ? 'current' : 'primary'} disabled={active || !!busy} onClick={() => void run(`open-${project.id}`, () => onOpen(project.id))}>{active ? t('Current project') : t('Open')}</button><button title={t('Edit project details')} disabled={!!busy} onClick={() => beginEdit(project)}><Pencil size={14} /></button><button title={t('Duplicate')} disabled={!!busy} onClick={() => void run(`duplicate-${project.id}`, () => onDuplicate(project.id))}><Copy size={14} /></button><button title={t('Export backup')} disabled={!!busy} onClick={() => void run(`export-${project.id}`, () => onExport(project.id))}><Download size={14} /></button><button className="danger" title={t('Delete')} disabled={active || !!busy} onClick={() => void run(`delete-${project.id}`, () => onDelete(project.id))}><Trash2 size={14} /></button></div>
    </article>; })}{!projects.length && <div className="empty-panel"><strong>{t('No projects yet')}</strong><p>{t('Create a project or import a validated backup.')}</p></div>}</div>
  </div></div>;
}

function FirstRunScreen({ appIconUrl, notice, onCreate }: { appIconUrl: string; notice: string; onCreate: (title: string) => Promise<void> }) {
  const [title, setTitle] = useState('Untitled house project');
  const [creating, setCreating] = useState(false);
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setCreating(true);
    try { await onCreate(title); } catch { /* the app notice contains the actionable error */ } finally { setCreating(false); }
  };
  return <main className="first-run-screen"><div className="first-run-card"><img src={appIconUrl} alt="" /><span className="eyebrow">LOCAL PROJECT SETUP</span><h1>Start a new infrastructure project</h1><p>Your project database and a dedicated workspace folder will be created locally on this computer. Nothing is uploaded.</p><form onSubmit={submit}><label htmlFor="first-project-title">Project name</label><input id="first-project-title" value={title} onChange={(event) => setTitle(event.target.value)} autoFocus maxLength={120} /><button className="primary" type="submit" disabled={creating}>{creating ? 'Creating…' : 'Create local project'}</button></form>{notice !== 'Create your first local project.' && <span className="first-run-notice">{notice}</span>}</div></main>;
}
