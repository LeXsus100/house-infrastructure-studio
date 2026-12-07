import type { Wall } from '../../shared/types';
import type { WallPrismBoundsMm } from './wallMesh';
import { wallPrismSlices } from './wallMesh';
import { wallCoreEndProfiles, wallRenderEndProfiles, wallLength, wallLocalToWorld, worldToWallLocal } from './geometry';

type Point = { x: number; z: number };
export interface CoreObstacle { polygon: Point[]; heightMm: number }
const area = (p: Point[]) => p.reduce((sum, a, i) => { const b = p[(i + 1) % p.length]; return sum + a.x * b.z - b.x * a.z; }, 0) / 2;

function halfPlane(polygon: Point[], a: Point, b: Point, inside: boolean): Point[] {
  const signed = (p: Point) => (b.x - a.x) * (p.z - a.z) - (b.z - a.z) * (p.x - a.x);
  const result: Point[] = [];
  polygon.forEach((p, i) => {
    const q = polygon[(i + 1) % polygon.length]; const dp = signed(p); const dq = signed(q);
    const keepP = inside ? dp >= 0 : dp <= 0; const keepQ = inside ? dq >= 0 : dq <= 0;
    if (keepP) result.push(p);
    if (keepP !== keepQ) { const t = dp / (dp - dq); result.push({ x: p.x + (q.x - p.x) * t, z: p.z + (q.z - p.z) * t }); }
  });
  return result;
}

/** Convex subtraction partitions the lining, leaving no white faces inside concrete. */
export function subtractCorePolygon(subject: Point[], obstacle: Point[]): Point[][] {
  const clip = area(obstacle) < 0 ? [...obstacle].reverse() : obstacle;
  let remainder = subject; const pieces: Point[][] = [];
  for (let i = 0; i < clip.length && remainder.length >= 3; i++) {
    const a = clip[i]; const b = clip[(i + 1) % clip.length];
    const outside = halfPlane(remainder, a, b, false);
    if (outside.length >= 3 && Math.abs(area(outside)) > .01) pieces.push(outside);
    remainder = halfPlane(remainder, a, b, true);
  }
  return pieces;
}

export function wallCoreObstacles(wall: Wall, walls: Wall[], ownedOnly=false, finished=false): CoreObstacle[] {
  const length = wallLength(wall);
  return walls.filter((other) => other.id !== wall.id && other.floorId === wall.floorId && !other.hidden && (!ownedOnly || other.id.localeCompare(wall.id)<0)).flatMap((other) => {
    const joins = finished ? wallRenderEndProfiles(other,walls) : wallCoreEndProfiles(other, walls); const otherLength = wallLength(other); const center = finished ? 0 : (other.liningLeftMm - other.liningRightMm) / 2; const half = (finished?other.thicknessMm:other.structuralThicknessMm) / 2;
    return wallPrismSlices({startNegativeX:0,startPositiveX:0,endNegativeX:otherLength,endPositiveX:otherLength,negativeDepth:center-half,positiveDepth:center+half,bottomY:0,topY:other.heightMm},joins,half,center).map((slice)=>{
      const points=[[slice.startNegativeX,slice.negativeDepth],[slice.endNegativeX,slice.negativeDepth],[slice.endPositiveX,slice.positiveDepth],[slice.startPositiveX,slice.positiveDepth]];
      return {heightMm:other.heightMm,polygon:points.map(([along,depth])=>{const local=worldToWallLocal(wall,wallLocalToWorld(other,along,0,depth));return {x:local.distanceAlongMm-length/2,z:local.depthMm};})};
    });
  }).filter(({ polygon }) => Math.max(...polygon.map((p) => p.x)) >= -length / 2 - wall.thicknessMm * 3 && Math.min(...polygon.map((p) => p.x)) <= length / 2 + wall.thicknessMm * 3 && Math.min(...polygon.map((p) => p.z)) <= wall.thicknessMm / 2 && Math.max(...polygon.map((p) => p.z)) >= -wall.thicknessMm / 2);
}

/** Closed, triangulated lining volumes, split vertically for shorter receiving walls. */
export function wallLiningVerticesMm(bounds: WallPrismBoundsMm, obstacles: CoreObstacle[]): number[] {
  const footprint = [{ x: bounds.startNegativeX, z: bounds.negativeDepth }, { x: bounds.endNegativeX, z: bounds.negativeDepth }, { x: bounds.endPositiveX, z: bounds.positiveDepth }, { x: bounds.startPositiveX, z: bounds.positiveDepth }];
  const heights = [...new Set([bounds.bottomY, bounds.topY, ...obstacles.map((o) => o.heightMm).filter((h) => h > bounds.bottomY && h < bounds.topY)])].sort((a,b) => a-b);
  const vertices: number[] = [];
  const triangle = (a: number[], b: number[], c: number[]) => vertices.push(...a, ...b, ...c);
  heights.slice(1).forEach((top, index) => {
    const bottom = heights[index]; let polygons = [footprint];
    for (const obstacle of obstacles) if (obstacle.heightMm > bottom) polygons = polygons.flatMap((polygon) => subtractCorePolygon(polygon, obstacle.polygon));
    for (let polygon of polygons) {
      if (area(polygon) < 0) polygon = [...polygon].reverse();
      const at = (p: Point, y: number) => [p.x, y, p.z];
      for (let i = 1; i < polygon.length - 1; i++) { triangle(at(polygon[0],bottom),at(polygon[i],bottom),at(polygon[i+1],bottom)); triangle(at(polygon[0],top),at(polygon[i+1],top),at(polygon[i],top)); }
      polygon.forEach((p,i) => { const q = polygon[(i+1)%polygon.length]; triangle(at(p,bottom),at(p,top),at(q,top)); triangle(at(p,bottom),at(q,top),at(q,bottom)); });
    }
  });
  return vertices;
}
