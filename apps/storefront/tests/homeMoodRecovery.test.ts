import { describe, expect, it } from 'vitest';
import { clearMoodRecovery, moodRecoveryKey, readMoodRecovery, writeMoodRecovery, type MoodRecovery } from '../src/utils/homeMoodRecovery';
function storage() {
  const entries=new Map<string,string>();
  return {getItem:(key:string)=>entries.get(key)??null,setItem:(key:string,value:string)=>{entries.set(key,value)},removeItem:(key:string)=>{entries.delete(key)}};
}
const entry: MoodRecovery={id:'attempt-1',destination:'room-1',picks:[{productId:'milk',unitId:'single'},{productId:'snack',unitId:''}],confirmed:1,uncertain:true};
describe('home Mood recovery',()=>{
  it('keeps exact unit and original basket under the verified account',()=>{
    const s=storage(), key=moodRecoveryKey('customer:A');
    writeMoodRecovery(s,key,entry);
    expect(readMoodRecovery(s,key)).toEqual(entry);
    expect(readMoodRecovery(s,moodRecoveryKey('customer:B'))).toBeNull();
    expect(readMoodRecovery(s,moodRecoveryKey('guest'))).toBeNull();
    clearMoodRecovery(s,key);
    expect(readMoodRecovery(s,key)).toBeNull();
  });
  it('fails closed if journal cannot be persisted or is malformed',()=>{
    const s=storage(), key=moodRecoveryKey('guest');
    expect(()=>writeMoodRecovery({...s,setItem:()=>{}},key,entry)).toThrow();
    s.setItem(key,'{}');
    expect(()=>readMoodRecovery(s,key)).toThrow();
  });
});
