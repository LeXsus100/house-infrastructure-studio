import { useMemo, useState, type ReactNode } from 'react';
import {
  ArrowRight, Cable, CheckCircle2, CircleAlert, Info, Lightbulb,
  LocateFixed, Network, Route as RouteIcon, Sparkles, Wrench, X, type LucideIcon
} from 'lucide-react';
import type { ProjectSnapshot, Route } from '../../shared/types';
import { findJunctionDiagnostics, findOverlengthCables, findRiserDiagnostics, findUnconnectedDevices } from '../lib/diagnostics';
import { findRouteIntersections, routeLength } from '../lib/geometry';
import { useI18n } from '../lib/i18n';
import type { LightingNetworkAnalysis, LightingNetworkIssue } from '../lib/lightingNetwork';
import type { RouteLayoutIssue } from '../lib/routeLayout';

interface Props {
  project: ProjectSnapshot;
  lightingAnalysis: LightingNetworkAnalysis;
  routeLayoutIssues: RouteLayoutIssue[];
  onReviewIntersections: (intersectionId?: string) => void;
  onReviewRouteLayout: (issueId?: string) => void;
  onFocusDevice: (deviceId: string) => void;
  onFocusRoute: (routeId: string) => void;
  onOpenLighting: () => void;
  onClose: () => void;
}

type Section = 'routes' | 'connections' | 'lighting';
type DiagnosticTone = 'danger' | 'warning' | 'opportunity' | 'clear';

export function DiagnosticsDialog({ project, lightingAnalysis, routeLayoutIssues, onReviewIntersections, onReviewRouteLayout, onFocusDevice, onFocusRoute, onOpenLighting, onClose }: Props) {
  const { t } = useI18n();
  const preferences = project.preferences;
  const intersections = useMemo(() => findRouteIntersections(project.routes, preferences.routeOverlapPriorities, preferences.routeSeparationMm, preferences.routeDiameterMm), [project.routes, preferences.routeOverlapPriorities, preferences.routeSeparationMm, preferences.routeDiameterMm]);
  const riserDiagnostics = useMemo(() => findRiserDiagnostics(project), [project]);
  const junctionDiagnostics = useMemo(() => findJunctionDiagnostics(project), [project]);
  const unconnectedDevices = useMemo(() => findUnconnectedDevices(project), [project]);
  const overlengthCables = useMemo(() => findOverlengthCables(project), [project]);

  const routeIssueCount = intersections.length + overlengthCables.length + routeLayoutIssues.length;
  const connectionIssueCount = riserDiagnostics.length + junctionDiagnostics.length + unconnectedDevices.length;
  const lightingIssueCount = lightingAnalysis.issues.length;
  const [section, setSection] = useState<Section>(routeIssueCount ? 'routes' : connectionIssueCount ? 'connections' : lightingIssueCount ? 'lighting' : 'routes');

  const navigation = [
    { id: 'routes' as const, label: 'Routes & clearances', description: 'Clearances, layouts, and cable length', icon: RouteIcon, count: routeIssueCount },
    { id: 'connections' as const, label: 'Connections & continuity', description: 'Missing links and unattached devices', icon: Network, count: connectionIssueCount },
    { id: 'lighting' as const, label: 'Lighting', description: 'Switch and light tracing', icon: Lightbulb, count: lightingIssueCount }
  ];

  const floorName = (floorId?: string) => project.floors.find((floor) => floor.id === floorId)?.name ?? t('Unknown level');
  const routeById = (routeId?: string) => project.routes.find((route) => route.id === routeId);
  const routeLengthMm = (route: Route) => routeLength(route, preferences.routeBendRadiusMm?.[route.serviceCategory] ?? 0, project.walls.filter((wall) => route.wallIds.includes(wall.id)));
  const locateLightingIssue = (issue: LightingNetworkIssue) => {
    if (issue.deviceId) onFocusDevice(issue.deviceId);
    else if (issue.routeIds[0]) onFocusRoute(issue.routeIds[0]);
  };

  return <div className="modal-backdrop diagnostics-backdrop" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
    <div className="settings-dialog settings-dialog-structured diagnostics-dialog" role="dialog" aria-modal="true" aria-label={t('Project diagnostics')}>
      <header>
        <div><strong>{t('Project diagnostics')}</strong></div>
        <button aria-label={t('Close diagnostics')} onClick={onClose}><X size={17} /></button>
      </header>
      <div className="settings-layout diagnostics-layout">
        <nav aria-label={t('Diagnostic sections')}>
          <div className="settings-nav-group-label">{t('Project checks')}</div>
          {navigation.map(({ id, label, description, icon: Icon, count }) => <button key={id} className={section === id ? 'active' : ''} onClick={() => setSection(id)}>
            <Icon size={17} />
            <span><strong>{t(label)}</strong><small>{t(description)}</small></span>
            <em className={count ? 'has-findings' : 'clear'} aria-label={`${count} ${t(count === 1 ? 'finding' : 'findings')}`}>{count || <CheckCircle2 size={13} />}</em>
          </button>)}
        </nav>

        <div className="settings-pages diagnostics-pages">
          {section === 'routes' && <section className="settings-page">
            <DiagnosticsHeading icon={RouteIcon} title={t('Routes & clearances')} description={t('Separate installation problems from optional route improvements, then inspect each result in context.')} />
            <DiagnosticStats items={[
              { value: intersections.length, label: t('Clearance issues'), tone: intersections.length ? 'danger' : 'clear' },
              { value: routeLayoutIssues.length, label: t('Layout proposals'), tone: routeLayoutIssues.length ? 'opportunity' : 'clear' },
              { value: overlengthCables.length, label: t('Long cable runs'), tone: overlengthCables.length ? 'warning' : 'clear' }
            ]} />

            <DiagnosticGroup icon={Sparkles} title={t('Coordinated layout opportunities')} description={t('Optional proposals that can reduce bends or conflicts across several routes.')} count={routeLayoutIssues.length} empty={t('No coordinated route improvements are currently available.')}>
              {routeLayoutIssues.map((item) => {
                const turnsRemoved = Math.max(0, item.current.turns - item.proposed.turns);
                const conflictsRemoved = Math.max(0, item.current.conflicts - item.proposed.conflicts);
                return <DiagnosticIssueCard key={item.id} icon={Sparkles} tone="opportunity" badge={t('Optional improvement')}
                  title={`${t('Coordinate')} ${item.affectedRouteIds.length} ${t('routes')}`}
                  summary={t('A coordinated reroute can simplify this group without introducing more conflicts.')}
                  why={t('Several nearby routes currently create avoidable bends or force one another away from a direct path.')}
                  solution={t('Compare the current and proposed 3D layouts. Nothing changes until you choose Apply.')}
                  meta={[floorName(item.floorId), item.affectedRouteNames.join(', '), `${turnsRemoved} ${t('turns removed')}`, `${conflictsRemoved} ${t('conflicts removed')}`, `${t('Proposed length')}: ${(item.proposed.lengthMm / 1000).toFixed(2)} m`]}
                  action={t('Compare in 3D')} onAction={() => onReviewRouteLayout(item.id)} />;
              })}
            </DiagnosticGroup>

            <DiagnosticGroup icon={CircleAlert} title={t('Physical clearance')} description={t('Routes that overlap or pass closer than the configured separation.')} count={intersections.length} empty={t('Every route meets the configured clearance rules.')}>
              {intersections.map((item) => {
                const first = routeById(item.routeAId); const second = routeById(item.routeBId);
                const highPriority = item.severity >= 4;
                return <DiagnosticIssueCard key={item.id} icon={CircleAlert} tone={highPriority ? 'danger' : 'warning'} badge={t(highPriority ? 'High priority' : 'Needs review')}
                  title={`${first?.name ?? item.routeAId} × ${second?.name ?? item.routeBId}`}
                  summary={t('The required route clearance is not maintained at this point.')}
                  why={t('Routes that overlap or pass too close cannot be installed as drawn and may violate the project separation rules.')}
                  solution={t('Inspect the highlighted crossing and compare the proposed clearance path.')}
                  meta={[floorName(first?.floorId ?? second?.floorId), `${t('Position')}: X ${(item.point.x / 1000).toFixed(2)} m · Y ${(item.point.z / 1000).toFixed(2)} m · Z ${(item.point.y / 1000).toFixed(2)} m`]}
                  action={t('Inspect crossing')} onAction={() => onReviewIntersections(item.id)} />;
              })}
            </DiagnosticGroup>

            <DiagnosticGroup icon={Cable} title={t('Cable run length')} description={t('Cable runs above the 10 m planning target plus 1 m field tolerance.')} count={overlengthCables.length} empty={t('Every cable run is within the 10 m target plus 1 m tolerance.')}>
              {overlengthCables.map((route) => <DiagnosticIssueCard key={route.id} icon={Cable} tone="warning" badge={t('Check run length')}
                title={route.name}
                summary={<>{t('Calculated length')}: <strong>{(routeLengthMm(route) / 1000).toFixed(2)} m</strong> · {t('planning limit')} 11.00 m</>}
                why={t('A long uninterrupted run can be harder to install, test, replace, and document.')}
                solution={t('Inspect the route and decide whether to shorten it or add an accessible junction or device.')}
                meta={[floorName(route.floorId), t(route.serviceCategory), t(route.installationMethod)]}
                action={t('Locate in model')} onAction={() => onFocusRoute(route.id)} />)}
            </DiagnosticGroup>
          </section>}

          {section === 'connections' && <section className="settings-page">
            <DiagnosticsHeading icon={Network} title={t('Connections & continuity')} description={t('Find incomplete links, ambiguous junctions, and technical devices that are not connected to a route.')} />
            <DiagnosticStats items={[
              { value: riserDiagnostics.length, label: t('Riser issues'), tone: riserDiagnostics.length ? 'danger' : 'clear' },
              { value: junctionDiagnostics.length, label: t('Panel continuity'), tone: junctionDiagnostics.length ? 'warning' : 'clear' },
              { value: unconnectedDevices.length, label: t('Unconnected devices'), tone: unconnectedDevices.length ? 'warning' : 'clear' }
            ]} />

            <DiagnosticGroup icon={Network} title={t('Vertical service risers')} description={t('Checks that every route entering a riser continues on an adjacent floor with coherent flow.')} count={riserDiagnostics.length} empty={t('Every connected riser route is paired and directionally balanced.')}>
              {riserDiagnostics.map((item) => <DiagnosticIssueCard key={item.device.id} icon={Network} tone={item.unpairedRouteIds.length ? 'danger' : 'warning'} badge={t(item.unpairedRouteIds.length ? 'Continuity missing' : 'Flow needs review')}
                title={item.device.name}
                summary={<>{item.unpairedRouteIds.length ? `${item.unpairedRouteIds.length} ${t(item.unpairedRouteIds.length === 1 ? 'route has no adjacent-floor pair' : 'routes have no adjacent-floor pair')}` : t('Every route is paired')}{item.hasFlowDiscrepancy ? ` · ${t('Flow direction is missing or unbalanced')}` : ''}</>}
                why={t('Without an explicit floor-to-floor pair, the service cannot be traced continuously through the riser.')}
                solution={t('Open the riser, pair each route with its adjacent-floor continuation, and verify the flow direction.')}
                meta={[floorName(item.device.floorId), `${item.unpairedRouteIds.length} ${t('unpaired')}`]}
                action={t('Open riser')} onAction={() => onFocusDevice(item.device.id)} />)}
            </DiagnosticGroup>

            <DiagnosticGroup icon={Wrench} title={t('Panel and junction continuity')} description={t('Checks that incoming and outgoing routes have explicit correspondence and usable direction.')} count={junctionDiagnostics.length} empty={t('Every panel and junction route has an explicit incoming-to-outgoing correspondence.')}>
              {junctionDiagnostics.map((item) => <DiagnosticIssueCard key={item.device.id} icon={Wrench} tone="warning" badge={t('Correspondence incomplete')}
                title={item.device.name}
                summary={<>{item.unassignedRouteIds.length} {t('unassigned or duplicated')} · {item.invalidGroupIds.length} {t('incomplete groups')} · {item.undirectedRouteIds.length} {t('routes without one-way flow')}</>}
                why={t('The software cannot determine which incoming service continues through which outgoing route.')}
                solution={t('Open the device and assign every route once to a complete incoming-to-outgoing correspondence group.')}
                meta={[floorName(item.device.floorId), t(project.deviceTypes.find((type) => type.id === item.device.typeId)?.name ?? item.device.typeId)]}
                action={t('Open device')} onAction={() => onFocusDevice(item.device.id)} />)}
            </DiagnosticGroup>

            <DiagnosticGroup icon={LocateFixed} title={t('Devices without route attachments')} description={t('Technical devices currently placed in the model without any connected route.')} count={unconnectedDevices.length} empty={t('Every technical device has at least one route connection.')}>
              {unconnectedDevices.map((device) => <DiagnosticIssueCard key={device.id} icon={LocateFixed} tone="warning" badge={t('Confirm connection')}
                title={device.name}
                summary={t('No cable, pipe, or duct is attached to this device.')}
                why={t('An unattached technical device cannot be traced in service schedules or continuity checks.')}
                solution={t('Locate the device and connect its required services, or confirm that it is intentionally standalone.')}
                meta={[floorName(device.floorId), t(project.deviceTypes.find((type) => type.id === device.typeId)?.name ?? device.typeId), t(device.associationType)]}
                action={t('Locate in model')} onAction={() => onFocusDevice(device.id)} />)}
            </DiagnosticGroup>
          </section>}

          {section === 'lighting' && <section className="settings-page">
            <DiagnosticsHeading icon={Lightbulb} title={t('Lighting continuity')} description={t('Trace the documented path from every light switch to the light points it controls.')} />
            <DiagnosticStats items={[
              { value: lightingAnalysis.lightIds.length, label: t('Light points'), tone: 'clear' },
              { value: lightingAnalysis.switchIds.length, label: t('Light switches'), tone: 'clear' },
              { value: lightingIssueCount, label: t('Connection issues'), tone: lightingIssueCount ? 'warning' : 'clear' }
            ]} />
            <article className="diagnostics-lighting-card">
              <span className="diagnostics-lighting-icon"><Lightbulb size={21} /></span>
              <span><strong>{t('Inspect the lighting network visually')}</strong><small>{t('The dedicated view shows only relevant switches, lights, cables, panels, junctions, and risers in X-ray.')}</small></span>
              <button className="primary" onClick={onOpenLighting}>{t('Open lighting view')}<ArrowRight size={14} /></button>
            </article>
            <DiagnosticGroup icon={Lightbulb} title={t('Connection audit')} description={t('Incomplete switch-to-light paths and the connector that interrupts each path.')} count={lightingIssueCount} empty={t('No lighting continuity issues detected.')}>
              {lightingAnalysis.issues.map((issue) => {
                const device = issue.deviceId ? project.devices.find((item) => item.id === issue.deviceId) : undefined;
                const route = routeById(issue.routeIds[0]);
                const copy = lightingIssueCopy(issue);
                return <DiagnosticIssueCard key={issue.id} icon={Lightbulb} tone="warning" badge={t(copy.badge)}
                  title={device?.name ?? route?.name ?? t('Lighting connection')}
                  summary={t(copy.summary)} why={t(copy.why)} solution={t(copy.solution)}
                  meta={[floorName(device?.floorId ?? route?.floorId), issue.routeIds.length ? `${issue.routeIds.length} ${t(issue.routeIds.length === 1 ? 'related route' : 'related routes')}` : t('No attached route')]}
                  action={t('Locate in model')} onAction={() => locateLightingIssue(issue)} />;
              })}
            </DiagnosticGroup>
          </section>}
        </div>
      </div>
      <footer><span className="diagnostics-footer-note"><Info size={14} />{t('Diagnostics are read-only until you explicitly apply a proposed route solution.')}</span><button className="primary" onClick={onClose}>{t('Done')}</button></footer>
    </div>
  </div>;
}

function DiagnosticsHeading({ icon: Icon, title, description }: { icon: LucideIcon; title: string; description: string }) {
  return <div className="settings-page-heading diagnostics-page-heading"><i><Icon size={18} /></i><div><h2>{title}</h2><p>{description}</p></div></div>;
}

function DiagnosticStats({ items }: { items: Array<{ value: number; label: string; tone: DiagnosticTone }> }) {
  return <div className="diagnostic-stats">{items.map((item) => <span key={item.label} data-tone={item.tone}><strong>{item.value}</strong><small>{item.label}</small></span>)}</div>;
}

function DiagnosticGroup({ icon: Icon, title, description, count, empty, children }: { icon: LucideIcon; title: string; description: string; count: number; empty: string; children: ReactNode }) {
  return <article className="diagnostic-group">
    <header><i><Icon size={16} /></i><span><h3>{title}</h3><small>{description}</small></span><em data-state={count ? 'findings' : 'clear'}>{count || <CheckCircle2 size={13} />}</em></header>
    <div className="diagnostic-issue-list">{count ? children : <div className="diagnostic-empty"><CheckCircle2 size={18} /><strong>{empty}</strong></div>}</div>
  </article>;
}

function DiagnosticIssueCard({ icon: Icon, tone, badge, title, summary, why, solution, meta, action, onAction }: { icon: LucideIcon; tone: DiagnosticTone; badge: string; title: string; summary: ReactNode; why: string; solution: string; meta: ReactNode[]; action: string; onAction: () => void }) {
  const { t } = useI18n();
  return <div className="diagnostic-issue-card" data-tone={tone}>
    <i className="diagnostic-issue-icon"><Icon size={17} /></i>
    <div className="diagnostic-issue-content">
      <header><strong>{title}</strong><em>{badge}</em></header>
      <p>{summary}</p>
      <div className="diagnostic-guidance">
        <span><b>{t('Why it matters')}</b><small>{why}</small></span>
        <span><b>{t('Recommended next step')}</b><small>{solution}</small></span>
      </div>
      <div className="diagnostic-meta">{meta.filter(Boolean).map((item, index) => <span key={index}>{item}</span>)}</div>
    </div>
    <button className="diagnostic-issue-action" onClick={onAction}>{action}<ArrowRight size={13} /></button>
  </div>;
}

function lightingIssueCopy(issue: LightingNetworkIssue) {
  if (issue.kind === 'light') return { badge: 'Light point not traced', summary: 'No complete cable path reaches a light switch.', why: 'The project cannot identify which switch controls this light point.', solution: 'Inspect the light point and complete its cable path through any panel, junction, or riser.' };
  if (issue.kind === 'switch') return { badge: 'Switch not traced', summary: 'No complete cable path reaches a light point.', why: 'The project cannot identify which light point this switch controls.', solution: 'Inspect the switch and complete its cable path to at least one light point.' };
  if (issue.kind === 'route') return { badge: 'Endpoint missing', summary: 'One device endpoint is missing from this lighting cable.', why: 'A cable with an open endpoint cannot form a continuous switch-to-light path.', solution: 'Connect both cable endpoints to compatible device ports.' };
  if (issue.kind === 'junction') return { badge: 'Junction incomplete', summary: 'Lighting routes at this junction do not have a complete correspondence.', why: 'The lighting path stops where incoming and outgoing routes are not explicitly paired.', solution: 'Assign the lighting routes to a complete incoming-to-outgoing correspondence group.' };
  return { badge: 'Riser continuity missing', summary: 'Lighting routes through this riser are not completely paired between floors.', why: 'The lighting path cannot be followed from one floor to the next.', solution: 'Pair each lighting route with its adjacent-floor continuation and verify flow.' };
}
