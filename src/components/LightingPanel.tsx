import { AlertTriangle, ArrowLeft, Cable, Lightbulb, ToggleLeft } from 'lucide-react';
import type { ProjectSnapshot } from '../../shared/types';
import type { LightingNetworkAnalysis } from '../lib/lightingNetwork';
import { useI18n } from '../lib/i18n';

interface Props {
  project: ProjectSnapshot;
  activeFloorId: string;
  showAllFloors: boolean;
  analysis: LightingNetworkAnalysis;
  selectedLightId?: string;
  onSelectLight: (id: string) => void;
  onLocateIssue: (deviceId?: string, routeId?: string) => void;
  onReturnToEditor: () => void;
}
export function LightingPanel({ project, activeFloorId, showAllFloors, analysis, selectedLightId, onSelectLight, onLocateIssue, onReturnToEditor }: Props) {
  const { t } = useI18n(); const deviceById = new Map(project.devices.map((device) => [device.id, device]));
  const scopedLights = analysis.lightIds.map((id) => deviceById.get(id)).filter((item) => !!item && (showAllFloors || item.floorId === activeFloorId));
  const scopedSwitches = analysis.switchIds.map((id) => deviceById.get(id)).filter((item) => !!item && (showAllFloors || item.floorId === activeFloorId));
  const scopedDeviceIds = new Set([...scopedLights, ...scopedSwitches].map((item) => item!.id));
  const scopedRouteIds = new Set(project.routes.filter((route) => showAllFloors || route.floorId === activeFloorId).map((route) => route.id));
  const scopedIssues = showAllFloors ? analysis.issues : analysis.issues.filter((issue) => !!issue.deviceId && scopedDeviceIds.has(issue.deviceId) || issue.routeIds.some((id) => scopedRouteIds.has(id)) || !!issue.deviceId && deviceById.get(issue.deviceId)?.accessibleFloorIds?.includes(activeFloorId));
  const selected = selectedLightId ? deviceById.get(selectedLightId) : undefined; const controls = selected ? (analysis.controlsByLight[selected.id] ?? []).map((id) => deviceById.get(id)).filter(Boolean) : [];

  return <aside className="properties-panel lighting-panel">
    <div className="panel-heading lighting-panel-heading"><span><strong>{t('Lighting continuity')}</strong><small>{t(showAllFloors ? 'Full house' : 'selected level')}</small></span><button className="lighting-return-button" onClick={onReturnToEditor}><ArrowLeft size={14} /><span>{t('Back to editor')}</span></button></div>
    <section className="lighting-summary"><div><Lightbulb size={17} /><strong>{scopedLights.length}</strong><span>{t('Light points')}</span></div><div><ToggleLeft size={17} /><strong>{scopedSwitches.length}</strong><span>{t('Light switches')}</span></div><div className={scopedIssues.length ? 'warning' : 'ok'}><AlertTriangle size={17} /><strong>{scopedIssues.length}</strong><span>{t('Connection issues')}</span></div></section>
    <section className="panel-section lighting-audit"><h3>{t('Connection audit')}</h3>{!scopedIssues.length ? <p className="lighting-ok">{t(showAllFloors ? 'No lighting wiring issues in the full house.' : 'No lighting wiring issues on this level.')}</p> : scopedIssues.map((issue) => <button key={issue.id} onClick={() => onLocateIssue(issue.deviceId, issue.routeIds[0])}><AlertTriangle size={14} /><span><strong>{issue.kind === 'route' ? t('Cable continuity') : t(issue.kind)}</strong><small>{t(issue.message)}</small></span></button>)}</section>
    <section className="panel-section lighting-point-list"><h3>{t('Light points')}</h3><p>{t('Select a light point to identify every switch with documented cable continuity.')}</p>{scopedLights.map((light) => { const count = analysis.controlsByLight[light!.id]?.length ?? 0; return <button key={light!.id} className={selectedLightId === light!.id ? 'active' : ''} onClick={() => onSelectLight(light!.id)}><Lightbulb size={15} /><span><strong>{light!.name}</strong><small>{count ? `${count} ${t(count === 1 ? 'controlling switch' : 'controlling switches')}` : t('No controlling switch')}</small></span></button>; })}{!scopedLights.length && <p className="muted">{t(showAllFloors ? 'No light points in the full house.' : 'No light points on this level.')}</p>}</section>
    {selected && <section className="panel-section lighting-control-result"><h3>{selected.name}</h3><div className="lighting-trace"><Cable size={16} /><span>{t('Controlling switches blink red in the 3D view.')}</span></div>{controls.length ? controls.map((device) => <button key={device!.id} onClick={() => onLocateIssue(device!.id)}><ToggleLeft size={15} /><span><strong>{device!.name}</strong><small>{project.floors.find((floor) => floor.id === device!.floorId)?.name}</small></span></button>) : <p className="warning-text">{t('No complete switch-to-light cable path is documented.')}</p>}</section>}
  </aside>;
}
