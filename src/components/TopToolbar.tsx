import { BarChart3, BookOpen, CircleAlert, Download, Eye, FolderOpen, Home, Moon, PanelTop, PencilRuler, Redo2, RotateCcw, Save, ScanEye, Settings, Sun, Undo2 } from 'lucide-react';
import { DOCUMENTATION_URL } from '../../shared/branding';
import type { ProjectSnapshot, ThemeMode, ViewMode } from '../../shared/types';
import type { ViewCommand } from '../editor/HouseViewport';
import { useI18n } from '../lib/i18n';
import { ToolbarMenu } from './ToolbarMenu';

interface Props {
  project: ProjectSnapshot;
  appIconUrl: string;
  saveState: 'saved' | 'saving' | 'error';
  lastSavedAt?: string;
  saveErrorMessage?: string;
  viewMode: ViewMode;
  projection: 'perspective' | 'orthographic';
  theme: ThemeMode;
  canUndo: boolean;
  canRedo: boolean;
  page: 'editor' | 'overview' | 'light';
  workspaceMode: 'edit' | 'view';
  onSave: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onViewMode: (mode: ViewMode) => void;
  onToggle2D: () => void;
  onView: (command: ViewCommand) => void;
  onTheme: (theme: ThemeMode) => void;
  onOpenProjectManager: () => void;
  onOpenElevation: () => void;
  onBatchExport: () => void;
  onPage: (page: 'editor' | 'overview' | 'light') => void;
  onOpenDiagnostics: () => void;
  onOpenSettings: () => void;
  onWorkspaceMode: (mode: 'edit' | 'view') => void;
}

export function TopToolbar(props: Props) {
  const { language, setLanguage, t } = useI18n();
  const savedTime = props.lastSavedAt ? new Date(props.lastSavedAt).toLocaleTimeString(language === 'it' ? 'it-IT' : 'en-GB', { hour: '2-digit', minute: '2-digit' }) : undefined;
  const saveTooltip = props.saveState === 'error'
    ? `${t('Autosave error')}: ${props.saveErrorMessage ?? t('Local save failed.')}`
    : props.saveState === 'saving'
      ? t('Unsaved changes are being stored locally.')
      : savedTime ? `${t('Saved locally at')} ${savedTime}` : t('Saved locally');
  return <header className="top-toolbar">
    <div className="brand-area"><div className="brand"><img src={props.appIconUrl} alt="" /><div><strong>{props.project.title}</strong></div></div><button className={props.page === 'overview' ? 'overview-nav active' : 'overview-nav'} title={t(props.page === 'editor' ? 'Open project overview' : 'Return to editor')} onClick={() => props.onPage(props.page === 'editor' ? 'overview' : 'editor')}><BarChart3 size={16} /><span>{t(props.page === 'editor' ? 'Overview' : 'Editor')}</span></button><button className={props.page === 'light' ? 'diagnostics-nav active' : 'diagnostics-nav'} title={t('Open project diagnostics')} onClick={props.onOpenDiagnostics}><CircleAlert size={16} /><span>{t('Diagnostics')}</span></button><button className="settings-nav" title={t('Open editor settings')} onClick={props.onOpenSettings}><Settings size={16} /><span>{t('Settings')}</span></button></div>
    <nav className="toolbar-actions" aria-label="Project and view actions">
      <button title={t('Open or manage projects')} onClick={props.onOpenProjectManager}><FolderOpen size={17} /><span>{t('Projects')}</span></button>
      <button className={`save-state custom-tooltip ${props.saveState}`} data-tooltip={saveTooltip} aria-label={saveTooltip} onClick={props.onSave}><Save size={17} /></button>
      <span className="separator" />
      <button title={t('Undo (Ctrl+Z)')} disabled={!props.canUndo} onClick={props.onUndo}><Undo2 size={17} /></button><button title={t('Redo (Ctrl+Y)')} disabled={!props.canRedo} onClick={props.onRedo}><Redo2 size={17} /></button>
      <span className="separator" />
      {props.page === 'editor' && <div className="workspace-mode-control" data-tutorial="workspace-mode" aria-label={t('Workspace mode')}>
        <button className={props.workspaceMode === 'edit' ? 'active' : ''} aria-pressed={props.workspaceMode === 'edit'} title={t('Enable creation and editing tools')} onClick={() => props.onWorkspaceMode('edit')}><PencilRuler size={15} /><span>{t('Edit')}</span></button>
        <button className={props.workspaceMode === 'view' ? 'active' : ''} aria-pressed={props.workspaceMode === 'view'} title={t('Hide editor panels and navigate without creating objects')} onClick={() => props.onWorkspaceMode('view')}><ScanEye size={15} /><span>{t('View')}</span></button>
      </div>}
      {props.page === 'editor' && <span className="separator workspace-view-separator" aria-hidden="true" />}
      <button disabled={props.page === 'light'} className={props.viewMode === 'xray' ? 'xray-toggle active' : 'xray-toggle'} title={t(props.page === 'light' ? 'Lighting view always uses X-ray.' : 'Toggle X-ray (X): make walls transparent and reveal services')} aria-pressed={props.viewMode === 'xray'} onClick={() => props.onViewMode(props.viewMode === 'xray' ? 'normal' : 'xray')}><Eye size={17} /><span>{t(props.viewMode === 'xray' ? 'X-ray ON' : 'X-ray')}</span><kbd><span>X</span></kbd></button>
      <button data-tutorial="2d-view" className={props.projection === 'orthographic' ? 'view-2d-toggle active' : 'view-2d-toggle'} aria-pressed={props.projection === 'orthographic'}
        title={t(props.projection === 'orthographic' ? 'Disable 2D view and return to perspective' : 'Enable 2D orthographic plan view')} onClick={props.onToggle2D}>
        <PanelTop size={17} /><span>{t('2D View')}</span>
      </button>
      <button title={t('Reset camera')} onClick={() => props.onView('reset')}><RotateCcw size={17} /></button>
      <span className="separator" />
      <ToolbarMenu icon={<Download size={16} />} label={t('Export')} options={[
        { value: 'elevation', label: t('Selected wall scheme'), description: t('Printable PNG or PDF') },
        { value: 'batch', label: t('Batch wall schemes'), description: t('One PNG or PDF per selected wall') }
      ]} onSelect={(value) => { if (value === 'elevation') props.onOpenElevation(); if (value === 'batch') props.onBatchExport(); }} />
      <div className="theme-control" aria-label={t('Theme')}><button className={props.theme === 'light' ? 'active' : ''} title={t('Light theme')} onClick={() => props.onTheme('light')}><Sun size={15} /></button><button className={props.theme === 'system' ? 'active' : ''} title={t('Use system theme')} onClick={() => props.onTheme('system')}><Home size={15} /></button><button className={props.theme === 'dark' ? 'active' : ''} title={t('Dark theme')} onClick={() => props.onTheme('dark')}><Moon size={15} /></button></div>
      <div className="language-control" aria-label="Language"><button className={language === 'en' ? 'active' : ''} onClick={() => setLanguage('en')}>EN</button><button className={language === 'it' ? 'active' : ''} onClick={() => setLanguage('it')}>IT</button></div>
      <a className="documentation-link" href={DOCUMENTATION_URL} target="_blank" rel="noreferrer" aria-label={t('Open documentation')} title={t('Open documentation')}><BookOpen size={15} /></a>
    </nav>
  </header>;
}
