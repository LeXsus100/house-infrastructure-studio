import { useState } from 'react';
import { parseNumericDraft } from '../lib/numericDraft';
import { useI18n } from '../lib/i18n';

export function OpeningWidthDialog({ widthMm,onConfirm }: { widthMm:number;onConfirm:(widthMm:number)=>void }) {
  const {t}=useI18n();const [value,setValue]=useState(String(widthMm/1000));const width=parseNumericDraft(value,.05,30);
  return <div className="modal-backdrop opening-width-backdrop"><form className="opening-width-input" role="dialog" aria-modal="true" aria-label={t('Opening width')} onSubmit={(event)=>{event.preventDefault();if(width!=null)onConfirm(Math.round(width*1000));}}>
    <label><span>{t('Width')}</span><span className="input-with-suffix"><input autoFocus aria-label={t('Opening width')} inputMode="decimal" value={value} onFocus={(event)=>event.currentTarget.select()} onChange={(event)=>setValue(event.target.value)} onKeyDown={(event)=>{if(event.key==='Escape'){event.preventDefault();onConfirm(widthMm);}}} /><em>m</em></span><small>↵</small></label>
  </form></div>;
}
