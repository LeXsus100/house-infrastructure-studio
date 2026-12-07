import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const css=readFileSync(new URL('../src/drafting-theme.css',import.meta.url),'utf8');
const luminance=(hex:string) => {
  const rgb=hex.match(/[0-9a-f]{2}/gi)!.map((part) => parseInt(part,16)/255).map((value) => value<=.04045 ? value/12.92 : ((value+.055)/1.055)**2.4);
  return rgb[0]*.2126+rgb[1]*.7152+rgb[2]*.0722;
};
const contrast=(a:string,b:string) => (Math.max(luminance(a),luminance(b))+.05)/(Math.min(luminance(a),luminance(b))+.05);

describe('technical drafting theme',() => {
  it('separates workspace modes and centres shortcut glyphs without changing badge size',()=>{
    const toolbar=readFileSync(new URL('../src/components/TopToolbar.tsx',import.meta.url),'utf8');
    const sidebar=readFileSync(new URL('../src/components/LeftSidebar.tsx',import.meta.url),'utf8');
    expect(toolbar).toContain('separator workspace-view-separator');
    expect(toolbar.indexOf('workspace-view-separator')).toBeLessThan(toolbar.indexOf('className={props.viewMode'));
    expect(toolbar).toContain('<kbd><span>X</span></kbd>');
    expect(sidebar).toContain('<kbd><span>{shortcut}</span></kbd>');
    expect(css).toContain('text-box-edge: cap alphabetic');
    expect(css).toContain('width: 15px; height: 15px');
  });
  it('keeps body text, secondary text and primary action labels readable in both themes',() => {
    for (const selector of [':root',":root[data-theme='light']"]) {
      const start=css.indexOf(`${selector} {`); const block=css.slice(start,css.indexOf('}',start));
      const value=(token:string) => block.match(new RegExp(`--${token}: (#[0-9a-f]{6})`))![1];
      for (const background of ['bg','surface','surface-2','surface-3']) {
        expect(contrast(value('text'),value(background))).toBeGreaterThanOrEqual(4.5);
        expect(contrast(value('muted'),value(background))).toBeGreaterThanOrEqual(4.5);
      }
      expect(contrast(value('accent-text'),value('accent'))).toBeGreaterThanOrEqual(4.5);
    }
  });
  it('loads after the original layout stylesheet and retains local fonts',() => {
    const main=readFileSync(new URL('../src/main.tsx',import.meta.url),'utf8');
    expect(main.indexOf("import './drafting-theme.css'")).toBeGreaterThan(main.indexOf("import './styles.css'"));
    const original=readFileSync(new URL('../src/styles.css',import.meta.url),'utf8');
    expect(original).toContain('/font/Manrope-Regular.ttf');
    expect(original).toContain('/font/Manrope-Bold.ttf');
    expect(css).not.toMatch(/https?:\/\//);
  });
});
