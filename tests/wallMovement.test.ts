import { describe,expect,it } from 'vitest';
import type { Wall } from '../shared/types';
import { createDefaultProject } from '../src/lib/project';
import { nudgeWalls } from '../src/lib/wallMovement';

const setup=() => {
  const project=createDefaultProject();
  const wall=(id:string,x:number,z:number,ex:number,ez:number):Wall => ({id,floorId:project.floors[0].id,name:id,start:{x,z},end:{x:ex,z:ez},heightMm:2700,thicknessMm:300,structuralThicknessMm:300,liningLeftMm:0,liningRightMm:0,locked:false,hidden:false});
  return {project,wall};
};
describe('wall nudging',() => {
  it('supports exact 5 mm steps',() => {
    const {project,wall}=setup();project.walls=[wall('selected',0,0,3000,0),wall('attached',3000,0,3000,2000)];
    const result=nudgeWalls(project,['selected'],{x:5,z:0});
    expect(result.walls[0].start.x).toBe(5);
    expect(result.walls[0].end.x).toBe(3005);
    expect(result.walls[1].start.x).toBe(3005);
    expect(result.walls[1].end.x).toBe(3000);
  });
  it('moves a wall and stretches only attached endpoints without mutating the source',() => {
    const {project,wall}=setup();
    project.walls=[wall('selected',0,0,3000,0),wall('branch',1500,0,1500,2000),wall('end',3000,0,3000,2000),wall('other',6000,0,7000,0)];
    const result=nudgeWalls(project,['selected'],{x:0,z:-50});
    expect(result.walls[0].start).toEqual({x:0,z:-50});
    expect(result.walls[1].start).toEqual({x:1500,z:-50});
    expect(result.walls[1].end).toEqual({x:1500,z:2000});
    expect(result.walls[2].start).toEqual({x:3000,z:-50});
    expect(result.walls[3]).toBe(project.walls[3]);
    expect(project.walls[0].start.z).toBe(0);
  });
  it('moves a receiving trunk when nudging a midspan branch',() => {
    const {project,wall}=setup();project.walls=[wall('trunk',0,0,3000,0),wall('branch',1500,0,1500,2000)];
    expect(nudgeWalls(project,['branch'],{x:50,z:0}).walls[0].end.x).toBe(3050);
  });
  it('blocks locked attachments atomically and leaves other floors alone',() => {
    const {project,wall}=setup();project.walls=[wall('selected',0,0,3000,0),{...wall('locked',3000,0,3000,2000),locked:true}];
    expect(()=>nudgeWalls(project,['selected'],{x:50,z:0})).toThrow('Unlock');
    project.walls[1].floorId='another-floor';
    expect(nudgeWalls(project,['selected'],{x:50,z:0}).walls[1]).toBe(project.walls[1]);
  });
  it('moves several selected walls only once per keypress',() => {
    const {project,wall}=setup();project.walls=[wall('a',0,0,3000,0),wall('b',3000,0,3000,2000)];
    const result=nudgeWalls(project,['a','b'],{x:50,z:0});
    expect(result.walls[0].end).toEqual(result.walls[1].start);
    expect(result.walls[1].start.x).toBe(3050);
  });
});
