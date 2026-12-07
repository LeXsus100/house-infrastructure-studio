import { useEffect, useMemo, useRef, useState, type MouseEvent } from 'react';
import { ArrowDown, ArrowUp, Crosshair, Eye, EyeOff, ImagePlus, Minus, Navigation, Plus, Ruler, Trash2 } from 'lucide-react';
import type { Floor, Vec2 } from '../../shared/types';
import { useBlueprintNavigation } from './useBlueprintNavigation';
import { alignedBlueprintFloors, calibrateBlueprint, inheritBlueprintNorth, isBlueprintCalibrated, shareBlueprintNorth, worldToBlueprintPixel } from '../lib/blueprint';
import { isNumericDraft, parseNumericDraft } from '../lib/numericDraft';
import { BlueprintAlignmentDialog } from './BlueprintAlignmentDialog';
import { DraftNumberInput } from './DraftNumberInput';
import { useI18n } from '../lib/i18n';

interface Props {
  floors: Floor[];
  activeFloorId: string;
  showAdjacentBlueprint: boolean;
  onShowAdjacentBlueprint: (visible: boolean) => void;
  onActiveFloor: (id: string) => void;
  onUpdate: (id: string, patch: Partial<Floor>) => void;
  onUpdateBlueprints: (floors: Floor[]) => void;
  onAdd: () => void;
  onDelete: (id: string) => void;
  onReorder: (id: string, direction: -1 | 1) => void;
  onClose: () => void;
  onNotice: (message: string) => void;
}

type PointMode = 'calibration' | 'north';

export function LevelManagerDialog(props: Props) {
  const { t } = useI18n();
  const ordered = useMemo(() => [...props.floors].sort((a, b) => a.sortOrder - b.sortOrder || a.elevationMm - b.elevationMm), [props.floors]);
  const selected = props.floors.find((floor) => floor.id === props.activeFloorId) ?? ordered[0];
  const [calibration, setCalibration] = useState<Vec2[]>([]);
  const [scaleLength, setScaleLength] = useState('');
  const [scalePending, setScalePending] = useState(false);
  const [scaleError, setScaleError] = useState('');
  const [northPoints, setNorthPoints] = useState<Vec2[]>([]);
  const [pointMode, setPointMode] = useState<PointMode>('calibration');
  const [zoom, setZoom] = useState(1);
  const [calibrationOpen, setCalibrationOpen] = useState(false);
  const [alignmentOpen, setAlignmentOpen] = useState(false);
  const imageNavigation = useBlueprintNavigation(zoom, setZoom, calibrationOpen);
  const alignedLevels = selected ? alignedBlueprintFloors(selected, props.floors) : [];
  const fileInput = useRef<HTMLInputElement>(null);
  const scaleInput = useRef<HTMLInputElement>(null);
  useEffect(() => {
    setCalibration(selected?.blueprint?.scaleLinePx ? [...selected.blueprint.scaleLinePx] : []);
    setScaleLength(selected?.blueprint?.scaleLineLengthMm ? String(selected.blueprint.scaleLineLengthMm / 10) : '');
    setScalePending(false); setScaleError('');
    setNorthPoints(selected?.blueprint?.northArrowPx ? [...selected.blueprint.northArrowPx] : []);
  }, [selected?.id]);
  useEffect(() => { if (calibrationOpen && scalePending && calibration.length === 2) scaleInput.current?.focus(); }, [calibration, calibrationOpen]);

  const upload = (file?: File) => {
    if (!file || !selected) return;
    if (!file.type.startsWith('image/')) { props.onNotice('The blueprint must be an image file.'); return; }
    if (file.size > 8_000_000) { props.onNotice('Blueprint images are limited to 8 MB.'); return; }
    const reader = new FileReader();
    reader.onload = () => {
      const image = new Image();
      image.onload = () => { setCalibration([]); setScaleLength(''); setScalePending(false); setScaleError(''); setNorthPoints([]); setPointMode('calibration'); setZoom(1); setCalibrationOpen(true); const blueprint=inheritBlueprintNorth({
        dataUrl: String(reader.result), fileName: file.name, naturalWidth: image.naturalWidth, naturalHeight: image.naturalHeight,
        scaleMmPerPixel: 10, offsetXmm: 0, offsetZmm: 0, rotationDeg: 0, opacity: .42, visible: true
      },props.floors);setNorthPoints(blueprint.northArrowPx?[...blueprint.northArrowPx]:[]);props.onUpdate(selected.id,{blueprint}); };
      image.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const clickPreview = (event: MouseEvent<HTMLDivElement>) => {
    if (event.button !== 0 || !selected?.blueprint) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const point = {
      x: Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width)) * selected.blueprint.naturalWidth,
      z: Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height)) * selected.blueprint.naturalHeight
    };
    if (pointMode === 'north') setNorthPoints((current) => {
      const next = current.length >= 2 ? [point] : [...current, point];
      if (next.length === 2) shareBlueprintNorth(props.floors, selected.id, [next[0], next[1]]).forEach((floor) => { if (floor.blueprint) props.onUpdate(floor.id, { blueprint: floor.blueprint }); });
      return next;
    });
    else {
      if (calibration.length >= 2) setScaleLength('');
      setCalibration((current) => current.length >= 2 ? [point] : [...current, point]);
      setScalePending(true); setScaleError('');
    }
  };

  const calibrationPixels = calibration.length === 2 ? Math.hypot(calibration[1].x - calibration[0].x, calibration[1].z - calibration[0].z) : 0;
  const referenceCandidates = props.floors.filter((floor) => floor.id !== selected?.id && floor.blueprint && isBlueprintCalibrated(floor.blueprint));
  const saveScale = () => {
    const cm = parseNumericDraft(scaleLength);
    if (!selected?.blueprint || calibration.length !== 2 || calibrationPixels < 1 || cm == null || cm < .1) { setScaleError(t('Choose two different points and enter a positive length in cm.')); return; }
    props.onUpdate(selected.id, { blueprint: calibrateBlueprint(selected.blueprint, [calibration[0], calibration[1]], cm * 10) });
    setScalePending(false); setScaleError(''); props.onNotice(t('Blueprint scale saved.'));
  };
  const openCalibration = () => {
    setCalibration(selected?.blueprint?.scaleLinePx ? [...selected.blueprint.scaleLinePx] : []);
    setScaleLength(selected?.blueprint?.scaleLineLengthMm ? String(selected.blueprint.scaleLineLengthMm / 10) : '');
    setScalePending(false); setScaleError(''); setPointMode('calibration'); setCalibrationOpen(true);
  };
  const closeCalibration = () => {
    setCalibration(selected?.blueprint?.scaleLinePx ? [...selected.blueprint.scaleLinePx] : []);
    setScaleLength(selected?.blueprint?.scaleLineLengthMm ? String(selected.blueprint.scaleLineLengthMm / 10) : '');
    setScalePending(false); setScaleError(''); setCalibrationOpen(false);
  };
  const originPixel = selected?.blueprint ? worldToBlueprintPixel(selected.blueprint, { x: 0, z: 0 }) : undefined;
  const originVisible = !!selected?.blueprint && !!originPixel && originPixel.x >= 0 && originPixel.x <= selected.blueprint.naturalWidth && originPixel.z >= 0 && originPixel.z <= selected.blueprint.naturalHeight;


  const statusRow = selected?.blueprint && <div className="blueprint-status-row">
    <span className={isBlueprintCalibrated(selected.blueprint) ? 'complete' : ''}>{isBlueprintCalibrated(selected.blueprint) ? selected.blueprint.scaleReference || selected.blueprint.registration?.matchScale ? t('Scale matched to reference') : `${t('Scale saved')} · ${(selected.blueprint.scaleLineLengthMm! / 10).toFixed(1)} cm` : t('Scale not confirmed')}</span>
    <span className={alignedLevels.length ? 'complete' : ''}>{t(alignedLevels.length ? 'Alignment saved' : selected.blueprint.registration ? 'Alignment needs review' : 'Not aligned yet')}</span>
    <span className={selected.blueprint.northArrowPx ? 'complete' : ''}>{selected.blueprint.northArrowPx ? `${t('North saved')} · ${selected.blueprint.rotationDeg.toFixed(1)}°` : t('North arrow not set')}</span>
  </div>;
  const calibrationPreviewStyle = selected?.blueprint ? selected.blueprint.naturalHeight > selected.blueprint.naturalWidth
    ? { height: `${zoom * 100}%`, width: 'auto', aspectRatio: `${selected.blueprint.naturalWidth} / ${selected.blueprint.naturalHeight}` }
    : { width: `${zoom * 100}%`, height: 'auto', aspectRatio: `${selected.blueprint.naturalWidth} / ${selected.blueprint.naturalHeight}` }
    : undefined;

  return <>
    <div className="modal-backdrop level-manager-backdrop" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && props.onClose()}>
      <div className="level-manager-dialog" role="dialog" aria-modal="true" aria-label="Manage levels">
        <header><div><strong>Levels &amp; blueprints</strong><span>Select a level, then edit its dimensions or prepare its blueprint.</span></div><button aria-label="Close" onClick={props.onClose}>×</button></header>
        <div className="level-manager-body">
          <aside><div className="section-title-row"><h2>Levels</h2><button className="primary compact-button" onClick={props.onAdd}><Plus size={14} /> Add</button></div>
            <div className="level-list">{ordered.map((floor) => <button key={floor.id} className={floor.id === selected.id ? 'active' : ''} onClick={() => { props.onActiveFloor(floor.id); setCalibration(floor.blueprint?.scaleLinePx ? [...floor.blueprint.scaleLinePx] : []); setNorthPoints(floor.blueprint?.northArrowPx ? [...floor.blueprint.northArrowPx] : []); setZoom(1); }}><span><strong>{floor.name}</strong><small>{(floor.elevationMm / 1000).toFixed(2)} m · ceiling {(floor.ceilingHeightMm / 1000).toFixed(2)} m</small></span><i>{floor.blueprint?.visible ? <Eye size={14} /> : floor.blueprint ? <EyeOff size={14} /> : null}</i></button>)}</div>
            {selected && <div className="level-order-actions"><button disabled={ordered[0]?.id === selected.id} onClick={() => props.onReorder(selected.id, -1)}><ArrowUp size={14} /> Move up</button><button disabled={ordered.at(-1)?.id === selected.id} onClick={() => props.onReorder(selected.id, 1)}><ArrowDown size={14} /> Move down</button><button className="text-danger" disabled={props.floors.length === 1} onClick={() => props.onDelete(selected.id)}><Trash2 size={14} /> Delete</button></div>}
            <section className="adjacent-blueprint-setting"><label className="switch-row"><button type="button" role="switch" aria-checked={props.showAdjacentBlueprint} className={props.showAdjacentBlueprint ? 'on' : ''} onClick={() => props.onShowAdjacentBlueprint(!props.showAdjacentBlueprint)}><i /></button><span>{t('Adjacent blueprint')}</span></label><small className="blueprint-key"><i /> {t('Below')} <i /> {t('Above')}</small></section>
          </aside>
          {selected && <main>
            <section className="level-definition-section"><h2>Level definition</h2><div className="level-definition-grid"><label className="field"><span>Name</span><input value={selected.name} onChange={(event) => props.onUpdate(selected.id, { name: event.target.value })} /></label><label className="field"><span>Elevation</span><span className="input-with-suffix"><DraftNumberInput value={selected.elevationMm / 1000} step={.01} onCommit={(value) => props.onUpdate(selected.id, { elevationMm: Math.round(value * 1000) })} /><em>m</em></span></label><label className="field"><span>Ceiling height</span><span className="input-with-suffix"><DraftNumberInput min={.1} value={selected.ceilingHeightMm / 1000} step={.01} onCommit={(value) => props.onUpdate(selected.id, { ceilingHeightMm: Math.round(value * 1000) })} /><em>m</em></span></label></div></section>
            <section className="blueprint-settings"><div className="section-title-row"><div><h2>Blueprint underlay</h2><p>Upload an image, set its scale, then align it with the other levels.</p></div><button onClick={() => fileInput.current?.click()}><ImagePlus size={15} /> {selected.blueprint ? 'Replace image' : 'Upload image'}</button></div><input ref={fileInput} hidden type="file" accept="image/*" onChange={(event) => upload(event.target.files?.[0])} />
              {!selected.blueprint ? <button className="blueprint-empty" onClick={() => fileInput.current?.click()}><ImagePlus size={24} /> Upload a floor-plan image</button> : <>
                <div className="blueprint-summary-card"><span><ImagePlus size={18} /><span><strong>{selected.blueprint.fileName}</strong><small>{selected.blueprint.naturalWidth} × {selected.blueprint.naturalHeight} px · {(selected.blueprint.naturalWidth * selected.blueprint.scaleMmPerPixel / 1000).toFixed(2)} × {(selected.blueprint.naturalHeight * selected.blueprint.scaleMmPerPixel / 1000).toFixed(2)} m {t('image extent')}</small></span></span><button className="primary" onClick={openCalibration}><Ruler size={15} /> 1. {t('Calibrate image')}</button></div>
                <button className="blueprint-overview-preview" aria-label={t('Calibrate image')} onClick={openCalibration}><img src={selected.blueprint.dataUrl} alt={`${selected.name} blueprint`} /></button>
                {statusRow}
                <div className="blueprint-toolbar"><strong>{t('Blueprint visibility')}</strong><button aria-pressed={selected.blueprint.visible} className={`blueprint-visibility ${selected.blueprint.visible ? 'active' : ''}`} onClick={() => props.onUpdate(selected.id, { blueprint: { ...selected.blueprint!, visible: !selected.blueprint!.visible } })}>{selected.blueprint.visible ? <Eye size={15} /> : <EyeOff size={15} />} {selected.blueprint.visible ? 'Shown' : 'Hidden'}</button></div>
                {alignedLevels.length > 0 && <div className="blueprint-aligned-status"><Crosshair size={16} /><span>{t('Aligned with')}: <strong>{alignedLevels.map((level) => level.name).join(', ')}</strong></span></div>}
                <div className="blueprint-align-action"><div><strong>2. {t('Align with another level')}</strong><p>{t('Match corners, check the overlay, then apply.')}</p></div><button disabled={!referenceCandidates.length || !isBlueprintCalibrated(selected.blueprint)} onClick={() => setAlignmentOpen(true)}><Crosshair size={15} />{t('Choose matching points')}</button>{(!referenceCandidates.length || !isBlueprintCalibrated(selected.blueprint)) && <small>{t('Calibrate this image and one reference level first.')}</small>}</div>
                <div className="blueprint-appearance-row"><label className="blueprint-opacity"><button type="button" aria-label={t('Set opacity to zero')} onClick={() => props.onUpdate(selected.id, { blueprint: { ...selected.blueprint!, opacity: 0 } })}>0%</button><span>{t('Opacity')}</span><input aria-label={t('Opacity')} type="range" min="0" max="1" step="0.01" value={selected.blueprint.opacity} onChange={(event) => props.onUpdate(selected.id, { blueprint: { ...selected.blueprint!, opacity: Number(event.target.value) } })} /><output>{Math.round(selected.blueprint.opacity * 100)}%</output></label>
                <button className="text-danger" onClick={() => { props.onUpdate(selected.id, { blueprint: undefined }); setCalibration([]); setNorthPoints([]); setCalibrationOpen(false); }}>{t('Remove blueprint')}</button></div>
              </>}
            </section>
          </main>}
        </div><footer><button className="primary" onClick={props.onClose}>Done</button></footer>
      </div>
    </div>
    {alignmentOpen && selected?.blueprint && <BlueprintAlignmentDialog floor={selected} references={referenceCandidates} onClose={() => setAlignmentOpen(false)} onApply={props.onUpdateBlueprints} />}
    {calibrationOpen && selected?.blueprint && <div className="modal-backdrop blueprint-calibration-backdrop" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && closeCalibration()}>
      <div className="blueprint-calibration-dialog" role="dialog" aria-modal="true" aria-label={t('Blueprint calibration')}>
        <header><div><strong>{t('Blueprint calibration')}</strong><span>{selected.name} · {selected.blueprint.fileName}</span></div><button aria-label={t('Close calibration')} onClick={closeCalibration}>×</button></header>
        <div className="blueprint-preview-controls"><div className="blueprint-mode-buttons">
          <button aria-pressed={pointMode === 'calibration'} className={pointMode === 'calibration' ? 'active' : ''} onClick={() => setPointMode('calibration')}><Ruler size={14} /> {t('Scale line')}</button>
          <button disabled={scalePending || !referenceCandidates.length || !isBlueprintCalibrated(selected.blueprint)} onClick={() => { closeCalibration(); setAlignmentOpen(true); }}><Crosshair size={14} /> {t('Align blueprints')}</button>
          <button aria-pressed={pointMode === 'north'} className={pointMode === 'north' ? 'active' : ''} disabled={scalePending} onClick={() => setPointMode('north')}><Navigation size={14} /> {t('North arrow')}</button>
        </div><div className="blueprint-image-tools">
          {pointMode === 'calibration' && <><label className="blueprint-scale-length"><span>{t('Known line length')}</span><span className="input-with-suffix"><input ref={scaleInput} aria-label={t('Known line length')} disabled={calibrationPixels < 1} inputMode="decimal" value={scaleLength} onChange={(event) => { if (isNumericDraft(event.target.value)) { setScaleLength(event.target.value); setScalePending(true); } }} onFocus={(event) => event.currentTarget.select()} onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); saveScale(); } }} /><em>cm</em></span></label><button className="primary blueprint-save-scale" disabled={calibrationPixels < 1} onClick={saveScale}>{t('Save scale')}</button></>}
          <div className="blueprint-zoom"><button aria-label={t('Zoom out')} onClick={() => setZoom((value) => Math.max(.5, value - .25))}><Minus size={14} /></button><input aria-label={t('Blueprint preview zoom')} type="range" min="0.5" max="4" step="0.25" value={zoom} onChange={(event) => setZoom(Number(event.target.value))} /><button aria-label={t('Zoom in')} onClick={() => setZoom((value) => Math.min(4, value + .25))}><Plus size={14} /></button><span>{Math.round(zoom * 100)}%</span></div>
        </div></div>
        {scaleError && <p className="blueprint-step-help text-danger" role="alert">{scaleError}</p>}
        <p className="blueprint-step-help">{t(pointMode === 'calibration' ? calibrationPixels ? 'Enter the real distance between points 1 and 2 in centimetres, then press Enter.' : 'Click two points on a known distance in the image, then enter its real length.' : 'Click the tail of the north arrow, then its tip.')}</p>
        <p className="blueprint-navigation-help">{t('Scroll to zoom · middle-drag to pan')} · {t('Use a long known distance for better accuracy.')}</p>
        <div className="blueprint-calibration-workspace"><div className="blueprint-preview-scroll" ref={imageNavigation}><div className="blueprint-calibration" style={calibrationPreviewStyle} onClick={clickPreview}>
          <img src={selected.blueprint.dataUrl} alt={`${selected.name} blueprint`} draggable={false} />
          {calibration.map((point, index) => <i className="calibration-point" key={index} style={{ left: `${point.x / selected.blueprint!.naturalWidth * 100}%`, top: `${point.z / selected.blueprint!.naturalHeight * 100}%` }}>{index + 1}</i>)}
          {selected.blueprint.alignmentPointPx && <i className="alignment-point" title="Floor alignment point" style={{ left: `${selected.blueprint.alignmentPointPx.x / selected.blueprint.naturalWidth * 100}%`, top: `${selected.blueprint.alignmentPointPx.z / selected.blueprint.naturalHeight * 100}%` }}><Crosshair size={13} /></i>}
          {originVisible && <span className="blueprint-origin" style={{ left: `${originPixel!.x / selected.blueprint.naturalWidth * 100}%`, top: `${originPixel!.z / selected.blueprint.naturalHeight * 100}%` }}><i /><em>0,0</em></span>}
          {calibration.length === 2 && <svg viewBox={`0 0 ${selected.blueprint.naturalWidth} ${selected.blueprint.naturalHeight}`} preserveAspectRatio="none"><line x1={calibration[0].x} y1={calibration[0].z} x2={calibration[1].x} y2={calibration[1].z} /></svg>}
          {northPoints.length === 2 && <svg className="north-arrow-overlay" viewBox={`0 0 ${selected.blueprint.naturalWidth} ${selected.blueprint.naturalHeight}`} preserveAspectRatio="none"><defs><marker id="blueprint-north-tip" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto"><path d="M0,0 L8,4 L0,8 Z" /></marker></defs><line markerEnd="url(#blueprint-north-tip)" x1={northPoints[0].x} y1={northPoints[0].z} x2={northPoints[1].x} y2={northPoints[1].z} /><text x={northPoints[1].x} y={northPoints[1].z - 12}>N</text></svg>}
        </div></div></div>
        <footer>{scalePending ? <span role="status">{t('Unsaved scale line. Enter its length and save.')}</span> : statusRow}<button className="primary" disabled={scalePending} onClick={closeCalibration}>{t('Done')}</button></footer>
      </div>
    </div>}
  </>;
}
