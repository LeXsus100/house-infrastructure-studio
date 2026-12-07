import {describe,expect,it} from 'vitest';
import {columnBase} from '../src/lib/columnBase';
import {createDefaultProject} from '../src/lib/project';

describe('drawn column bases',()=>{
  it('preserves arbitrary concave footprints using normalized local corners',()=>{
    const points=[{x:100,z:200},{x:500,z:200},{x:500,z:400},{x:300,z:400},{x:300,z:600},{x:100,z:600}];
    const base=columnBase(points)!;expect(base.width).toBe(400);expect(base.depth).toBe(400);
    expect(base.normalized.map(p=>({x:p.x*base.width+base.center.x,z:p.z*base.depth+base.center.z}))).toEqual(points);
  });
  it('rejects crossing and degenerate bases',()=>{
    expect(columnBase([{x:0,z:0},{x:100,z:100},{x:0,z:100},{x:100,z:0}])).toBeUndefined();
    expect(columnBase([{x:0,z:0},{x:100,z:0}])).toBeUndefined();
  });
  it('includes a floor-placeable chimney structural type',()=>{
    const type=createDefaultProject().deviceTypes.find(t=>t.id==='chimney')!;
    expect(type.family).toBe('structure');expect(type.defaultDimensions.height).toBe(2700);
  });
});
