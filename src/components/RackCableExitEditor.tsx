import { Cable, Move } from 'lucide-react';
import type { PointerEvent } from 'react';
import type { MountingFace, RackCableExit } from '../../shared/types';
import { useI18n } from '../lib/i18n';
import { DraftNumberInput } from './DraftNumberInput';

const FACES: MountingFace[] = ['front', 'back', 'left', 'right', 'top', 'bottom'];

interface Props {
  value: RackCableExit;
  rackSize: { width: number; height: number; depth: number };
  onChange: (value: RackCableExit) => void;
}

const clamp = (value: number, minimum: number, maximum: number) => Math.max(minimum, Math.min(maximum, value));

/** Shared cabinet opening used by every route entering or leaving the rack. */
export function RackCableExitEditor({ value, rackSize, onChange }: Props) {
  const { t } = useI18n();
  const faceWidth = value.face === 'left' || value.face === 'right' ? rackSize.depth : rackSize.width;
  const faceHeight = value.face === 'top' || value.face === 'bottom' ? rackSize.depth : rackSize.height;
  const markerWidth = clamp(value.widthMm / Math.max(1, faceWidth) * 100, 5, 72);
  const markerHeight = clamp(value.heightMm / Math.max(1, faceHeight) * 100, 5, 72);
  const setPositionFromPointer = (event: PointerEvent<HTMLButtonElement>) => {
    const bounds = event.currentTarget.getBoundingClientRect();
    const horizontal = clamp(((event.clientX - bounds.left) / bounds.width) * 2 - 1, -1, 1);
    const vertical = clamp((1 - (event.clientY - bounds.top) / bounds.height) * 2 - 1, -1, 1);
    onChange({ ...value, horizontal, vertical });
  };

  return <section className="rack-cable-exit-editor">
    <header><i><Cable size={17} /></i><span><strong>{t('Managed cable exit')}</strong><small>{t('Every house-facing rack route passes through this shared opening before continuing toward the building.')}</small></span></header>
    <div className="rack-exit-layout">
      <div className="rack-exit-face-column">
        <span className="rack-exit-label">{t('Cabinet face')}</span>
        <div className="rack-exit-face-picker" role="group" aria-label={t('Cable exit face')}>{FACES.map((face) => <button type="button" key={face} className={value.face === face ? 'active' : ''} aria-pressed={value.face === face} onClick={() => onChange({ ...value, face })}>{t(face)}</button>)}</div>
        <small>{t('Choose the cabinet side where managed cables leave the rack.')}</small>
      </div>
      <div className="rack-exit-position-column">
        <div className="rack-exit-label"><span>{t('Opening position')}</span><small>{t('Click the face to place it approximately.')}</small></div>
        <button type="button" className="rack-exit-position-pad" aria-label={t('Set cable exit position')} onPointerDown={setPositionFromPointer}>
          <span className="rack-exit-pad-grid" />
          <i style={{ left: `${(value.horizontal + 1) * 50}%`, top: `${(1 - value.vertical) * 50}%`, width: `${markerWidth}%`, height: `${markerHeight}%` }}><Move size={13} /></i>
        </button>
      </div>
      <div className="rack-exit-controls">
        <label><span>{t('Horizontal position')}</span><output>{Math.round(value.horizontal * 100)}%</output><input type="range" min={-100} max={100} step={1} value={Math.round(value.horizontal * 100)} onChange={(event) => onChange({ ...value, horizontal: Number(event.target.value) / 100 })} /></label>
        <label><span>{t('Vertical position')}</span><output>{Math.round(value.vertical * 100)}%</output><input type="range" min={-100} max={100} step={1} value={Math.round(value.vertical * 100)} onChange={(event) => onChange({ ...value, vertical: Number(event.target.value) / 100 })} /></label>
      </div>
      <div className="rack-exit-dimensions">
        <label className="field"><span>{t('Opening width')}</span><span className="input-with-suffix"><DraftNumberInput min={1} step={1} value={value.widthMm / 10} onCommit={(widthCm) => onChange({ ...value, widthMm: Math.max(10, Math.round(widthCm * 10)) })} /><em>cm</em></span></label>
        <label className="field"><span>{t('Opening height')}</span><span className="input-with-suffix"><DraftNumberInput min={1} step={1} value={value.heightMm / 10} onCommit={(heightCm) => onChange({ ...value, heightMm: Math.max(10, Math.round(heightCm * 10)) })} /><em>cm</em></span></label>
        <label className="field help-target" data-help={t('Length of the managed lead outside the cabinet. Increase it when the opening must guide cables closer to a nearby wall, floor, or ceiling.')}><span>{t('Cable-management depth')}</span><span className="input-with-suffix"><DraftNumberInput min={0} step={1} value={value.managementDepthMm / 10} onCommit={(depthCm) => onChange({ ...value, managementDepthMm: Math.max(0, Math.round(depthCm * 10)) })} /><em>cm</em></span></label>
      </div>
    </div>
  </section>;
}
