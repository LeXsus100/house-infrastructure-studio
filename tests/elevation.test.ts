import { describe, expect, it } from 'vitest';
import type { Device, Wall } from '../shared/types';
import { buildChainedDeviceOffsetSpans, createDefaultWallElevationContent, formatWallRouteMetadata, uniqueDeviceHeightIndices, wallExportFiles, wallNorthProjection, wallSchemeDistance, wallSchemeSides } from '../src/lib/elevation';
import { createDefaultProject } from '../src/lib/project';

const wall = (id: string): Wall => ({
  id, floorId: 'floor', name: 'Wall 01', start: { x: 0, z: 0 }, end: { x: 3000, z: 0 }, heightMm: 2700,
  thicknessMm: 120, structuralThicknessMm: 120, liningLeftMm: 0, liningRightMm: 0, hidden: false, locked: false
});

const device = (project: ReturnType<typeof createDefaultProject>, targetWall: Wall, side: Device['wallSide']): Device => ({
  id: crypto.randomUUID(), typeId: 'power-outlet', name: `Outlet ${side}`, categoryId: 'electrical', serviceCategory: 'electrical', manufacturer: '', model: '', description: '', floorId: project.floors[0].id, wallId: targetWall.id, associationType: 'wall', position: { x: 1000, y: 300, z: side === 'right' ? -100 : 100 }, heightFromFloorMm: 300, rotationDeg: { x: 0, y: 0, z: 0 }, dimensions: { width: 80, height: 80, depth: 40 }, distanceAlongWallMm: 1000, depthInsideWallMm: side === 'right' ? -100 : side === 'left' ? 100 : 0, wallSide: side, mounting: 'surface', backFace: 'back', powerRequirements: '', networkRequirements: '', notes: '', installationStatus: 'planned', showLabel: false, ports: [], customProperties: [], locked: false, hidden: false
});

describe('wall scheme batch filenames', () => {
  it('keeps repeated wall names deterministic without overwriting ZIP entries', () => {
    const project = createDefaultProject('Example house'); const walls = [wall('a'), wall('b'), wall('c')];
    expect(wallExportFiles(project, walls).map((item) => item.fileName)).toEqual([
      'Example-house_Unassigned_Wall-01.png',
      'Example-house_Unassigned_Wall-01-2.png',
      'Example-house_Unassigned_Wall-01-3.png'
    ]);
  });

  it('keeps overall wall dimensions disabled by default', () => {
    expect(createDefaultWallElevationContent().showWallDimensions).toBe(false);
  });

  it('omits generic custom route wording while retaining technical subtypes', () => {
    expect(formatWallRouteMetadata('Custom cable', 'cable', 5020, 2590)).toBe('5.02 m tot | 2.59 m wall');
    expect(formatWallRouteMetadata('CAT6A', 'cable', 5020, 2590)).toBe('CAT6A · 5.02 m tot | 2.59 m wall');
  });

  it('uses a non-redundant chained dimension sequence for device offsets', () => {
    expect(buildChainedDeviceOffsetSpans([2200, 700, 1400, 1400.4], 3000)).toEqual([
      { startMm: 0, endMm: 700 },
      { startMm: 700, endMm: 1400 },
      { startMm: 1400, endMm: 2200 }
    ]);
  });

  it('draws only one height dimension for devices sharing the same elevation', () => {
    expect(uniqueDeviceHeightIndices([1400, 700, 1400.4, 2200, 699.5])).toEqual([0, 1, 3]);
  });

  it('emits only populated wall sides and mirrors Side B distances', () => {
    const project = createDefaultProject('Two-sided wall'); const targetWall = wall('wall-side'); project.walls = [targetWall];
    expect(wallSchemeSides(project, targetWall)).toEqual(['left']);
    project.devices = [device(project, targetWall, 'right')];
    expect(wallSchemeSides(project, targetWall)).toEqual(['right']);
    project.devices.push(device(project, targetWall, 'left'));
    expect(wallSchemeSides(project, targetWall)).toEqual(['left', 'right']);
    expect(wallSchemeDistance(1200, 5000, 'left')).toBe(1200);
    expect(wallSchemeDistance(1200, 5000, 'right')).toBe(3800);
  });

  it('uses standard toward/away projection symbols for wall north', () => {
    const eastWestWall = wall('east-west');
    expect(wallNorthProjection(eastWestWall, 'left')).toBe('away-from-observer');
    expect(wallNorthProjection(eastWestWall, 'right')).toBe('toward-observer');
    const northSouthWall = { ...wall('north-south'), end: { x: 0, z: -3000 } };
    expect(wallNorthProjection(northSouthWall, 'left')).toBe('right');
    expect(wallNorthProjection(northSouthWall, 'right')).toBe('left');
  });
});
