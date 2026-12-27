import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { readPendingPrepaid, markPendingPrepaid, finishPendingPrepaid } from '../src/utils/pendingPrepaid';
const storage = new Map<string,string>();
const attempt = {key:'request-1',planId:'plan-1',mode:'gift' as const,recipientEmail:'recipient@example.test'};
beforeEach(() => {
  storage.clear();
  vi.stubGlobal('sessionStorage',{setItem:(k:string,v:string)=>storage.set(k,v),getItem:(k:string)=>storage.get(k)??null,removeItem:(k:string)=>storage.delete(k)});
});
afterEach(()=>vi.unstubAllGlobals());
it('isolates exact pending intent by owner and refuses an older completion',()=>{
  markPendingPrepaid('owner-one',attempt);
  expect(readPendingPrepaid('owner-one')).toEqual(attempt);
  expect(readPendingPrepaid('other-owner')).toBeNull();
  finishPendingPrepaid('owner-one','older');
  expect(readPendingPrepaid('owner-one')).toEqual(attempt);
  finishPendingPrepaid('owner-one',attempt.key);
  expect(readPendingPrepaid('owner-one')).toBeNull();
});
it('restores an exact persisted intent without an in-memory copy and rejects malformed storage',()=>{
  storage.set('dopmart.prepaid.pending.v1.reload-owner',JSON.stringify(attempt));
  expect(readPendingPrepaid('reload-owner')).toEqual(attempt);
  storage.set('dopmart.prepaid.pending.v1.corrupt',JSON.stringify({...attempt,mode:'self'}));
  expect(readPendingPrepaid('corrupt')).toBeNull();
});
it('keeps the pending intent for same-tab navigation when storage is unavailable',()=>{
  vi.stubGlobal('sessionStorage',undefined);
  markPendingPrepaid('memory-owner',attempt);
  expect(readPendingPrepaid('memory-owner')).toEqual(attempt);
  expect(readPendingPrepaid('other-owner')).toBeNull();
  finishPendingPrepaid('memory-owner',attempt.key);
  expect(readPendingPrepaid('memory-owner')).toBeNull();
});
