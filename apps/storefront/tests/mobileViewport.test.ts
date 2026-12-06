import { describe, expect, it } from 'vitest';
import { mobileKeyboardVisible, searchDropdownSpace } from '../src/utils/mobileViewport';

const base={width:390,layoutHeight:844,visibleHeight:844,baselineHeight:844,scale:1,editing:true};
describe('mobile keyboard and search viewport',()=>{
  it('does not hide navigation just because a field received focus',()=>{
    expect(mobileKeyboardVisible(base)).toBe(false);
    expect(mobileKeyboardVisible({...base,visibleHeight:780})).toBe(false);
  });
  it('detects keyboard occlusion with a visual viewport or resized layout',()=>{
    expect(mobileKeyboardVisible({...base,visibleHeight:500})).toBe(true);
    expect(mobileKeyboardVisible({...base,layoutHeight:500,visibleHeight:500})).toBe(true);
  });
  it('ignores desktop, zoom and non-editing viewport changes',()=>{
    expect(mobileKeyboardVisible({...base,width:1440,visibleHeight:500})).toBe(false);
    expect(mobileKeyboardVisible({...base,scale:1.5,visibleHeight:500})).toBe(false);
    expect(mobileKeyboardVisible({...base,editing:false,visibleHeight:500})).toBe(false);
  });
  it('detects a keyboard in a short mobile viewport',()=>{
    expect(mobileKeyboardVisible({...base,width:667,layoutHeight:375,baselineHeight:375,visibleHeight:200})).toBe(true);
  });
  it('bounds search suggestions to remaining usable space',()=>{
    expect(searchDropdownSpace(500,110)).toBe(378);
    expect(searchDropdownSpace(100,110)).toBe(48);
  });
});
