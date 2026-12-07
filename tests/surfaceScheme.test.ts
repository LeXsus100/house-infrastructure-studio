import { describe, expect, it } from 'vitest';
import type { Room } from '../shared/types';
import { createDefaultProject } from '../src/lib/project';
import { roomSurfaceBoundary, routeSegmentBelongsToSurface, surfacePlanOffset, surfaceSchemeExportName, surfaceViewDirectionLabel } from '../src/lib/surfaceScheme';

describe('floor and ceiling scheme exports', () => {
  const roomFor = (floorId: string): Room => ({ id: 'room', floorId, name: 'Main room', description: '', boundary: [], wallIds: [], areaMm2: 0, ceilingHeightMm: 2700, locked: false, hidden: false });

  it('uses deterministic local filenames', () => {
    const project = createDefaultProject('House & services'); const room = roomFor(project.floors[0].id);
    expect(surfaceSchemeExportName(project, room, 'floor', 'pdf')).toBe('House-e-services_Main-room_Floor-Scheme.pdf');
    expect(surfaceSchemeExportName(project, room, 'ceiling')).toBe('House-e-services_Main-room_Ceiling-Scheme.png');
  });

  it('keeps project north at the top by preserving the room x/z boundary', () => {
    const project = createDefaultProject(); const room = { ...roomFor(project.floors[0].id), boundary: [{ x: 100, z: 200 }, { x: 2100, z: 200 }, { x: 2100, z: 3200 }, { x: 100, z: 3200 }] };
    expect(roomSurfaceBoundary(project, room)).toEqual(room.boundary);
  });

  it('describes floor plans from above and reflected ceiling plans from below', () => {
    const labels = { viewedFromAbove: 'above', viewedFromBelow: 'below' };
    expect(surfaceViewDirectionLabel('floor', labels)).toBe('above');
    expect(surfaceViewDirectionLabel('ceiling', labels)).toBe('below');
    expect(surfaceViewDirectionLabel('floor', labels, 'below')).toBe('below');
    expect(surfaceViewDirectionLabel('ceiling', labels, 'above')).toBe('above');
  });

  it('mirrors the horizontal plan geometry for a view from below', () => {
    const bounds = { minX: 100, maxX: 2100, minZ: 200 };
    expect(surfacePlanOffset({ x: 400, z: 700 }, bounds, 'above')).toEqual({ x: 300, z: 500 });
    expect(surfacePlanOffset({ x: 400, z: 700 }, bounds, 'below')).toEqual({ x: 1700, z: 500 });
  });

  it('classifies concealed floor and ceiling segments independently', () => {
    const project = createDefaultProject(); const floor = project.floors[0];
    expect(routeSegmentBelongsToSurface(project, floor.id, 'floor', { x: 0, y: -150, z: 0 }, { x: 1000, y: -150, z: 0 })).toBe(true);
    expect(routeSegmentBelongsToSurface(project, floor.id, 'ceiling', { x: 0, y: floor.ceilingHeightMm + 50, z: 0 }, { x: 1000, y: floor.ceilingHeightMm + 50, z: 0 })).toBe(true);
    expect(routeSegmentBelongsToSurface(project, floor.id, 'floor', { x: 0, y: floor.ceilingHeightMm + 50, z: 0 }, { x: 1000, y: floor.ceilingHeightMm + 50, z: 0 })).toBe(false);
  });
});
