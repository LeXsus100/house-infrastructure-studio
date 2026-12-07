import type { Category, DeviceType } from '../../shared/types';

export interface CatalogueGroup { id:string; name:string; service:string; types:DeviceType[] }
export function deviceCatalogueGroups(types:DeviceType[],categories:Category[]):CatalogueGroup[]{
  const groups=new Map<string,CatalogueGroup>();
  for(const type of types){
    if(type.family!=='device'&&type.family!=='furniture'||type.serviceCategory==='storage'||type.id==='route-junction')continue;
    const category=categories.find(c=>c.id===type.categoryId)??categories.find(c=>c.serviceCategory===type.serviceCategory);
    const id=type.family==='furniture'?'furniture':category?.id??'custom';
    if(!groups.has(id))groups.set(id,{id,name:id==='furniture'?'Furniture':category?.name??'Custom devices',service:id==='furniture'?'furniture':category?.serviceCategory??'custom',types:[]});
    if(!groups.get(id)!.types.some(t=>t.id===type.id))groups.get(id)!.types.push(type);
  }
  const serviceOrder=['electrical','data','security','sensors','hvac','heating','plumbing','automation','generic','custom','furniture'];
  const zoneOrder=['Kitchen & utility','Living room','Office','General'];
  for(const group of groups.values())if(group.id==='furniture')group.types.sort((a,b)=>zoneOrder.indexOf(furnitureZone(a.id))-zoneOrder.indexOf(furnitureZone(b.id))||a.name.localeCompare(b.name));
  return [...groups.values()].sort((a,b)=>{const index=(service:string)=>{const i=serviceOrder.indexOf(service);return i<0?serviceOrder.length:i;};return index(a.service)-index(b.service);});
}
export function furnitureZone(id:string){
  if(['furniture-washer','furniture-fridge','furniture-sink','furniture-dishwasher','furniture-oven','furniture-kitchen-hood'].includes(id))return 'Kitchen & utility';
  if(['furniture-tv','furniture-media-console'].includes(id))return 'Living room';
  if(['furniture-pc','furniture-desk'].includes(id))return 'Office';
  return 'General';
}

/** Preserves stable definition IDs while presenting genuine environment pairs together. */
export const ENVIRONMENT_VARIANTS=[
  {label:'Camera',indoor:'indoor-camera',outdoor:'security-camera'},
  {label:'Motion sensor',indoor:'motion-sensor',outdoor:'outdoor-motion-sensor'},
  {label:'HVAC unit',indoor:'indoor-unit',outdoor:'outdoor-unit'}
] as const;
export function catalogueVariantRows(types:DeviceType[]){
  const seen=new Set<string>();
  return types.flatMap(type=>{
    const pair=ENVIRONMENT_VARIANTS.find(pair=>pair.indoor===type.id||pair.outdoor===type.id);
    if(!pair)return [{id:type.id,label:type.name,types:[type]}];
    if(seen.has(pair.label))return [];seen.add(pair.label);
    return [{id:pair.indoor,label:pair.label,types:[pair.indoor,pair.outdoor].flatMap(id=>{const match=types.find(type=>type.id===id);return match?[match]:[];})}];
  });
}
