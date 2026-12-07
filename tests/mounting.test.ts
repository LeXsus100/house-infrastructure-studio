import {describe,it,expect} from 'vitest';
import {Euler,Vector3} from 'three';
import type {MountingFace,Wall} from '../shared/types';
import {deviceVerticalHalfExtentMm,mountingFaceOffset,mountingRotation,wallMountedPosition,worldToWallLocal} from '../src/lib/geometry';
import {createDefaultProject,parseProjectBackup,serializeProject} from '../src/lib/project';
const normals:Record<MountingFace,[number,number,number]>={front:[0,0,1],back:[0,0,-1],left:[-1,0,0],right:[1,0,0],top:[0,1,0],bottom:[0,-1,0]};
const rotate=(face:MountingFace,rotation:{x:number;y:number;z:number})=>new Vector3(...normals[face]).applyEuler(new Euler(rotation.x*Math.PI/180,rotation.y*Math.PI/180,rotation.z*Math.PI/180));
const dimensions={width:200,height:300,depth:40};
describe('BACK-face mounting contract',()=>{
  it('places every chosen BACK against the floor or ceiling, not half the unrotated height away',()=>{
    for(const face of Object.keys(normals) as MountingFace[])for(const association of ['floor','ceiling'] as const){
      const rotation=mountingRotation(face,association),normal=rotate(face,rotation),half=deviceVerticalHalfExtentMm(dimensions,rotation);
      expect(normal.y).toBeCloseTo(association==='floor'?-1:1);
      expect(half).toBeCloseTo(mountingFaceOffset(dimensions,face));
      const center=association==='floor'?half:2700-half;
      expect(center+normal.y*mountingFaceOffset(dimensions,face)).toBeCloseTo(association==='floor'?0:2700);
    }
    expect(deviceVerticalHalfExtentMm({width:103,height:150,depth:36},mountingRotation('back','ceiling'))).toBe(18);
  });
  it('orients all six faces against either side of walls at arbitrary angles',()=>{
    for(const degrees of [0,37,90,-70,180])for(const side of ['left','right'] as const)for(const face of Object.keys(normals) as MountingFace[]){
      const angle=degrees*Math.PI/180;
      const wall:Wall={id:'w',floorId:'f',name:'Wall',start:{x:0,z:0},end:{x:Math.round(4000*Math.cos(angle)),z:Math.round(4000*Math.sin(angle))},heightMm:2700,thicknessMm:200,structuralThicknessMm:200,liningLeftMm:0,liningRightMm:0,locked:false,hidden:false};
      const actual=Math.atan2(wall.end.z,wall.end.x),sign=side==='left'?1:-1;
      const expected=new Vector3(Math.sin(actual)*sign,0,-Math.cos(actual)*sign);
      expect(rotate(face,mountingRotation(face,'wall',wall,side)).dot(expected)).toBeCloseTo(1);
      const point=wallMountedPosition(wall,{x:wall.end.x/2,y:1000,z:wall.end.z/2},dimensions,face,side);
      expect(Math.abs(worldToWallLocal(wall,point).depthMm)).toBeCloseTo(100+mountingFaceOffset(dimensions,face),0);
    }
  });
  it('preserves explicit built-in BACK choices through project loading and serialization',()=>{
    const project=createDefaultProject();
    for(const id of ['access-point','smoke-detector','rack']){const type=project.deviceTypes.find(t=>t.id===id)!;type.defaultBackFace='front';type.defaultAssociation='ceiling';}
    project.deviceTypes.find(t=>t.id==='access-point')!.defaultDimensions={width:220,height:170,depth:50};
    const restored=parseProjectBackup(serializeProject(project));
    for(const id of ['access-point','smoke-detector','rack'])expect(restored.deviceTypes.find(t=>t.id===id)?.defaultBackFace).toBe('front');
    expect(restored.deviceTypes.find(t=>t.id==='access-point')!.defaultDimensions).toEqual({width:220,height:170,depth:50});
  });
});
