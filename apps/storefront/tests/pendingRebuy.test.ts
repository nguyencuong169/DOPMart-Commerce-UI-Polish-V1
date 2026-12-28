import { afterEach, describe, expect, it, vi } from 'vitest';
import { finishRebuy, pendingRebuy, saveRebuy, type RebuyAttempt } from '../src/utils/pendingRebuy';

const a:RebuyAttempt={requestId:'d5f27982-06b1-4a45-846d-238df496cd95',orderId:'order-1',groupId:'group-1',groupCode:'code',
  lines:[{productId:'sku',unitId:'pack',quantity:2,unitMultiplier:4,unitPrice:44000}]};
describe('pending rebuy recovery',()=>{
  afterEach(()=>vi.unstubAllGlobals());
  it('restores the exact request for only the original account and clears only its key',()=>{
    const store=new Map<string,string>();
    vi.stubGlobal('sessionStorage',{getItem:(k:string)=>store.get(k)??null,setItem:(k:string,v:string)=>store.set(k,v),removeItem:(k:string)=>store.delete(k)});
    expect(saveRebuy('a',a)).toBe(true);
    expect(pendingRebuy('a')).toEqual(a);
    expect(pendingRebuy('b')).toBeNull();
    finishRebuy('a','other');expect(pendingRebuy('a')).toEqual(a);
    finishRebuy('a',a.requestId);expect(pendingRebuy('a')).toBeNull();
  });
  it('refuses a request when it cannot preserve the retry key',()=>{
    vi.stubGlobal('sessionStorage',{getItem:()=>null,setItem:()=>{throw Error('storage unavailable');}});
    expect(saveRebuy('a',a)).toBe(false);
  });
});
