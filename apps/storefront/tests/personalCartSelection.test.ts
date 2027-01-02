import {describe,expect,it} from 'vitest';
import {readUncheckedCartLines,restoreCartLineCheck,saveUncheckedCartLines} from '../src/utils/personalCartSelection';
const storage=():Storage=>{
  const values=new Map<string,string>();
  return {getItem:key=>values.get(key)??null,setItem:(key,value)=>{values.set(key,value)},removeItem:key=>{values.delete(key)},clear:()=>values.clear(),key:i=>[...values.keys()][i]??null,get length(){return values.size}};
};
const item={id:'combo:opaque:pack',productId:'combo:opaque',unitId:'pack',checked:false};
describe('personal cart selection',()=>{
  it('restores exact unchecked unit only for the same account and storage',()=>{
    const tab=storage();
    saveUncheckedCartLines('A',[item],tab);
    expect(restoreCartLineCheck(item,readUncheckedCartLines('A',tab))).toBe(false);
    expect(restoreCartLineCheck({...item,unitId:'single'},readUncheckedCartLines('A',tab))).toBe(true);
    expect(restoreCartLineCheck(item,readUncheckedCartLines('B',tab))).toBe(true);
    expect(restoreCartLineCheck(item,readUncheckedCartLines('A',storage()))).toBe(true);
    saveUncheckedCartLines('A',[],tab);
    expect(restoreCartLineCheck(item,readUncheckedCartLines('A',tab))).toBe(true);
  });
  it('does not resurrect malformed data or fail an in-memory decision if storage is denied',()=>{
    const tab=storage();tab.setItem('dopmart.cart.unchecked.v1.A','{bad');
    expect(readUncheckedCartLines('A',tab).size).toBe(0);
    const denied={...tab,getItem(){throw Error('denied')},setItem(){throw Error('denied')}};
    expect(readUncheckedCartLines('A',denied).size).toBe(0);
    expect(()=>saveUncheckedCartLines('A',[item],denied)).not.toThrow();
  });
});
