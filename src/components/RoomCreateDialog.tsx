import { useState } from 'react';
import { Square, X } from 'lucide-react';
import type { RoomCategory } from '../../shared/types';
import { useI18n } from '../lib/i18n';

export interface NewRoomDetails { name:string; description:string; categoryId?:string }
export function RoomCreateDialog({suggestedName,areaMm2,categories,onCreate,onClose}:{suggestedName:string;areaMm2:number;categories:RoomCategory[];onCreate:(details:NewRoomDetails)=>void;onClose:()=>void}){
  const {t}=useI18n();const [name,setName]=useState(suggestedName),[description,setDescription]=useState(''),[categoryId,setCategoryId]=useState('');
  return <div className="modal-backdrop" onMouseDown={event=>event.target===event.currentTarget&&onClose()}><form className="floor-copy-dialog room-create-dialog" role="dialog" aria-modal="true" aria-label={t('Create room')} onKeyDown={event=>{event.stopPropagation();if(event.key==='Escape')onClose();}} onSubmit={event=>{event.preventDefault();if(name.trim())onCreate({name:name.trim(),description:description.trim(),categoryId:categoryId||undefined});}}>
    <header><h2><Square size={19}/>{t('Create room')}</h2><button type="button" aria-label={t('Close')} onClick={onClose}><X size={17}/></button></header>
    <p>{(areaMm2/1e6).toFixed(2)} m²</p>
    <label className="field"><span>{t('Room name')}</span><input autoFocus required maxLength={200} value={name} onFocus={event=>event.currentTarget.select()} onChange={event=>setName(event.target.value)}/></label>
    <label className="field"><span>{t('Description')}</span><textarea rows={2} value={description} onChange={event=>setDescription(event.target.value)}/></label>
    {categories.length>0&&<label className="field"><span>{t('Category')}</span><select value={categoryId} onChange={event=>setCategoryId(event.target.value)}><option value="">{t('Uncategorized')}</option>{categories.map(category=><option key={category.id} value={category.id}>{category.name}</option>)}</select></label>}
    <footer><button type="button" onClick={onClose}>{t('Cancel')}</button><button type="submit" className="primary" disabled={!name.trim()}>{t('Create room')}</button></footer>
  </form></div>;
}
