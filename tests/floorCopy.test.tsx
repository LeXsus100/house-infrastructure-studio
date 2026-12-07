import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { Device, Wall } from '../shared/types';
import { copySelectionToFloors, floorCopyError } from '../src/lib/floorCopy';
import { commitHistory, createDefaultProject, createHistory, parseProjectBackup, redoHistory, serializeProject, undoHistory } from '../src/lib/project';
import { FloorCopyDialog } from '../src/components/FloorCopyDialog';

function setup(){
  const project=createDefaultProject(),ground=project.floors[0];
  const upper={...ground,id:crypto.randomUUID(),name:'Upper',elevationMm:3200,ceilingHeightMm:3000};
  const lower={...ground,id:crypto.randomUUID(),name:'Lower',elevationMm:-3200};
  project.floors.push(upper,lower);
  const type=project.deviceTypes.find((type)=>type.id==='chimney')!;
  const device:Device={id:crypto.randomUUID(),typeId:type.id,name:'Chimney',categoryId:type.categoryId,serviceCategory:type.serviceCategory,manufacturer:'',model:'',description:'',floorId:ground.id,associationType:'floor',position:{x:1234,y:1350,z:5678},heightFromFloorMm:1350,rotationDeg:{x:0,y:30,z:0},dimensions:{width:500,height:2700,depth:600},mounting:'surface',backFace:type.defaultBackFace,powerRequirements:'',networkRequirements:'',notes:'',installationStatus:'installed',showLabel:false,ports:[],customProperties:[],locked:false,hidden:false};
  project.devices=[device];
  const wall:Wall={id:crypto.randomUUID(),name:'Wall',floorId:ground.id,start:{x:0,z:0},end:{x:5000,z:0},thicknessMm:300,structuralThicknessMm:300,liningLeftMm:0,liningRightMm:0,heightMm:3000,locked:false,hidden:false};
  return {project,ground,upper,lower,device,wall,selection:{type:'device' as const,ids:[device.id]}};
}

describe('same-position floor copies',()=>{
  it('creates centred shared risers by default and does not span missing intermediate chimneys',()=>{
    const {project,upper,lower,device,selection}=setup();
    const result=copySelectionToFloors(project,selection,[upper.id,lower.id]);
    expect(result.addedRiserCount).toBe(2);
    for(const riser of result.project.devices.filter(d=>d.typeId==='floor-transition')){
      expect(riser.position.x).toBe(device.position.x);expect(riser.position.z).toBe(device.position.z);expect(riser.accessibleFloorIds).toHaveLength(2);expect(riser.ports).toHaveLength(2);expect(riser.ports.every(p=>p.deviceId===riser.id&&p.serviceCategory==='custom')).toBe(true);
    }
    expect(parseProjectBackup(serializeProject(result.project)).devices.filter(d=>d.typeId==='floor-transition')).toHaveLength(2);
    const again=copySelectionToFloors(result.project,selection,[upper.id]);expect(again.addedRiserCount).toBe(0);
    const higher={...upper,id:crypto.randomUUID(),elevationMm:6400};project.floors.push(higher);
    expect(copySelectionToFloors(project,selection,[higher.id]).addedRiserCount).toBe(0);
  });
  it('copies a chimney above and below with exact plan coordinates and independent geometry',()=>{
    const {project,upper,lower,device,selection}=setup();
    const result=copySelectionToFloors(project,selection,[upper.id,lower.id,upper.id],{createChimneyRisers:false});
    expect(result.copiedCount).toBe(2);expect(project.devices).toHaveLength(1);
    for(const copy of result.project.devices.slice(1)){
      expect(copy.position).toEqual(device.position);expect(copy.dimensions).toEqual(device.dimensions);
      expect(copy.rotationDeg).toEqual(device.rotationDeg);expect(copy.id).not.toBe(device.id);
      expect(copy.installationStatus).toBe('planned');expect(copy.dimensions).not.toBe(device.dimensions);
    }
    expect(result.project.routes).toEqual(project.routes);
    expect(parseProjectBackup(serializeProject(result.project)).devices).toHaveLength(3);
  });
  it('preserves ceiling attachment and regenerates device port identities',()=>{
    const {project,ground,upper,device,selection}=setup();
    const type=project.deviceTypes.find((type)=>type.defaultPorts.length)!;
    Object.assign(device,{typeId:type.id,associationType:'ceiling',position:{x:1000,y:ground.ceilingHeightMm-50,z:1200},dimensions:{width:100,height:100,depth:100},ports:type.defaultPorts.map((port)=>({...port,id:crypto.randomUUID(),deviceId:device.id}))});
    const copy=copySelectionToFloors(project,selection,[upper.id]).project.devices[1];
    expect(copy.position).toEqual({x:1000,y:2950,z:1200});
    expect(copy.ports[0].deviceId).toBe(copy.id);expect(copy.ports[0].id).not.toBe(device.ports[0].id);
  });
  it('requires a target wall and handles its reversed direction without moving the object',()=>{
    const {project,upper,device,selection,wall}=setup();project.walls=[wall];
    Object.assign(device,{associationType:'wall',wallId:wall.id,position:{x:1000,y:1000,z:180},dimensions:{width:100,height:100,depth:60}});
    expect(floorCopyError(project,selection,upper.id)).toMatch(/matching wall/);
    const target={...wall,id:crypto.randomUUID(),floorId:upper.id,start:wall.end,end:wall.start};project.walls.push(target);
    const copy=copySelectionToFloors(project,selection,[upper.id]).project.devices[1];
    expect(copy.wallId).toBe(target.id);expect(copy.position).toEqual(device.position);expect(copy.distanceAlongWallMm).toBe(4000);
  });
  it('copies openings with their wall and supports undo/redo as one edit',()=>{
    const {project,upper,device,wall}=setup();project.walls=[wall];Object.assign(device,{typeId:'window-opening',wallId:wall.id,associationType:'wall',position:{x:1000,y:1700,z:0},dimensions:{width:800,height:1000,depth:300}});
    const result=copySelectionToFloors(project,{type:'wall',ids:[wall.id]},[upper.id]);
    expect(result.project.devices[1].wallId).toBe(result.project.walls[1].id);
    expect(result.project.devices[1].floorId).toBe(upper.id);
    const history=commitHistory(createHistory(project),result.project);
    expect(undoHistory(history).present.walls).toHaveLength(1);
    expect(redoHistory(undoHistory(history)).present.walls).toHaveLength(2);
  });
  it('validates all targets before changing anything and prevents locked copies',()=>{
    const {project,upper,device,selection}=setup();
    expect(()=>copySelectionToFloors(project,selection,[upper.id,'missing'])).toThrow('target level');
    expect(project.devices).toHaveLength(1);device.locked=true;
    expect(()=>copySelectionToFloors(project,selection,[upper.id])).toThrow('Unlock');
  });
  it('shows level choices and explains unavailable levels in the dialog',()=>{
    const {project,selection}=setup();const markup=renderToStaticMarkup(<FloorCopyDialog project={project} selection={selection} onClose={()=>undefined} onCopy={()=>undefined}/>);
    expect(markup).toContain('Upper');expect(markup).toContain('Lower');expect(markup).toContain('Already on this level.');expect(markup).toContain('Copy selection');
  });
});
