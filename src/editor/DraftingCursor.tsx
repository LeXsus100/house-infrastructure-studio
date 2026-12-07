import { useEffect, useMemo } from 'react';
import { MeshBasicMaterial, Quaternion, Vector3 } from 'three';
import type { Vec3 } from '../../shared/types';

/** Use one material/shader for the ring and cross: line shaders map colours differently. */
export function DraftingCursor({ color, normal }: { color: string; normal?: Vec3 }) {
  const material = useMemo(() => new MeshBasicMaterial({ color, toneMapped: false, depthTest: false, depthWrite: false }), [color]);
  const rotation=useMemo(()=>new Quaternion().setFromUnitVectors(new Vector3(0,0,1),new Vector3(normal?.x??0,normal?.y??1,normal?.z??0).normalize()),[normal?.x,normal?.y,normal?.z]);
  useEffect(() => () => material.dispose(), [material]);
  return <group quaternion={rotation}>
    <mesh material={material} renderOrder={10000} raycast={() => null}><ringGeometry args={[.10, .135, 32]} /></mesh>
    <mesh material={material} renderOrder={10000} raycast={() => null}><planeGeometry args={[.38, .032]} /></mesh>
    <mesh material={material} renderOrder={10000} raycast={() => null}><planeGeometry args={[.032, .38]} /></mesh>
  </group>;
}
