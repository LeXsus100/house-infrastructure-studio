import { describe, expect, it } from 'vitest';
import { subtractCorePolygon, wallLiningVerticesMm } from '../src/lib/wallLining';

const rectangle = (x: number, z: number, width: number, depth: number) => [{ x,z }, { x:x+width,z }, { x:x+width,z:z+depth }, { x,z:z+depth }];
const area = (p: ReturnType<typeof rectangle>) => Math.abs(p.reduce((sum,a,i) => { const b=p[(i+1)%p.length]; return sum+a.x*b.z-b.x*a.z; },0)/2);
const bounds = { startNegativeX: 0, startPositiveX: 0, endNegativeX: 1000, endPositiveX: 1000, negativeDepth: 0, positiveDepth: 200, bottomY: 0, topY: 2700 };

describe('drywall/concrete intersection trimming', () => {
  it('removes only the lining overlapping a receiving concrete core', () => {
    const parts = subtractCorePolygon(rectangle(0,0,1000,200), rectangle(850,-100,300,400));
    expect(parts.reduce((sum,p) => sum+area(p),0)).toBeCloseTo(850*200);
    expect(parts.flat().every((p) => p.x <= 850)).toBe(true);
  });
  it('keeps a non-intersecting lining intact and removes a fully covered lining', () => {
    expect(subtractCorePolygon(rectangle(0,0,1000,200),rectangle(1100,0,100,200)).reduce((sum,p) => sum+area(p),0)).toBe(200000);
    expect(subtractCorePolygon(rectangle(0,0,1000,200),rectangle(-1,-1,1002,202))).toEqual([]);
  });
  it('retains the lining above a shorter receiving core', () => {
    const vertices = wallLiningVerticesMm(bounds,[{ polygon:rectangle(850,-100,300,400),heightMm:1500 }]);
    const points = Array.from({length:vertices.length/3},(_,i) => vertices.slice(i*3,i*3+3));
    expect(points.filter((p) => p[1]<1500).every((p) => p[0]<=850)).toBe(true);
    expect(points.some((p) => p[0]===1000 && p[1]===2700)).toBe(true);
    expect(vertices.every(Number.isFinite)).toBe(true);
  });
});
