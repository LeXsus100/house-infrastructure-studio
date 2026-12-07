import {renderToStaticMarkup} from 'react-dom/server';
import {describe,it,expect} from 'vitest';
import {RoomCreateDialog} from '../src/components/RoomCreateDialog';

describe('room naming dialog',()=>{
  it('uses an accessible in-app form with area, name, description and optional category',()=>{
    const markup=renderToStaticMarkup(<RoomCreateDialog suggestedName="Room 1" areaMm2={18_240_000} categories={[{id:'zone',name:'Apartment',description:'',color:'#abcdef'}]} onCreate={()=>undefined} onClose={()=>undefined}/>);
    expect(markup).toContain('role="dialog"');expect(markup).toContain('aria-modal="true"');expect(markup).toContain('18.24');expect(markup).toContain('Room name');expect(markup).toContain('Description');expect(markup).toContain('Apartment');expect(markup).toContain('value="Room 1"');
  });
});
