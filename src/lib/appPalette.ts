export type AppPaletteId = 'emerald' | 'ocean' | 'cobalt' | 'violet' | 'magenta' | 'rose' | 'amber' | 'copper' | 'teal' | 'slate';

export interface AppPalette {
  id: AppPaletteId;
  name: string;
  preview: [string, string, string];
}

export const APP_PALETTES: AppPalette[] = [
  { id: 'emerald', name: 'Emerald', preview: ['#91c6b8', '#386e61', '#e0ebe5'] },
  { id: 'ocean', name: 'Ocean', preview: ['#51bff5', '#006b9e', '#d7effb'] },
  { id: 'cobalt', name: 'Cobalt', preview: ['#70a7ff', '#245fbd', '#dce8fb'] },
  { id: 'violet', name: 'Violet', preview: ['#b399ff', '#6946bd', '#ece4fb'] },
  { id: 'magenta', name: 'Magenta', preview: ['#f28ad3', '#a83482', '#f8e1f0'] },
  { id: 'rose', name: 'Rose', preview: ['#ff8f9c', '#b23a4b', '#f8e0e4'] },
  { id: 'amber', name: 'Amber', preview: ['#f2c25d', '#8a5a00', '#f7ecd0'] },
  { id: 'copper', name: 'Copper', preview: ['#ee9a62', '#9c4e20', '#f8e5da'] },
  { id: 'teal', name: 'Teal', preview: ['#55d2cc', '#087a76', '#d7f2f0'] },
  { id: 'slate', name: 'Slate', preview: ['#a7bdc7', '#526b77', '#e4ecef'] }
];

export const LOCAL_APP_PALETTE_KEY = 'house-infrastructure-studio-palette';

export function isAppPaletteId(value: string | null | undefined): value is AppPaletteId {
  return APP_PALETTES.some((palette) => palette.id === value);
}

export function loadLocalAppPalette(storage: Pick<Storage, 'getItem'> = localStorage): AppPaletteId {
  const stored = storage.getItem(LOCAL_APP_PALETTE_KEY);
  return isAppPaletteId(stored) ? stored : 'emerald';
}

export function saveLocalAppPalette(palette: AppPaletteId, storage: Pick<Storage, 'setItem'> = localStorage) {
  storage.setItem(LOCAL_APP_PALETTE_KEY, palette);
}

export function applyAppPalette(palette: AppPaletteId, root: Pick<HTMLElement, 'dataset'> = document.documentElement) {
  root.dataset.palette = palette;
}
