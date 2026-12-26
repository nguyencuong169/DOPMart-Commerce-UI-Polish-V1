import {afterEach, beforeEach, expect, it, vi} from 'vitest';
import {pendingCheckout, markCheckout, finishCheckout} from '../src/utils/pendingCheckout';
import {createId} from '../src/utils/createId';

const storage = new Map<string,string>();
beforeEach(() => {
  storage.clear();
  vi.stubGlobal('sessionStorage', {
    setItem: (k:string,v:string)=>storage.set(k,v),
    getItem: (k:string)=>storage.get(k),
    removeItem: (k:string)=>storage.delete(k),
  });
});
afterEach(()=>{vi.unstubAllGlobals();});
it('stores only the opaque key and isolates customers',()=>{
  const key=createId();
  markCheckout('a', key);
  expect([...storage.values()]).toEqual([key]);
  expect(pendingCheckout('a')).toBe(key);
  expect(pendingCheckout('b')).toBeNull();
  finishCheckout('a',key);
});
it('does not remove a newer checkout from an older callback',()=>{
  const key=createId();
  markCheckout('a',key);
  finishCheckout('a',createId());
  expect(pendingCheckout('a')).toBe(key);
  finishCheckout('a',key);
  expect(pendingCheckout('a')).toBeNull();
});
it('rejects corrupt markers',()=>{
  markCheckout('a','invalid');
  expect(pendingCheckout('a')).toBeNull();
});
it('keeps the same owner-scoped key in memory when session storage is unavailable',()=>{
  vi.stubGlobal('sessionStorage',undefined);
  const key=createId();
  markCheckout('a',key);
  expect(pendingCheckout('a')).toBe(key);
  expect(pendingCheckout('b')).toBeNull();
  finishCheckout('a',createId());
  expect(pendingCheckout('a')).toBe(key);
  finishCheckout('a',key);
  expect(pendingCheckout('a')).toBeNull();
});
