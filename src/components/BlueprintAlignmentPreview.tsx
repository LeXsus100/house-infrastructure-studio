import { useEffect, useId, useRef, useState } from 'react';
import { Maximize, Minus, Plus, X } from 'lucide-react';
import type { FloorBlueprint } from '../../shared/types';
import { blueprintOverlayBounds } from '../lib/blueprint';
import { useI18n } from '../lib/i18n';
import { useBlueprintNavigation } from './useBlueprintNavigation';

export function BlueprintAlignmentPreview({ current, reference, currentName, referenceName, onClose, onApply }: {
  current: FloorBlueprint; reference: FloorBlueprint; currentName: string; referenceName: string; onClose: () => void; onApply: () => void;
}) {
  const { t } = useI18n();
  const [zoom, setZoom] = useState(1);
  const [opacity, setOpacity] = useState(.65);
  const navigation = useBlueprintNavigation(zoom, setZoom, true, .5, 8);
  const [frame, setFrame] = useState({ width: 1000, height: 600 });
  const dialog = useRef<HTMLDivElement>(null);
  const filterId = useId().replace(/:/g,'');
  const bounds = blueprintOverlayBounds(current, reference);
  const fitWidth = Math.min(frame.width, frame.height * bounds.width / bounds.height);
  useEffect(() => {
    dialog.current?.focus();
    const element = navigation.current; if (!element) return;
    const measure = () => setFrame({ width: Math.max(1,element.clientWidth), height: Math.max(1,element.clientHeight) });
    const observer = new ResizeObserver(measure); observer.observe(element); measure();
    return () => observer.disconnect();
  }, [navigation]);
  const fit = () => { setZoom(1); if (navigation.current) { navigation.current.scrollLeft=0; navigation.current.scrollTop=0; } };
  return <div className="modal-backdrop alignment-preview-backdrop" onMouseDown={(event) => { if (event.target===event.currentTarget) onClose(); }}>
    <div ref={dialog} tabIndex={-1} className="alignment-preview-dialog" role="dialog" aria-modal="true" aria-label={t('Alignment preview')} onKeyDown={(event)=>{if(event.key==='Escape'){event.preventDefault();event.stopPropagation();onClose();}}}>
      <header><strong>{t('Alignment preview')}</strong><button aria-label={t('Close preview')} title={t('Close preview')} onClick={onClose}><X size={16} /></button></header>
      <div className="alignment-preview-toolbar">
        <div className="alignment-preview-zoom"><button aria-label={t('Zoom out')} title={t('Zoom out')} onClick={()=>setZoom((value)=>Math.max(.5,value/1.25))}><Minus size={16} /></button><output>{Math.round(zoom*100)}%</output><button aria-label={t('Zoom in')} title={t('Zoom in')} onClick={()=>setZoom((value)=>Math.min(8,value*1.25))}><Plus size={16} /></button><button onClick={fit}><Maximize size={15} />{t('Fit preview')}</button></div>
        <label className="alignment-preview-blend"><span>{t('Current level opacity')}</span><input aria-label={t('Current level opacity')} type="range" min="0" max="1" step=".01" value={opacity} onChange={(event)=>setOpacity(Number(event.target.value))} /><output>{Math.round(opacity*100)}%</output></label>
      </div>
      <div className="alignment-preview-legend"><span><i className="reference" />{t('Reference level')}: <strong>{referenceName}</strong></span><span><i className="current" />{t('Current level')}: <strong>{currentName}</strong></span><small>{t('Scroll to zoom · middle-drag to pan')}</small></div>
      <div ref={navigation} className="alignment-preview-viewport" aria-label={t('Interactive alignment preview')}>
        <div className="alignment-preview-canvas" style={{width:fitWidth*zoom,height:fitWidth*zoom*bounds.height/bounds.width}}>
          <svg viewBox={`${bounds.x} ${bounds.z} ${bounds.width} ${bounds.height}`} aria-label={t('Overlaid blueprints')}>
            <defs><filter id={`${filterId}-reference`} colorInterpolationFilters="sRGB"><feColorMatrix type="matrix" values="0.35 0 0 0 0.65 0 0.75 0 0 0.25 0 0 0.85 0 0.15 0 0 0 1 0" /></filter><filter id={`${filterId}-current`} colorInterpolationFilters="sRGB"><feColorMatrix type="matrix" values="0.95 0 0 0 0.05 0 0.6 0 0 0.4 0 0 0.25 0 0.75 0 0 0 1 0" /></filter></defs>
            <image href={reference.dataUrl} width={reference.naturalWidth} height={reference.naturalHeight} filter={`url(#${filterId}-reference)`} />
            <image href={current.dataUrl} width={current.naturalWidth} height={current.naturalHeight} transform={`matrix(${bounds.matrix.join(' ')})`} opacity={opacity} filter={`url(#${filterId}-current)`} style={{mixBlendMode:'multiply'}} />
          </svg>
        </div>
      </div>
      <footer><span>{t('Preview only. Your matching points are unchanged.')}</span><button onClick={onClose}>{t('Back to matching points')}</button><button className="primary" onClick={onApply}>{t('Apply alignment')}</button></footer>
    </div>
  </div>;
}
