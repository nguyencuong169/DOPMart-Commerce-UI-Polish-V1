import { describe,it,expect,vi } from 'vitest';
import { createRequestGate } from '../src/utils/requestGate';
describe('catalog request coalescing',()=>{
  it('shares an active request and reuses the successful result for its TTL',async()=>{
    let time=0;
    const read=vi.fn(async()=>[1,2]);
    const gate=createRequestGate(read,100,()=>time);
    const first=gate.get(),second=gate.get();
    expect(first).toBe(second);
    expect(await first).toEqual([1,2]);
    time=99;
    expect(await gate.get()).toEqual([1,2]);
    expect(read).toHaveBeenCalledTimes(1);
    time=100;
    await gate.get();
    expect(read).toHaveBeenCalledTimes(2);
  });
  it('allows retries after rejection without caching the failure',async()=>{
    const read=vi.fn<()=>Promise<string>>().mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce('online');
    const gate=createRequestGate(read,100);
    await expect(gate.get()).rejects.toThrow('offline');
    expect(gate.fresh()).toBe(false);
    await expect(gate.get()).resolves.toBe('online');
  });
  it('refreshes when explicitly invalidated',async()=>{
    const read=vi.fn(async()=>1);
    const gate=createRequestGate(read,1000);
    await gate.get();
    gate.invalidate();
    await gate.get();
    expect(read).toHaveBeenCalledTimes(2);
  });
});
