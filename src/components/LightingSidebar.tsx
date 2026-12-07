import { House } from 'lucide-react';
import type { Floor } from '../../shared/types';
import { useI18n } from '../lib/i18n';
import { FloorSelector } from './FloorSelector';

interface Props {
  floors: Floor[];
  activeFloorId: string;
  showAllFloors: boolean;
  onActiveFloor: (id: string) => void;
  onShowAllFloors: (show: boolean) => void;
  onManageFloors: () => void;
}
/** Lighting mode deliberately exposes only level navigation. */
export function LightingSidebar({ floors, activeFloorId, showAllFloors, onActiveFloor, onShowAllFloors, onManageFloors }: Props) {
  const { t } = useI18n();
  return <aside className="left-sidebar lighting-sidebar">
    <FloorSelector floors={floors} activeFloorId={activeFloorId} onActiveFloor={(id) => { onShowAllFloors(false); onActiveFloor(id); }} onManageFloors={onManageFloors} />
    <div className="editor-house-scope"><button className={showAllFloors ? 'active' : ''} aria-pressed={showAllFloors} onClick={() => onShowAllFloors(!showAllFloors)}><House size={15} /><span>{t('Full house')}</span></button></div>
  </aside>;
}
