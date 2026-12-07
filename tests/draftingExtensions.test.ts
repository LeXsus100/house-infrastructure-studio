import {describe,expect,it} from 'vitest';
import type {Wall} from '../shared/types';
import {wallDrawingSnap} from '../src/lib/geometry';
import {wallCoreObstacles,wallLiningVerticesMm} from '../src/lib/wallLining';
import {createDefaultProject} from '../src/lib/project';
import {projectSchema} from '../server/validation';

const wall=(id:string,x:number,z:number,ex:number,ez:number):Wall=>({id,name:id,floorId:'floor',start:{x,z},end:{x:ex,z:ez},heightMm:2700,thicknessMm:300,structuralThicknessMm:100,liningLeftMm:100,liningRightMm:100,hidden:false,locked:false});

describe('drafting alignment and material intersections',()=>{
  it('extends an existing wall axis into empty space before falling back to grid',()=>{
    const reference=wall('30',-5075,16481,-5075,14781);
    expect(wallDrawingSnap({x:-5060,z:10000},undefined,[reference],100,true,true)).toMatchObject({kind:'alignment',point:{x:-5075,z:10000}});
    expect(wallDrawingSnap({x:-5060,z:10000},undefined,[reference],100,true,false).kind).toBe('grid');
    expect(wallDrawingSnap({x:-5070,z:14780},undefined,[reference],100,true,true).kind).toBe('corner');
  });
  it('cuts a plus intersection by concrete width, never the whole finished wall width',()=>{
    const horizontal=wall('a',-1000,0,1000,0);const vertical=wall('b',0,-1000,0,1000);
    const obstacles=wallCoreObstacles(vertical,[horizontal,vertical],true);
    const vertices=wallLiningVerticesMm({startNegativeX:-1000,startPositiveX:-1000,endNegativeX:1000,endPositiveX:1000,negativeDepth:-50,positiveDepth:50,bottomY:0,topY:2700},obstacles);
    let area=0;
    for(let i=0;i<vertices.length;i+=9)if([vertices[i+1],vertices[i+4],vertices[i+7]].every((y)=>y===2700))area+=Math.abs((vertices[i+3]-vertices[i])*(vertices[i+8]-vertices[i+2])-(vertices[i+6]-vertices[i])*(vertices[i+5]-vertices[i+2]))/2;
    expect(area).toBeCloseTo(2000*100-100*100);
  });
  it('validates regular polygon column templates with a bounded side count',()=>{
    const project=createDefaultProject();const column=project.deviceTypes.find((type)=>type.id==='column')!;
    column.polygonSides=7;
    expect(projectSchema.parse(project).deviceTypes.find((type)=>type.id==='column')?.polygonSides).toBe(7);
    column.polygonSides=2;expect(projectSchema.safeParse(project).success).toBe(false);
  });
});
