import { useEffect, useMemo, useRef, useState } from 'react';
import JSZip from 'jszip';
import { Download, Eye, EyeOff, FileText, Layers3, PanelTop, SquareDashed } from 'lucide-react';
import type { ExportPreset, ProjectSnapshot } from '../../shared/types';
import { canvasToBlob, createDefaultWallElevationContent, renderWallElevation, wallExportFiles, wallExportName, wallSchemeSides, wallSideExportName, type WallElevationContent, type WallSchemeSide } from '../lib/elevation';
import { distance3, pointInPolygon, sanitizeFilename } from '../lib/geometry';
import { useI18n } from '../lib/i18n';
import { formatMeasurementLabel } from '../lib/measurement';
import { imagePagesPdf, type ImagePdfPage } from '../lib/pdf';
import { renderRoomSurfaceScheme, roomSurfaceBoundary, routeSegmentBelongsToSurface, surfaceSchemeExportName, type SurfaceSchemeKind, type SurfaceSchemeView } from '../lib/surfaceScheme';
import { VIEW_PRINT_LAYOUTS, type ViewPrintLayoutId } from '../lib/viewExport';

interface Props { project: ProjectSnapshot; selectedWallId?: string; selectedRoomId?: string; initialSheetType?: SchemeSheetType; batch: boolean; onClose: () => void }
export type SchemeSheetType = 'wall' | SurfaceSchemeKind;

interface ContentToggleProps { label: string; checked: boolean; disabled?: boolean; onChange: (checked: boolean) => void }

function ContentToggle({ label, checked, disabled, onChange }: ContentToggleProps) {
  return <button type="button" className={`wall-content-toggle${checked ? ' active' : ''}`} role="switch" aria-checked={checked} disabled={disabled} onClick={() => onChange(!checked)}>{checked ? <Eye size={15} /> : <EyeOff size={15} />}<span>{label}</span></button>;
}

function downloadBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob); const anchor = document.createElement('a'); anchor.href = url; anchor.download = name; anchor.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function ElevationDialog({ project, selectedWallId, selectedRoomId, initialSheetType = 'wall', batch, onClose }: Props) {
  const { t } = useI18n(); const canvasRef = useRef<HTMLCanvasElement>(null); const base = project.exportPresets[0];
  const selectedWall = project.walls.find((wall) => wall.id === selectedWallId);
  const initialRoom = project.rooms.find((room) => room.id === selectedRoomId) ?? project.rooms.find((room) => room.wallIds.includes(selectedWallId ?? '')) ?? project.rooms.find((room) => room.floorId === selectedWall?.floorId) ?? project.rooms[0];
  const [sheetType, setSheetType] = useState<SchemeSheetType>(initialSheetType); const [options, setOptions] = useState<ExportPreset>(base); const [content, setContent] = useState<WallElevationContent>(() => createDefaultWallElevationContent(base));
  const [layoutId, setLayoutId] = useState<ViewPrintLayoutId>('A4'); const [caption, setCaption] = useState(''); const [roomIds, setRoomIds] = useState<string[]>([]); const [surfaceRoomId, setSurfaceRoomId] = useState(initialRoom?.id ?? '');
  const [surfaceViews, setSurfaceViews] = useState<Record<SurfaceSchemeKind, SurfaceSchemeView>>({ floor: 'above', ceiling: 'below' });
  const [manualWallIds, setManualWallIds] = useState<string[]>(selectedWallId ? [selectedWallId] : []); const [scope, setScope] = useState<'rooms' | 'manual' | 'all'>(selectedWallId ? 'manual' : 'rooms'); const [previewWallId, setPreviewWallId] = useState(selectedWallId ?? project.walls[0]?.id ?? ''); const [previewSide, setPreviewSide] = useState<WallSchemeSide>('left'); const [exporting, setExporting] = useState<'png' | 'pdf'>();
  const walls = useMemo(() => scope === 'all' ? project.walls : scope === 'manual' ? project.walls.filter((wall) => manualWallIds.includes(wall.id)) : project.walls.filter((wall) => project.rooms.some((room) => roomIds.includes(room.id) && room.wallIds.includes(wall.id))), [project, scope, roomIds, manualWallIds]);
  const previewWall = project.walls.find((wall) => wall.id === previewWallId) ?? selectedWall ?? walls[0] ?? project.walls[0]; const previewRoom = project.rooms.find((room) => room.id === surfaceRoomId) ?? initialRoom ?? project.rooms[0];
  const previewSides = useMemo(() => previewWall ? wallSchemeSides(project, previewWall, content) : ['left'] as WallSchemeSide[], [content, previewWall, project]);
  const surfaceView = sheetType === 'ceiling' ? surfaceViews.ceiling : surfaceViews.floor;
  const layout = VIEW_PRINT_LAYOUTS[layoutId]; const previewPreset = useMemo(() => ({ ...options, width: layout.pageWidthPt, height: layout.pageHeightPt, scale: 1 }), [layout, options]); const exportPreset = useMemo(() => ({ ...options, width: layout.pageWidthPt, height: layout.pageHeightPt, scale: 5 }), [layout, options]);
  const boundary = useMemo(() => previewRoom ? roomSurfaceBoundary(project, previewRoom) : [], [previewRoom, project]);
  const previewDevices = useMemo(() => sheetType === 'wall'
    ? previewWall ? project.devices.filter((device) => device.wallId === previewWall.id && !device.hidden && !['door-opening','window-opening'].includes(device.typeId)) : []
    : previewRoom ? project.devices.filter((device) => !device.hidden && device.floorId === previewRoom.floorId && device.associationType === sheetType && !['door-opening','window-opening'].includes(device.typeId) && (device.roomId === previewRoom.id || pointInPolygon({ x: device.position.x, z: device.position.z }, boundary))) : [], [boundary, previewRoom, previewWall, project.devices, sheetType]);
  const previewRoutes = useMemo(() => sheetType === 'wall'
    ? previewWall ? project.routes.filter((route) => route.wallIds.includes(previewWall.id) && !route.hidden) : []
    : previewRoom ? project.routes.filter((route) => route.floorId === previewRoom.floorId && !route.hidden && route.points.slice(1).some((end, index) => { const start = route.points[index]; const middle = { x: (start.x + end.x) / 2, z: (start.z + end.z) / 2 }; return routeSegmentBelongsToSurface(project, route.floorId, sheetType, start, end) && (pointInPolygon({ x: start.x, z: start.z }, boundary) || pointInPolygon({ x: end.x, z: end.z }, boundary) || pointInPolygon(middle, boundary)); })) : [], [boundary, previewRoom, previewWall, project, sheetType]);
  const previewMeasurements = useMemo(() => sheetType === 'wall' && previewWall ? project.measurements.filter((measurement) => measurement.wallId === previewWall.id && measurement.visible) : [], [previewWall, project.measurements, sheetType]);
  const labels = useMemo(() => ({ floorPlan: t('Floor plan'), ceilingPlan: t('Ceiling plan'), room: t('Room'), level: t('Level'), door: t('Door'), window: t('Window'), viewedFromAbove: t('viewed from above'), viewedFromBelow: t('viewed from below') }), [t]);

  useEffect(() => {
    const canvas = canvasRef.current; if (!canvas) return;
    if (sheetType === 'wall' && previewWall) renderWallElevation(canvas, project, previewWall, previewPreset, content, caption, previewSide);
    else if (sheetType !== 'wall' && previewRoom) renderRoomSurfaceScheme(canvas, project, previewRoom, sheetType, previewPreset, content, caption, labels, surfaceView);
  }, [caption, content, labels, previewPreset, previewRoom, previewSide, previewWall, project, sheetType, surfaceView]);

  useEffect(() => { if (!previewSides.includes(previewSide)) setPreviewSide(previewSides[0]); }, [previewSide, previewSides]);

  const patchOption = <K extends keyof ExportPreset>(key: K, value: ExportPreset[K]) => setOptions((current) => ({ ...current, [key]: value })); const patchContent = <K extends keyof WallElevationContent>(key: K, value: WallElevationContent[K]) => setContent((current) => ({ ...current, [key]: value }));
  const toggleItem = (key: 'hiddenDeviceIds' | 'hiddenRouteIds' | 'hiddenMeasurementIds', id: string) => setContent((current) => ({ ...current, [key]: current[key].includes(id) ? current[key].filter((item) => item !== id) : [...current[key], id] }));
  const setAllHidden = (key: 'hiddenDeviceIds' | 'hiddenRouteIds' | 'hiddenMeasurementIds', ids: string[], hidden: boolean) => setContent((current) => { const affected = new Set(ids); return { ...current, [key]: hidden ? [...new Set([...current[key], ...ids])] : current[key].filter((id) => !affected.has(id)) }; });
  const itemVisibility = (hiddenIds: string[], id: string) => !hiddenIds.includes(id);
  const renderWallCanvas = (wall: ProjectSnapshot['walls'][number], side: WallSchemeSide, solidBackground = false) => { const canvas = document.createElement('canvas'); renderWallElevation(canvas, project, wall, solidBackground ? { ...exportPreset, transparent: false } : exportPreset, content, caption, side); return canvas; };
  const renderSurfaceCanvas = (solidBackground = false) => { if (!previewRoom || sheetType === 'wall') return; const canvas = document.createElement('canvas'); renderRoomSurfaceScheme(canvas, project, previewRoom, sheetType, solidBackground ? { ...exportPreset, transparent: false } : exportPreset, content, caption, labels, surfaceView); return canvas; };
  const pdfPage = async (canvas: HTMLCanvasElement): Promise<ImagePdfPage> => { const jpeg = await canvasToBlob(canvas, 'image/jpeg', .97); return { jpeg: new Uint8Array(await jpeg.arrayBuffer()), imageWidth: canvas.width, imageHeight: canvas.height }; };
  const sideFileName = (fileName: string, side: WallSchemeSide) => { const dot = fileName.lastIndexOf('.'); const stem = dot >= 0 ? fileName.slice(0, dot) : fileName; const suffix = dot >= 0 ? fileName.slice(dot) : ''; return `${stem}_Side-${side === 'left' ? 'A' : 'B'}${suffix}`; };
  const activeBatch = batch && sheetType === 'wall'; const canExport = sheetType === 'wall' ? !!previewWall && (!activeBatch || walls.length > 0) : !!previewRoom;
  const save = async (format: 'png' | 'pdf') => {
    if (!canExport) return; setExporting(format);
    try {
      if (activeBatch) {
        const zip = new JSZip();
        for (const { wall, fileName } of wallExportFiles(project, walls, format)) {
          const sides = wallSchemeSides(project, wall, content);
          if (format === 'png') {
            for (const side of sides) zip.file(sides.length > 1 ? sideFileName(fileName, side) : fileName, await canvasToBlob(renderWallCanvas(wall, side)));
          } else {
            const pages = await Promise.all(sides.map((side) => pdfPage(renderWallCanvas(wall, side, true))));
            zip.file(fileName, imagePagesPdf(pages, layout.pageWidthPt, layout.pageHeightPt));
          }
        }
        downloadBlob(await zip.generateAsync({ type: 'blob' }), `${sanitizeFilename(project.title)}_Wall-Schemes-${format.toUpperCase()}.zip`);
      } else {
        const name = sheetType === 'wall' ? wallExportName(project, previewWall!, format) : surfaceSchemeExportName(project, previewRoom!, sheetType, format);
        if (sheetType === 'wall') {
          const sides = wallSchemeSides(project, previewWall!, content);
          if (format === 'png' && sides.length > 1) {
            const zip = new JSZip();
            for (const side of sides) zip.file(wallSideExportName(project, previewWall!, side), await canvasToBlob(renderWallCanvas(previewWall!, side)));
            downloadBlob(await zip.generateAsync({ type: 'blob' }), wallExportName(project, previewWall!, 'png').replace(/\.png$/i, '_Both-Sides.zip'));
          } else if (format === 'png') {
            downloadBlob(await canvasToBlob(renderWallCanvas(previewWall!, sides[0])), name);
          } else {
            const pages = await Promise.all(sides.map((side) => pdfPage(renderWallCanvas(previewWall!, side, true))));
            downloadBlob(imagePagesPdf(pages, layout.pageWidthPt, layout.pageHeightPt), name);
          }
        } else {
          const canvas = renderSurfaceCanvas(format === 'pdf'); if (!canvas) return;
          if (format === 'png') downloadBlob(await canvasToBlob(canvas), name);
          else downloadBlob(imagePagesPdf([await pdfPage(canvas)], layout.pageWidthPt, layout.pageHeightPt), name);
        }
      }
    } finally { setExporting(undefined); }
  };
  const title = sheetType === 'wall' ? t(activeBatch ? 'Batch Wall Schemes - Export' : 'Wall Scheme - Export') : t(sheetType === 'floor' ? 'Floor Scheme - Export' : 'Ceiling Scheme - Export');

  return <div className="modal-backdrop" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && onClose()}><div className="snapshot-dialog wall-export-dialog" role="dialog" aria-modal="true" aria-label={title}>
    <header><div><strong>{title}</strong></div><label className="snapshot-caption"><span>{t('Export caption')}</span><input value={caption} onChange={(event) => setCaption(event.target.value)} /></label><button aria-label={t('Close dialog')} onClick={onClose}>×</button></header>
    <div className="wall-export-body"><aside className="wall-export-content" aria-label={t('Content')}>
      <section><h3>{t('Sheet type')}</h3><div className="wall-sheet-type" role="tablist"><button className={sheetType === 'wall' ? 'active' : ''} onClick={() => setSheetType('wall')}><SquareDashed size={15} />{t('Wall elevation')}</button><button className={sheetType === 'floor' ? 'active' : ''} onClick={() => setSheetType('floor')}><Layers3 size={15} />{t('Floor plan')}</button><button className={sheetType === 'ceiling' ? 'active' : ''} onClick={() => setSheetType('ceiling')}><PanelTop size={15} />{t('Ceiling plan')}</button></div></section>
      {sheetType !== 'wall' && <section><label className="field"><span>{t('Room to document')}</span><select value={previewRoom?.id ?? ''} onChange={(event) => setSurfaceRoomId(event.target.value)}>{project.rooms.map((room) => <option value={room.id} key={room.id}>{room.name} · {project.floors.find((floor) => floor.id === room.floorId)?.name}</option>)}</select></label></section>}
      {activeBatch && <section><h3>{t('Export scope')}</h3><div className="segmented"><button className={scope === 'rooms' ? 'active' : ''} onClick={() => setScope('rooms')}>{t('Rooms')}</button><button className={scope === 'manual' ? 'active' : ''} onClick={() => setScope('manual')}>{t('Walls')}</button><button className={scope === 'all' ? 'active' : ''} onClick={() => setScope('all')}>{t('All')}</button></div>{scope === 'rooms' && <div className="check-list">{project.rooms.map((room) => <label key={room.id}><input type="checkbox" checked={roomIds.includes(room.id)} onChange={() => setRoomIds((ids) => ids.includes(room.id) ? ids.filter((id) => id !== room.id) : [...ids, room.id])} />{room.name}</label>)}</div>}{scope === 'manual' && <div className="check-list">{project.walls.map((wall) => <label key={wall.id}><input type="checkbox" checked={manualWallIds.includes(wall.id)} onChange={() => setManualWallIds((ids) => ids.includes(wall.id) ? ids.filter((id) => id !== wall.id) : [...ids, wall.id])} />{wall.name}</label>)}</div>}</section>}
      <section><h3>{t('Sheet content')}</h3><div className="segmented"><button className={options.style === 'light' ? 'active' : ''} onClick={() => patchOption('style', 'light')}>{t('Light')}</button><button className={options.style === 'dark' ? 'active' : ''} onClick={() => patchOption('style', 'dark')}>{t('Dark')}</button></div><div className="wall-content-toggle-grid"><ContentToggle label={t('Wall outline')} checked={options.showWallOutline} onChange={(value) => patchOption('showWallOutline', value)} />{sheetType === 'wall' && <ContentToggle label={t('Wall dimensions')} checked={content.showWallDimensions} onChange={(value) => patchContent('showWallDimensions', value)} />}<ContentToggle label={t('Legend')} checked={options.showLegend} onChange={(value) => patchOption('showLegend', value)} /><ContentToggle label={t('Title block')} checked={options.showTitleBlock} onChange={(value) => patchOption('showTitleBlock', value)} /><ContentToggle label={t('Room name')} checked={options.includeRoomName} disabled={!options.showTitleBlock} onChange={(value) => patchOption('includeRoomName', value)} />{sheetType === 'wall' && <ContentToggle label={t('Wall name')} checked={options.includeWallName} disabled={!options.showTitleBlock} onChange={(value) => patchOption('includeWallName', value)} />}<ContentToggle label={t('Export date')} checked={options.includeExportDate} disabled={!options.showTitleBlock} onChange={(value) => patchOption('includeExportDate', value)} /><ContentToggle label={t('Transparent background')} checked={options.transparent} onChange={(value) => patchOption('transparent', value)} /></div></section>
      <section><div className="wall-content-section-heading"><h3>{t('Devices')} <span>{previewDevices.length - content.hiddenDeviceIds.filter((id) => previewDevices.some((device) => device.id === id)).length}/{previewDevices.length}</span></h3><div><button onClick={() => setAllHidden('hiddenDeviceIds', previewDevices.map((item) => item.id), false)}>{t('All')}</button><button onClick={() => setAllHidden('hiddenDeviceIds', previewDevices.map((item) => item.id), true)}>{t('None')}</button></div></div><div className="wall-content-toggle-grid"><ContentToggle label={t('Device geometry')} checked={content.showDevices} onChange={(value) => patchContent('showDevices', value)} /><ContentToggle label={t('Device names')} checked={content.showDeviceNames} disabled={!content.showDevices} onChange={(value) => patchContent('showDeviceNames', value)} />{sheetType === 'wall' && <><ContentToggle label={t('Heights from floor')} checked={content.showDeviceHeights} disabled={!content.showDevices} onChange={(value) => patchContent('showDeviceHeights', value)} /><ContentToggle label={t('Horizontal positions')} checked={content.showDeviceOffsets} disabled={!content.showDevices} onChange={(value) => patchContent('showDeviceOffsets', value)} /></>}</div>{previewDevices.length > 0 && <div className="wall-content-items">{previewDevices.map((device) => <ContentToggle key={device.id} label={device.name} checked={itemVisibility(content.hiddenDeviceIds, device.id)} disabled={!content.showDevices} onChange={() => toggleItem('hiddenDeviceIds', device.id)} />)}</div>}</section>
      <section><div className="wall-content-section-heading"><h3>{t('Routes')} <span>{previewRoutes.length - content.hiddenRouteIds.filter((id) => previewRoutes.some((route) => route.id === id)).length}/{previewRoutes.length}</span></h3><div><button onClick={() => setAllHidden('hiddenRouteIds', previewRoutes.map((item) => item.id), false)}>{t('All')}</button><button onClick={() => setAllHidden('hiddenRouteIds', previewRoutes.map((item) => item.id), true)}>{t('None')}</button></div></div><div className="wall-content-toggle-grid"><ContentToggle label={t('Route geometry')} checked={content.showRoutes} onChange={(value) => patchContent('showRoutes', value)} /><ContentToggle label={t('Route names')} checked={content.showRouteNames} disabled={!content.showRoutes} onChange={(value) => patchContent('showRouteNames', value)} />{sheetType === 'wall' && <ContentToggle label={t('Route metadata')} checked={content.showRouteMetadata} disabled={!content.showRoutes || !content.showRouteNames} onChange={(value) => patchContent('showRouteMetadata', value)} />}</div>{previewRoutes.length > 0 && <div className="wall-content-items">{previewRoutes.map((route) => <ContentToggle key={route.id} label={route.name} checked={itemVisibility(content.hiddenRouteIds, route.id)} disabled={!content.showRoutes} onChange={() => toggleItem('hiddenRouteIds', route.id)} />)}</div>}</section>
      {sheetType === 'wall' && <section><div className="wall-content-section-heading"><h3>{t('Measurements')} <span>{previewMeasurements.length - content.hiddenMeasurementIds.filter((id) => previewMeasurements.some((measurement) => measurement.id === id)).length}/{previewMeasurements.length}</span></h3><div><button onClick={() => setAllHidden('hiddenMeasurementIds', previewMeasurements.map((item) => item.id), false)}>{t('All')}</button><button onClick={() => setAllHidden('hiddenMeasurementIds', previewMeasurements.map((item) => item.id), true)}>{t('None')}</button></div></div><ContentToggle label={t('Measurement lines and labels')} checked={content.showMeasurements} onChange={(value) => patchContent('showMeasurements', value)} />{previewMeasurements.length > 0 && <div className="wall-content-items">{previewMeasurements.map((measurement) => <ContentToggle key={measurement.id} label={formatMeasurementLabel(measurement.text, distance3(measurement.start, measurement.end))} checked={itemVisibility(content.hiddenMeasurementIds, measurement.id)} disabled={!content.showMeasurements} onChange={() => toggleItem('hiddenMeasurementIds', measurement.id)} />)}</div>}</section>}
    </aside><main className={`snapshot-preview wall-export-preview${activeBatch ? ' batch' : ''}`}>
      <div className="wall-preview-controls">
        {sheetType === 'wall' ? <>
          {activeBatch && walls.length > 1 && <label className="wall-preview-selector"><span>{t('Preview wall')}</span><select value={previewWall?.id ?? ''} onChange={(event) => setPreviewWallId(event.target.value)}>{walls.map((wall) => <option key={wall.id} value={wall.id}>{wall.name}</option>)}</select></label>}
          {previewSides.length > 1 && <div className="wall-side-selector" aria-label={t('Wall side')}>{previewSides.map((side) => <button type="button" key={side} className={previewSide === side ? 'active' : ''} onClick={() => setPreviewSide(side)}>{t(side === 'left' ? 'Side A' : 'Side B')}</button>)}</div>}
        </> : <div className="wall-side-selector" aria-label={t('Viewing direction')}><button type="button" className={surfaceView === 'above' ? 'active' : ''} onClick={() => setSurfaceViews((current) => ({ ...current, [sheetType]: 'above' }))}>{t('From above')}</button><button type="button" className={surfaceView === 'below' ? 'active' : ''} onClick={() => setSurfaceViews((current) => ({ ...current, [sheetType]: 'below' }))}>{t('From below')}</button></div>}
      </div>
      <div className="canvas-wrap">{sheetType === 'wall' ? previewWall ? <canvas ref={canvasRef} aria-label={t('Wall scheme preview')} /> : <div className="empty-panel"><strong>{t('No wall available')}</strong><p>{t('Draw or select a wall first.')}</p></div> : previewRoom ? <canvas ref={canvasRef} aria-label={t('Surface scheme preview')} /> : <div className="empty-panel"><strong>{t('No room available')}</strong><p>{t('Create a room boundary first.')}</p></div>}</div>
      {activeBatch && <div className="batch-preview"><strong>{walls.length} {t(walls.length === 1 ? 'file will be generated' : 'files will be generated')}</strong><div>{wallExportFiles(project, walls).map(({ wall, fileName }) => <code key={wall.id}>{fileName}</code>)}</div></div>}
    </main></div>
    <footer><label className="snapshot-paper-size"><span>{t('Paper size')}</span><select value={layoutId} onChange={(event) => setLayoutId(event.target.value as ViewPrintLayoutId)}>{(Object.keys(VIEW_PRINT_LAYOUTS) as ViewPrintLayoutId[]).map((id) => <option key={id} value={id}>{id} · {t('landscape')}</option>)}</select></label><div><button disabled={!!exporting} onClick={onClose}>{t('Cancel')}</button><button disabled={!!exporting || !canExport} onClick={() => void save('png')}><Download size={15} /> {t(exporting === 'png' ? 'Preparing high-resolution file…' : activeBatch || sheetType === 'wall' && previewSides.length > 1 ? 'Save PNG ZIP' : 'Save PNG')}</button><button className="primary" disabled={!!exporting || !canExport} onClick={() => void save('pdf')}><FileText size={15} /> {t(exporting === 'pdf' ? 'Preparing high-resolution file…' : activeBatch ? 'Save PDF ZIP' : 'Save PDF')}</button></div></footer>
  </div></div>;
}
