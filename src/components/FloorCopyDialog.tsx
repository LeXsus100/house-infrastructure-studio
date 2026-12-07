import { useState } from 'react';
import { Copy, X } from 'lucide-react';
import type { ProjectSnapshot, Selection } from '../../shared/types';
import { floorCopyError } from '../lib/floorCopy';
import { useI18n } from '../lib/i18n';

export function FloorCopyDialog({project,selection,onCopy,onClose}:{project:ProjectSnapshot;selection:Selection;onCopy:(ids:string[],createChimneyRisers:boolean)=>void;onClose:()=>void}) {
  const {t}=useI18n();const [targets,setTargets]=useState<string[]>([]);
  const [autoRisers,setAutoRisers]=useState(true);const hasChimney=selection.type==='device'&&project.devices.some(device=>selection.ids.includes(device.id)&&device.typeId==='chimney');
  return <div className="modal-backdrop" onMouseDown={(event)=>event.target===event.currentTarget&&onClose()}><form className="floor-copy-dialog" role="dialog" aria-modal="true" aria-label={t('Copy to floors…')} onKeyDown={(event)=>{event.stopPropagation();if(event.key==='Escape')onClose();}} onSubmit={(event)=>{event.preventDefault();if(targets.length)onCopy(targets,autoRisers);}}>
    <header><h2><Copy size={19}/>{t('Copy to floors…')}</h2><button type="button" autoFocus aria-label={t('Close')} onClick={onClose}><X size={17}/></button></header>
    <p>{t('Keep the same X–Y location. Height stays relative to each level.')}</p>
    <div className="floor-copy-options">{[...project.floors].sort((a,b)=>b.elevationMm-a.elevationMm).map((floor)=>{const error=floorCopyError(project,selection,floor.id);return <label key={floor.id} className={error?'unavailable':''}><input type="checkbox" disabled={!!error} checked={targets.includes(floor.id)} onChange={(event)=>setTargets((current)=>event.target.checked?[...current,floor.id]:current.filter((id)=>id!==floor.id))}/><span><strong>{floor.name}</strong><small>{error?t(error):`${t('Elevation')} ${floor.elevationMm/1000} m`}</small></span></label>;})}</div>
    {hasChimney&&<label className="check-row" title={t('Adjacent levels only')}><input type="checkbox" checked={autoRisers} onChange={event=>setAutoRisers(event.target.checked)}/>{t('Create centred chimney risers')}</label>}
    <footer><button type="button" onClick={onClose}>{t('Cancel')}</button><button className="primary" disabled={!targets.length} type="submit">{t('Copy selection')}</button></footer>
  </form></div>;
}
