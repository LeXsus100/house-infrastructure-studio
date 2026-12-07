import {describe,it,expect} from 'vitest';
import {renderToStaticMarkup} from 'react-dom/server';
import {createDefaultProject} from '../src/lib/project';
import {catalogueVariantRows,deviceCatalogueGroups,furnitureZone} from '../src/lib/deviceCatalogue';
import {DeviceCatalogueSidebar} from '../src/components/DeviceCatalogueSidebar';
import {readFileSync} from 'node:fs';

describe('unified device and furniture catalogue',()=>{
  it('presents indoor/outdoor cameras, motion sensors and HVAC as stable definition pairs',()=>{
    const project=createDefaultProject(),rows=catalogueVariantRows(project.deviceTypes);
    for(const label of ['Camera','Motion sensor','HVAC unit'])expect(rows.find(row=>row.label===label)?.types).toHaveLength(2);
    const outdoor=project.deviceTypes.find(t=>t.id==='outdoor-motion-sensor')!;
    expect(outdoor.categoryId).toBe('sensors');expect(outdoor.defaultPorts.length).toBeGreaterThan(0);
    expect(new Set(rows.flatMap(row=>row.types.map(type=>type.id))).size).toBe(project.deviceTypes.length);
  });
  it('groups furniture once and keeps structural/routing tools separate',()=>{
    const p=createDefaultProject(),groups=deviceCatalogueGroups(p.deviceTypes,p.categories);
    const furniture=groups.find(g=>g.id==='furniture')!;
    expect(furniture.types.length).toBeGreaterThan(5);expect(furniture.types.every(t=>t.family==='furniture')).toBe(true);
    const ids=groups.flatMap(g=>g.types.map(t=>t.id));expect(new Set(ids).size).toBe(ids.length);
    for(const id of ['column','door-opening','window-opening','chimney','floor-transition','route-junction'])expect(ids).not.toContain(id);
    expect(ids).toContain('access-point');expect(ids).toContain('power-outlet');
    expect(groups[0].service).toBe('electrical');
    const zones=furniture.types.map(type=>furnitureZone(type.id));
    expect(zones.filter((zone,index)=>index===0||zone!==zones[index-1])).toEqual(['Kitchen & utility','Living room','Office','General']);
  });
  it('shows a dedicated searchable catalogue rather than active levels and creation tools',()=>{
    const p=createDefaultProject(),markup=renderToStaticMarkup(<DeviceCatalogueSidebar project={p} onChoose={()=>undefined} onBack={()=>undefined} onCustom={()=>undefined}/>);
    expect(markup).toContain('Back to creation tools');expect(markup).toContain('Search catalogue');expect(markup).toContain('Furniture');
    expect(markup).not.toContain('ACTIVE LEVEL');expect(markup).not.toContain('tool-grid');
  });
  it('keeps furniture mounting and preview available in the device workflow',()=>{
    const p=createDefaultProject(),selected=p.deviceTypes.find(t=>t.id==='furniture-washer')!;
    const markup=renderToStaticMarkup(<DeviceCatalogueSidebar project={p} selected={selected} onChoose={()=>undefined} onBack={()=>undefined} onCustom={()=>undefined}/>);
    expect(markup).toContain('Washing machine');expect(markup).toContain('3D placement preview');expect(markup).toContain('Ceiling');expect(markup).toContain('Free-standing');
    expect(furnitureZone(selected.id)).toBe('Kitchen & utility');expect(furnitureZone('furniture-pc')).toBe('Office');
  });
  it('uses the wall ray hit for device hover and orients the marker to that surface',()=>{
    const viewport=readFileSync(new URL('../src/editor/HouseViewport.tsx',import.meta.url),'utf8');
    expect(viewport).toContain("if (props.tool === 'device' || props.tool === 'container') return rawPoint;");
    expect(viewport).toContain('transformDirection(event.object.matrixWorld)');
    expect(viewport).toContain('updateSceneHover(event,wall.id)');
    expect(viewport).toContain('normal={cursorNormal}');
    expect(viewport).toContain("props.tool !== 'measure' && !pendingPortDevice ?");
  });
});
