import { useState } from 'react';
import { ArrowLeft, ArrowRight, Cable, Check, ChevronDown, CircleDot, CircuitBoard, DraftingCompass, Droplets, Fan, Flame, Gauge, Grid3X3, ImageUp, Info, Layers3, Network, Palette, PlugZap, Radio, RotateCcw, RotateCw, Route as RouteIcon, Ruler, Server, Shield, ShieldCheck, SlidersHorizontal, Tag, Waypoints, X, Zap } from 'lucide-react';
import type { DevicePortTemplate, DeviceType, ProjectSnapshot, RouteKind, ServiceCategory } from '../../shared/types';
import { useI18n } from '../lib/i18n';
import { DraftNumberInput } from './DraftNumberInput';
import { ObjectPreview3D } from './ObjectPreview3D';
import { formatRouteName } from '../lib/routeNaming';
import { RackSettingsPanel } from './RackSettingsPanel';
import { APP_PALETTES, type AppPaletteId } from '../lib/appPalette';

interface Props { project: ProjectSnapshot; appIconUrl: string; appPalette: AppPaletteId; onAppPalette: (palette: AppPaletteId) => void; onApplicationIconFile: (file: File) => Promise<void>; onResetApplicationIcon: () => void; onChange: (patch: Partial<ProjectSnapshot>) => void; onClose: () => void }
type Section = 'drafting' | 'routing' | 'appearance' | 'devices' | 'administration';

export function SettingsDialog({ project, appIconUrl, appPalette, onAppPalette, onApplicationIconFile, onResetApplicationIcon, onChange, onClose }: Props) {
  const { t } = useI18n(); const [section, setSection] = useState<Section>('drafting'); const [devicePage, setDevicePage] = useState<'rack' | 'other'>('other'); const [iconError, setIconError] = useState(''); const preferences = project.preferences;
  const patchPreferences = (change: Partial<ProjectSnapshot['preferences']>) => onChange({ preferences: { ...preferences, ...change } });
  const services = project.categories.filter((category, index, categories) => !['structural', 'transitions', 'storage'].includes(category.serviceCategory) && categories.findIndex((item) => item.serviceCategory === category.serviceCategory) === index);
  const updateType = (id: string, patch: Partial<DeviceType>) => onChange({ deviceTypes: project.deviceTypes.map((item) => item.id === id ? { ...item, ...patch } : item) });
  const navGroups: Array<{ label: string; items: Array<[Section, string, typeof RouteIcon, string]> }> = [
    { label: 'Project preferences', items: [['drafting','Drafting',DraftingCompass,'Grid and snapping'],['routing','Route planning',RouteIcon,'Clearance, priorities, motion'],['appearance','Appearance',Palette,'Category identification']] },
    { label: 'Libraries', items: [['devices','Devices & furniture',PlugZap,'Sizes, mounting backs, ports']] },
    { label: 'Local application', items: [['administration','Administration',ShieldCheck,'Local application branding and privacy']] }
  ];

  return <div className="modal-backdrop settings-backdrop" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && onClose()}><div className="settings-dialog settings-dialog-structured" role="dialog" aria-modal="true" aria-label={t('Editor settings')}><header><strong>{t('Editor settings')}</strong><button aria-label={t('Close settings')} onClick={onClose}><X size={17} /></button></header><div className="settings-layout"><nav aria-label={t('Settings sections')}>{navGroups.map((group) => <div className="settings-nav-group" key={group.label}><div className="settings-nav-group-label">{t(group.label)}</div>{group.items.map(([id,label,Icon,description]) => <button key={id} className={section === id ? 'active' : ''} onClick={() => setSection(id)}><Icon size={17} /><span><strong>{t(label)}</strong><small>{t(description)}</small></span></button>)}</div>)}</nav><div className="settings-pages">
    {section === 'routing' && <RoutingSettings project={project} patchPreferences={patchPreferences} services={services} />}
    {section === 'drafting' && <section className="settings-page"><PageHeading Icon={DraftingCompass} title="Drafting" description="Metric grid, snapping, and predictable route motion." /><div className="settings-card-grid"><article><SettingCardHeading Icon={Grid3X3} title={t('Plan grid')} description={t('Control drawing precision and automatic alignment.')} /><label className="field help-target" data-help={t('Sets the spacing used by plan-view snapping.')}><span>{t('Grid size')}</span><span className="input-with-suffix"><DraftNumberInput min={.01} step={.01} value={preferences.gridSizeMm / 1000} onCommit={(value) => patchPreferences({ gridSizeMm: Math.max(10, Math.round(value * 1000)) })} /><em>m</em></span></label><Toggle checked={preferences.snapToGrid} label={t('Snap to grid')} onChange={(snapToGrid) => patchPreferences({ snapToGrid })} /><Toggle checked={preferences.snapToEndpoints} label={t('Snap to walls, corners and angles')} onChange={(snapToEndpoints) => patchPreferences({ snapToEndpoints })} /></article><article><SettingCardHeading Icon={Waypoints} title={t('Route direction motion')} description={t('Choose whether flow indicators animate in X-ray mode.')} /><div className="motion-buttons two-options"><button className={preferences.motionMode !== 'off' ? 'active' : ''} onClick={() => patchPreferences({ motionMode: 'animated' })}>{t('Animated')}</button><button className={preferences.motionMode === 'off' ? 'active' : ''} onClick={() => patchPreferences({ motionMode: 'off' })}>{t('Off')}</button></div></article></div></section>}
    {section === 'appearance' && <section className="settings-page"><PageHeading Icon={Palette} title="Appearance" description="Project conventions remain backed by text labels and route patterns." /><div className="category-color-grid">{project.categories.map((category) => <label className="help-target" data-help={`${category.name} uses the ${category.pattern} route pattern in addition to color.`} key={category.id}><input type="color" value={category.color} onChange={(event) => onChange({ categories: project.categories.map((item) => item.id === category.id ? { ...item, color: event.target.value } : item) })} /><span>{t(category.name)}</span><small>{category.pattern}</small></label>)}</div><article className="color-meaning-card"><SettingCardHeading Icon={ShieldCheck} title={t('Identification meaning')} description={t('Colour supports identification; labels and patterns remain authoritative.')} /><div className="identification-meaning-grid"><div><i className="meaning-swatch reserved" /><span><strong>{t('Required or reserved')}</strong><small>{t('Yellow-green is reserved for protective earth; blue identifies neutral.')}</small></span></div><div><i className="meaning-swatch standard" /><span><strong>{t('Standard wiring convention')}</strong><small>{t('Brown, black, and grey identify live or switched conductors.')}</small></span></div><div><i className="meaning-swatch configurable" /><span><strong>{t('Project visual convention')}</strong><small>{t('Device and route display colors are editable; labels and patterns remain authoritative.')}</small></span></div></div></article></section>}
    {section === 'devices' && <section className="settings-page device-defaults-page"><PageHeading Icon={PlugZap} title="Devices & furniture" description="Define installed sizes, mounting backs, connection holes, and complete rack systems." /><div className="device-settings-tabs"><button className={devicePage === 'other' ? 'active' : ''} onClick={() => setDevicePage('other')}><PlugZap size={15} /> {t('Device library')}</button><button className={devicePage === 'rack' ? 'active' : ''} onClick={() => setDevicePage('rack')}><Server size={15} /> {t('Rack systems')}</button></div>{devicePage === 'rack' ? <RackSettingsPanel project={project} onChange={onChange} /> : <DeviceLibrarySettings project={project} onUpdateType={updateType} />}</section>}
    {section === 'administration' && <section className="settings-page administration-page"><PageHeading Icon={ShieldCheck} title={t('Administration')} description={t('Application-wide local settings that are never stored in project backups.')} /><article className="application-palette-card"><SettingCardHeading Icon={Palette} title={t('Interface colour palette')} description={t('Choose a local accent palette. Every option maintains readable controls in light and dark themes.')} /><div className="application-palette-grid" role="radiogroup" aria-label={t('Interface colour palette')}>{APP_PALETTES.map((palette) => <button type="button" role="radio" aria-checked={appPalette === palette.id} className={appPalette === palette.id ? 'active' : ''} key={palette.id} onClick={() => onAppPalette(palette.id)}><span className="application-palette-swatches" aria-hidden="true">{palette.preview.map((color) => <i style={{ background: color }} key={color} />)}</span><strong>{t(palette.name)}</strong>{appPalette === palette.id && <Check size={15} />}</button>)}</div></article><article className="application-branding-card"><img src={appIconUrl} alt="" /><div><h3>{t('Application icon')}</h3><p>{t('The public source and installer always use the neutral icon. A private replacement is stored only in this local browser or desktop profile.')}</p><div><label className="button-like"><ImageUp size={15} /> {t('Choose local icon')}<input type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={(event) => { const file = event.target.files?.[0]; if (file) void onApplicationIconFile(file).then(() => setIconError('')).catch((error: unknown) => setIconError(error instanceof Error ? error.message : t('The application icon could not be read.'))); event.target.value = ''; }} /></label><button onClick={() => { onResetApplicationIcon(); setIconError(''); }}><RotateCcw size={15} /> {t('Use neutral icon')}</button></div>{iconError && <small className="field-error">{t(iconError)}</small>}</div></article></section>}
  </div></div><footer><button className="primary" onClick={onClose}>{t('Done')}</button></footer></div></div>;
}

const SERVICE_ICONS: Partial<Record<ServiceCategory, typeof RouteIcon>> = {
  electrical: Zap, lighting: Zap, data: Network, wifi: Network, security: Shield, cctv: Shield,
  hvac: Fan, heating: Flame, plumbing: Droplets, sensors: Radio, automation: CircuitBoard, generic: Cable, custom: RouteIcon
};

function RoutingSettings({ project, patchPreferences, services }: { project: ProjectSnapshot; patchPreferences: (patch: Partial<ProjectSnapshot['preferences']>) => void; services: ProjectSnapshot['categories'] }) {
  const { t } = useI18n();
  const preferences = project.preferences;
  const [patternDraft, setPatternDraft] = useState(preferences.routeNamingPattern);
  const [routeMetric, setRouteMetric] = useState<'separation' | 'curvature' | 'diameter'>('separation');
  const [infoTopic, setInfoTopic] = useState<'stack' | 'priority' | 'physical'>();
  const exampleService = services[0]?.serviceCategory ?? 'electrical';
  const exampleFloor = project.floors[0]?.id ?? '';
  const priorityLabels = ['Protected', 'High priority', 'Normal priority', 'Flexible'];
  const metricDefinitions = {
    separation: { label: 'Minimum separation', description: 'Clear space kept between parallel routes.', Icon: Ruler, min: 0, max: 50, step: .5 },
    curvature: { label: 'Turn curvature', description: 'Preferred bend radius at route corners.', Icon: RotateCw, min: 0, max: 100, step: 1 },
    diameter: { label: 'Default route diameter', description: 'Rendered outside size when no product size is entered.', Icon: CircleDot, min: .1, max: 50, step: .1 }
  } as const;
  const activeMetric = metricDefinitions[routeMetric];
  const moveKind = (kind: RouteKind, direction: -1 | 1) => {
    const order = [...preferences.routeVerticalOrder];
    const index = order.indexOf(kind);
    const target = index + direction;
    if (index < 0 || target < 0 || target >= order.length) return;
    [order[index], order[target]] = [order[target], order[index]];
    patchPreferences({ routeVerticalOrder: order });
  };
  const setMetric = (service: ServiceCategory, valueCm: number) => {
    const millimetres = Math.max(routeMetric === 'diameter' ? 1 : 0, Math.round(valueCm * 10));
    if (routeMetric === 'separation') patchPreferences({ routeSeparationMm: { ...preferences.routeSeparationMm, [service]: millimetres } });
    else if (routeMetric === 'curvature') patchPreferences({ routeBendRadiusMm: { ...preferences.routeBendRadiusMm, [service]: millimetres } });
    else patchPreferences({ routeDiameterMm: { ...preferences.routeDiameterMm, [service]: millimetres } });
  };

  return <section className="settings-page route-planning-page">
    <PageHeading Icon={RouteIcon} title="Route planning" description="Organize path, separation, turn, and identification rules for technical routes." />

    <article className="settings-feature-card route-behavior-card">
      <SettingCardHeading Icon={Waypoints} title={t('Path behaviour')} description={t('Choose the principles used whenever a new technical route is calculated.')} />
      <div className="route-toggle-grid">
        <ToggleCard Icon={Shield} checked={preferences.avoidRouteOverlaps} title={t('Avoid conflicts')} description={t('Keep unrelated routes apart and create smooth clearance humps at crossings.')} onChange={(avoidRouteOverlaps) => patchPreferences({ avoidRouteOverlaps })} />
        <ToggleCard Icon={Layers3} checked={preferences.preferSharedCorridors} title={t('Coordinate shared paths')} description={t('Nearby compatible routes may travel together without occupying the same coordinates.')} onChange={(preferSharedCorridors) => patchPreferences({ preferSharedCorridors })} />
        <ToggleCard Icon={Gauge} checked={preferences.intersectionCheckEnabled} title={t('Live intersection checks')} description={t('Check clearances while routes are created or edited.')} onChange={(intersectionCheckEnabled) => patchPreferences({ intersectionCheckEnabled })} />
      </div>
      <div className="route-turn-cost">
        <Gauge size={17} />
        <span><strong>{t('Prefer fewer turns')}</strong><small>{t('Higher values make a shorter route with many corners less attractive.')}</small></span>
        <span className="input-with-suffix"><DraftNumberInput min={0} step={.1} value={preferences.routeTurnPenaltyMm / 1000} onCommit={(value) => patchPreferences({ routeTurnPenaltyMm: Math.round(value * 1000) })} /><em>m</em></span>
      </div>
    </article>

    <div className="route-planning-pair">
      <article className="settings-feature-card route-surface-card">
        <SettingCardHeading Icon={Layers3} title={t('Surface routing')} description={t('Position concealed runs relative to finished floors and ceilings.')} />
        <div className="compact-setting-grid">
          <CompactNumberSetting Icon={ArrowRight} label={t('Ceiling offset')} help={t('Negative values place the route inside and above the finished ceiling.')} value={preferences.ceilingRouteOffsetMm / 10} step={.1} unit="cm" onCommit={(value) => patchPreferences({ ceilingRouteOffsetMm: Math.round(value * 10) })} />
          <CompactNumberSetting Icon={ArrowLeft} label={t('Floor offset')} help={t('Distance below the finished floor surface.')} value={Math.abs(preferences.floorRouteOffsetMm) / 10} min={1} step={1} unit="cm" onCommit={(value) => patchPreferences({ floorRouteOffsetMm: -Math.max(10, Math.round(Math.abs(value) * 10)) })} />
          <CompactNumberSetting Icon={Droplets} label={t('Pipe gravity slope')} help={t('Minimum downward grade in the selected flow direction.')} value={(preferences.routeGravitySlopePermille.pipe ?? 10) / 10} min={.1} max={10} step={.1} unit="%" onCommit={(value) => patchPreferences({ routeGravitySlopePermille: { ...preferences.routeGravitySlopePermille, pipe: Math.max(1, Math.round(value * 10)) } })} />
          <CompactNumberSetting Icon={Fan} label={t('Duct gravity slope')} help={t('Minimum downward grade in the selected flow direction.')} value={(preferences.routeGravitySlopePermille.duct ?? 5) / 10} min={.1} max={10} step={.1} unit="%" onCommit={(value) => patchPreferences({ routeGravitySlopePermille: { ...preferences.routeGravitySlopePermille, duct: Math.max(1, Math.round(value * 10)) } })} />
        </div>
      </article>

      <article className="settings-feature-card route-stack-card">
        <SettingCardHeading Icon={Layers3} title={t('Floor / ceiling layer order')} description={t('Set which route type sits deepest and which stays closest to the finished surface.')} action={<InfoButton active={infoTopic === 'stack'} label={t('Explain layer order')} onClick={() => setInfoTopic(infoTopic === 'stack' ? undefined : 'stack')} />} />
        <div className="route-stack-direction"><span>{t('Deeper in structure')}</span><ArrowRight size={15} /><span>{t('Closer to room')}</span></div>
        <div className="route-stack-order">{preferences.routeVerticalOrder.map((kind, index) => {
          const KindIcon = kind === 'pipe' ? Droplets : kind === 'duct' ? Fan : Cable;
          return <div key={kind}><span className="route-stack-kind"><i>{index + 1}</i><KindIcon size={17} /><strong>{t(kind)}</strong></span><span className="route-stack-actions"><button disabled={index === 0} title={t('Move deeper')} onClick={() => moveKind(kind, -1)}><ArrowLeft size={14} /></button><button disabled={index === preferences.routeVerticalOrder.length - 1} title={t('Move closer to floor')} onClick={() => moveKind(kind, 1)}><ArrowRight size={14} /></button></span></div>;
        })}</div>
        {infoTopic === 'stack' && <RouteConceptHelp visual="stack" title={t('How layer order works')} description={t('At shared floor or ceiling corridors, the first item is placed deepest. Later items are placed progressively nearer the finished surface while keeping their configured separation.')} />}
      </article>
    </div>

    <article className="settings-feature-card route-priority-card">
      <SettingCardHeading Icon={Shield} title={t('Conflict priority')} description={t('Choose which services should keep the straightest protected path when space is limited.')} action={<InfoButton active={infoTopic === 'priority'} label={t('Explain conflict priority')} onClick={() => setInfoTopic(infoTopic === 'priority' ? undefined : 'priority')} />} />
      <div className="route-priority-grid">{services.map((category) => {
        const priority = preferences.routeOverlapPriorities[category.serviceCategory] ?? 4;
        return <div className="service-priority-row" key={category.id} style={{ '--service-color': category.color } as React.CSSProperties}>
          <ServiceGlyph service={category.serviceCategory} color={category.color} />
          <span className="service-priority-name"><strong>{t(category.name)}</strong><small>{t(priorityLabels[priority - 1])}</small></span>
          <div className="priority-segments" role="group" aria-label={`${t(category.name)} ${t('conflict priority')}`}>{[1,2,3,4].map((tier) => <button key={tier} className={priority === tier ? 'active' : ''} aria-pressed={priority === tier} title={`${tier} · ${t(priorityLabels[tier - 1])}`} onClick={() => patchPreferences({ routeOverlapPriorities: { ...preferences.routeOverlapPriorities, [category.serviceCategory]: tier } })}>{tier}</button>)}</div>
        </div>;
      })}</div>
      {infoTopic === 'priority' && <RouteConceptHelp visual="priority" title={t('Lower number means more protected')} description={t('Priority 1 is changed last and receives the clearest path. Priority 4 is more flexible and will move first to resolve a conflict. This is a planning rule, not a regulatory classification.')} />}
    </article>

    <article className="settings-feature-card route-parameter-card">
      <SettingCardHeading Icon={Ruler} title={t('Physical route rules')} description={t('Choose a property, then use the sliders for quick adjustment or type an exact value.')} action={<InfoButton active={infoTopic === 'physical'} label={t('Explain physical route rules')} onClick={() => setInfoTopic(infoTopic === 'physical' ? undefined : 'physical')} />} />
      <div className="route-parameter-tabs" role="tablist" aria-label={t('Route category parameters')}>{(Object.entries(metricDefinitions) as Array<[typeof routeMetric, typeof activeMetric]>).map(([id, definition]) => {
        const MetricIcon = definition.Icon;
        return <button role="tab" aria-selected={routeMetric === id} className={routeMetric === id ? 'active' : ''} key={id} onClick={() => setRouteMetric(id)}><MetricIcon size={18} /><span><strong>{t(definition.label)}</strong><small>{t(definition.description)}</small></span></button>;
      })}</div>
      <div className="route-parameter-list">{services.map((category) => {
        const service = category.serviceCategory;
        const valueMm = routeMetric === 'separation' ? preferences.routeSeparationMm[service] ?? 30 : routeMetric === 'curvature' ? preferences.routeBendRadiusMm[service] ?? 100 : preferences.routeDiameterMm[service] ?? 20;
        const valueCm = valueMm / 10;
        const sliderMaximum = Math.max(activeMetric.max, Math.ceil(valueCm));
        const sliderProgress = Math.max(0, Math.min(100, ((valueCm - activeMetric.min) / Math.max(.001, sliderMaximum - activeMetric.min)) * 100));
        return <div className="route-parameter-row" key={category.id} style={{ '--service-color': category.color, '--range-progress': `${sliderProgress}%` } as React.CSSProperties}>
          <ServiceGlyph service={service} color={category.color} />
          <strong>{t(category.name)}</strong>
          <input aria-label={`${t(category.name)} ${t(activeMetric.label)}`} type="range" min={activeMetric.min} max={sliderMaximum} step={activeMetric.step} value={valueCm} onChange={(event) => setMetric(service, Number(event.target.value))} />
          <span className="input-with-suffix"><DraftNumberInput min={activeMetric.min} step={activeMetric.step} value={valueCm} onCommit={(value) => setMetric(service, value)} /><em>cm</em></span>
        </div>;
      })}</div>
      {infoTopic === 'physical' && <RouteConceptHelp visual="physical" title={t(activeMetric.label)} description={t(activeMetric.description)} />}
    </article>

    <details className="route-advanced-card">
      <summary><Tag size={18} /><span><strong>{t('Route identification')}</strong><small>{t('Advanced naming pattern and service prefixes')}</small></span><ChevronDown size={17} /></summary>
      <div className="route-naming-card">
        <div><label className="field help-target" data-help={t('Available tokens: {PREFIX}, {FLOOR}, {KIND}, {SERVICE}, and {SEQ:03}.')}><span>{t('Naming pattern')}</span><input value={patternDraft} onChange={(event) => setPatternDraft(event.target.value)} onBlur={() => { const next = patternDraft.trim(); if (next) patchPreferences({ routeNamingPattern: next }); else setPatternDraft(preferences.routeNamingPattern); }} /></label><div className="route-name-example"><span>{t('Example')}</span><strong>{formatRouteName({ ...project, preferences: { ...preferences, routeNamingPattern: patternDraft || preferences.routeNamingPattern } }, exampleService, 'cable', exampleFloor, 12)}</strong></div></div>
        <div className="route-prefix-grid">{services.map((category) => <label className="field help-target" data-help={t('Short prefix used in generated route names for this service.')} key={category.id}><span>{t(category.name)}</span><input maxLength={12} value={preferences.routeNamingPrefixes[category.serviceCategory] ?? ''} onChange={(event) => patchPreferences({ routeNamingPrefixes: { ...preferences.routeNamingPrefixes, [category.serviceCategory]: event.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '') } })} /></label>)}</div>
      </div>
    </details>
  </section>;
}

function ServiceGlyph({ service, color }: { service: ServiceCategory; color: string }) {
  const Icon = SERVICE_ICONS[service] ?? RouteIcon;
  return <i className="service-glyph" style={{ '--service-color': color } as React.CSSProperties}><Icon size={15} /></i>;
}

function RouteConceptHelp({ visual, title, description }: { visual: 'stack' | 'priority' | 'physical'; title: string; description: string }) {
  return <div className="route-concept-help"><RouteConceptVisual type={visual} /><span><strong>{title}</strong><small>{description}</small></span></div>;
}

function RouteConceptVisual({ type }: { type: 'stack' | 'priority' | 'physical' }) {
  if (type === 'stack') return <svg className="route-concept-visual" viewBox="0 0 220 92" aria-hidden="true"><path className="concept-surface" d="M12 17H208V30H12z" /><path className="concept-depth" d="M12 30H208V84H12z" /><circle className="concept-pipe" cx="46" cy="70" r="8" /><path className="concept-cable" d="M82 58H130" /><path className="concept-duct" d="M154 39H194V53H154z" /></svg>;
  if (type === 'priority') return <svg className="route-concept-visual" viewBox="0 0 220 92" aria-hidden="true"><path className="concept-priority-primary" d="M12 46H208" /><path className="concept-priority-flex" d="M110 82V67C110 55 124 55 124 43V10" /><circle className="concept-clearance" cx="117" cy="49" r="18" /></svg>;
  return <svg className="route-concept-visual" viewBox="0 0 220 92" aria-hidden="true"><path className="concept-rule-line" d="M14 22H86" /><path className="concept-rule-line" d="M14 48H86" /><path className="concept-dimension" d="M94 24V46M89 24H99M89 46H99" /><path className="concept-bend" d="M124 70V48C124 28 140 18 158 18H178" /><circle className="concept-diameter" cx="194" cy="53" r="15" /><path className="concept-diameter-mark" d="M181 53H207" /></svg>;
}

function InfoButton({ active, label, onClick }: { active: boolean; label: string; onClick: () => void }) {
  return <button className={`settings-info-button${active ? ' active' : ''}`} type="button" aria-label={label} aria-expanded={active} title={label} onClick={onClick}><Info size={16} /></button>;
}

function ToggleCard({ Icon, checked, title, description, onChange }: { Icon: typeof RouteIcon; checked: boolean; title: string; description: string; onChange: (checked: boolean) => void }) {
  return <button type="button" role="switch" aria-checked={checked} className={`settings-toggle-card${checked ? ' active' : ''}`} onClick={() => onChange(!checked)}><i><Icon size={18} /></i><span><strong>{title}</strong><small>{description}</small></span><em><b /></em></button>;
}

function CompactNumberSetting({ Icon, label, help, value, min, max, step, unit, onCommit }: { Icon: typeof RouteIcon; label: string; help: string; value: number; min?: number; max?: number; step?: number; unit: string; onCommit: (value: number) => void }) {
  return <label className="compact-number-setting"><i><Icon size={16} /></i><span><strong>{label}</strong><small>{help}</small></span><span className="input-with-suffix"><DraftNumberInput value={value} min={min} max={max} step={step} onCommit={onCommit} /><em>{unit}</em></span></label>;
}

function DeviceLibrarySettings({ project, onUpdateType }: { project: ProjectSnapshot; onUpdateType: (id: string, patch: Partial<DeviceType>) => void }) {
  const { t } = useI18n();
  const editableTypes = project.deviceTypes.filter((type) => type.id !== 'rack' && ['device','furniture'].includes(type.family));
  const categories = project.categories.filter((category) => editableTypes.some((type) => type.categoryId === category.id));
  const [categoryId, setCategoryId] = useState(categories[0]?.id ?? '');
  const [typeId, setTypeId] = useState('');
  const activeCategory = categories.find((category) => category.id === categoryId) ?? categories[0];
  const categoryTypes = editableTypes.filter((type) => type.categoryId === activeCategory?.id);
  const selectedType = categoryTypes.find((type) => type.id === typeId) ?? categoryTypes[0];
  const selectedIndex = selectedType ? categoryTypes.findIndex((type) => type.id === selectedType.id) : -1;
  const chooseCategory = (nextCategoryId: string) => {
    const firstType = editableTypes.find((type) => type.categoryId === nextCategoryId);
    setCategoryId(nextCategoryId); setTypeId(firstType?.id ?? '');
  };
  const moveSelection = (direction: -1 | 1) => {
    const next = categoryTypes[selectedIndex + direction]; if (next) setTypeId(next.id);
  };

  return <div className="device-library-workspace">
    <article className="device-library-selector">
      <SettingCardHeading Icon={Grid3X3} title={t('Choose a category')} description={t('Only one device or furniture definition is edited at a time.')} />
      <div className="device-category-picker" role="tablist" aria-label={t('Device categories')}>{categories.map((category) => {
        const count = editableTypes.filter((type) => type.categoryId === category.id).length;
        return <button type="button" role="tab" key={category.id} className={activeCategory?.id === category.id ? 'active' : ''} aria-selected={activeCategory?.id === category.id} onClick={() => chooseCategory(category.id)}><ServiceGlyph service={category.serviceCategory} color={category.color} /><span><strong>{t(category.name)}</strong><small>{count} {t(count === 1 ? 'device' : 'devices')}</small></span></button>;
      })}</div>
      {selectedType && <div className="device-type-navigator">
        <button type="button" aria-label={t('Previous definition')} disabled={selectedIndex <= 0} onClick={() => moveSelection(-1)}><ArrowLeft size={16} /></button>
        <label className="device-type-select"><span>{t('Device or furniture')}</span><select aria-label={t('Device or furniture')} value={selectedType.id} onChange={(event) => setTypeId(event.target.value)}>{categoryTypes.map((type) => <option key={type.id} value={type.id}>{t(type.name)}</option>)}</select></label>
        <span className="device-type-counter"><strong>{selectedIndex + 1}</strong><small>{t('of')} {categoryTypes.length}</small></span>
        <button type="button" aria-label={t('Next definition')} disabled={selectedIndex >= categoryTypes.length - 1} onClick={() => moveSelection(1)}><ArrowRight size={16} /></button>
      </div>}
    </article>
    {selectedType ? <DeviceTypeSettings key={selectedType.id} type={selectedType} project={project} onUpdate={(patch) => onUpdateType(selectedType.id, patch)} /> : <div className="device-library-empty"><PlugZap size={25} /><strong>{t('No editable definitions in this category.')}</strong></div>}
  </div>;
}

function DeviceTypeSettings({ type, project, onUpdate }: { type: DeviceType; project: ProjectSnapshot; onUpdate: (patch: Partial<DeviceType>) => void }) {
  const { t } = useI18n();
  const [previewMode, setPreviewMode] = useState<'back' | 'port'>('back'); const [pendingService, setPendingService] = useState<ServiceCategory>(); const [selectedBackFace, setSelectedBackFace] = useState(type.defaultBackFace); const [selectedPortIndex, setSelectedPortIndex] = useState(type.defaultPorts.length ? 0 : -1);
  const selectedPort = selectedPortIndex >= 0 ? type.defaultPorts[selectedPortIndex] : undefined;
  const addPort = (serviceCategory: ServiceCategory, face: DevicePortTemplate['face'], position: DevicePortTemplate['position']) => {
    const port: DevicePortTemplate = { name: `${serviceCategory} connection`, portType: serviceCategory, direction: 'input', serviceCategory, connectorType: '', notes: '', position, face, required: true, spaceRequiredMm: type.defaultPortSpaceMm ?? 30 };
    onUpdate({ defaultPorts: [...type.defaultPorts, port] }); setSelectedPortIndex(type.defaultPorts.length); setPendingService(undefined); setPreviewMode('back');
  };
  const updatePort = (index: number, patch: Partial<DevicePortTemplate>) => onUpdate({ defaultPorts: type.defaultPorts.map((port, portIndex) => portIndex === index ? { ...port, ...patch } : port) });
  const removePort = (index: number) => { const next = type.defaultPorts.filter((_, portIndex) => portIndex !== index); onUpdate({ defaultPorts: next }); setSelectedPortIndex(next.length ? Math.min(index, next.length - 1) : -1); };
  const addableServices = project.categories.filter((category, index, categories) => !['structural','storage','transitions'].includes(category.serviceCategory) && categories.findIndex((item) => item.serviceCategory === category.serviceCategory) === index);
  return <article className="device-workbench">
    <div className="device-workbench-grid">
      <section className="device-preview-pane"><ObjectPreview3D type={type} color={type.defaultDisplayColor ?? '#6b747b'} backFace={selectedBackFace} ports={type.defaultPorts} mode={previewMode} pendingService={pendingService} serviceColors={Object.fromEntries(project.categories.map((item) => [item.serviceCategory, item.color]))} onBackFaceChange={setSelectedBackFace} onPlacePort={(face, position) => pendingService && addPort(pendingService, face, position)} /><div className="device-preview-toolbar"><span>{previewMode === 'port' ? t('Click the 3D model to place the selected connection.') : t('Click a surface to choose the back of the device.')}</span><button className="primary help-target" data-help={t('The face marked BACK is placed in contact with the selected wall, floor, or ceiling.')} disabled={selectedBackFace === type.defaultBackFace} onClick={() => { onUpdate({ defaultBackFace: selectedBackFace }); setPreviewMode('back'); setPendingService(undefined); }}>{t('Confirm BACK face')}</button></div></section>
      <section className="device-editor-pane">
        <article className="device-edit-section"><SettingCardHeading Icon={SlidersHorizontal} title={t('Placement defaults')} description={t('Values used for every new instance of this definition.')} /><div className="device-default-core"><label className="device-color-field help-target" data-help={t('Default enclosure color for new instances of this type.')}><span>{t('Display color')}</span><input aria-label={t('Display color')} title={t('Display color')} type="color" value={type.defaultDisplayColor ?? '#6b747b'} onChange={(event) => onUpdate({ defaultDisplayColor: event.target.value })} /></label><label className="field help-target" data-help={t('Surface association used when placing a new instance.')}><span>{t('Default association')}</span><select value={type.defaultAssociation} onChange={(event) => onUpdate({ defaultAssociation: event.target.value as DeviceType['defaultAssociation'] })}>{['wall','floor','ceiling','free'].map((association) => <option key={association} value={association}>{t(association)}</option>)}</select></label>{(['width','height','depth'] as const).map((dimension) => <label className="field" key={dimension}><span>{t(dimension)}</span><span className="input-with-suffix"><DraftNumberInput min={.1} value={type.defaultDimensions[dimension] / 10} onCommit={(value) => onUpdate({ defaultDimensions: { ...type.defaultDimensions, [dimension]: Math.round(value * 10) } })} /><em>cm</em></span></label>)}{type.unlimitedPorts && <label className="field help-target" data-help={t('Reserved enclosure face width and height used when this device grows for another termination.')}><span>{t('Default port space')}</span><span className="input-with-suffix"><DraftNumberInput min={1} step={.5} value={(type.defaultPortSpaceMm ?? 30) / 10} onCommit={(value) => onUpdate({ defaultPortSpaceMm: Math.max(10, Math.round(value * 10)) })} /><em>cm</em></span></label>}</div></article>
        <article className="device-edit-section device-connections-section"><SettingCardHeading Icon={Cable} title={t('Connection points')} description={t('Select one connection to edit, or choose a service and place a new point on the 3D model.')} /><div className="add-service-port">{addableServices.map((item) => <button key={item.id} className={pendingService === item.serviceCategory ? 'active' : ''} style={{ '--service-color': item.color } as React.CSSProperties} onClick={() => { setPendingService(item.serviceCategory); setPreviewMode('port'); }}>+ {t(item.name)}</button>)}</div><div className="device-port-workspace"><nav className="device-port-list" aria-label={t('Connection points')}>{type.defaultPorts.map((port, index) => <button type="button" key={index} className={index === selectedPortIndex ? 'active' : ''} onClick={() => { setSelectedPortIndex(index); setPendingService(undefined); setPreviewMode('back'); }}><i style={{ background: project.categories.find((item) => item.serviceCategory === port.serviceCategory)?.color ?? '#6b747b' }} /><span><strong>{port.name}</strong><small>{t(port.serviceCategory)} · {t(port.direction)}</small></span></button>)}</nav><div className="device-port-detail">{selectedPort ? <PortTemplateEditor port={selectedPort} onUpdate={(patch) => updatePort(selectedPortIndex, patch)} onRemove={() => removePort(selectedPortIndex)} /> : <div className="device-port-empty"><CircleDot size={22} /><strong>{t('No connection selected')}</strong><span>{t('Choose a service above, then click the exact position on the 3D model.')}</span></div>}</div></div></article>
      </section>
    </div>
  </article>;
}

function PortTemplateEditor({ port, onUpdate, onRemove }: { port: DevicePortTemplate; onUpdate: (patch: Partial<DevicePortTemplate>) => void; onRemove: () => void }) {
  const { t } = useI18n();
  return <div className="default-port-card"><div className="section-title-row"><div><strong>{port.name}</strong><p>{t('Position and technical identity')}</p></div><button type="button" className="text-danger" onClick={onRemove}>{t('Remove')}</button></div><div className="field-grid default-port-main-fields"><label className="field"><span>{t('Name')}</span><input value={port.name} onChange={(event) => onUpdate({ name: event.target.value })} /></label><label className="field"><span>{t('Connector')}</span><input value={port.connectorType} onChange={(event) => onUpdate({ connectorType: event.target.value })} /></label><label className="field"><span>{t('Direction')}</span><select value={port.direction} onChange={(event) => onUpdate({ direction: event.target.value as DevicePortTemplate['direction'] })}>{['input','output','bidirectional'].map((direction) => <option key={direction} value={direction}>{t(direction)}</option>)}</select></label><label className="field"><span>{t('Required face space')}</span><span className="input-with-suffix"><DraftNumberInput min={1} step={.5} value={(port.spaceRequiredMm ?? 30) / 10} onCommit={(value) => onUpdate({ spaceRequiredMm: Math.max(10, Math.round(value * 10)) })} /><em>cm</em></span></label></div><div className="port-position-grid">{([['x','Local X'],['y','Local Z (vertical)'],['z','Local Y (depth)']] as const).map(([axis,label]) => <label className="field" key={axis}><span>{t(label)}</span><span className="input-with-suffix"><DraftNumberInput step={.1} value={port.position[axis] / 10} onCommit={(value) => onUpdate({ position: { ...port.position, [axis]: Math.round(value * 10) } })} /><em>cm</em></span></label>)}</div><Toggle checked={port.required} label="Required connection" onChange={(required) => onUpdate({ required })} /></div>;
}

function PageHeading({ Icon = SlidersHorizontal, title, description }: { Icon?: typeof RouteIcon; title: string; description: string }) { const { t } = useI18n(); return <div className="settings-page-heading"><i><Icon size={19} /></i><div><h2>{t(title)}</h2><p>{t(description)}</p></div></div>; }
function SettingCardHeading({ Icon, title, description, action }: { Icon: typeof RouteIcon; title: string; description?: string; action?: React.ReactNode }) { return <div className="setting-card-heading"><i><Icon size={17} /></i><span><strong>{title}</strong>{description && <small>{description}</small>}</span>{action}</div>; }
function Toggle({ checked, label, onChange }: { checked: boolean; label: string; onChange: (checked: boolean) => void }) { const { t } = useI18n(); return <label className="switch-row"><button type="button" role="switch" aria-checked={checked} className={checked ? 'on' : ''} onClick={() => onChange(!checked)}><i /></button><span>{t(label)}</span></label>; }
