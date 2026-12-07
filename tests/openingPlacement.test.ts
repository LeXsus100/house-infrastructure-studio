import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { Wall } from '../shared/types';
import { openingHoverWallId } from '../src/lib/openingPlacement';

const wall: Wall = { id: 'wall', name: 'Wall', floorId: 'ground', start: { x: 0, z: 0 }, end: { x: 4000, z: 0 }, heightMm: 2700, thicknessMm: 500, structuralThicknessMm: 300, liningLeftMm: 100, liningRightMm: 100, hidden: false, locked: false };

describe('opening placement in plan view', () => {
  it('finds the complete wall footprint, including lining and opening gaps', () => {
    expect(openingHoverWallId({ x: 2000, z: 230 }, [wall], 'ground')).toBe('wall');
    expect(openingHoverWallId({ x: 2000, z: 0 }, [wall], 'ground')).toBe('wall');
    expect(openingHoverWallId({ x: 2000, z: 280 }, [wall], 'ground')).toBeUndefined();
  });
  it('ignores hidden walls, other floors and positions beyond the wall', () => {
    expect(openingHoverWallId({ x: 2000, z: 0 }, [wall], 'upper')).toBeUndefined();
    expect(openingHoverWallId({ x: 2000, z: 0 }, [{ ...wall, hidden: true }], 'ground')).toBeUndefined();
    expect(openingHoverWallId({ x: 4200, z: 0 }, [wall], 'ground')).toBeUndefined();
  });
  it('handles vertical walls and prefers the nearest wall centreline', () => {
    const vertical = { ...wall, id: 'vertical', end: { x: 0, z: 4000 } };
    expect(openingHoverWallId({ x: 200, z: 1500 }, [wall, vertical], 'ground')).toBe('vertical');
    expect(openingHoverWallId({ x: 50, z: 200 }, [wall, vertical], 'ground')).toBe('vertical');
  });
  it('wires both plan hover and the visible cursor to their dynamic values', () => {
    const viewport = readFileSync(new URL('../src/editor/HouseViewport.tsx', import.meta.url), 'utf8');
    expect(viewport).toMatch(/openingHoverWallId\(\{\s*x:\s*mToMm\(event.point.x\)/);
    expect(viewport).toContain('key="opening-preview"');
    expect(viewport).toContain('transparent opacity={.12} depthWrite={false}');
    expect(viewport).not.toContain('#bd71a5');
    const cursor = viewport.slice(viewport.indexOf("{cursorPoint && props.tool !== 'select'"));
    expect(cursor).toContain('<DraftingCursor color={markerColor} normal={cursorNormal} />');
    const cursorComponent = readFileSync(new URL('../src/editor/DraftingCursor.tsx', import.meta.url), 'utf8');
    expect(cursorComponent.match(/material=\{material\}/g)).toHaveLength(3);
    expect(cursorComponent).toContain('toneMapped: false');
  });
});
