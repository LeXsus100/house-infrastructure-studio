/// <reference lib="dom" />

import type { ExportPreset, ProjectSnapshot, Room, Vec2, Vec3 } from '../../shared/types';
import { pointInPolygon, roundedRoutePoints, routeDisplayDiameterMm, routeSurfaceBounds, sanitizeFilename, wallLength, wallLocalToWorld } from './geometry';
import type { WallElevationContent } from './elevation';

export type SurfaceSchemeKind = 'floor' | 'ceiling';
export type SurfaceSchemeView = 'above' | 'below';

export interface SurfaceSchemeLabels {
  floorPlan: string;
  ceilingPlan: string;
  room: string;
  level: string;
  door: string;
  window: string;
  viewedFromAbove: string;
  viewedFromBelow: string;
}

const defaultLabels: SurfaceSchemeLabels = {
  floorPlan: 'Floor plan', ceilingPlan: 'Ceiling plan', room: 'Room', level: 'Level', door: 'Door', window: 'Window', viewedFromAbove: 'viewed from above', viewedFromBelow: 'viewed from below'
};

export function defaultSurfaceSchemeView(kind: SurfaceSchemeKind): SurfaceSchemeView {
  return kind === 'ceiling' ? 'below' : 'above';
}

export function surfaceViewDirectionLabel(kind: SurfaceSchemeKind, labels: Pick<SurfaceSchemeLabels, 'viewedFromAbove' | 'viewedFromBelow'>, view = defaultSurfaceSchemeView(kind)) {
  return view === 'below' ? labels.viewedFromBelow : labels.viewedFromAbove;
}

export function surfacePlanOffset(point: Pick<Vec2, 'x' | 'z'>, bounds: { minX: number; maxX: number; minZ: number }, view: SurfaceSchemeView): Vec2 {
  return { x: view === 'below' ? bounds.maxX - point.x : point.x - bounds.minX, z: point.z - bounds.minZ };
}

function fallbackBoundary(project: ProjectSnapshot, room: Room): Vec2[] {
  const points = project.walls.filter((wall) => room.wallIds.includes(wall.id)).flatMap((wall) => [wall.start, wall.end]);
  const unique = points.reduce<Vec2[]>((items, point) => items.some((item) => Math.hypot(item.x - point.x, item.z - point.z) <= 1) ? items : [...items, point], []);
  if (unique.length < 3) return unique;
  const center = unique.reduce((sum, point) => ({ x: sum.x + point.x / unique.length, z: sum.z + point.z / unique.length }), { x: 0, z: 0 });
  return unique.sort((a, b) => Math.atan2(a.z - center.z, a.x - center.x) - Math.atan2(b.z - center.z, b.x - center.x));
}

export function roomSurfaceBoundary(project: ProjectSnapshot, room: Room): Vec2[] {
  return room.boundary.length >= 3 ? room.boundary : fallbackBoundary(project, room);
}

export function surfaceSchemeExportName(project: ProjectSnapshot, room: Room, kind: SurfaceSchemeKind, extension: 'png' | 'pdf' = 'png') {
  const suffix = kind === 'floor' ? 'Floor-Scheme' : 'Ceiling-Scheme';
  return `${sanitizeFilename(project.title)}_${sanitizeFilename(room.name)}_${suffix}.${extension}`;
}

export function routeSegmentBelongsToSurface(project: ProjectSnapshot, floorId: string, kind: SurfaceSchemeKind, start: Vec3, end: Vec3): boolean {
  const bounds = routeSurfaceBounds(project.floors, floorId);
  const tolerance = 100;
  const inBand = (point: Vec3) => kind === 'floor'
    ? point.y >= bounds.floorMinimumY - tolerance && point.y <= bounds.floorMaximumY + tolerance
    : point.y >= bounds.ceilingMinimumY - tolerance && point.y <= bounds.ceilingMaximumY + tolerance;
  return inBand(start) || inBand(end);
}

function roomContainsPoint(boundary: Vec2[], point: Vec3) {
  return pointInPolygon({ x: point.x, z: point.z }, boundary);
}

function drawNorthArrow(ctx: CanvasRenderingContext2D, x: number, y: number, scale: number, ink: string) {
  ctx.save(); ctx.translate(x, y);
  ctx.strokeStyle = ink; ctx.fillStyle = '#cf2f35'; ctx.lineWidth = 1.1 * scale;
  ctx.beginPath(); ctx.arc(0, 0, 15 * scale, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(0, -11 * scale); ctx.lineTo(5 * scale, 8 * scale); ctx.lineTo(0, 5 * scale); ctx.lineTo(-5 * scale, 8 * scale); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#cf2f35'; ctx.font = `bold ${8 * scale}px Manrope, sans-serif`; ctx.textAlign = 'center'; ctx.fillText('N', 0, -18 * scale); ctx.restore();
}

export function renderRoomSurfaceScheme(canvas: HTMLCanvasElement, project: ProjectSnapshot, room: Room, kind: SurfaceSchemeKind, preset: ExportPreset, content: WallElevationContent, caption = '', suppliedLabels: Partial<SurfaceSchemeLabels> = {}, view: SurfaceSchemeView = defaultSurfaceSchemeView(kind)) {
  const labels = { ...defaultLabels, ...suppliedLabels };
  const width = Math.max(400, Math.round(preset.width * preset.scale)); const height = Math.max(300, Math.round(preset.height * preset.scale));
  canvas.width = width; canvas.height = height;
  const ctx = canvas.getContext('2d'); if (!ctx) throw new Error('Canvas rendering is not supported.');
  const dark = preset.style === 'dark'; const background = dark ? '#11171b' : '#ffffff'; const ink = dark ? '#eaf0f2' : '#172126'; const muted = dark ? '#93a2aa' : '#5f6c72'; const paperFill = dark ? '#172126' : '#f6f8f7'; const scaleFactor = preset.scale;
  if (!preset.transparent) { ctx.fillStyle = background; ctx.fillRect(0, 0, width, height); }
  const boundary = roomSurfaceBoundary(project, room); const floor = project.floors.find((item) => item.id === room.floorId);
  const roomWalls = project.walls.filter((wall) => room.wallIds.includes(wall.id));
  const openings = project.devices.filter((device) => device.wallId && room.wallIds.includes(device.wallId) && ['door-opening','window-opening'].includes(device.typeId) && !device.hidden);
  const roomDevices = project.devices.filter((device) => !device.hidden && !['door-opening','window-opening'].includes(device.typeId) && device.floorId === room.floorId && device.associationType === kind && (device.roomId === room.id || roomContainsPoint(boundary, device.position)) && !content.hiddenDeviceIds.includes(device.id));
  const routeEntries = project.routes.filter((route) => route.floorId === room.floorId && !route.hidden && !content.hiddenRouteIds.includes(route.id)).map((route) => {
    const points = roundedRoutePoints(route.points, project.preferences.routeBendRadiusMm[route.serviceCategory] ?? 0, project.walls.filter((wall) => route.wallIds.includes(wall.id)));
    const segments = points.slice(1).map((end, index) => [points[index], end] as [Vec3, Vec3]).filter(([start, end]) => routeSegmentBelongsToSurface(project, route.floorId, kind, start, end) && (roomContainsPoint(boundary, start) || roomContainsPoint(boundary, end) || roomContainsPoint(boundary, { x: (start.x + end.x) / 2, y: (start.y + end.y) / 2, z: (start.z + end.z) / 2 })));
    return { route, segments };
  }).filter((entry) => entry.segments.length);
  const allPoints = boundary.length ? boundary : roomWalls.flatMap((wall) => [wall.start, wall.end]); const xValues = allPoints.map((point) => point.x); const zValues = allPoints.map((point) => point.z);
  const minX = xValues.length ? Math.min(...xValues) : 0; const maxX = xValues.length ? Math.max(...xValues) : 1000; const minZ = zValues.length ? Math.min(...zValues) : 0; const maxZ = zValues.length ? Math.max(...zValues) : 1000;
  const titleHeight = preset.showTitleBlock ? (caption.trim() ? 48 : 35) * scaleFactor : 0; const margin = 47 * scaleFactor; const drawingWidth = Math.max(1, maxX - minX); const drawingDepth = Math.max(1, maxZ - minZ);
  const pxPerMm = Math.min((width - margin * 2) / drawingWidth, (height - margin * 2 - titleHeight) / drawingDepth); const originX = (width - drawingWidth * pxPerMm) / 2; const originY = (height - titleHeight - drawingDepth * pxPerMm) / 2;
  const planBounds = { minX, maxX, minZ };
  const map = (point: { x: number; z: number }) => { const offset = surfacePlanOffset(point, planBounds, view); return { x: originX + offset.x * pxPerMm, y: originY + offset.z * pxPerMm }; };
  const centroid = boundary.reduce((sum, point) => ({ x: sum.x + point.x / Math.max(1, boundary.length), z: sum.z + point.z / Math.max(1, boundary.length) }), { x: 0, z: 0 });
  const categoryMap = new Map(project.categories.map((category) => [category.serviceCategory, category]));
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  if (boundary.length >= 3) {
    ctx.beginPath(); boundary.forEach((point, index) => { const mapped = map(point); index ? ctx.lineTo(mapped.x, mapped.y) : ctx.moveTo(mapped.x, mapped.y); }); ctx.closePath(); ctx.fillStyle = paperFill; ctx.fill();
    ctx.strokeStyle = ink; ctx.lineWidth = Math.max(1, 1.2 * scaleFactor); ctx.stroke();
  }
  if (preset.showWallOutline) for (const wall of roomWalls) {
    const start = map(wall.start); const end = map(wall.end); ctx.strokeStyle = dark ? '#5e6b71' : '#9ca8a4'; ctx.lineWidth = Math.max(2 * scaleFactor, wall.thicknessMm * pxPerMm); ctx.beginPath(); ctx.moveTo(start.x, start.y); ctx.lineTo(end.x, end.y); ctx.stroke();
    ctx.strokeStyle = ink; ctx.lineWidth = Math.max(1, .8 * scaleFactor); ctx.beginPath(); ctx.moveTo(start.x, start.y); ctx.lineTo(end.x, end.y); ctx.stroke();
  }
  const labelOpening = (opening: typeof openings[number]) => {
    const wall = roomWalls.find((item) => item.id === opening.wallId); if (!wall) return;
    const length = wallLength(wall); const distance = Math.min(length, Math.max(0, opening.distanceAlongWallMm ?? length / 2)); const center = wallLocalToWorld(wall, distance, 0, 0); const half = Math.min(length / 2, opening.dimensions.width / 2); const a = map(wallLocalToWorld(wall, Math.max(0, distance - half), 0, 0)); const b = map(wallLocalToWorld(wall, Math.min(length, distance + half), 0, 0));
    ctx.strokeStyle = background; ctx.lineWidth = Math.max(3 * scaleFactor, wall.thicknessMm * pxPerMm + 2 * scaleFactor); ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    const color = opening.typeId === 'door-opening' ? '#c97724' : '#2686b5'; ctx.strokeStyle = color; ctx.lineWidth = Math.max(2, 2.2 * scaleFactor); ctx.setLineDash(opening.typeId === 'window-opening' ? [6 * scaleFactor, 3 * scaleFactor] : []); ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); ctx.setLineDash([]);
    const mappedCenter = map(center); const mappedCentroid = map(centroid); const dx = mappedCenter.x - mappedCentroid.x; const dz = mappedCenter.y - mappedCentroid.y; const magnitude = Math.max(1, Math.hypot(dx, dz)); const labelX = mappedCenter.x + dx / magnitude * 22 * scaleFactor; const labelY = mappedCenter.y + dz / magnitude * 22 * scaleFactor;
    ctx.fillStyle = color; ctx.font = `bold ${6.5 * scaleFactor}px Manrope, sans-serif`; ctx.textAlign = Math.abs(dx) < magnitude * .25 ? 'center' : dx > 0 ? 'left' : 'right'; ctx.fillText(opening.typeId === 'door-opening' ? labels.door : labels.window, labelX, labelY);
  };
  openings.forEach(labelOpening);
  if (content.showRoutes) for (const { route, segments } of routeEntries) {
    const category = categoryMap.get(route.serviceCategory); ctx.strokeStyle = category?.color ?? '#22c982'; ctx.lineWidth = Math.max(1.8 * scaleFactor, routeDisplayDiameterMm(route, project.preferences.routeDiameterMm) * pxPerMm); ctx.setLineDash(category?.pattern === 'solid' ? [] : [8 * scaleFactor, 5 * scaleFactor]);
    for (const [start, end] of segments) { const a = map(start); const b = map(end); ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); }
    ctx.setLineDash([]);
    if (content.showRouteNames) { const segment = segments.reduce((best, current) => Math.hypot(current[1].x - current[0].x, current[1].z - current[0].z) > Math.hypot(best[1].x - best[0].x, best[1].z - best[0].z) ? current : best, segments[0]); const middle = map({ x: (segment[0].x + segment[1].x) / 2, z: (segment[0].z + segment[1].z) / 2 }); ctx.font = `bold ${6.5 * scaleFactor}px Manrope, sans-serif`; ctx.textAlign = 'center'; ctx.fillStyle = ink; ctx.fillText(route.name, middle.x, middle.y - 4 * scaleFactor); }
  }
  if (content.showDevices) for (const device of roomDevices) {
    const position = map(device.position); const deviceWidth = Math.max(8 * scaleFactor, device.dimensions.width * pxPerMm); const deviceDepth = Math.max(8 * scaleFactor, device.dimensions.depth * pxPerMm); const rotation = device.rotationDeg.y * Math.PI / 180; ctx.save(); ctx.translate(position.x, position.y); ctx.rotate(view === 'below' ? Math.PI - rotation : rotation); ctx.fillStyle = device.displayColor ?? categoryMap.get(device.serviceCategory)?.color ?? '#6b747b'; ctx.globalAlpha = .9; ctx.fillRect(-deviceWidth / 2, -deviceDepth / 2, deviceWidth, deviceDepth); ctx.globalAlpha = 1; ctx.strokeStyle = ink; ctx.lineWidth = scaleFactor; ctx.strokeRect(-deviceWidth / 2, -deviceDepth / 2, deviceWidth, deviceDepth); ctx.restore();
    if (content.showDeviceNames) { ctx.fillStyle = ink; ctx.font = `bold ${6.5 * scaleFactor}px Manrope, sans-serif`; ctx.textAlign = 'center'; ctx.fillText(device.name, position.x, position.y - deviceDepth / 2 - 4 * scaleFactor); }
  }
  drawNorthArrow(ctx, width - margin * .62, originY + 25 * scaleFactor, scaleFactor, ink);
  if (preset.showLegend) {
    const services = [...new Set(routeEntries.map((entry) => entry.route.serviceCategory))];
    if (services.length) {
      const legendX = margin * .55; const legendY = originY + 5 * scaleFactor; const legendWidth = 96 * scaleFactor; const legendHeight = (10 + services.length * 10) * scaleFactor;
      ctx.fillStyle = dark ? 'rgba(17,23,27,.88)' : 'rgba(255,255,255,.90)'; ctx.fillRect(legendX, legendY, legendWidth, legendHeight); ctx.strokeStyle = muted; ctx.lineWidth = .7 * scaleFactor; ctx.strokeRect(legendX, legendY, legendWidth, legendHeight);
      ctx.font = `${6.5 * scaleFactor}px Manrope, sans-serif`; ctx.textAlign = 'left'; services.forEach((service, index) => { const category = categoryMap.get(service); const y = legendY + (10 + index * 10) * scaleFactor; ctx.strokeStyle = category?.color ?? '#22c982'; ctx.lineWidth = 2.2 * scaleFactor; ctx.setLineDash(category?.pattern === 'solid' ? [] : [4 * scaleFactor, 2 * scaleFactor]); ctx.beginPath(); ctx.moveTo(legendX + 6 * scaleFactor, y); ctx.lineTo(legendX + 20 * scaleFactor, y); ctx.stroke(); ctx.setLineDash([]); ctx.fillStyle = ink; ctx.fillText(category?.name ?? service, legendX + 25 * scaleFactor, y + 2 * scaleFactor, 64 * scaleFactor); });
    }
  }
  if (preset.showTitleBlock) {
    const footerTop = height - titleHeight; ctx.strokeStyle = muted; ctx.lineWidth = scaleFactor; ctx.beginPath(); ctx.moveTo(margin, footerTop + scaleFactor); ctx.lineTo(width - margin, footerTop + scaleFactor); ctx.stroke();
    const heading = kind === 'floor' ? labels.floorPlan : labels.ceilingPlan; ctx.fillStyle = ink; ctx.textAlign = 'left'; ctx.font = `bold ${11 * scaleFactor}px Manrope, sans-serif`; ctx.fillText(project.title, margin, footerTop + 14 * scaleFactor, width * .4);
    ctx.font = `bold ${8 * scaleFactor}px Manrope, sans-serif`; ctx.fillText(`${heading}${preset.includeRoomName ? ` - ${room.name}` : ''}`, margin, footerTop + 26 * scaleFactor, width * .52);
    if (caption.trim()) { ctx.font = `${7 * scaleFactor}px Manrope, sans-serif`; ctx.fillText(caption.trim(), margin, footerTop + 38 * scaleFactor, width * .5); }
    const metadata = [preset.includeRoomName ? `${labels.room}: ${room.name}` : '', floor ? `${labels.level}: ${floor.name}` : '', surfaceViewDirectionLabel(kind, labels, view), preset.includeExportDate ? new Date().toLocaleDateString('en-GB') : ''].filter(Boolean).join('  ·  '); ctx.font = `${7 * scaleFactor}px Manrope, sans-serif`; ctx.textAlign = 'right'; ctx.fillText(metadata, width - margin, footerTop + (caption.trim() ? 38 : 26) * scaleFactor, width * .44);
  }
}
