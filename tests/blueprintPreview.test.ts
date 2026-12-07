import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { FloorBlueprint } from '../shared/types';
import { blueprintOverlayBounds, blueprintOverlayMatrix } from '../src/lib/blueprint';
import { BlueprintAlignmentPreview } from '../src/components/BlueprintAlignmentPreview';
import { BlueprintAlignmentDialog } from '../src/components/BlueprintAlignmentDialog';

const blueprint: FloorBlueprint = {dataUrl:'data:image/png;base64,AA==',fileName:'plan.png',naturalWidth:1200,naturalHeight:800,scaleMmPerPixel:10,rotationDeg:0,offsetXmm:0,offsetZmm:0,opacity:.5,visible:true};

describe('interactive blueprint alignment preview',()=>{
  it('starts with position-only alignment and does not silently reuse a legacy A as a selected point',()=>{
    const floor={id:'current',name:'Upper',elevationMm:3000,sortOrder:1,ceilingHeightMm:2700,blueprint:{...blueprint,alignmentPointPx:{x:123,z:456}}};
    const reference={...floor,id:'reference',name:'Ground',elevationMm:0,blueprint};
    const html=renderToStaticMarkup(createElement(BlueprintAlignmentDialog,{floor,references:[reference],onApply:()=>undefined,onClose:()=>undefined}));
    expect(html).toContain('north stays fixed');
    expect(html).toContain('A–B · align &amp; scale');expect(html).not.toContain('position &amp; direction');
    expect(html.match(/>0\/1</g)).toHaveLength(2);
    expect(html).not.toContain('B · check only');
  });
  it('offers both floor names in a compact scale selector without the old restriction paragraphs',()=>{
    const floor={id:'current',name:'Ground floor',elevationMm:0,sortOrder:1,ceilingHeightMm:2700,blueprint:{...blueprint,registration:{referenceFloorId:'reference',pointPx:{x:100,z:100},referencePointPx:{x:100,z:100},directionPointPx:{x:1100,z:100},referenceDirectionPointPx:{x:1150,z:200},matchScale:false}}};
    const reference={...floor,id:'reference',name:'Underground',elevationMm:-3000,blueprint};
    const html=renderToStaticMarkup(createElement(BlueprintAlignmentDialog,{floor,references:[reference],onApply:()=>undefined,onClose:()=>undefined}));
    expect(html).toContain('aria-label="Resize floor"');expect(html).toContain('value="current">Ground floor');expect(html).toContain('value="reference">Underground');
    expect(html).toContain('Keep both scales');expect(html).not.toContain('up to 2%');expect(html).not.toContain('Larger or directional differences');
  });
  it('fits the union of both images, including rotated and negative-position corners',()=>{
    const source={...blueprint,naturalWidth:2400,rotationDeg:35,offsetXmm:-6000,offsetZmm:3500};
    const bounds=blueprintOverlayBounds(source,blueprint);
    expect(bounds.matrix).toEqual(blueprintOverlayMatrix(source,blueprint));
    expect(bounds.x).toBeLessThan(0);
    const [a,b,c,d,e,f]=bounds.matrix;
    const corners=[[0,0],[source.naturalWidth,0],[0,source.naturalHeight],[source.naturalWidth,source.naturalHeight]].map(([x,y])=>[a*x+c*y+e,b*x+d*y+f]);
    corners.push([0,0],[blueprint.naturalWidth,blueprint.naturalHeight]);
    for(const [x,y] of corners){expect(x).toBeGreaterThanOrEqual(bounds.x);expect(y).toBeGreaterThanOrEqual(bounds.z);expect(x).toBeLessThanOrEqual(bounds.x+bounds.width+1e-8);expect(y).toBeLessThanOrEqual(bounds.z+bounds.height+1e-8);}
  });
  it('renders a dedicated dialog with comparison, zoom, fit and return controls',()=>{
    const html=renderToStaticMarkup(createElement(BlueprintAlignmentPreview,{current:blueprint,reference:blueprint,currentName:'Upper',referenceName:'Ground',onClose:()=>undefined,onApply:()=>undefined}));
    expect(html).toContain('role="dialog"');
    for(const label of ['Interactive alignment preview','Current level opacity','Zoom in','Zoom out','Fit preview','Back to matching points','Apply alignment']) expect(html).toContain(label);
    expect(html.match(/<image /g)).toHaveLength(2);
    expect(html).toContain('Upper');expect(html).toContain('Ground');
    expect(html).toContain('middle-drag to pan');
  });
});
