import type { Vec2, Wall } from '../../shared/types';
import { pointInPolygon, wallLength, wallLocalToWorld, wallRenderEndProfiles } from './geometry';
import { wallPrismSlices } from './wallMesh';

type Segment = { a: Vec2; b: Vec2; wallId: string; cuts: number[] };
export interface DetectedRoom { boundary: Vec2[]; wallIds: string[] }
export interface RoomDrawingPlan { rooms: DetectedRoom[]; corners: Vec2[]; segments: Segment[]; solids: Vec2[][] }
const cross=(a:Vec2,b:Vec2)=>a.x*b.z-a.z*b.x;
const sub=(a:Vec2,b:Vec2)=>({x:a.x-b.x,z:a.z-b.z});
const distance=(a:Vec2,b:Vec2)=>Math.hypot(a.x-b.x,a.z-b.z);
const signedArea=(p:Vec2[])=>p.reduce((sum,a,i)=>sum+cross(a,p[(i+1)%p.length]),0)/2;
const at=(s:Segment,t:number)=>({x:s.a.x+(s.b.x-s.a.x)*t,z:s.a.z+(s.b.z-s.a.z)*t});
const project=(p:Vec2,s:Segment)=>{const d=sub(s.b,s.a);return ((p.x-s.a.x)*d.x+(p.z-s.a.z)*d.z)/(d.x*d.x+d.z*d.z);};

/** Arrangement of FINISHED wall faces, including mitres and thickness steps.
 * Doors/windows do not break a room perimeter. Build once when walls change,
 * then pointer movement uses only cheap polygon/nearest-point queries. */
export function buildRoomDrawingPlan(walls:Wall[]):RoomDrawingPlan {
  const solids=walls.filter(w=>!w.hidden&&wallLength(w)>1).flatMap(wall=>{
    const length=wallLength(wall),half=wall.thicknessMm/2;
    return wallPrismSlices({startNegativeX:0,startPositiveX:0,endNegativeX:length,endPositiveX:length,negativeDepth:-half,positiveDepth:half,bottomY:0,topY:wall.heightMm},wallRenderEndProfiles(wall,walls),half).map(slice=>({wallId:wall.id,polygon:[[slice.startNegativeX,slice.negativeDepth],[slice.endNegativeX,slice.negativeDepth],[slice.endPositiveX,slice.positiveDepth],[slice.startPositiveX,slice.positiveDepth]].map(([along,depth])=>{const p=wallLocalToWorld(wall,along,0,depth);return {x:p.x,z:p.z};})}));
  });
  const segments:Segment[]=solids.flatMap(({polygon,wallId})=>polygon.map((a,i)=>({a,b:polygon[(i+1)%polygon.length],wallId,cuts:[0,1]}))).filter(s=>distance(s.a,s.b)>.01);
  for(let i=0;i<segments.length;i++)for(let j=i+1;j<segments.length;j++){
    const a=segments[i],b=segments[j];
    if(Math.max(a.a.x,a.b.x)+.01<Math.min(b.a.x,b.b.x)||Math.max(b.a.x,b.b.x)+.01<Math.min(a.a.x,a.b.x)||Math.max(a.a.z,a.b.z)+.01<Math.min(b.a.z,b.b.z)||Math.max(b.a.z,b.b.z)+.01<Math.min(a.a.z,a.b.z))continue;
    const r=sub(a.b,a.a),s=sub(b.b,b.a),q=sub(b.a,a.a),denom=cross(r,s);
    if(Math.abs(denom)>1e-6){
      const t=cross(q,s)/denom,u=cross(q,r)/denom;
      if(t>=-1e-8&&t<=1+1e-8&&u>=-1e-8&&u<=1+1e-8){a.cuts.push(Math.max(0,Math.min(1,t)));b.cuts.push(Math.max(0,Math.min(1,u)));}
    }else if(Math.abs(cross(q,r))/Math.hypot(r.x,r.z)<.01){
      for(const p of [b.a,b.b]){const t=project(p,a);if(t>0&&t<1)a.cuts.push(t);}
      for(const p of [a.a,a.b]){const t=project(p,b);if(t>0&&t<1)b.cuts.push(t);}
    }
  }
  const nodes:Vec2[]=[],nodeBuckets=new Map<string,number[]>(),neighbors=new Map<number,Set<number>>(),owners=new Map<string,Set<string>>();
  // Independent mitres are rounded to integer millimetres. Weld their shared
  // vertices within that precision, without closing real architectural gaps.
  const node=(p:Vec2)=>{
    const x=Math.floor(p.x/2),z=Math.floor(p.z/2);
    for(let dx=-1;dx<=1;dx++)for(let dz=-1;dz<=1;dz++)for(const id of nodeBuckets.get(`${x+dx}:${z+dz}`)??[])if(distance(nodes[id],p)<=1.5)return id;
    const id=nodes.length,key=`${x}:${z}`;nodes.push(p);if(!nodeBuckets.has(key))nodeBuckets.set(key,[]);nodeBuckets.get(key)!.push(id);return id;
  };
  const edgeKey=(a:number,b:number)=>a<b?`${a}:${b}`:`${b}:${a}`;
  for(const s of segments){const cuts=[...new Set(s.cuts)].sort((a,b)=>a-b);for(let i=1;i<cuts.length;i++){
    const a=node(at(s,cuts[i-1])),b=node(at(s,cuts[i]));if(a===b)continue;
    if(!neighbors.has(a))neighbors.set(a,new Set());if(!neighbors.has(b))neighbors.set(b,new Set());neighbors.get(a)!.add(b);neighbors.get(b)!.add(a);
    const key=edgeKey(a,b);if(!owners.has(key))owners.set(key,new Set());owners.get(key)!.add(s.wallId);
  }}
  const ordered=new Map([...neighbors].map(([id,ids])=>[id,[...ids].sort((a,b)=>Math.atan2(nodes[a].z-nodes[id].z,nodes[a].x-nodes[id].x)-Math.atan2(nodes[b].z-nodes[id].z,nodes[b].x-nodes[id].x))]));
  const visited=new Set<string>(),rooms:DetectedRoom[]=[];
  for(const [start,adjacent]of ordered)for(const next of adjacent){
    if(visited.has(`${start}:${next}`))continue;
    const path:number[]=[],wallIds=new Set<string>();let a=start,b=next,closed=false;
    for(let count=0;count<=segments.length*4;count++){
      const key=`${a}:${b}`;if(visited.has(key))break;visited.add(key);path.push(a);owners.get(edgeKey(a,b))?.forEach(id=>wallIds.add(id));
      const around=ordered.get(b)!;const c=around[(around.indexOf(a)-1+around.length)%around.length];a=b;b=c;
      if(a===start&&b===next){closed=true;break;}
    }
    let boundary=path.map(id=>nodes[id]);if(!closed||signedArea(boundary)<10000)continue;
    // Sample just inside the face: occupied wall faces are not rooms.
    const edge=boundary.map((p,i)=>({a:p,b:boundary[(i+1)%boundary.length]})).sort((a,b)=>distance(b.a,b.b)-distance(a.a,a.b))[0];
    const first=edge.a,second=edge.b,d=sub(second,first),length=Math.hypot(d.x,d.z);
    const sample={x:(first.x+second.x)/2-d.z/length*2,z:(first.z+second.z)/2+d.x/length*2};
    if(solids.some(s=>pointInPolygon(sample,s.polygon)))continue;
    boundary=boundary.filter((p,i)=>{const prev=boundary[(i+boundary.length-1)%boundary.length],next=boundary[(i+1)%boundary.length];return Math.abs(cross(sub(p,prev),sub(next,p)))>.01*distance(prev,next);});
    if(boundary.length>=3)rooms.push({boundary,wallIds:[...wallIds]});
  }
  return {rooms,corners:[...rooms.flatMap(r=>r.boundary),...solids.flatMap(s=>s.polygon)],segments,solids:solids.map(s=>s.polygon)};
}

export function detectedRoomAt(plan:RoomDrawingPlan,point:Vec2):DetectedRoom|undefined {
  if(plan.solids.some(polygon=>pointInPolygon(point,polygon)))return undefined;
  return plan.rooms.filter(room=>pointInPolygon(point,room.boundary)).sort((a,b)=>signedArea(a.boundary)-signedArea(b.boundary))[0];
}

export function snapRoomPoint(plan:RoomDrawingPlan,point:Vec2):{point:Vec2;kind:'corner'|'wall'}|undefined {
  const corners=plan.corners.map(p=>({p,d:distance(p,point)})).filter(item=>item.d<=180).sort((a,b)=>a.d-b.d);
  if(corners.length)return {point:corners[0].p,kind:'corner'};
  const faces=plan.segments.map(s=>{const p=at(s,Math.max(0,Math.min(1,project(point,s))));return {p,d:distance(p,point)};}).filter(item=>item.d<=120).sort((a,b)=>a.d-b.d);
  return faces.length?{point:faces[0].p,kind:'wall'}:undefined;
}

export function validRoomBoundary(boundary:Vec2[]):boolean {
  if(boundary.length<3||Math.abs(signedArea(boundary))<10000)return false;
  for(let i=0;i<boundary.length;i++)for(let j=i+1;j<boundary.length;j++){
    if(j===i+1||i===0&&j===boundary.length-1)continue;
    const a=boundary[i],b=boundary[(i+1)%boundary.length],c=boundary[j],d=boundary[(j+1)%boundary.length],r=sub(b,a),s=sub(d,c),denom=cross(r,s);
    if(Math.abs(denom)<1e-6)continue;
    const q=sub(c,a),t=cross(q,s)/denom,u=cross(q,r)/denom;if(t>=0&&t<=1&&u>=0&&u<=1)return false;
  }
  return boundary.every(p=>Number.isFinite(p.x)&&Number.isFinite(p.z));
}

export function roomBoundaryWallIds(plan:RoomDrawingPlan,boundary:Vec2[]):string[]{
  return [...new Set(plan.segments.filter(segment=>boundary.some((a,i)=>{
    const b=boundary[(i+1)%boundary.length],middle={x:(a.x+b.x)/2,z:(a.z+b.z)/2};
    const d=sub(b,a),s=sub(segment.b,segment.a);
    if(Math.abs(cross(d,s))>Math.hypot(d.x,d.z)*Math.hypot(s.x,s.z)*.01)return false;
    const t=project(middle,segment);return t>=-.001&&t<=1.001&&distance(middle,at(segment,t))<=10;
  })).map(segment=>segment.wallId))];
}
