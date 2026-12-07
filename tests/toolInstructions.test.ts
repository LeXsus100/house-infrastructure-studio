import { describe,expect,it } from 'vitest';
import { toolInstruction } from '../src/lib/toolInstructions';
import { numberedFloors } from '../src/lib/floors';
import { createDefaultProject } from '../src/lib/project';

describe('editor sidebar and footer',() => {
  it('orders displayed levels downwards without changing their floor numbers',() => {
    const base=createDefaultProject().floors[0];
    const floors=[{...base,id:'ground',elevationMm:0},{...base,id:'upper',elevationMm:3000},{...base,id:'lower',elevationMm:-3000}];
    expect(numberedFloors(floors).reverse().map(({number})=>number)).toEqual([1,0,-1]);
    expect(floors[0].id).toBe('ground');
  });
  it('provides instructions for each creation tool and the route junction mode',() => {
    for (const tool of ['wall','room','structure','device','route','container','measure','select'] as const) expect(toolInstruction(tool,'cable').length).toBeGreaterThan(20);
    expect(toolInstruction('structure','cable')).toContain('Openings snap');
    expect(toolInstruction('route','junction')).toContain('split');
    expect(toolInstruction('route','cable')).toContain('source device');
  });
});
