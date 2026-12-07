import { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, Armchair, Box, Camera, Check, ChevronRight, CircuitBoard, Fan, Flame, Grid2X2, Network, Pipette, PlugZap, Plus, Search, Shield, Square, Thermometer, Wifi, X } from 'lucide-react';
import type { AssociationType, DeviceType, MountingFace, ProjectSnapshot } from '../../shared/types';
import { catalogueVariantRows, deviceCatalogueGroups, furnitureZone } from '../lib/deviceCatalogue';
import { useI18n } from '../lib/i18n';
import { ObjectPreview3D } from './ObjectPreview3D';

const icons:Record<string,typeof PlugZap>={electrical:PlugZap,lighting:PlugZap,data:Network,wifi:Wifi,security:Shield,cctv:Camera,hvac:Fan,heating:Flame,plumbing:Pipette,sensors:Thermometer,automation:CircuitBoard,furniture:Armchair,generic:Box,custom:Square};
const associations:AssociationType[]=['wall','floor','ceiling','free'];
const labels:Record<AssociationType,string>={wall:'Wall',floor:'Floor',ceiling:'Ceiling',free:'Free-standing'};

export function DeviceCatalogueSidebar({project,selected,onChoose,onBack,onCustom}:{project:ProjectSnapshot;selected?:DeviceType;onChoose:(type:DeviceType)=>void;onBack:()=>void;onCustom:()=>void}){
  const {t}=useI18n();const [groupId,setGroupId]=useState<string>(),[query,setQuery]=useState(''),[preview,setPreview]=useState<DeviceType>();
  const groups=useMemo(()=>deviceCatalogueGroups(project.deviceTypes,project.categories),[project.deviceTypes,project.categories]);
  const group=groups.find(g=>g.id===groupId),search=query.trim().toLocaleLowerCase();
  const shown=search?groups.flatMap(g=>g.types.filter(type=>`${type.name} ${t(type.name)} ${g.name} ${t(g.name)}`.toLocaleLowerCase().includes(search)).map(type=>({type,group:g}))):(group?.types??[]).map(type=>({type,group:group!}));
  const current=selected&&groups.some(g=>g.types.some(type=>type.id===selected.id))?selected:undefined;
  const canGoToCategories=!!groupId||!!query;
  const goBack=()=>{if(canGoToCategories){setGroupId(undefined);setQuery('');}else onBack();};
  const rows=catalogueVariantRows(shown.map(item=>item.type));
  return <aside className="left-sidebar device-catalogue-sidebar" aria-label={t('Devices & furniture')}>
    <header className="device-catalogue-heading"><button type="button" title={t(canGoToCategories?'Back to device categories':'Back to creation tools')} aria-label={t(canGoToCategories?'Back to device categories':'Back to creation tools')} onClick={goBack}><ArrowLeft size={17}/></button><strong>{t('Devices & furniture')}</strong><button type="button" title={t('Create custom device')} aria-label={t('Create custom device')} onClick={onCustom}><Plus size={17}/></button></header>
    <label className="catalogue-search"><Search size={15}/><input aria-label={t('Search catalogue')} placeholder={t('Search catalogue…')} value={query} onChange={event=>setQuery(event.target.value)}/>{query&&<button type="button" aria-label={t('Clear search')} onClick={()=>setQuery('')}><X size={14}/></button>}</label>
    <div className="device-catalogue-body">
      {!group&&!search?<nav className="catalogue-category-menu" aria-label={t('Device categories')}>{groups.map(g=>{const Icon=icons[g.service]??Box;return <button key={g.id} type="button" onClick={()=>setGroupId(g.id)}><Icon size={17}/><span>{t(g.name)}</span><small>{g.types.length}</small><ChevronRight size={14}/></button>;})}</nav>:<>
        <div className="device-category-heading"><button type="button" title={t('All categories')} aria-label={t('All categories')} onClick={()=>{setGroupId(undefined);setQuery('');}}><Grid2X2 size={15}/></button><strong>{search?t('Search results'):t(group!.name)}</strong><small>{shown.length}</small></div>
        <div className="device-choice-list">{rows.map((row,index)=>{const type=row.types[0],g=shown.find(item=>item.type.id===type.id)!.group;const Icon=icons[g.service]??Box,active=current?.id===type.id,zone=type.family==='furniture'?furnitureZone(type.id):undefined;return <div key={row.id}>
          {!search&&zone&&(index===0||furnitureZone(rows[index-1].types[0].id)!==zone)&&<h3>{t(zone)}</h3>}
          {row.types.length>1?<div className="device-environment-row"><Icon size={16}/><strong>{t(row.label)}</strong><div>{row.types.map((variant,i)=><button type="button" key={variant.id} className={current?.id===variant.id?'active':''} aria-pressed={current?.id===variant.id} title={t(i===0?'Indoor':'Outdoor')} aria-label={`${t(row.label)} · ${t(i===0?'Indoor':'Outdoor')}`} onClick={()=>onChoose(variant)}>{i===0?'IN':'OUT'}</button>)}</div></div>:
          <button type="button" className={active?'device-choice active':'device-choice'} aria-pressed={active} onClick={()=>onChoose(type)}><Icon size={16}/><span><strong>{t(type.name)}</strong>{search&&<small>{t(g.name)}</small>}</span>{active&&<Check size={14}/>}</button>
          }
        </div>;})}{!shown.length&&<p className="empty-state compact">{t('No matching devices.')}</p>}</div>
      </>}
    </div>
    {current&&<section className="catalogue-placement"><div><strong>{t('Placement')}</strong><button type="button" title={t('3D placement preview')} onClick={()=>setPreview(current)}><Box size={14}/>{t('Preview')}</button></div><p>{t(current.name)}</p><small>{current.defaultDimensions.width/10} × {current.defaultDimensions.height/10} × {current.defaultDimensions.depth/10} cm</small><div className="catalogue-mount-options">{associations.map(association=><button type="button" key={association} aria-pressed={current.defaultAssociation===association} className={current.defaultAssociation===association?'active':''} onClick={()=>onChoose({...current,defaultAssociation:association})}>{t(labels[association])}</button>)}</div></section>}
    {preview&&createPortal(<PlacementPreview key={preview.id} type={preview} onClose={()=>setPreview(undefined)} onConfirm={type=>{onChoose(type);setPreview(undefined);}}/>,document.body)}
  </aside>;
}

function PlacementPreview({type,onClose,onConfirm}:{type:DeviceType;onClose:()=>void;onConfirm:(type:DeviceType)=>void}){
  const {t}=useI18n();const [backFace,setBackFace]=useState<MountingFace>(type.defaultBackFace);
  return <div className="modal-backdrop catalogue-preview-backdrop" onMouseDown={event=>event.target===event.currentTarget&&onClose()}><div className="catalogue-preview-dialog" role="dialog" aria-modal="true" aria-label={t('3D placement preview')} onKeyDown={event=>{event.stopPropagation();if(event.key==='Escape')onClose();}}><header><strong>{t(type.name)}</strong><button type="button" autoFocus aria-label={t('Close')} onClick={onClose}><X size={17}/></button></header><ObjectPreview3D type={type} color={type.defaultDisplayColor??'#788b93'} backFace={backFace} ports={type.defaultPorts} onBackFaceChange={setBackFace}/><footer><button type="button" onClick={onClose}>{t('Cancel')}</button><button type="button" className="primary" onClick={()=>onConfirm({...type,defaultBackFace:backFace})}>{t('Use for placement')}</button></footer></div></div>;
}
