import type { Device, ProjectSnapshot } from '../../shared/types';
import { verticalTransitionBounds } from './geometry';

/** Use ordinary floor-transition devices so routing, audits and shared lanes
 * work exactly like manually placed risers. Never span non-adjacent levels. */
export function chimneyCopyRisers(project:ProjectSnapshot,devices:Device[],copiedIds:Set<string>):Device[]{
  const type=project.deviceTypes.find(type=>type.id==='floor-transition');if(!type)return [];
  const floors=[...project.floors].sort((a,b)=>a.elevationMm-b.elevationMm),risers:Device[]=[];
  const chimneys=devices.filter(device=>device.typeId==='chimney'&&!device.hidden);
  for(let i=1;i<floors.length;i++){
    const lower=floors[i-1],upper=floors[i];
    for(const a of chimneys.filter(device=>device.floorId===lower.id)){
      const b=chimneys.find(device=>device.floorId===upper.id&&Math.hypot(device.position.x-a.position.x,device.position.z-a.position.z)<2);
      if(!b||!copiedIds.has(a.id)&&!copiedIds.has(b.id))continue;
      if([...devices,...risers].some(device=>device.typeId==='floor-transition'&&Math.hypot(device.position.x-a.position.x,device.position.z-a.position.z)<2&&[device.floorId,device.transitionToFloorId,...device.accessibleFloorIds??[]].includes(lower.id)&&[device.floorId,device.transitionToFloorId,...device.accessibleFloorIds??[]].includes(upper.id)))continue;
      const bounds=verticalTransitionBounds(lower.elevationMm+lower.ceilingHeightMm,upper.elevationMm,project.preferences.ceilingRouteOffsetMm),id=crypto.randomUUID();
      const y=bounds.centerMm-lower.elevationMm;
      risers.push({id,typeId:type.id,name:`${a.name} · ${lower.name} ↔ ${upper.name}`,categoryId:type.categoryId,serviceCategory:type.serviceCategory,manufacturer:'',model:'',description:'',floorId:lower.id,associationType:'floor',position:{x:a.position.x,y,z:a.position.z},heightFromFloorMm:y,rotationDeg:{x:0,y:0,z:0},dimensions:{...type.defaultDimensions,height:bounds.heightMm},mounting:'concealed',backFace:'bottom',accessibleFloorIds:[lower.id,upper.id],transitionToFloorId:upper.id,powerRequirements:'',networkRequirements:'',notes:'',installationStatus:'planned',showLabel:false,ports:[{floor:lower,boundary:bounds.startMm,face:'bottom' as const},{floor:upper,boundary:bounds.endMm,face:'top' as const}].map(({floor,boundary,face})=>({id:crypto.randomUUID(),deviceId:id,name:floor.name,portType:'vertical transition',direction:'bidirectional' as const,serviceCategory:'custom' as const,connectorType:'floor sleeve',notes:'',position:{x:0,y:boundary-bounds.centerMm,z:0},face,required:false})),customProperties:[{key:'Chimney lower ID',value:a.id},{key:'Chimney upper ID',value:b.id}],locked:false,hidden:false});
    }
  }
  return risers;
}
