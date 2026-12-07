import type { Vec2, Wall } from '../../shared/types';

/** Plan-view hover uses the unsnapped pointer, including the empty opening area. */
export function openingHoverWallId(point: Vec2, walls: readonly Wall[], floorId: string): string | undefined {
  let closest: { id: string; distance: number } | undefined;
  for (const wall of walls) {
    if (wall.floorId !== floorId || wall.hidden) continue;
    const dx = wall.end.x - wall.start.x, dz = wall.end.z - wall.start.z;
    const length = Math.hypot(dx, dz);
    if (!length) continue;
    const along = ((point.x - wall.start.x) * dx + (point.z - wall.start.z) * dz) / length;
    const depth = Math.abs(((point.z - wall.start.z) * dx - (point.x - wall.start.x) * dz) / length);
    if (along < -10 || along > length + 10 || depth > wall.thicknessMm / 2 + 10) continue;
    if (!closest || depth < closest.distance) closest = { id: wall.id, distance: depth };
  }
  return closest?.id;
}
