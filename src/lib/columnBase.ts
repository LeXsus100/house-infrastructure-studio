import type {Vec2} from '../../shared/types';
import {polygonArea} from './geometry';

export function columnBase(points:Vec2[]) {
  if(points.length<3 || polygonArea(points)<100)return undefined;
  // Each new segment must not cross a non-adjacent previous edge.
  for(let i=0;i<points.length;i++)for(let j=i+2;j<points.length;j++){
    if(i===0&&j===points.length-1)continue;
    const a=points[i],b=points[(i+1)%points.length],c=points[j],d=points[(j+1)%points.length];
    const cross=(p:Vec2,q:Vec2,r:Vec2)=>(q.x-p.x)*(r.z-p.z)-(q.z-p.z)*(r.x-p.x);
    if(cross(a,b,c)*cross(a,b,d)<0&&cross(c,d,a)*cross(c,d,b)<0)return undefined;
  }
  const minX=Math.min(...points.map(p=>p.x)),maxX=Math.max(...points.map(p=>p.x)),minZ=Math.min(...points.map(p=>p.z)),maxZ=Math.max(...points.map(p=>p.z));
  const width=maxX-minX,depth=maxZ-minZ;if(width<10||depth<10)return undefined;
  const center={x:(minX+maxX)/2,z:(minZ+maxZ)/2};
  return {center,width,depth,normalized:points.map(p=>({x:(p.x-center.x)/width,z:(p.z-center.z)/depth}))};
}
