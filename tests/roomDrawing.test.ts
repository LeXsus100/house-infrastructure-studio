import {describe,it,expect} from 'vitest';
import type {Wall} from '../shared/types';
import {buildRoomDrawingPlan,detectedRoomAt,roomBoundaryWallIds,snapRoomPoint,validRoomBoundary} from '../src/lib/roomDrawing';
import {polygonArea} from '../src/lib/geometry';
const wall=(id:string,x:number,z:number,ex:number,ez:number):Wall=>({id,name:id,floorId:'f',start:{x,z},end:{x:ex,z:ez},heightMm:2700,thicknessMm:200,structuralThicknessMm:200,liningLeftMm:0,liningRightMm:0,hidden:false,locked:false});
const box=()=>[wall('a',0,0,5000,0),wall('b',5000,0,5000,4000),wall('c',5000,4000,0,4000),wall('d',0,4000,0,0)];
describe('room drawing from finished wall faces',()=>{
  it('detects an enclosed four-wall room with net area and correct wall associations',()=>{
    const plan=buildRoomDrawingPlan(box()),room=detectedRoomAt(plan,{x:2000,z:2000});
    expect(room?.boundary).toHaveLength(4);expect(room?.wallIds.sort()).toEqual(['a','b','c','d']);
    expect(polygonArea(room!.boundary)).toBeCloseTo(4800*3800);
    expect(detectedRoomAt(plan,{x:-1000,z:2000})).toBeUndefined();
    expect(detectedRoomAt(plan,{x:0,z:2000})).toBeUndefined();
  });
  it('handles a divider meeting the middle of two walls without detecting the whole house',()=>{
    const plan=buildRoomDrawingPlan([...box(),wall('divider',2500,0,2500,4000)]);
    const left=detectedRoomAt(plan,{x:1000,z:2000})!,right=detectedRoomAt(plan,{x:4000,z:2000})!;
    expect(left).toBeDefined();expect(right).toBeDefined();
    expect(Math.max(...left.boundary.map(p=>p.x))).toBe(2400);
    expect(Math.min(...right.boundary.map(p=>p.x))).toBe(2600);
    expect(left.wallIds).toContain('divider');expect(right.wallIds).toContain('divider');
  });
  it('does not close a real gap and is invariant to wall order and direction',()=>{
    const walls=box();expect(detectedRoomAt(buildRoomDrawingPlan(walls.slice(1)),{x:2000,z:2000})).toBeUndefined();
    const reversed=walls.reverse().map(w=>({...w,start:w.end,end:w.start}));
    expect(polygonArea(detectedRoomAt(buildRoomDrawingPlan(reversed),{x:2000,z:2000})!.boundary)).toBeCloseTo(4800*3800);
  });
  it('snaps to finished corners and faces rather than wall centre lines',()=>{
    const plan=buildRoomDrawingPlan(box());
    expect(snapRoomPoint(plan,{x:120,z:125})).toEqual({point:{x:100,z:100},kind:'corner'});
    expect(snapRoomPoint(plan,{x:2000,z:135})?.point).toEqual({x:2000,z:100});
    expect(snapRoomPoint(plan,{x:2000,z:2000})).toBeUndefined();
    expect(roomBoundaryWallIds(plan,[{x:100,z:100},{x:4900,z:100},{x:4900,z:3900},{x:100,z:3900}]).sort()).toEqual(['a','b','c','d']);
  });
  it('rejects crossed or degenerate manual boundaries',()=>{
    expect(validRoomBoundary([{x:0,z:0},{x:5000,z:0},{x:5000,z:4000},{x:0,z:4000}])).toBe(true);
    expect(validRoomBoundary([{x:0,z:0},{x:5000,z:4000},{x:5000,z:0},{x:0,z:4000}])).toBe(false);
  });
  it('detects rotated rooms despite millimetre-rounded mitre faces',()=>{
    for(const angle of [.052,.117,.221,.416,.52,.23]){
      const rotate=(p:{x:number;z:number})=>({x:Math.round(p.x*Math.cos(angle)-p.z*Math.sin(angle)),z:Math.round(p.x*Math.sin(angle)+p.z*Math.cos(angle))});
      const walls=box().map(w=>({...w,thicknessMm:300,liningLeftMm:100,start:rotate(w.start),end:rotate(w.end)}));
      expect(detectedRoomAt(buildRoomDrawingPlan(walls),rotate({x:2000,z:2000}))?.wallIds).toHaveLength(4);
    }
  });
});
