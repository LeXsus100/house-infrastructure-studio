import {useEffect,useMemo} from 'react';
import {ExtrudeGeometry,Shape,Path} from 'three';
import type {Device,Vec2} from '../../shared/types';

export function ColumnBaseGeometry({device}:{device:Device}) {
  const footprint=device.customProperties.find(p=>p.key==='Column footprint')?.value;
  const geometry=useMemo(()=>{
    let points:Vec2[]=[];try{points=JSON.parse(footprint??'[]');}catch{}
    if(points.length<3)points=[{x:-.5,z:-.5},{x:.5,z:-.5},{x:.5,z:.5},{x:-.5,z:.5}];
    const shape=new Shape();points.forEach((p,i)=>{const x=p.x*device.dimensions.width/1000,z=-p.z*device.dimensions.depth/1000;i?shape.lineTo(x,z):shape.moveTo(x,z);});shape.closePath();
    if(device.typeId==='chimney'){
      const x=device.dimensions.width/2000,z=device.dimensions.depth/2000;const inset=Math.min(.05,x*.35,z*.35);const hole=new Path();hole.moveTo(-x+inset,-z+inset);hole.lineTo(x-inset,-z+inset);hole.lineTo(x-inset,z-inset);hole.lineTo(-x+inset,z-inset);hole.closePath();shape.holes.push(hole);
    }
    const g=new ExtrudeGeometry(shape,{depth:device.dimensions.height/1000,bevelEnabled:false});g.rotateX(-Math.PI/2);g.translate(0,-device.dimensions.height/2000,0);return g;
  },[footprint,device.typeId,device.dimensions.width,device.dimensions.depth,device.dimensions.height]);
  useEffect(()=>()=>geometry.dispose(),[geometry]);return <primitive object={geometry} attach="geometry" />;
}
