import { describe, expect, it } from 'vitest';
import { APP_PALETTES, LOCAL_APP_PALETTE_KEY, applyAppPalette, loadLocalAppPalette, saveLocalAppPalette } from '../src/lib/appPalette';

describe('local application palettes', () => {
  it('offers ten distinct choices and falls back safely', () => {
    expect(APP_PALETTES).toHaveLength(10);
    expect(new Set(APP_PALETTES.map((palette) => palette.id)).size).toBe(10);
    expect(loadLocalAppPalette({ getItem: () => 'not-a-palette' })).toBe('emerald');
  });

  it('stores and applies the selected palette without touching project data', () => {
    const values = new Map<string, string>();
    saveLocalAppPalette('cobalt', { setItem: (key, value) => values.set(key, value) });
    expect(values.get(LOCAL_APP_PALETTE_KEY)).toBe('cobalt');
    const root = { dataset: {} as DOMStringMap };
    applyAppPalette('cobalt', root);
    expect(root.dataset.palette).toBe('cobalt');
  });
});
