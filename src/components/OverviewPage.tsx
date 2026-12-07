import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import {
  Boxes,
  Building2,
  Cable,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  CircleGauge,
  ClipboardList,
  Edit3,
  FileImage,
  Layers3,
  ListFilter,
  ListTree,
  MapPinned,
  PackageCheck,
  Plus,
  Route as RouteIcon,
  Ruler,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type { InstallationStatus, ProjectSnapshot, RouteKind, ServiceCategory } from '../../shared/types';
import { drywallAreaMm2, routeLength, wallLength } from '../lib/geometry';
import { useI18n } from '../lib/i18n';

type Filter = ServiceCategory | 'all';
type Detail = 'rooms' | 'inventory';
type AssetFilter = 'all' | 'devices' | 'routes';
type StatusFilter = 'all' | Exclude<InstallationStatus, 'decommissioned'>;

const metres = (millimetres: number) => `${(millimetres / 1000).toFixed(2)} m`;
const squareMetres = (squareMillimetres: number) => `${(squareMillimetres / 1_000_000).toFixed(1)} m²`;
const percentage = (value: number, total: number) => total ? Math.round(value / total * 100) : 0;
const ASSET_PREVIEW_LIMIT = 6;

interface Props {
  project: ProjectSnapshot;
  onAddRoomCategory?: () => void;
  onEditRoomCategory?: (id: string) => void;
  onDeleteRoomCategory?: (id: string) => void;
}

interface OverviewKpiProps {
  icon: ReactNode;
  label: string;
  value: string | number;
  details: ReactNode;
  progress?: number;
  tone: 'space' | 'device' | 'route' | 'wall';
}

function OverviewKpi({ icon, label, value, details, progress, tone }: OverviewKpiProps) {
  return <article className="overview-kpi" data-tone={tone}>
    <i className="overview-kpi-icon">{icon}</i>
    <span className="overview-kpi-label">{label}</span>
    <strong>{value}</strong>
    <small>{details}</small>
    {progress !== undefined && <span className="overview-kpi-progress" aria-label={`${progress}%`}><i style={{ width: `${progress}%` }} /></span>}
  </article>;
}

function OverviewSectionHeading({ index, icon, title, description }: { index: string; icon: ReactNode; title: string; description: string }) {
  return <header className="overview-section-heading">
    <span className="overview-section-number">{index}</span>
    <i>{icon}</i>
    <div><h2>{title}</h2><p>{description}</p></div>
  </header>;
}

export function OverviewPage({ project, onAddRoomCategory, onEditRoomCategory, onDeleteRoomCategory }: Props) {
  const { t, language } = useI18n();
  const counted = (count: number, singular: string, plural: string) => `${count} ${t(count === 1 ? singular : plural)}`;
  const [detail, setDetail] = useState<Detail>('inventory');
  const [filter, setFilter] = useState<Filter>('all');
  const [routeKind, setRouteKind] = useState<'all' | RouteKind>('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [floorFilter, setFloorFilter] = useState('all');
  const [assetFilter, setAssetFilter] = useState<AssetFilter>('all');
  const [search, setSearch] = useState('');
  const [assetListExpanded, setAssetListExpanded] = useState(false);

  const technicalDevices = useMemo(() => project.devices.filter((device) => device.serviceCategory !== 'structural'), [project.devices]);
  const totalRouteLength = useMemo(() => project.routes.reduce((sum, route) => sum + routeLength(route), 0), [project.routes]);
  const totalWallLength = useMemo(() => project.walls.reduce((sum, wall) => sum + wallLength(wall), 0), [project.walls]);
  const totalRoomArea = useMemo(() => project.rooms.reduce((sum, room) => sum + room.areaMm2, 0), [project.rooms]);
  const drywallArea = useMemo(() => project.walls.reduce((sum, wall) => sum + drywallAreaMm2(wall, project.devices), 0), [project.walls, project.devices]);
  const photoCount = useMemo(() => project.photoMarkers.reduce((sum, marker) => sum + marker.photos.length, 0), [project.photoMarkers]);
  const orderedFloors = useMemo(() => [...project.floors].sort((a, b) => a.elevationMm - b.elevationMm || a.sortOrder - b.sortOrder), [project.floors]);
  const levelNumbers = useMemo(() => {
    const aboveGround = orderedFloors.filter((floor) => floor.elevationMm > 0);
    const belowGround = orderedFloors.filter((floor) => floor.elevationMm < 0).reverse();
    return new Map(orderedFloors.map((floor) => [floor.id, floor.elevationMm === 0 ? 0 : floor.elevationMm > 0 ? aboveGround.findIndex((candidate) => candidate.id === floor.id) + 1 : -(belowGround.findIndex((candidate) => candidate.id === floor.id) + 1)]));
  }, [orderedFloors]);

  const installedDevices = technicalDevices.filter((device) => device.installationStatus === 'installed' || device.installationStatus === 'tested').length;
  const installedRoutes = project.routes.filter((route) => route.installationStatus === 'installed' || route.installationStatus === 'tested').length;
  const testedRoutes = project.routes.filter((route) => route.testStatus.trim() && route.testStatus.toLowerCase() !== 'not tested').length;
  const assignedDevices = technicalDevices.filter((device) => device.roomId).length;

  const serviceRows = useMemo(() => {
    const services = new Set<ServiceCategory>();
    technicalDevices.forEach((device) => services.add(device.serviceCategory));
    project.routes.forEach((route) => services.add(route.serviceCategory));
    return [...services].map((serviceCategory) => {
      const category = project.categories.find((candidate) => candidate.serviceCategory === serviceCategory);
      const devices = technicalDevices.filter((device) => device.serviceCategory === serviceCategory).length;
      const routes = project.routes.filter((route) => route.serviceCategory === serviceCategory);
      return {
        serviceCategory,
        name: category?.name ?? serviceCategory,
        color: category?.color ?? '#76838b',
        devices,
        routes: routes.length,
        length: routes.reduce((sum, route) => sum + routeLength(route), 0),
      };
    }).sort((a, b) => b.length - a.length || (b.devices + b.routes) - (a.devices + a.routes));
  }, [project.categories, project.routes, technicalDevices]);

  const maximumServiceLength = Math.max(1, ...serviceRows.map((row) => row.length));
  const updatedAt = new Date(project.updatedAt);
  const updatedLabel = Number.isNaN(updatedAt.getTime()) ? '—' : new Intl.DateTimeFormat(language === 'it' ? 'it-IT' : 'en-GB', {
    dateStyle: 'medium', timeStyle: 'short',
  }).format(updatedAt);

  const chooseService = (service: Filter) => {
    setFilter(service);
    setDetail('inventory');
  };
  const chooseRouteKind = (kind: RouteKind) => {
    setDetail('inventory');
    setAssetFilter('routes');
    setRouteKind((current) => current === kind ? 'all' : kind);
  };
  const resetFilters = () => {
    setFilter('all');
    setRouteKind('all');
    setStatusFilter('all');
    setFloorFilter('all');
    setAssetFilter('all');
    setSearch('');
  };

  const searchTerm = search.trim().toLocaleLowerCase(language);
  const filteredDevices = technicalDevices.filter((device) => {
    const typeName = project.deviceTypes.find((type) => type.id === device.typeId)?.name ?? device.typeId;
    return assetFilter !== 'routes'
      && (filter === 'all' || device.serviceCategory === filter)
      && (statusFilter === 'all' || device.installationStatus === statusFilter)
      && (floorFilter === 'all' || device.floorId === floorFilter)
      && (!searchTerm || `${device.name} ${typeName} ${device.manufacturer} ${device.model}`.toLocaleLowerCase(language).includes(searchTerm));
  });
  const filteredRoutes = project.routes.filter((route) => {
    return assetFilter !== 'devices'
      && (filter === 'all' || route.serviceCategory === filter)
      && (routeKind === 'all' || route.kind === routeKind)
      && (statusFilter === 'all' || route.installationStatus === statusFilter)
      && (floorFilter === 'all' || route.floorId === floorFilter)
      && (!searchTerm || `${route.name} ${route.subtype} ${route.manufacturer} ${route.productCode}`.toLocaleLowerCase(language).includes(searchTerm));
  });
  const filteredAssetCount = filteredDevices.length + filteredRoutes.length;
  const filteredAssets = [
    ...filteredDevices.map((device) => ({ kind: 'device' as const, device })),
    ...filteredRoutes.map((route) => ({ kind: 'route' as const, route })),
  ];
  const visibleAssets = assetListExpanded ? filteredAssets : filteredAssets.slice(0, ASSET_PREVIEW_LIMIT);
  const hasFilters = filter !== 'all' || routeKind !== 'all' || statusFilter !== 'all' || floorFilter !== 'all' || assetFilter !== 'all' || !!search;

  useEffect(() => setAssetListExpanded(false), [assetFilter, filter, floorFilter, routeKind, search, statusFilter]);

  const readiness = [
    { label: t('Device installation'), value: installedDevices, total: technicalDevices.length, icon: <PackageCheck size={15} /> },
    { label: t('Route installation'), value: installedRoutes, total: project.routes.length, icon: <RouteIcon size={15} /> },
    { label: t('Route testing'), value: testedRoutes, total: project.routes.length, icon: <CheckCircle2 size={15} /> },
    { label: t('Room assignment'), value: assignedDevices, total: technicalDevices.length, icon: <MapPinned size={15} /> },
  ];

  return <main className="overview-page">
    <header className="overview-hero">
      <div className="overview-hero-copy">
        <span className="overview-eyebrow"><CircleGauge size={14} />{t('Project command center')}</span>
        <h1>{t('Technical overview')}</h1>
        <p>{t('A clear summary of spaces, systems, installation progress, and documentation.')}</p>
      </div>
      <div className="overview-updated"><span>{t('Last edit')}</span><strong>{updatedLabel}</strong></div>
    </header>

    <section className="overview-zone" aria-label={t('Project totals')}>
      <OverviewSectionHeading index="01" icon={<CircleGauge size={18} />} title={t('Project snapshot')} description={t('Core quantities for the complete house model.')} />
      <div className="overview-kpis">
        <OverviewKpi tone="space" icon={<Building2 size={20} />} label={t('Modelled spaces')} value={squareMetres(totalRoomArea)} details={<>{counted(project.rooms.length, 'room', 'rooms')} · {counted(project.floors.length, 'floor', 'floors')}</>} />
        <OverviewKpi tone="device" icon={<Boxes size={20} />} label={t('Technical devices')} value={technicalDevices.length} details={<>{installedDevices} {t('installed or tested')}</>} progress={percentage(installedDevices, technicalDevices.length)} />
        <OverviewKpi tone="route" icon={<RouteIcon size={20} />} label={t('Route network')} value={metres(totalRouteLength)} details={<>{counted(project.routes.length, 'route', 'routes')} · {counted(serviceRows.length, 'active service', 'active services')}</>} progress={percentage(installedRoutes, project.routes.length)} />
        <OverviewKpi tone="wall" icon={<Layers3 size={20} />} label={t('Drywall lining')} value={squareMetres(drywallArea)} details={<>{counted(project.walls.length, 'wall', 'walls')} · {metres(totalWallLength)} {t('modelled length')}</>} />
      </div>
    </section>

    <section className="overview-zone">
      <OverviewSectionHeading index="02" icon={<Cable size={18} />} title={t('Systems & readiness')} description={t('Service distribution and installation progress.')} />
      <div className="overview-dashboard-grid">
        <article className="overview-panel overview-services-panel">
        <header className="overview-panel-heading">
          <div><span>{t('System distribution')}</span><h2>{t('Route length by service')}</h2><p>{t('Select a service to filter the technical register.')}</p></div>
          {filter !== 'all' && <button className="overview-clear-button" onClick={() => chooseService('all')}><X size={14} />{t('Clear filter')}</button>}
        </header>
        <div className="overview-service-list">
          {serviceRows.map((row) => <button key={row.serviceCategory} className={filter === row.serviceCategory ? 'active' : ''} onClick={() => chooseService(row.serviceCategory)}>
            <span className="overview-service-identity"><i style={{ background: row.color }} /><strong>{t(row.name)}</strong><small>{counted(row.devices, 'device', 'devices')} · {counted(row.routes, 'route', 'routes')}</small></span>
            <span className="overview-service-bar" aria-hidden="true"><i style={{ width: `${row.length ? Math.max(3, row.length / maximumServiceLength * 100) : 0}%`, background: row.color }} /></span>
            <strong className="overview-service-length">{metres(row.length)}</strong>
          </button>)}
          {!serviceRows.length && <div className="overview-empty"><Cable size={22} /><strong>{t('No technical services yet.')}</strong><span>{t('Add technical devices and routes to populate this report.')}</span></div>}
        </div>
        <footer className="overview-route-mix">
          <span><Cable size={15} />{t('Route mix')}</span>
          <div>{(['cable', 'pipe', 'duct'] as const).map((kind) => {
            const routes = project.routes.filter((route) => route.kind === kind);
            const length = routes.reduce((sum, route) => sum + routeLength(route), 0);
            return <button key={kind} className={routeKind === kind ? 'active' : ''} onClick={() => chooseRouteKind(kind)}><span>{t(kind)}</span><strong>{metres(length)}</strong><small>{counted(routes.length, 'route', 'routes')}</small></button>;
          })}</div>
        </footer>
        </article>

        <article className="overview-panel overview-readiness-panel">
        <header className="overview-panel-heading"><div><span>{t('Project readiness')}</span><h2>{t('Installation and documentation')}</h2><p>{t('Progress recorded in the current project data.')}</p></div></header>
        <div className="overview-readiness-list">{readiness.map((item) => {
          const progress = percentage(item.value, item.total);
          return <div key={item.label}>
            <i>{item.icon}</i>
            <span><strong>{item.label}</strong><small>{item.value} / {item.total}</small></span>
            <em>{progress}%</em>
            <span className="overview-readiness-track"><i style={{ width: `${progress}%` }} /></span>
          </div>;
        })}</div>
        <div className="overview-documentation-strip">
          <span><Ruler size={15} /><strong>{project.measurements.length}</strong><small>{t(project.measurements.length === 1 ? 'measurement' : 'measurements')}</small></span>
          <span><FileImage size={15} /><strong>{photoCount}</strong><small>{t(photoCount === 1 ? 'photo' : 'photos')}</small></span>
          <span><ClipboardList size={15} /><strong>{project.exportPresets.length}</strong><small>{t(project.exportPresets.length === 1 ? 'export preset' : 'export presets')}</small></span>
        </div>
        </article>
      </div>
    </section>

    <section className="overview-zone overview-levels-panel">
      <OverviewSectionHeading index="03" icon={<Building2 size={18} />} title={t('Building levels')} description={t('Compare spaces and infrastructure across floors.')} />
      <div className="overview-level-list">{orderedFloors.map((floor) => {
        const devices = technicalDevices.filter((device) => device.floorId === floor.id).length;
        const routes = project.routes.filter((route) => route.floorId === floor.id);
        const rooms = project.rooms.filter((room) => room.floorId === floor.id);
        return <article key={floor.id}>
          <header><i>{levelNumbers.get(floor.id)}</i><span><strong>{floor.name}</strong><small>{(floor.elevationMm / 1000).toFixed(2)} m {t('elevation')}</small></span></header>
          <div><span><strong>{rooms.length}</strong><small>{t(rooms.length === 1 ? 'room' : 'rooms')}</small></span><span><strong>{devices}</strong><small>{t(devices === 1 ? 'device' : 'devices')}</small></span><span><strong>{metres(routes.reduce((sum, route) => sum + routeLength(route), 0))}</strong><small>{t('routes')}</small></span></div>
        </article>;
      })}</div>
    </section>

    <section className="overview-zone overview-records-zone">
      <OverviewSectionHeading index="04" icon={<ClipboardList size={18} />} title={t('Project records')} description={t('Search the technical register or organize rooms.')} />
      <section className="overview-workspace" aria-live="polite">
        <header>
        <div><span>{t('Project detail')}</span><h2>{detail === 'inventory' ? t('Technical register') : t('Room directory')}</h2><p>{detail === 'inventory' ? t('Search, filter, and inspect every documented device and route.') : t('Organize rooms by level and category, with their attached services.')}</p></div>
        <nav aria-label={t('Overview sections')}>
          <button className={detail === 'inventory' ? 'active' : ''} onClick={() => setDetail('inventory')}><ListTree size={16} /><span>{t('Assets')}</span><em>{technicalDevices.length + project.routes.length}</em></button>
          <button className={detail === 'rooms' ? 'active' : ''} onClick={() => setDetail('rooms')}><MapPinned size={16} /><span>{t('Rooms & zones')}</span><em>{project.rooms.length}</em></button>
        </nav>
        </header>

      {detail === 'inventory' ? <>
        <div className="overview-register-toolbar">
          <label className="overview-search-field"><span>{t('Search assets')}</span><div><Search size={15} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder={t('Search by name or type')} /></div></label>
          <div className="overview-asset-toggle" aria-label={t('Asset')}>
            <button className={assetFilter === 'all' ? 'active' : ''} onClick={() => setAssetFilter('all')}><ListFilter size={15} />{t('All assets')}</button>
            <button className={assetFilter === 'devices' ? 'active' : ''} onClick={() => { setAssetFilter('devices'); setRouteKind('all'); }}><Boxes size={15} />{t('Devices')}</button>
            <button className={assetFilter === 'routes' ? 'active' : ''} onClick={() => setAssetFilter('routes')}><RouteIcon size={15} />{t('Routes')}</button>
          </div>
          <label><span>{t('Service')}</span><select value={filter} onChange={(event) => setFilter(event.target.value as Filter)}><option value="all">{t('All services')}</option>{serviceRows.map((row) => <option key={row.serviceCategory} value={row.serviceCategory}>{t(row.name)}</option>)}</select></label>
          <label><span>{t('Status')}</span><select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value as StatusFilter)}><option value="all">{t('All statuses')}</option>{(['planned', 'installed', 'tested'] as const).map((status) => <option key={status} value={status}>{t(status)}</option>)}</select></label>
          <label><span>{t('Floor')}</span><select value={floorFilter} onChange={(event) => setFloorFilter(event.target.value)}><option value="all">{t('All floors')}</option>{orderedFloors.map((floor) => <option key={floor.id} value={floor.id}>{floor.name}</option>)}</select></label>
          {assetFilter !== 'devices' && <label><span>{t('Route type')}</span><select value={routeKind} onChange={(event) => setRouteKind(event.target.value as typeof routeKind)}><option value="all">{t('All route types')}</option>{(['cable', 'pipe', 'duct'] as const).map((kind) => <option key={kind} value={kind}>{t(kind)}</option>)}</select></label>}
        </div>
        <div className="overview-register-summary"><span><strong>{filteredAssetCount}</strong> {t('matching assets')}</span>{hasFilters && <button onClick={resetFilters}><X size={13} />{t('Reset filters')}</button>}</div>
        <div className="overview-asset-table">
          <div className="overview-asset-header"><span>{t('Asset name')}</span><span>{t('Kind')}</span><span>{t('Service')}</span><span>{t('Level')}</span><span>{t('Details')}</span><span>{t('Status')}</span></div>
          {visibleAssets.map((asset) => {
            if (asset.kind === 'device') {
              const device = asset.device;
              const type = project.deviceTypes.find((candidate) => candidate.id === device.typeId);
              const category = project.categories.find((candidate) => candidate.serviceCategory === device.serviceCategory);
              return <div className="overview-asset-row" key={`device-${device.id}`}>
                <span className="overview-asset-name"><i style={{ '--asset-color': device.displayColor ?? category?.color ?? '#76838b' } as CSSProperties}><Boxes size={15} /></i><span><strong>{device.name}</strong><small>{t(type?.name ?? device.typeId)}</small></span></span>
                <span data-label={t('Kind')}>{t('Device')}</span>
                <span data-label={t('Service')} className="overview-service-cell"><i style={{ background: category?.color }} />{t(category?.name ?? device.serviceCategory)}</span>
                <span data-label={t('Level')}>{project.floors.find((floor) => floor.id === device.floorId)?.name ?? '—'}</span>
                <span data-label={t('Details')}>{counted(device.ports.length, 'port', 'ports')}</span>
                <span data-label={t('Status')}><b className="overview-status" data-status={device.installationStatus}>{t(device.installationStatus)}</b></span>
              </div>;
            }
            const route = asset.route;
            const category = project.categories.find((candidate) => candidate.serviceCategory === route.serviceCategory);
            return <div className="overview-asset-row" key={`route-${route.id}`}>
              <span className="overview-asset-name"><i style={{ '--asset-color': route.displayColor ?? category?.color ?? '#76838b' } as CSSProperties}><RouteIcon size={15} /></i><span><strong>{route.name}</strong><small>{route.subtype || t(route.kind)}</small></span></span>
              <span data-label={t('Kind')}>{t(route.kind)}</span>
              <span data-label={t('Service')} className="overview-service-cell"><i style={{ background: category?.color }} />{t(category?.name ?? route.serviceCategory)}</span>
              <span data-label={t('Level')}>{project.floors.find((floor) => floor.id === route.floorId)?.name ?? '—'}</span>
              <span data-label={t('Details')}>{metres(routeLength(route))}<small>{t(route.testStatus)}</small></span>
              <span data-label={t('Status')}><b className="overview-status" data-status={route.installationStatus}>{t(route.installationStatus)}</b></span>
            </div>;
          })}
          {!filteredAssetCount && <div className="overview-empty overview-register-empty"><Search size={22} /><strong>{t('No assets match these filters.')}</strong><button onClick={resetFilters}>{t('Reset filters')}</button></div>}
          {filteredAssetCount > ASSET_PREVIEW_LIMIT && <footer className="overview-register-more">
            <span><strong>{visibleAssets.length}</strong> {t('of')} {filteredAssetCount} {t('assets shown')}</span>
            <span className="overview-register-progress" aria-hidden="true"><i style={{ width: `${percentage(visibleAssets.length, filteredAssetCount)}%` }} /></span>
            <button aria-expanded={assetListExpanded} onClick={() => setAssetListExpanded((current) => !current)}>
              {assetListExpanded ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
              {t(assetListExpanded ? 'Show fewer assets' : 'View all assets')}
            </button>
          </footer>}
        </div>
      </> : <RoomOrganization project={project} onAdd={onAddRoomCategory} onEdit={onEditRoomCategory} onDelete={onDeleteRoomCategory} />}
      </section>
    </section>
  </main>;
}

function RoomOrganization({ project, onAdd, onEdit, onDelete }: { project: ProjectSnapshot; onAdd?: () => void; onEdit?: (id: string) => void; onDelete?: (id: string) => void }) {
  const { t } = useI18n();
  const counted = (count: number, singular: string, plural: string) => `${count} ${t(count === 1 ? singular : plural)}`;
  const technicalDevices = project.devices.filter((device) => device.serviceCategory !== 'structural');
  const orderedFloors = [...project.floors].sort((a, b) => a.elevationMm - b.elevationMm || a.sortOrder - b.sortOrder);
  return <div className="overview-room-directory">
    <section className="overview-room-category-panel">
      <header><div><span>{t('Room categories')}</span><p>{t('Group rooms into functional areas of the house.')}</p></div><button onClick={onAdd}><Plus size={14} />{t('Room category')}</button></header>
      <div>{project.roomCategories.map((category) => <article key={category.id}>
        <i style={{ background: category.color }} />
        <span><strong>{category.name}</strong><small>{counted(project.rooms.filter((room) => room.categoryId === category.id).length, 'room', 'rooms')}</small></span>
        <button title={t('Edit category')} aria-label={`${t('Edit category')}: ${category.name}`} onClick={() => onEdit?.(category.id)}><Edit3 size={13} /></button>
        <button className="text-danger" title={t('Delete category')} aria-label={`${t('Delete category')}: ${category.name}`} onClick={() => onDelete?.(category.id)}><Trash2 size={13} /></button>
      </article>)}</div>
    </section>

    <div className="overview-room-levels">{orderedFloors.map((floor) => {
      const rooms = project.rooms.filter((room) => room.floorId === floor.id);
      if (!rooms.length) return null;
      return <section key={floor.id}>
        <header><span><strong>{floor.name}</strong><small>{(floor.elevationMm / 1000).toFixed(2)} m {t('elevation')}</small></span><em>{counted(rooms.length, 'room', 'rooms')} · {squareMetres(rooms.reduce((sum, room) => sum + room.areaMm2, 0))}</em></header>
        <div>{rooms.map((room) => {
          const category = project.roomCategories.find((item) => item.id === room.categoryId);
          const devices = technicalDevices.filter((device) => device.roomId === room.id);
          const routes = project.routes.filter((route) => route.roomIds.includes(room.id));
          const services = [...new Set([...devices.map((device) => device.serviceCategory), ...routes.map((route) => route.serviceCategory)])];
          return <article className="overview-room-card" key={room.id}>
            <header><i style={{ background: category?.color ?? 'var(--muted)' }} /><span><strong>{room.name}</strong><small>{category?.name ?? t('Uncategorized')}</small></span><em>{squareMetres(room.areaMm2)}</em></header>
            {room.description && <p>{room.description}</p>}
            <div className="overview-room-stats"><span><Boxes size={14} /><strong>{devices.length}</strong><small>{t(devices.length === 1 ? 'device' : 'devices')}</small></span><span><RouteIcon size={14} /><strong>{routes.length}</strong><small>{t(routes.length === 1 ? 'route' : 'routes')}</small></span><span><Cable size={14} /><strong>{services.length}</strong><small>{t(services.length === 1 ? 'service' : 'services')}</small></span></div>
            <div className="overview-room-services">{services.map((service) => {
              const serviceCategory = project.categories.find((candidate) => candidate.serviceCategory === service);
              return <span key={service}><i style={{ background: serviceCategory?.color }} />{t(serviceCategory?.name ?? service)}</span>;
            })}{!services.length && <small>{t('No technical services assigned.')}</small>}</div>
          </article>;
        })}</div>
      </section>;
    })}{!project.rooms.length && <div className="overview-empty overview-room-empty"><MapPinned size={24} /><strong>{t('No rooms have been created yet.')}</strong><span>{t('Create rooms in the editor to organize the technical inventory here.')}</span></div>}</div>
  </div>;
}
