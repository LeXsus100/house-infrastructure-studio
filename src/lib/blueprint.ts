import type { Floor, FloorBlueprint, Vec2 } from '../../shared/types';

/** Derived from persisted points/transforms, so stale or deleted alignments are never claimed. */
export function alignedBlueprintFloors(floor: Floor, floors: Floor[]): Floor[] {
  if (!floor.blueprint) return [];
  const registeredTogether = (source: Floor, target: Floor) => {
    const registration = source.blueprint?.registration;
    if (!source.blueprint || !target.blueprint || registration?.referenceFloorId !== target.id) return false;
    const a = blueprintPixelToWorld(source.blueprint, registration.pointPx);
    const b = blueprintPixelToWorld(target.blueprint, registration.referencePointPx);
    if (Math.hypot(a.x - b.x, a.z - b.z) > 2) return false;
    if (registration.directionPointPx && registration.referenceDirectionPointPx) {
      const check = checkBlueprintAlignment(source.blueprint, target.blueprint, registration);
      if (check && check.errorMm > check.toleranceMm) return false;
    }
    return true;
  };
  const anchor = floor.blueprint.alignmentPointPx && blueprintPixelToWorld(floor.blueprint, floor.blueprint.alignmentPointPx);
  return floors.filter((other) => {
    if (other.id === floor.id || !other.blueprint) return false;
    if (registeredTogether(floor, other) || registeredTogether(other, floor)) return true;
    if (floor.blueprint!.registration || other.blueprint.registration || !anchor || !other.blueprint.alignmentPointPx) return false;
    const point = blueprintPixelToWorld(other.blueprint, other.blueprint.alignmentPointPx);
    return Math.hypot(point.x - anchor.x, point.z - anchor.z) <= 2;
  });
}

export function isBlueprintCalibrated(blueprint: FloorBlueprint): boolean {
  if (blueprint.scaleReference && Math.abs(blueprint.scaleReference.scaleMmPerPixel - blueprint.scaleMmPerPixel) < 1e-8) return true;
  if (blueprint.registration?.matchScale) return true;
  if (!blueprint.scaleLinePx || !blueprint.scaleLineLengthMm) return false;
  const [a, b] = blueprint.scaleLinePx;
  const pixels = Math.hypot(b.x - a.x, b.z - a.z);
  return pixels >= 1 && Math.abs(pixels * blueprint.scaleMmPerPixel - blueprint.scaleLineLengthMm) <= 1;
}

/** Saving a scale is one atomic action: endpoints and known distance cannot disagree. */
export function calibrateBlueprint(blueprint: FloorBlueprint, points: [Vec2, Vec2], lengthMm: number): FloorBlueprint {
  const pixels = Math.hypot(points[1].x - points[0].x, points[1].z - points[0].z);
  if (pixels < 1 || !Number.isFinite(lengthMm) || Math.round(lengthMm) < 1) throw new Error('Choose two different points and a positive distance.');
  const registration = blueprint.registration && { ...blueprint.registration, matchScale: false };
  return { ...updateBlueprintTransformPreservingAlignment(blueprint, { scaleMmPerPixel: Math.round(lengthMm) / pixels }), scaleReference: undefined, registration, scaleLinePx: points, scaleLineLengthMm: Math.round(lengthMm) };
}

export type BlueprintScaleTarget = 'none' | 'current' | 'reference';

/** New/replaced images inherit the absolute project north, not a fresh zero orientation. */
export function inheritBlueprintNorth(blueprint: FloorBlueprint, floors: readonly Floor[]): FloorBlueprint {
  const reference=floors.find((floor)=>floor.blueprint?.northArrowPx)?.blueprint;
  if (!reference) return blueprint;
  const center={x:blueprint.naturalWidth/2,z:blueprint.naturalHeight/2};
  const angle=-Math.PI/2-reference.rotationDeg*Math.PI/180,reach=Math.min(blueprint.naturalWidth,blueprint.naturalHeight)/4;
  return {...blueprint,rotationDeg:reference.rotationDeg,northArrowPx:[center,{x:center.x+Math.cos(angle)*reach,z:center.z+Math.sin(angle)*reach}]};
}

/** B verifies the existing orientation and scale; it is never used to rotate the image. */
export function checkBlueprintAlignment(source: FloorBlueprint, reference: FloorBlueprint, registration: NonNullable<FloorBlueprint['registration']>) {
  const {pointPx:a,referencePointPx:b,directionPointPx:a2,referenceDirectionPointPx:b2}=registration;
  if (!a2 || !b2) return undefined;
  const vector=(image:FloorBlueprint,start:Vec2,end:Vec2)=>{
    const r=image.rotationDeg*Math.PI/180, x=(end.x-start.x)*image.scaleMmPerPixel,z=(end.z-start.z)*image.scaleMmPerPixel;
    return {x:Math.cos(r)*x-Math.sin(r)*z,z:Math.sin(r)*x+Math.cos(r)*z};
  };
  const u=vector(source,a,a2),v=vector(reference,b,b2);
  const sourceLengthMm=Math.hypot(u.x,u.z), referenceLengthMm=Math.hypot(v.x,v.z);
  // Match lengths independently of direction: north stays fixed, even with noisy B clicks.
  const scaleFactor=sourceLengthMm ? referenceLengthMm/sourceLengthMm : 0;
  const angle=Math.atan2(v.z,v.x)-Math.atan2(u.z,u.x);
  const angleDifferenceDeg=Math.atan2(Math.sin(angle),Math.cos(angle))*180/Math.PI;
  return {sourceLengthMm,referenceLengthMm,scaleFactor,angleDifferenceDeg,errorMm:Math.hypot(v.x-u.x,v.z-u.z),
    toleranceMm:Math.max(5,2*Math.hypot(source.scaleMmPerPixel,reference.scaleMmPerPixel)),
    canAdjustScale:sourceLengthMm>=1 && referenceLengthMm>=1 && Number.isFinite(scaleFactor) && scaleFactor>0};
}

/** A translates only. Explicit A–B scaling never changes north or inclination. */
export function registerBlueprint(blueprint: FloorBlueprint, reference: FloorBlueprint, registration: NonNullable<FloorBlueprint['registration']>): FloorBlueprint {
  let updated = { ...blueprint, alignmentPointPx: registration.pointPx, registration };
  // Legacy reference-calibrated images must remain calibrated after moving A again.
  if (!updated.scaleReference && blueprint.registration?.matchScale) updated.scaleReference={floorId:blueprint.registration.referenceFloorId,scaleMmPerPixel:blueprint.scaleMmPerPixel};
  const a = registration.pointPx, b = registration.referencePointPx;
  const a2 = registration.directionPointPx, b2 = registration.referenceDirectionPointPx;
  if (registration.matchScale && (!a2 || !b2 || !isBlueprintCalibrated(reference))) throw new Error('Matching scale requires two point pairs and a calibrated reference.');
  if (a2 && b2) {
    const sourceDistance = Math.hypot(a2.x - a.x, a2.z - a.z);
    const referenceDistance = Math.hypot(b2.x - b.x, b2.z - b.z);
    if (sourceDistance < 1 || referenceDistance < 1) throw new Error('Choose two different points in each image.');
    if (registration.matchScale) {
      const check=checkBlueprintAlignment(blueprint,reference,registration)!;
      if (!check.canAdjustScale) throw new Error('Choose two different points in each image.');
      updated.scaleMmPerPixel = blueprint.scaleMmPerPixel * check.scaleFactor;
      updated.scaleReference={floorId:registration.referenceFloorId,scaleMmPerPixel:updated.scaleMmPerPixel};
      updated.scaleLinePx = undefined; updated.scaleLineLengthMm = undefined;
    }
  }
  const target = blueprintPixelToWorld(reference, b);
  const current = blueprintPixelToWorld({ ...updated, offsetXmm: 0, offsetZmm: 0 }, a);
  return { ...updated, offsetXmm: target.x - current.x, offsetZmm: target.z - current.z };
}

/** Resizes either chosen plan, keeping the other plan's scale and both north definitions intact. */
export function alignBlueprintPair(current: Floor, reference: Floor, registration: NonNullable<FloorBlueprint['registration']>, scaleTarget: BlueprintScaleTarget) {
  if (!current.blueprint || !reference.blueprint) throw new Error('Both floors need a blueprint.');
  let referenceBlueprint=reference.blueprint;
  if (scaleTarget==='reference') {
    const check=checkBlueprintAlignment(current.blueprint,referenceBlueprint,registration);
    if (!check?.canAdjustScale || !isBlueprintCalibrated(current.blueprint)) throw new Error('Scaling requires two point pairs and a calibrated plan.');
    const before=blueprintPixelToWorld(referenceBlueprint,registration.referencePointPx);
    const scale=referenceBlueprint.scaleMmPerPixel/check.scaleFactor;
    referenceBlueprint={...referenceBlueprint,scaleMmPerPixel:scale,scaleLinePx:undefined,scaleLineLengthMm:undefined,scaleReference:{floorId:current.id,scaleMmPerPixel:scale}};
    const after=blueprintPixelToWorld(referenceBlueprint,registration.referencePointPx);
    referenceBlueprint={...referenceBlueprint,offsetXmm:referenceBlueprint.offsetXmm+before.x-after.x,offsetZmm:referenceBlueprint.offsetZmm+before.z-after.z};
  }
  return {
    current:{...current,blueprint:registerBlueprint(current.blueprint,referenceBlueprint,{...registration,matchScale:scaleTarget==='current'})},
    reference:scaleTarget==='reference'?{...reference,blueprint:referenceBlueprint}:reference
  };
}

/** SVG matrix from source pixels to reference pixels, matching the 3D transform. */
export function blueprintOverlayMatrix(source: FloorBlueprint, reference: FloorBlueprint): [number, number, number, number, number, number] {
  const angle = (source.rotationDeg - reference.rotationDeg) * Math.PI / 180;
  const ratio = source.scaleMmPerPixel / reference.scaleMmPerPixel;
  const a = Math.cos(angle) * ratio, b = Math.sin(angle) * ratio, c = -b, d = a;
  const r = reference.rotationDeg * Math.PI / 180;
  const dx = source.offsetXmm - reference.offsetXmm, dz = source.offsetZmm - reference.offsetZmm;
  return [a, b, c, d,
    reference.naturalWidth / 2 + (Math.cos(r) * dx + Math.sin(r) * dz) / reference.scaleMmPerPixel - a * source.naturalWidth / 2 - c * source.naturalHeight / 2,
    reference.naturalHeight / 2 + (-Math.sin(r) * dx + Math.cos(r) * dz) / reference.scaleMmPerPixel - b * source.naturalWidth / 2 - d * source.naturalHeight / 2];
}

/** Includes both complete images, even when registration puts a corner at negative pixels. */
export function blueprintOverlayBounds(source: FloorBlueprint, reference: FloorBlueprint) {
  const matrix = blueprintOverlayMatrix(source, reference);
  const [a,b,c,d,e,f] = matrix;
  const corners = [[0,0],[source.naturalWidth,0],[0,source.naturalHeight],[source.naturalWidth,source.naturalHeight]].map(([x,y]) => ({x:a*x+c*y+e,z:b*x+d*y+f}));
  const x = Math.min(0,...corners.map((point)=>point.x)), z = Math.min(0,...corners.map((point)=>point.z));
  return { matrix, x, z, width: Math.max(reference.naturalWidth,...corners.map((point)=>point.x))-x, height: Math.max(reference.naturalHeight,...corners.map((point)=>point.z))-z };
}

/** A registered set of floor-plan images shares one project north rotation. */
export function shareBlueprintNorth(floors: Floor[], sourceId: string, arrow: [Vec2, Vec2]): Floor[] {
  const source = floors.find((floor) => floor.id === sourceId)?.blueprint;
  if (!source) return floors;
  const updated = setBlueprintNorthArrow(source, arrow);
  const pivot = blueprintPixelToWorld(source, source.alignmentPointPx ?? {x:source.naturalWidth/2,z:source.naturalHeight/2});
  return floors.map((floor) => {
    if (!floor.blueprint) return floor;
    if (floor.id === sourceId) return { ...floor, blueprint: updated };
    const rotation = (updated.rotationDeg-floor.blueprint.rotationDeg) * Math.PI / 180;
    const dx = floor.blueprint.offsetXmm-pivot.x, dz = floor.blueprint.offsetZmm-pivot.z;
    const blueprint = { ...floor.blueprint, rotationDeg: updated.rotationDeg,
      offsetXmm: Math.round(pivot.x+Math.cos(rotation)*dx-Math.sin(rotation)*dz),
      offsetZmm: Math.round(pivot.z+Math.sin(rotation)*dx+Math.cos(rotation)*dz) };
    // Store the equivalent north direction in each image's own pixel system.
    const center = { x: blueprint.naturalWidth / 2, z: blueprint.naturalHeight / 2 };
    const angle = -Math.PI / 2 - blueprint.rotationDeg * Math.PI / 180;
    const reach = Math.min(blueprint.naturalWidth, blueprint.naturalHeight) / 4;
    return { ...floor, blueprint: { ...blueprint, northArrowPx: [center, { x: center.x + Math.cos(angle) * reach, z: center.z + Math.sin(angle) * reach }] } };
  });
}

/** Converts a source-image pixel into project plan coordinates in integer millimetres. */
export function blueprintPixelToWorld(blueprint: FloorBlueprint, pixel: Vec2): Vec2 {
  const angle = blueprint.rotationDeg * Math.PI / 180;
  const localX = (pixel.x - blueprint.naturalWidth / 2) * blueprint.scaleMmPerPixel;
  // Source-image Y and the rendered plan plane both grow toward positive project Z.
  // This sign must match BlueprintPlane's -90 degree X rotation.
  const localZ = (pixel.z - blueprint.naturalHeight / 2) * blueprint.scaleMmPerPixel;
  return {
    x: Math.round(blueprint.offsetXmm + Math.cos(angle) * localX - Math.sin(angle) * localZ),
    z: Math.round(blueprint.offsetZmm + Math.sin(angle) * localX + Math.cos(angle) * localZ)
  };
}

/** Converts project plan coordinates to a source-image pixel, useful for drawing the 0,0 marker. */
export function worldToBlueprintPixel(blueprint: FloorBlueprint, world: Vec2): Vec2 {
  const angle = blueprint.rotationDeg * Math.PI / 180;
  const dx = world.x - blueprint.offsetXmm; const dz = world.z - blueprint.offsetZmm;
  const localX = Math.cos(angle) * dx + Math.sin(angle) * dz;
  const localZ = -Math.sin(angle) * dx + Math.cos(angle) * dz;
  return {
    x: blueprint.naturalWidth / 2 + localX / blueprint.scaleMmPerPixel,
    z: blueprint.naturalHeight / 2 + localZ / blueprint.scaleMmPerPixel
  };
}

/** Moves a blueprint so its registration point shares the reference blueprint's project coordinate. */
export function alignBlueprintToReference(blueprint: FloorBlueprint, reference: FloorBlueprint): FloorBlueprint {
  if (!blueprint.alignmentPointPx || !reference.alignmentPointPx) return blueprint;
  const target = blueprintPixelToWorld(reference, reference.alignmentPointPx);
  const current = blueprintPixelToWorld({ ...blueprint, offsetXmm: 0, offsetZmm: 0 }, blueprint.alignmentPointPx);
  return { ...blueprint, offsetXmm: target.x - current.x, offsetZmm: target.z - current.z };
}

/** Keeps the registered project point fixed while scale or rotation is edited. */
export function updateBlueprintTransformPreservingAlignment(
  blueprint: FloorBlueprint,
  patch: Partial<Pick<FloorBlueprint, 'scaleMmPerPixel' | 'rotationDeg'>>
): FloorBlueprint {
  if (!blueprint.alignmentPointPx) return { ...blueprint, ...patch };
  const anchorWorld = blueprintPixelToWorld(blueprint, blueprint.alignmentPointPx);
  const updated = { ...blueprint, ...patch };
  const movedAnchor = blueprintPixelToWorld(updated, blueprint.alignmentPointPx);
  return {
    ...updated,
    offsetXmm: updated.offsetXmm + anchorWorld.x - movedAnchor.x,
    offsetZmm: updated.offsetZmm + anchorWorld.z - movedAnchor.z
  };
}

/** Rotates the image so the user-drawn arrow points toward project north (-Z). */
export function setBlueprintNorthArrow(blueprint: FloorBlueprint, northArrowPx: [Vec2, Vec2]): FloorBlueprint {
  const [tail, tip] = northArrowPx;
  const imageAngle = Math.atan2(tip.z - tail.z, tip.x - tail.x);
  const rawRotation = (-Math.PI / 2 - imageAngle) * 180 / Math.PI;
  const cardinal = Math.round(rawRotation / 90) * 90;
  const rotationDeg = Math.abs(rawRotation - cardinal) <= 1 ? cardinal : rawRotation;
  const anchor = blueprint.alignmentPointPx ?? { x: blueprint.naturalWidth / 2, z: blueprint.naturalHeight / 2 };
  const anchorWorld = blueprintPixelToWorld(blueprint, anchor);
  const rotated = { ...blueprint, northArrowPx, rotationDeg, offsetXmm: 0, offsetZmm: 0 };
  const rotatedAnchor = blueprintPixelToWorld(rotated, anchor);
  return {
    ...rotated,
    offsetXmm: anchorWorld.x - rotatedAnchor.x,
    offsetZmm: anchorWorld.z - rotatedAnchor.z
  };
}
