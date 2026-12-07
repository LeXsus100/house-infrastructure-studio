import type { WallRenderEndProfiles, WallRenderEndProfile } from './geometry';

export interface WallPrismBoundsMm {
  startNegativeX: number;
  startPositiveX: number;
  endNegativeX: number;
  endPositiveX: number;
  bottomY: number;
  topY: number;
  negativeDepth: number;
  positiveDepth: number;
}

/** Split at real thickness changes so a T cap never interpolates a diagonal wedge. */
export function wallPrismSlices(bounds: WallPrismBoundsMm, profiles: WallRenderEndProfiles, halfThickness: number, centerDepth=0, applyStart=true, applyEnd=true): WallPrismBoundsMm[] {
  const cuts=[...new Set([bounds.negativeDepth,bounds.positiveDepth,...(applyStart?profiles.start.steps??[]:[]).map((step)=>step.depthMm+centerDepth),...(applyEnd?profiles.end.steps??[]:[]).map((step)=>step.depthMm+centerDepth)])].filter((depth)=>depth>=bounds.negativeDepth && depth<=bounds.positiveDepth).sort((a,b)=>a-b);
  const offset=(profile:WallRenderEndProfile,depth:number,interiorDepth:number)=>{
    const steps=profile.steps;
    if(steps?.length) {
      const step=steps[0];return (interiorDepth-centerDepth<step.depthMm ? step.negativeOffsetMm : step.positiveOffsetMm)+(profile.stepSlope??0)*(depth-centerDepth-step.depthMm);
    }
    const ratio=(depth-centerDepth+halfThickness)/(2*halfThickness);
    return profile.negativeDepthMm+(profile.positiveDepthMm-profile.negativeDepthMm)*ratio;
  };
  return cuts.slice(1).map((positiveDepth,index)=>{
    const negativeDepth=cuts[index]; const middle=(negativeDepth+positiveDepth)/2;
    const slice={...bounds,negativeDepth,positiveDepth,
      startNegativeX:bounds.startNegativeX+(applyStart?offset(profiles.start,negativeDepth,middle):0),
      startPositiveX:bounds.startPositiveX+(applyStart?offset(profiles.start,positiveDepth,middle):0),
      endNegativeX:bounds.endNegativeX+(applyEnd?offset(profiles.end,negativeDepth,middle):0),
      endPositiveX:bounds.endPositiveX+(applyEnd?offset(profiles.end,positiveDepth,middle):0)};
    // Closely spaced corners can consume a short segment. Never emit an
    // inverted/bow-tie prism; neighbouring wall solids own the consumed joint.
    if(slice.endNegativeX<slice.startNegativeX){const seam=(slice.endNegativeX+slice.startNegativeX)/2;slice.endNegativeX=seam;slice.startNegativeX=seam;}
    if(slice.endPositiveX<slice.startPositiveX){const seam=(slice.endPositiveX+slice.startPositiveX)/2;slice.endPositiveX=seam;slice.startPositiveX=seam;}
    return slice;
  });
}

// Vertex order: bottom ring (start-/end-/end+/start+), then the top ring.
// Every triangle is counter-clockwise when viewed from outside the wall.
export const WALL_PRISM_TRIANGLE_INDICES = [
  0, 1, 2, 0, 2, 3, // bottom
  4, 6, 5, 4, 7, 6, // top
  0, 5, 1, 0, 4, 5, // negative-depth face
  3, 2, 6, 3, 6, 7, // positive-depth face
  0, 3, 7, 0, 7, 4, // start face
  1, 5, 6, 1, 6, 2, // end face
] as const;

export function wallPrismVerticesMm(bounds: WallPrismBoundsMm): number[] {
  const { startNegativeX: sn, startPositiveX: sp, endNegativeX: en, endPositiveX: ep, bottomY: bottom, topY: top, negativeDepth: negative, positiveDepth: positive } = bounds;
  return [
    sn, bottom, negative, en, bottom, negative, ep, bottom, positive, sp, bottom, positive,
    sn, top, negative, en, top, negative, ep, top, positive, sp, top, positive,
  ];
}
