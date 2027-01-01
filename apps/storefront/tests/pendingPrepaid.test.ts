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

it('keeps only a non-secret claim identity scoped to the verified owner and ignores old completion', async()=>{
  const {readPendingClaim,markPendingClaim,finishPendingClaim}=await import('../src/utils/pendingPrepaid');
  markPendingClaim('claim-owner','gift-123');
  expect(readPendingClaim('claim-owner')).toBe('gift-123');
  expect(readPendingClaim('other-claim-owner')).toBeNull();
  expect(storage.get('dopmart.prepaid.claim-pending.v1.claim-owner')).toBe('gift-123');
  markPendingClaim('claim-owner','gift-456');
  finishPendingClaim('claim-owner','gift-123');
  expect(readPendingClaim('claim-owner')).toBe('gift-456');
  finishPendingClaim('claim-owner','gift-456');
  expect(readPendingClaim('claim-owner')).toBeNull();
});
it('restores claim identity from tab storage and rejects a stored credential',async()=>{
  const {readPendingClaim}=await import('../src/utils/pendingPrepaid');
  storage.set('dopmart.prepaid.claim-pending.v1.claim-reload','gift-123');
  storage.set('dopmart.prepaid.claim-pending.v1.claim-corrupt','gift-123.'+'X'.repeat(43));
  expect(readPendingClaim('claim-reload')).toBe('gift-123');
  expect(readPendingClaim('claim-corrupt')).toBeNull();
});
