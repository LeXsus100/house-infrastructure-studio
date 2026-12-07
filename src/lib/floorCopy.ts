import type { Device, Floor, ProjectSnapshot, Selection, Wall } from '../../shared/types';
import { pointInPolygon, wallLength, worldToWallLocal } from './geometry';
import { chimneyCopyRisers } from './chimneyRisers';

const openings = new Set(['door-opening','window-opening']);
export const supportsFloorCopy = (selection: Selection) => ['wall','room','device'].includes(selection.type);

function selectedObjects(project: ProjectSnapshot, selection: Selection) {
  if (!supportsFloorCopy(selection)) throw new Error('Copy devices, structures, walls or rooms.');
  const items = selection.type==='wall'?project.walls:selection.type==='room'?project.rooms:project.devices;
  const selected=items.filter((item)=>selection.ids.includes(item.id));
  if (!selected.length || selected.length!==new Set(selection.ids).size) throw new Error('The selected objects are no longer available.');
  if (selected.some((item)=>item.locked)) throw new Error('Unlock the selection before copying.');
  return selected;
}

function matchingWall(project: ProjectSnapshot, device: Device, floor: Floor): Wall | undefined {
  const source=project.walls.find((wall)=>wall.id===device.wallId);
  if (!source) return undefined;
  return project.walls.find((wall)=>{
    if(wall.floorId!==floor.id || wall.hidden || (openings.has(device.typeId)&&wall.locked) || wall.thicknessMm!==source.thicknessMm) return false;
    const start=worldToWallLocal(wall,{...source.start,y:0}),end=worldToWallLocal(wall,{...source.end,y:0});
    const local=worldToWallLocal(wall,device.position),margin=openings.has(device.typeId)?device.dimensions.width/2:0;
    return Math.abs(start.depthMm)<2 && Math.abs(end.depthMm)<2 && local.distanceAlongMm>=margin && local.distanceAlongMm<=wallLength(wall)-margin && device.position.y+device.dimensions.height/2<=wall.heightMm;
  });
}

/** Read-only eligibility check: never creates IDs, copies data, or modifies a project. */
export function floorCopyError(project: ProjectSnapshot, selection: Selection, targetFloorId: string): string | undefined {
  try {
    const selected=selectedObjects(project,selection);
    const target=project.floors.find((floor)=>floor.id===targetFloorId);
    if (!target) return 'The target level no longer exists.';
    const items=selected.filter((item)=>item.floorId!==target.id);
    if (!items.length) return 'Already on this level.';
    if (selection.type==='device') for (const item of items as Device[]) {
      const type=project.deviceTypes.find((type)=>type.id===item.typeId);
      if (type?.family==='transition' || item.typeId==='staircase') return 'Place floor transitions and staircases with their creation tools.';
      if ((item.wallId || item.associationType==='wall') && !matchingWall(project,item,target)) return 'A matching wall is required at the same position.';
      const sourceFloor=project.floors.find((floor)=>floor.id===item.floorId);
      if (item.associationType==='ceiling' && item.position.y+target.ceilingHeightMm-(sourceFloor?.ceilingHeightMm??target.ceilingHeightMm)<item.dimensions.height/2) return 'This level is too low for the selected device.';
    }
    if(selection.type==='wall' && project.devices.some((device)=>device.locked && device.wallId && items.some((wall)=>wall.id===device.wallId) && openings.has(device.typeId))) return 'Unlock the selection before copying.';
    return undefined;
  } catch(error) { return error instanceof Error ? error.message : 'The selection cannot be copied.'; }
}

function cloneDevice(source: Device, target: Floor, project: ProjectSnapshot, wall?: Wall): Device {
  const device=structuredClone(source), id=crypto.randomUUID();
  const ports=new Map(device.ports.map((port)=>[port.id,crypto.randomUUID()]));
  const rackPorts=new Map(device.rackConfiguration?.modules.flatMap((module)=>module.ports).map((port)=>[port.id,crypto.randomUUID()])??[]);
  const shelves=new Map<string,string>();
  device.rackConfiguration?.modules.forEach((module)=>{if(module.shelfGroupId&&!shelves.has(module.shelfGroupId))shelves.set(module.shelfGroupId,crypto.randomUUID());});
  const sourceFloor=project.floors.find((floor)=>floor.id===source.floorId);
  const y=device.associationType==='ceiling'?device.position.y+target.ceilingHeightMm-(sourceFloor?.ceilingHeightMm??target.ceilingHeightMm):device.position.y;
  const local=wall?worldToWallLocal(wall,{...device.position,y}):undefined;
  return {...device,id,floorId:target.id,roomId:project.rooms.find((room)=>room.floorId===target.id && pointInPolygon(device.position,room.boundary))?.id,
    wallId:wall?.id,position:{...device.position,y},heightFromFloorMm:y,
    distanceAlongWallMm:local?.distanceAlongMm,depthInsideWallMm:local?.depthMm,wallSide:local?(local.depthMm<0?'right':local.depthMm>0?'left':'center'):undefined,
    accessibleFloorIds:undefined,transitionToFloorId:undefined,riserRouteLinks:undefined,junctionRouteGroups:undefined,
    installationStatus:'planned',installationDate:undefined,locked:false,hidden:false,
    ports:device.ports.map((port)=>({...port,id:ports.get(port.id)!,deviceId:id})),
    rackConfiguration:device.rackConfiguration?{...device.rackConfiguration,modules:device.rackConfiguration.modules.map((module)=>({...module,id:crypto.randomUUID(),shelfGroupId:module.shelfGroupId?shelves.get(module.shelfGroupId):undefined,ports:module.ports.map((port)=>({...port,id:rackPorts.get(port.id)!,pairedPortId:port.pairedPortId?rackPorts.get(port.pairedPortId):undefined,connectedPortId:port.connectedPortId?rackPorts.get(port.connectedPortId):undefined,externalPortId:port.externalPortId?ports.get(port.externalPortId):undefined}))}))}:undefined};
}

/** One atomic copy operation; plan coordinates are never offset or snapped. */
export function copySelectionToFloors(project: ProjectSnapshot, selection: Selection, targetFloorIds: string[],options:{createChimneyRisers?:boolean}={}) {
  const targets=[...new Set(targetFloorIds)];
  if(!targets.length)throw new Error('Choose at least one level.');
  targets.forEach((id)=>{const error=floorCopyError(project,selection,id);if(error)throw new Error(error);});
  const selected=selectedObjects(project,selection);
  const walls=[...project.walls],rooms=[...project.rooms],devices=[...project.devices];let copiedCount=0;
  for(const floorId of targets){
    const target=project.floors.find((floor)=>floor.id===floorId)!;
    for(const item of selected.filter((item)=>item.floorId!==floorId)){
      if(selection.type==='wall'){
        const wall={...structuredClone(item as Wall),id:crypto.randomUUID(),floorId,locked:false,hidden:false};walls.push(wall);copiedCount++;
        project.devices.filter((device)=>device.wallId===item.id && openings.has(device.typeId)).forEach((device)=>{devices.push(cloneDevice(device,target,project,wall));copiedCount++;});
      }else if(selection.type==='room'){
        const room=project.rooms.find((room)=>room.id===item.id)!;
        const wallIds=room.wallIds.flatMap((id)=>{const source=project.walls.find((wall)=>wall.id===id);if(!source)return [];
          const same=(a:{x:number;z:number},b:{x:number;z:number})=>Math.hypot(a.x-b.x,a.z-b.z)<2;
          const match=walls.find((wall)=>wall.floorId===floorId&&(same(wall.start,source.start)&&same(wall.end,source.end)||same(wall.start,source.end)&&same(wall.end,source.start)));
          return match?[match.id]:[];});
        rooms.push({...structuredClone(room),id:crypto.randomUUID(),floorId,wallIds,ceilingHeightMm:target.ceilingHeightMm,locked:false,hidden:false});copiedCount++;
      }else{const device=item as Device;devices.push(cloneDevice(device,target,project,matchingWall(project,device,target)));copiedCount++;}
    }
  }
  const sourceIds=new Set(project.devices.map(device=>device.id));
  const risers=options.createChimneyRisers===false?[]:chimneyCopyRisers(project,devices,new Set(devices.filter(device=>!sourceIds.has(device.id)).map(device=>device.id)));
  return {project:{...project,walls,rooms,devices:[...devices,...risers]},copiedCount,addedRiserCount:risers.length};
}
