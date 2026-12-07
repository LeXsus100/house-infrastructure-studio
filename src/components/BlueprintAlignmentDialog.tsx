import { useState } from 'react';
import { Crosshair, Maximize, RotateCcw } from 'lucide-react';
import type { Floor, Vec2 } from '../../shared/types';
import { alignBlueprintPair, checkBlueprintAlignment, type BlueprintScaleTarget } from '../lib/blueprint';
import { BlueprintAlignmentPreview } from './BlueprintAlignmentPreview';
import { useBlueprintNavigation } from './useBlueprintNavigation';
import { useI18n } from '../lib/i18n';

export function BlueprintAlignmentDialog({ floor, references, onApply, onClose }: { floor: Floor; references: Floor[]; onApply: (floors: Floor[]) => void; onClose: () => void }) {
  const { t } = useI18n();
  const saved = floor.blueprint!.registration;
  const [referenceId, setReferenceId] = useState(saved?.referenceFloorId ?? references.find((item) => item.elevationMm === 0)?.id ?? references[0]?.id ?? '');
  const reference = references.find((item) => item.id === referenceId);
  const [twoPoints, setTwoPoints] = useState(!!saved?.directionPointPx);
  const [points, setPoints] = useState<Vec2[]>(saved ? [saved.pointPx, ...(saved.directionPointPx ? [saved.directionPointPx] : [])] : []);
  const [referencePoints, setReferencePoints] = useState<Vec2[]>(saved ? [saved.referencePointPx, ...(saved.referenceDirectionPointPx ? [saved.referenceDirectionPointPx] : [])] : []);
  const [scaleTarget, setScaleTarget] = useState<BlueprintScaleTarget>('none');
  const [activePoints,setActivePoints]=useState([0,0]);
  const [zooms, setZooms] = useState([1, 1]);
  const [previewOpen, setPreviewOpen] = useState(false);
  const firstNavigation = useBlueprintNavigation(zooms[0], (value) => setZooms((current) => [value, current[1]]), true, 1);
  const secondNavigation = useBlueprintNavigation(zooms[1], (value) => setZooms((current) => [current[0], value]), true, 1);
  const count = twoPoints ? 2 : 1;
  const sourceDistance = points.length === 2 ? Math.hypot(points[1].x - points[0].x, points[1].z - points[0].z) : 0;
  const referenceDistance = referencePoints.length === 2 ? Math.hypot(referencePoints[1].x - referencePoints[0].x, referencePoints[1].z - referencePoints[0].z) : 0;
  const ready = !!reference?.blueprint && points.length >= count && referencePoints.length >= count && (!twoPoints || sourceDistance >= 1 && referenceDistance >= 1);
  const registration = { referenceFloorId: referenceId, pointPx: points[0], referencePointPx: referencePoints[0], directionPointPx: twoPoints ? points[1] : undefined, referenceDirectionPointPx: twoPoints ? referencePoints[1] : undefined, matchScale: false };
  const check = ready && reference?.blueprint ? checkBlueprintAlignment(floor.blueprint!,reference.blueprint,registration) : undefined;
  const target=twoPoints && check?.canAdjustScale?scaleTarget:'none';
  const proposal=ready && reference?.blueprint?alignBlueprintPair(floor,reference,registration,target):undefined;
  const preview=proposal?.current.blueprint;
  const previewCheck=proposal?.current.blueprint && proposal.reference.blueprint ? checkBlueprintAlignment(proposal.current.blueprint,proposal.reference.blueprint,registration):undefined;
  const scaleFactor=target==='current'?check!.scaleFactor:target==='reference'?1/check!.scaleFactor:1;
  const apply=()=>{if(!proposal)return;onApply(target==='reference'?[proposal.current,proposal.reference]:[proposal.current]);onClose();};
  const panel = (item: Floor, index: number, anchors: Vec2[], change: (points: Vec2[]) => void) => <section>
    <header><h3>{item.name}</h3><span>{Math.min(anchors.length, count)}/{count}</span><button aria-label={t('Reset points')} title={t('Reset points')} onClick={() => {change([]);setActivePoints((current)=>current.map((value,i)=>i===index?0:value));}}><RotateCcw size={14} /></button></header>
    <div className="blueprint-mode-buttons alignment-point-selectors">{[0,...(twoPoints?[1]:[])].map((pointIndex)=><button key={pointIndex} className={activePoints[index]===pointIndex?'active':''} aria-pressed={activePoints[index]===pointIndex} disabled={pointIndex===1&&!anchors[0]} onClick={()=>setActivePoints((current)=>current.map((value,i)=>i===index?pointIndex:value))}>{pointIndex===0?t('A · position'):t('B · scale')}</button>)}</div>
    <label className="alignment-zoom">{t('Zoom')}<input type="range" min="1" max="4" step=".25" value={zooms[index]} onChange={(event) => setZooms((current) => current.map((value, i) => i === index ? Number(event.target.value) : value))} /><output>{Math.round(zooms[index] * 100)}%</output></label>
    <div className="alignment-image-scroll" ref={index === 0 ? firstNavigation : secondNavigation}><div className="alignment-image" style={{ width: `${zooms[index] * 100}%` }} onClick={(event) => {
      if (event.button !== 0) return;
      const rect = event.currentTarget.getBoundingClientRect();
      const point = { x: Math.max(0, Math.min(item.blueprint!.naturalWidth, (event.clientX - rect.left) / rect.width * item.blueprint!.naturalWidth)), z: Math.max(0, Math.min(item.blueprint!.naturalHeight, (event.clientY - rect.top) / rect.height * item.blueprint!.naturalHeight)) };
      const next=[...anchors];next[activePoints[index]]=point;change(next);
      if(twoPoints && activePoints[index]===0)setActivePoints((current)=>current.map((value,i)=>i===index?1:value));
    }}>
      <img src={item.blueprint!.dataUrl} alt={item.name} draggable={false} />
      {anchors.slice(0, count).map((anchor, i) => <i key={i} style={{ left: `${anchor.x / item.blueprint!.naturalWidth * 100}%`, top: `${anchor.z / item.blueprint!.naturalHeight * 100}%` }}>{i === 0 ? 'A' : 'B'}</i>)}
    </div></div><span>{t(activePoints[index]===1?'Click a second matching corner, far from A.':'Choose the same structural corner A in both images. Clicking replaces A.')}</span>
  </section>;
  return <div className="modal-backdrop blueprint-calibration-backdrop" onMouseDown={(event) => event.target === event.currentTarget && onClose()}><div className="blueprint-alignment-dialog" role="dialog" aria-modal="true" aria-label={t('Align blueprints')}>
    <header><strong><Crosshair size={17} /> {t('Align blueprints')}</strong><button aria-label={t('Close')} onClick={onClose}>×</button></header>
    <div className="alignment-intro"><label>{t('Reference level')}<select value={referenceId} onChange={(event) => { setReferenceId(event.target.value); setReferencePoints([]); setActivePoints([0,0]); setScaleTarget('none'); }}>{references.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
      <div className="blueprint-mode-buttons"><button className={!twoPoints ? 'active' : ''} onClick={() => {setTwoPoints(false);setActivePoints([0,0]);setScaleTarget('none');}}>{t('One point · position')}</button><button className={twoPoints ? 'active' : ''} onClick={() => {setTwoPoints(true);setActivePoints([points[0]?1:0,referencePoints[0]?1:0]);}}>{t('A–B · align & scale')}</button></div>
      <p>{t('A fixes position · B sets the matching distance · north stays fixed.')}</p>
    </div>
    <p className="blueprint-navigation-help">{t('Scroll to zoom · middle-drag to pan')}</p>
    <div className="alignment-dialog-content"><div className="alignment-images">{panel(floor, 0, points, setPoints)}{reference && panel(reference, 1, referencePoints, setReferencePoints)}</div></div>
      {twoPoints && points.length === 2 && referencePoints.length === 2 && (sourceDistance < 1 || referenceDistance < 1) && <p className="alignment-scale-review text-danger" role="alert">{t('Choose two different points in each image.')}</p>}
      {twoPoints && check && <div className="alignment-scale-review compact-alignment-check"><p>{t('Distance A–B')}: <strong>{floor.name}</strong> {(check.sourceLengthMm / 1000).toFixed(3)} m / <strong>{reference!.name}</strong> {(check.referenceLengthMm / 1000).toFixed(3)} m</p>
        <div className="alignment-scale-target"><label>{t('Resize floor')}<select aria-label={t('Resize floor')} value={scaleTarget} disabled={!check.canAdjustScale} onChange={(event)=>setScaleTarget(event.target.value as BlueprintScaleTarget)}><option value="none">{t('Keep both scales')}</option><option value="current">{floor.name}</option><option value="reference">{reference!.name}</option></select></label>{target!=='none' && <output>{scaleFactor<1?t('Scale down'):t('Scale up')} {((scaleFactor-1)*100).toFixed(2)}%</output>}</div>
        {previewCheck && <small className={previewCheck.errorMm>previewCheck.toleranceMm?'text-warning':''}>{t('Check point B offset')}: {(previewCheck.errorMm/10).toFixed(1)} cm · {Math.abs(previewCheck.angleDifferenceDeg).toFixed(2)}° · {t('North unchanged')}</small>}
      </div>}
    <footer><button className="alignment-open-preview" disabled={!preview} onClick={()=>setPreviewOpen(true)}><Maximize size={16} />{t('Open preview')}</button><button onClick={onClose}>{t('Cancel')}</button><button className="primary" disabled={!preview} onClick={apply}>{t('Apply alignment')}</button></footer>
  </div>{previewOpen && preview && proposal?.reference.blueprint && <BlueprintAlignmentPreview current={preview} reference={proposal.reference.blueprint} currentName={floor.name} referenceName={proposal.reference.name} onClose={()=>setPreviewOpen(false)} onApply={apply} />}</div>;
}
