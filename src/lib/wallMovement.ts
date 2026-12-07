import type { ProjectSnapshot, Vec2, Vec3, Wall } from '../../shared/types';
import { distance2, mountingRotation, polygonArea, reattachDeviceToWall, reattachRouteEndpointsToDevice, wallLength, wallLocalToWorld, worldToWallLocal } from './geometry';

const onWall = (point: Vec2, wall: Wall) => {
  const local = worldToWallLocal(wall,{ ...point,y:0 });
  return Math.abs(local.depthMm)<=2 && local.distanceAlongMm>=-2 && local.distanceAlongMm<=wallLength(wall)+2;
};

/** One atomic history operation: translate selected walls and stretch incident endpoints. */
export function nudgeWalls(project: ProjectSnapshot, ids: string[], delta: Vec2): ProjectSnapshot {
  const moved = new Set(ids); const selected = project.walls.filter((wall) => moved.has(wall.id));
  if (!selected.length) return project;
  // An endpoint fixed to the middle of a receiving wall requires that receiver
  // to translate too; otherwise moving the endpoint would silently detach it.
  let expanded = true;
  while (expanded) {
    expanded = false;
    for (const host of project.walls) if (!moved.has(host.id)) {
      const length = wallLength(host);
      const receivesMovedEndpoint = project.walls.some((wall) => moved.has(wall.id) && wall.floorId===host.floorId && [wall.start,wall.end].some((point) => {
        const local = worldToWallLocal(host,{...point,y:0});
        return onWall(point,host) && local.distanceAlongMm>2 && local.distanceAlongMm<length-2;
      }));
      if (receivesMovedEndpoint) { moved.add(host.id); expanded=true; }
    }
  }
  const translated = project.walls.filter((wall) => moved.has(wall.id));
  const translate = (point: Vec2): Vec2 => ({x:point.x+delta.x,z:point.z+delta.z});
  const walls = project.walls.map((wall) => {
    const attached = (point: Vec2) => translated.some((source) => source.floorId===wall.floorId && onWall(point,source));
    const start = moved.has(wall.id)||attached(wall.start) ? translate(wall.start) : wall.start;
    const end = moved.has(wall.id)||attached(wall.end) ? translate(wall.end) : wall.end;
    if (start===wall.start && end===wall.end) return wall;
    if (wall.locked) throw new Error('Unlock connected walls before moving this wall.');
    if (distance2(start,end)<10) throw new Error('This move would make a connected wall too short.');
    return {...wall,start,end};
  });
  const changes = project.walls.flatMap((before,index) => before!==walls[index] ? [{before,after:walls[index]}] : []);
  const transform = (point: Vec3, change: typeof changes[number]) => {
    const local=worldToWallLocal(change.before,point);
    const along=moved.has(change.before.id) ? local.distanceAlongMm : local.distanceAlongMm/Math.max(1,wallLength(change.before))*wallLength(change.after);
    return wallLocalToWorld(change.after,along,local.heightMm,local.depthMm);
  };
  const devices=project.devices.map((device) => {
    const change=changes.find((item) => item.before.id===device.wallId); if (!change) return device;
    const position=transform(device.position,change); const local=worldToWallLocal(change.after,position);
    return reattachDeviceToWall({...device,distanceAlongWallMm:local.distanceAlongMm,depthInsideWallMm:local.depthMm,rotationDeg:mountingRotation(device.backFace,device.associationType,change.after,device.wallSide)},change.after);
  });
  const routes=project.routes.map((route) => {
    const points=route.points.map((point) => {
      const change=changes.find((item) => {
        if (item.before.floorId!==route.floorId || !route.wallIds.includes(item.before.id)) return false;
        const local=worldToWallLocal(item.before,point);
        return Math.abs(local.depthMm)<=item.before.thicknessMm/2+2 && local.distanceAlongMm>=-2 && local.distanceAlongMm<=wallLength(item.before)+2;
      });
      return change ? {...point,...transform(point,change)} : point;
    });
    return devices.filter((device,index) => device!==project.devices[index] && (device.id===route.sourceDeviceId||device.id===route.destinationDeviceId)).reduce((updated,device) => reattachRouteEndpointsToDevice(updated,device,project.floors.find((floor) => floor.id===device.floorId)?.elevationMm??0,project.floors.find((floor) => floor.id===route.floorId)?.elevationMm??0),{...route,points});
  });
  const rooms=project.rooms.map((room) => {
    const boundary=room.boundary.map((point) => {
      const change=changes.find((item) => item.before.floorId===room.floorId && room.wallIds.includes(item.before.id) && onWall(point,item.before));
      if (!change) return point; const mapped=transform({...point,y:0},change); return {x:mapped.x,z:mapped.z};
    });
    return {...room,boundary,areaMm2:polygonArea(boundary)};
  });
  const measurements=project.measurements.map((measurement) => {
    const change=changes.find((item) => item.before.id===measurement.wallId); if (!change) return measurement;
    return {...measurement,start:transform(measurement.start,change),end:transform(measurement.end,change)};
  });
  return {...project,walls,devices,routes,rooms,measurements};
}
