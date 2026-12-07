import { describe, expect, it } from 'vitest';
import type { Floor, FloorBlueprint } from '../shared/types';
import { alignedBlueprintFloors, alignBlueprintPair, alignBlueprintToReference, blueprintOverlayMatrix, blueprintPixelToWorld, calibrateBlueprint, checkBlueprintAlignment, inheritBlueprintNorth, isBlueprintCalibrated, registerBlueprint, setBlueprintNorthArrow, shareBlueprintNorth, worldToBlueprintPixel } from '../src/lib/blueprint';
import { projectSchema } from '../server/validation';
import { createDefaultProject } from '../src/lib/project';

const image = (patch: Partial<FloorBlueprint> = {}): FloorBlueprint => ({ dataUrl: 'data:image/png;base64,AA==', fileName: 'plan.png', naturalWidth: 1200, naturalHeight: 800, scaleMmPerPixel: 10, rotationDeg: 0, offsetXmm: 0, offsetZmm: 0, opacity: .5, visible: true, ...patch });

describe('matching blueprint points', () => {
  it('confirms endpoints and a real length atomically, preserving the existing anchor', () => {
    const bp=image({alignmentPointPx:{x:200,z:300},offsetXmm:234,offsetZmm:-123});
    expect(isBlueprintCalibrated(bp)).toBe(false);
    const calibrated=calibrateBlueprint(bp,[{x:100.25,z:80.5},{x:400.25,z:80.5}],2400);
    expect(calibrated.scaleMmPerPixel).toBe(8);
    expect(calibrated.scaleLineLengthMm).toBe(2400);
    expect(isBlueprintCalibrated(calibrated)).toBe(true);
    expect(blueprintPixelToWorld(calibrated,calibrated.alignmentPointPx!)).toEqual(blueprintPixelToWorld(bp,bp.alignmentPointPx!));
    expect(isBlueprintCalibrated({...calibrated,scaleLinePx:[{x:1,z:1},{x:2,z:2}]})).toBe(false);
    expect(()=>calibrateBlueprint(bp,[{x:10,z:10},{x:10,z:10}],100)).toThrow();
    expect(()=>calibrateBlueprint(bp,[{x:10,z:10},{x:100,z:10}],0)).toThrow();
  });
  it('allows an explicit small scale correction without changing either north or inclination', () => {
    const ref=calibrateBlueprint(image({rotationDeg:20,offsetXmm:2000,offsetZmm:-1000}),[{x:10,z:10},{x:210,z:10}],2020);
    const source=calibrateBlueprint(image({naturalWidth:2000,naturalHeight:1400,rotationDeg:20,northArrowPx:[{x:100,z:100},{x:60,z:0}]}),[{x:0,z:0},{x:100,z:0}],1000);
    const saved=structuredClone(ref);
    const registration={referenceFloorId:'reference',pointPx:{x:100,z:200},directionPointPx:{x:500,z:200},referencePointPx:{x:300,z:100},referenceDirectionPointPx:{x:700,z:100},matchScale:true};
    const matched=registerBlueprint(source,ref,registration);
    expect(matched.scaleMmPerPixel).toBeCloseTo(10.1);
    expect(matched.rotationDeg).toBe(20);
    expect(matched.northArrowPx).toEqual(source.northArrowPx);
    expect(isBlueprintCalibrated(matched)).toBe(true);
    expect(matched.scaleLinePx).toBeUndefined();
    for (const [a,b] of [[registration.pointPx,registration.referencePointPx],[registration.directionPointPx,registration.referenceDirectionPointPx]]) {
      const actual=blueprintPixelToWorld(matched,a),expected=blueprintPixelToWorld(ref,b);
      expect(Math.hypot(actual.x-expected.x,actual.z-expected.z)).toBeLessThanOrEqual(2);
    }
    expect(ref).toEqual(saved);
    const moved=registerBlueprint(matched,ref,{referenceFloorId:'reference',pointPx:{x:600,z:300},referencePointPx:{x:500,z:200},matchScale:false});
    expect(isBlueprintCalibrated(moved)).toBe(true);
    expect(moved.scaleReference).toEqual(matched.scaleReference);
  });
  it('aligns correctly calibrated floors at different pixel resolutions by translation alone',()=>{
    for (const rotationDeg of [0,90,-45,17.4]) {
      const ref=image({rotationDeg,offsetXmm:2345,offsetZmm:-4567});
      const source=image({naturalWidth:2400,naturalHeight:1600,scaleMmPerPixel:5,rotationDeg,offsetXmm:-8000,offsetZmm:9000});
      const registration={referenceFloorId:'reference',pointPx:{x:400,z:600},referencePointPx:{x:200,z:300},directionPointPx:{x:1000,z:1400},referenceDirectionPointPx:{x:500,z:700},matchScale:false};
      let aligned=registerBlueprint(source,ref,registration);
      for (let i=0;i<20;i++)aligned=registerBlueprint(aligned,ref,registration);
      for(const [a,b] of [[registration.pointPx,registration.referencePointPx],[registration.directionPointPx,registration.referenceDirectionPointPx]]){
        const actual=blueprintPixelToWorld(aligned,a),expected=blueprintPixelToWorld(ref,b);
        expect(Math.hypot(actual.x-expected.x,actual.z-expected.z)).toBeLessThanOrEqual(2);
      }
      expect(aligned.rotationDeg).toBe(rotationDeg);expect(aligned.scaleMmPerPixel).toBe(5);
      expect(checkBlueprintAlignment(aligned,ref,registration)?.errorMm).toBeLessThan(1e-8);
    }
  });
  it('keeps scale by default but allows forced length matching without rotating for a noisy B',()=>{
    const bp=calibrateBlueprint(image({northArrowPx:[{x:100,z:200},{x:100,z:0}]}),[{x:0,z:0},{x:200,z:0}],2000);
    const registration={referenceFloorId:'reference',pointPx:{x:100,z:200},referencePointPx:{x:300,z:400},directionPointPx:{x:1000,z:205},referenceDirectionPointPx:{x:1200,z:400},matchScale:false};
    const aligned=registerBlueprint(bp,bp,registration);
    expect(aligned.rotationDeg).toBe(0);expect(aligned.northArrowPx).toEqual(bp.northArrowPx);expect(aligned.scaleMmPerPixel).toBe(10);
    expect(checkBlueprintAlignment(bp,bp,registration)?.errorMm).toBe(50);
    const forced=registerBlueprint(bp,bp,{...registration,directionPointPx:{x:900,z:200},matchScale:true});
    expect(forced.scaleMmPerPixel).toBeCloseTo(11.25);
    expect(forced.rotationDeg).toBe(0);expect(forced.northArrowPx).toEqual(bp.northArrowPx);
  });
  it('can resize either named floor using the reported 11.745m / 12.340m spans at 6.12 degrees',()=>{
    const bp=calibrateBlueprint(image({naturalWidth:1600,northArrowPx:[{x:100,z:200},{x:100,z:0}]}),[{x:0,z:0},{x:200,z:0}],2000);
    const current:Floor={id:'ground',name:'Ground floor',sortOrder:1,elevationMm:0,ceilingHeightMm:2700,blueprint:bp};
    const reference:Floor={...current,id:'underground',name:'Underground',sortOrder:0,elevationMm:-3000,blueprint:{...bp,offsetXmm:1234,offsetZmm:-567}};
    const angle=6.12*Math.PI/180;
    const registration={referenceFloorId:reference.id,pointPx:{x:100,z:100},referencePointPx:{x:100,z:100},directionPointPx:{x:1274.5,z:100},referenceDirectionPointPx:{x:100+1234*Math.cos(angle),z:100+1234*Math.sin(angle)},matchScale:false};
    const sourceBefore=structuredClone(current),referenceBefore=structuredClone(reference);
    for (const target of ['current','reference','none'] as const) {
      const result=alignBlueprintPair(current,reference,registration,target);
      const check=checkBlueprintAlignment(result.current.blueprint!,result.reference.blueprint!,registration)!;
      if(target!=='none')expect(check.sourceLengthMm).toBeCloseTo(check.referenceLengthMm,8);
      expect(check.angleDifferenceDeg).toBeCloseTo(6.12);
      expect(result.current.blueprint!.rotationDeg).toBe(0);expect(result.reference.blueprint!.rotationDeg).toBe(0);
      expect(result.current.blueprint!.northArrowPx).toEqual(bp.northArrowPx);expect(result.reference.blueprint!.northArrowPx).toEqual(bp.northArrowPx);
      if(target==='reference') {
        expect(result.reference.blueprint!.scaleMmPerPixel).toBeCloseTo(10*11745/12340);
        expect(result.current.blueprint!.scaleMmPerPixel).toBe(10);
        expect(result.reference.blueprint!.scaleReference?.floorId).toBe(current.id);
        const before=blueprintPixelToWorld(reference.blueprint!,registration.referencePointPx),after=blueprintPixelToWorld(result.reference.blueprint!,registration.referencePointPx);
        expect(Math.hypot(before.x-after.x,before.z-after.z)).toBeLessThanOrEqual(2);
      } else {
        expect(result.reference).toBe(reference);
        expect(result.current.blueprint!.scaleMmPerPixel).toBeCloseTo(target==='current'?10*12340/11745:10);
      }
      const a=blueprintPixelToWorld(result.current.blueprint!,registration.pointPx),b=blueprintPixelToWorld(result.reference.blueprint!,registration.referencePointPx);
      expect(Math.hypot(a.x-b.x,a.z-b.z)).toBeLessThanOrEqual(2);
    }
    expect(current).toEqual(sourceBefore);expect(reference).toEqual(referenceBefore);
  });
  it('keeps reference-calibrated legacy images calibrated after position-only alignment',()=>{
    const source=image({registration:{referenceFloorId:'old',pointPx:{x:0,z:0},referencePointPx:{x:0,z:0},directionPointPx:{x:100,z:0},referenceDirectionPointPx:{x:100,z:0},matchScale:true}});
    const result=registerBlueprint(source,image(),{referenceFloorId:'new',pointPx:{x:200,z:200},referencePointPx:{x:400,z:400},matchScale:false});
    expect(isBlueprintCalibrated(result)).toBe(true);expect(result.scaleReference?.floorId).toBe('old');
  });
  it('keeps independently calibrated scale unless matching it is explicitly requested', () => {
    const ref=calibrateBlueprint(image(),[{x:0,z:0},{x:200,z:0}],1000);
    const source=calibrateBlueprint(image(),[{x:0,z:0},{x:200,z:0}],2000);
    const result=registerBlueprint(source,ref,{referenceFloorId:'reference',pointPx:{x:100,z:200},directionPointPx:{x:100,z:600},referencePointPx:{x:300,z:100},referenceDirectionPointPx:{x:500,z:100},matchScale:false});
    expect(result.scaleMmPerPixel).toBe(source.scaleMmPerPixel);
    expect(result.scaleLineLengthMm).toBe(2000);
    expect(isBlueprintCalibrated(result)).toBe(true);
    expect(()=>registerBlueprint(source,image(),{referenceFloorId:'reference',pointPx:{x:0,z:0},referencePointPx:{x:0,z:0},matchScale:true})).toThrow();
  });
  it('shows the same transform in the overlay preview and the 3D plane', () => {
    const source=image({naturalWidth:2400,naturalHeight:1700,scaleMmPerPixel:7.3,rotationDeg:31,offsetXmm:1345,offsetZmm:-2651});
    const ref=image({rotationDeg:-17,scaleMmPerPixel:12.1,offsetXmm:-521,offsetZmm:215});
    const [a,b,c,d,e,f]=blueprintOverlayMatrix(source,ref);
    for (const point of [{x:0,z:0},{x:2400,z:1700},{x:125.7,z:567.2}]) {
      const expected=worldToBlueprintPixel(ref,blueprintPixelToWorld(source,point));
      expect(a*point.x+c*point.z+e).toBeCloseTo(expected.x,0);
      expect(b*point.x+d*point.z+f).toBeCloseTo(expected.z,0);
    }
  });
  it('records explicit pairs without moving or replacing the reference anchor', () => {
    const reference:Floor={id:'ref',name:'Ref',elevationMm:0,ceilingHeightMm:2700,sortOrder:0,blueprint:image({alignmentPointPx:{x:10,z:10}})};
    const current:Floor={...reference,id:'current',blueprint:registerBlueprint(image(),reference.blueprint!,{referenceFloorId:'ref',pointPx:{x:30,z:30},referencePointPx:{x:400,z:500},matchScale:false})};
    expect(alignedBlueprintFloors(current,[reference,current])).toEqual([reference]);
    expect(alignedBlueprintFloors(reference,[reference,current])).toEqual([current]);
    expect(reference.blueprint?.alignmentPointPx).toEqual({x:10,z:10});
    expect(alignedBlueprintFloors(current,[current])).toEqual([]);
  });
  it('keeps explicit point pairs aligned when project north changes', () => {
    const reference:Floor={id:'ref',name:'Ref',elevationMm:0,ceilingHeightMm:2700,sortOrder:0,blueprint:image()};
    const current:Floor={...reference,id:'current',blueprint:registerBlueprint(image(),reference.blueprint!,{referenceFloorId:'ref',pointPx:{x:30,z:30},referencePointPx:{x:400,z:500},matchScale:false})};
    const floors=shareBlueprintNorth([reference,current],'ref',[{x:100,z:100},{x:200,z:100}]);
    expect(alignedBlueprintFloors(floors[1],floors).map((floor)=>floor.id)).toEqual(['ref']);
  });
  it('shares north changes across registered floors without separating their anchors', () => {
    const bp = image({ alignmentPointPx: { x: 100, z: 200 } });
    const floors: Floor[] = [0,1,2].map((index) => ({ id: String(index), name: String(index), sortOrder: index, elevationMm: index * 3000, ceilingHeightMm: 2700, blueprint: structuredClone(bp) }));
    const updated = shareBlueprintNorth(floors, '1', [{ x: 200, z: 200 }, { x: 300, z: 200 }]);
    expect(updated.every((floor) => floor.blueprint?.rotationDeg === -90)).toBe(true);
    expect(alignedBlueprintFloors(updated[0], updated)).toHaveLength(2);
    expect(floors[0].blueprint?.rotationDeg).toBe(0);
  });
  it('sets north absolutely rather than preserving an old accidental relative inclination',()=>{
    const floors:Floor[]=[0,.7,-2].map((rotationDeg,index)=>({id:String(index),name:String(index),sortOrder:index,elevationMm:index*3000,ceilingHeightMm:2700,blueprint:image({rotationDeg})}));
    expect(shareBlueprintNorth(floors,'0',[{x:200,z:200},{x:300,z:200}]).map((floor)=>floor.blueprint?.rotationDeg)).toEqual([-90,-90,-90]);
  });
  it('gives newly uploaded images the existing absolute project north',()=>{
    const reference:Floor={id:'ref',name:'Ref',elevationMm:0,ceilingHeightMm:2700,sortOrder:0,blueprint:setBlueprintNorthArrow(image(),[{x:200,z:200},{x:300,z:200}])};
    const fresh=image({naturalWidth:2400,naturalHeight:1400});
    const result=inheritBlueprintNorth(fresh,[reference]);
    expect(result.rotationDeg).toBe(-90);expect(result.northArrowPx).toBeDefined();
    expect(setBlueprintNorthArrow(result,result.northArrowPx!).rotationDeg).toBeCloseTo(-90);
    expect(result.scaleMmPerPixel).toBe(fresh.scaleMmPerPixel);expect(result.offsetXmm).toBe(fresh.offsetXmm);
  });
  it('snaps near-vertical north clicks to the grid without moving the alignment anchor', () => {
    const source = image({ rotationDeg: .6261584535352004, alignmentPointPx: { x: 500, z: 300 } });
    const corrected = setBlueprintNorthArrow(source, [{ x: 798, z: 1436 }, { x: 796, z: 1253 }]);
    expect(Math.abs(corrected.rotationDeg)).toBe(0);
    const before = blueprintPixelToWorld(source, source.alignmentPointPx!);
    const after = blueprintPixelToWorld(corrected, corrected.alignmentPointPx!);
    expect(Math.hypot(before.x - after.x, before.z - after.z)).toBeLessThanOrEqual(2);
    expect(Math.abs(setBlueprintNorthArrow(image(), [{ x: 100, z: 300 }, { x: 150, z: 100 }]).rotationDeg)).toBeGreaterThan(1);
  });
  it('accepts zero opacity when saving a blueprint and rejects negative opacity', () => {
    const project = createDefaultProject();
    project.floors[0].blueprint = image({ opacity: 0 });
    expect(projectSchema.parse(project).floors[0].blueprint?.opacity).toBe(0);
    project.floors[0].blueprint.opacity = -.01;
    expect(projectSchema.safeParse(project).success).toBe(false);
  });
  it('reports alignment on both levels and stops reporting it when a point moves', () => {
    const base = image({ alignmentPointPx: { x: 100, z: 100 } });
    const upper = alignBlueprintToReference(image({ alignmentPointPx: { x: 300, z: 400 } }), base);
    const floors: Floor[] = [base, upper].map((blueprint, index) => ({ id: String(index), name: `Level ${index}`, elevationMm: index * 3000, ceilingHeightMm: 2700, sortOrder: index, blueprint }));
    expect(alignedBlueprintFloors(floors[0], floors).map((floor) => floor.id)).toEqual(['1']);
    expect(alignedBlueprintFloors(floors[1], floors).map((floor) => floor.id)).toEqual(['0']);
    floors[1].blueprint!.offsetXmm += 50;
    expect(alignedBlueprintFloors(floors[0], floors)).toEqual([]);
    floors[1].blueprint = undefined;
    expect(alignedBlueprintFloors(floors[0], floors)).toEqual([]);
  });
  it('aligns different image sizes, scales and north rotations without changing the reference', () => {
    const reference = image({ rotationDeg: 35, offsetXmm: 2400, offsetZmm: -1700, alignmentPointPx: { x: 240, z: 180 } });
    const current = image({ naturalWidth: 900, naturalHeight: 650, scaleMmPerPixel: 7.2, rotationDeg: -20, alignmentPointPx: { x: 680, z: 420 } });
    const before = structuredClone(reference);
    const aligned = alignBlueprintToReference(current, reference);
    expect(blueprintPixelToWorld(aligned, aligned.alignmentPointPx!)).toEqual(blueprintPixelToWorld(reference, reference.alignmentPointPx!));
    expect(aligned.rotationDeg).toBe(current.rotationDeg);
    expect(aligned.scaleMmPerPixel).toBe(current.scaleMmPerPixel);
    expect(reference).toEqual(before);
  });

  it('does not reposition an image until both matching points are supplied', () => {
    const current = image({ alignmentPointPx: { x: 50, z: 70 } });
    expect(alignBlueprintToReference(current, image())).toBe(current);
  });
});
