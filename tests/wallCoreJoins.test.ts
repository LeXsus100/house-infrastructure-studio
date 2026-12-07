import { describe, expect, it } from 'vitest';
import type { Wall } from '../shared/types';
import { wallCoreEndProfiles, wallRenderEndProfiles } from '../src/lib/geometry';
import { wallPrismSlices } from '../src/lib/wallMesh';

const wall = (id: string, x: number, z: number, ex: number, ez: number, thickness = 300): Wall => ({ id, name: id, floorId: 'floor', start: { x, z }, end: { x: ex, z: ez }, thicknessMm: thickness, structuralThicknessMm: thickness, liningLeftMm: 0, liningRightMm: 0, heightMm: 2700, hidden: false, locked: false });

describe('structural wall junctions', () => {
  it('does not collapse a short explicit return into a false T junction across its two ends',()=>{
    const a={...wall('21',4951,16225,-49,16225),thicknessMm:500,liningRightMm:200};
    const b={...wall('22',-49,16225,-49,16481),thicknessMm:500,liningRightMm:200};
    const c={...wall('23',-49,16481,-7199,16481),thicknessMm:500,liningRightMm:200};
    for(const walls of [[a,b,c],[c,b,a]]){
      expect(wallRenderEndProfiles(a,walls).end).toEqual(wallRenderEndProfiles(a,[a,b]).end);
      expect(wallRenderEndProfiles(c,walls).start).toEqual(wallRenderEndProfiles(c,[b,c]).start);
      expect(wallRenderEndProfiles(b,walls).start).toEqual(wallRenderEndProfiles(b,[a,b]).start);
      expect(wallRenderEndProfiles(b,walls).end).toEqual(wallRenderEndProfiles(b,[b,c]).end);
      const profiles=wallCoreEndProfiles(b,walls);
      const slices=wallPrismSlices({startNegativeX:0,startPositiveX:0,endNegativeX:256,endPositiveX:256,negativeDepth:-250,positiveDepth:50,bottomY:0,topY:2700},profiles,150,-100);
      expect(slices.every(s=>s.endNegativeX-s.startNegativeX>=250&&s.endPositiveX-s.startPositiveX>=250)).toBe(true);
    }
  });
  it('keeps the finished drywall face flat when offset trunk cores continue through an oblique branch',()=>{
    const branch=wall('17',1414,-5650,3113,1855);
    const left={...wall('18',3113,1855,-832,1855,200),thicknessMm:300,liningLeftMm:100};
    const right={...wall('19',3113,1755,4951,1755),thicknessMm:500,liningRightMm:200};
    for(const walls of [[branch,left,right],[right,left,branch]]){
      expect(wallCoreEndProfiles(left,walls).start.kind).toBe('square');
      expect(wallCoreEndProfiles(right,walls).start.kind).toBe('square');
      expect(wallRenderEndProfiles(left,walls).start).toEqual({negativeDepthMm:0,positiveDepthMm:0,kind:'square'});
      expect(wallRenderEndProfiles(right,walls).start).toEqual({negativeDepthMm:0,positiveDepthMm:0,kind:'square'});
    }
  });
  it('preserves the host face slope at an oblique stepped T joint',()=>{
    const branch=wall('17',1414,-5650,3113,1855);
    const left=wall('18',3113,1855,-832,1855);
    const right={...wall('19',3113,1855,4951,1855),thicknessMm:500,liningRightMm:200};
    const profiles=wallCoreEndProfiles(branch,[branch,left,right]);
    const slices=wallPrismSlices({startNegativeX:0,startPositiveX:0,endNegativeX:7695,endPositiveX:7695,negativeDepth:-150,positiveDepth:150,bottomY:0,topY:2700},profiles,150,0,false,true);
    expect(Math.abs(profiles.end.stepSlope??0)).toBeGreaterThan(.1);
    expect(slices).toHaveLength(2);
    expect(slices.every((slice)=>slice.endNegativeX!==slice.endPositiveX)).toBe(true);
  });
  it('does not pull a snapped corner towards a distant endpoint on a short return',()=>{
    const a=wall('23',-49,16481,-7199,16481);
    const b=wall('24',-7199,16481,-7199,16213);
    const c=wall('25',-7199,16213,-12449,16213);
    const end=wallCoreEndProfiles(a,[a,b,c]).end;
    expect(end).toEqual(wallCoreEndProfiles(a,[a,b]).end);
  });
  it('uses the real midspan host before a nearby corner, as at Wall-29/15', () => {
    const host=wall('15',-4910,587,-8710,587);
    const branch=wall('29',-8313,587,-8313,5953);
    const nearby={...wall('13',-13451,530,-8700,530,200),thicknessMm:400,liningRightMm:200};
    for(const walls of [[host,branch,nearby],[nearby,branch,host]]) expect(wallCoreEndProfiles(branch,walls).start).toEqual({negativeDepthMm:150,positiveDepthMm:150,kind:'square'});
  });
  it('keeps the straight run square and joins a branch to actual offset cores at Wall-26/27/28', () => {
    const branch={...wall('26',-12449,16213,-12449,5953),thicknessMm:500,liningRightMm:200};
    const left={...wall('27',-12449,5953,-13451,5953,200),thicknessMm:400,liningRightMm:200};
    const right=wall('28',-12449,5953,4951,5953);
    for(const walls of [[branch,left,right],[right,left,branch]]) {
      expect(wallCoreEndProfiles(left,walls).start).toEqual({negativeDepthMm:0,positiveDepthMm:0,kind:'square'});
      expect(wallCoreEndProfiles(right,walls).start).toEqual({negativeDepthMm:0,positiveDepthMm:0,kind:'square'});
      const end=wallCoreEndProfiles(branch,walls).end;
      expect(end.negativeDepthMm).toBe(-200);
      expect(end.positiveDepthMm).toBe(-150);
      expect(end.steps).toEqual([{depthMm:100,negativeOffsetMm:-200,positiveOffsetMm:-150}]);
      const slices=wallPrismSlices({startNegativeX:0,startPositiveX:0,endNegativeX:10260,endPositiveX:10260,negativeDepth:-250,positiveDepth:50,bottomY:0,topY:2700},wallCoreEndProfiles(branch,walls),150,-100,false,true);
      expect(slices).toHaveLength(2);
      expect(slices[0].positiveDepth).toBe(0);
      expect(slices[1].negativeDepth).toBe(0);
      expect(slices[0].endNegativeX).toBe(10060);
      expect(slices[0].endPositiveX).toBe(10060);
      expect(slices[1].endNegativeX).toBe(10110);
      expect(slices[1].endPositiveX).toBe(10110);
    }
  });
  it('keeps Wall-18/19 flat through the oblique Wall-17 branch with asymmetric drywall', () => {
    const branch = wall('17',1414,-5650,3113,1855);
    const left = wall('18',3113,1855,-832,1855);
    const right = { ...wall('19',3113,1855,4951,1855), thicknessMm:500,liningRightMm:200 };
    const square = { negativeDepthMm:0,positiveDepthMm:0,kind:'square' };
    for (const walls of [[branch,left,right],[right,left,branch],[left,branch,right]]) {
      expect(wallCoreEndProfiles(left,walls).start).toEqual(square);
      expect(wallCoreEndProfiles(right,walls).start).toEqual(square);
      expect(wallCoreEndProfiles(branch,walls).end.kind).toBe('miter');
    }
    // Reversing a wall's drawing direction also swaps its lining sides.
    const reversed = { ...right,start:right.end,end:right.start,liningLeftMm:200,liningRightMm:0 };
    expect(wallCoreEndProfiles(reversed,[branch,left,reversed]).end).toEqual(square);
    expect(wallCoreEndProfiles(left,[branch,left,reversed]).start).toEqual(square);
  });
  it('does not treat a nearby wall or a wall on another floor as a straight continuation', () => {
    const trunk = wall('trunk',0,0,3000,0);
    const branch = wall('branch',3000,0,3000,3000);
    const otherFloor = { ...wall('other',3000,0,6000,0),floorId:'upstairs' };
    expect(wallCoreEndProfiles(trunk,[trunk,branch,otherFloor]).end.kind).toBe('miter');
    const nearby = wall('nearby',3100,0,6000,0);
    expect(wallCoreEndProfiles(trunk,[trunk,branch,nearby]).end.kind).toBe('miter');
  });
  it('cuts an oblique midspan branch to the host face rather than leaving a square wedge', () => {
    const host = wall('06', -9080, -4216, 5882, -5472);
    const branch = wall('09', 2477, -5186, 3226, -1960);
    const profile = wallRenderEndProfiles(branch, [host, branch]).start;
    expect(profile.kind).toBe('miter');
    expect(profile.negativeDepthMm).not.toBe(profile.positiveDepthMm);
    expect(profile.negativeDepthMm).toBeGreaterThan(0);
    expect(profile.positiveDepthMm).toBeGreaterThan(0);
  });
  it('connects nearby unequal concrete cores independently of one-sided drywall', () => {
    const a = { ...wall('13', -13451, 530, -8700, 530, 200), thicknessMm: 400, liningRightMm: 200 };
    const b = wall('14', -8700, 530, -9147, -4675);
    const c = wall('15', -4910, 587, -8710, 587);
    const walls = [a,b,c];
    expect(wallCoreEndProfiles(a,walls).end.kind).toBe('square');
    expect(wallCoreEndProfiles(b,walls).start.kind).toBe('miter');
    expect(wallCoreEndProfiles(c,walls).end.kind).toBe('square');
    expect(a.end).toEqual({ x: -8700, z: 530 });
  });
  it('uses a square continuation for the offset Wall-31/24 short return, not a miter towards Wall-23/25',()=>{
    const a={...wall('23',-49,16481,-7199,16481),thicknessMm:500,liningRightMm:200};
    const b={...wall('24',-7199,16481,-7199,16213),thicknessMm:500,liningRightMm:200};
    const c={...wall('25',-7199,16213,-12449,16213),thicknessMm:500,liningRightMm:200};
    const d={...wall('31',-7160,16202,-7160,5953,100),thicknessMm:240,liningLeftMm:70,liningRightMm:70};
    const profile=wallCoreEndProfiles(d,[a,b,c,d]).start;
    expect(profile.kind).toBe('square');
    expect(profile.negativeDepthMm).toBe(profile.positiveDepthMm);
    expect(Math.abs(profile.negativeDepthMm)).toBeLessThan(12);
  });
});
