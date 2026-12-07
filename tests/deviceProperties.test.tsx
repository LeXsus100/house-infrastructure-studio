import {describe,it,expect} from 'vitest';
import {renderToStaticMarkup} from 'react-dom/server';
import type {Device} from '../shared/types';
import {PropertiesPanel} from '../src/components/PropertiesPanel';
import {createDefaultProject} from '../src/lib/project';
import {readFileSync} from 'node:fs';

function renderDevice(showLabel=false){
  const project=createDefaultProject(),type=project.deviceTypes.find(t=>t.id==='power-outlet')!;
  const device:Device={id:crypto.randomUUID(),typeId:type.id,name:'Test socket',categoryId:type.categoryId,serviceCategory:type.serviceCategory,manufacturer:'Hidden manufacturer',model:'Hidden model',description:'Hidden description',floorId:project.floors[0].id,associationType:'floor',position:{x:1200,y:300,z:2000},heightFromFloorMm:300,rotationDeg:{x:0,y:0,z:0},dimensions:type.defaultDimensions,mounting:'surface',backFace:type.defaultBackFace,powerRequirements:'',networkRequirements:'',notes:'',installationStatus:'planned',showLabel,ports:[],customProperties:[],locked:false,hidden:false};
  project.devices.push(device);const noop=()=>undefined;
  return renderToStaticMarkup(<PropertiesPanel project={project} selection={{type:'device',ids:[device.id]}} locked={false} onSetLocked={noop} onUpdateWall={noop} onUpdateRoom={noop} onUpdateDevice={noop} onUpdateRoute={noop} onUpdateMeasurement={noop} onDelete={noop} onDuplicate={noop} onCopyToFloors={noop} onOpenElevation={noop} onOpenRoomScheme={noop}/>);
}
describe('device property form',()=>{
  it('keeps name and accessible visibility button visible while identity details start collapsed',()=>{
    const markup=renderDevice();expect(markup).toContain('value="Test socket"');expect(markup).toContain('aria-label="Show device details"');expect(markup).toContain('aria-expanded="false"');expect(markup).toContain('aria-label="Show name in model"');
    expect(markup).not.toContain('Hidden manufacturer');expect(markup).not.toContain('Hidden description');
    expect(renderDevice(true)).toContain('aria-label="Hide name in model"');
  });
  it('keeps XYZ and dimensions in three columns, with labelled inline mounting adjustments',()=>{
    const markup=renderDevice();expect(markup).toContain('aria-label="Association"');expect(markup).toContain('placement-adjustments');expect(markup).toContain('Distance from floor');expect(markup).toContain('Depth from wall');
    const css=readFileSync(new URL('../src/drafting-theme.css',import.meta.url),'utf8');expect(css).toContain('.placement-adjustments > .field > span:first-child { white-space: nowrap; }');
  });
});
