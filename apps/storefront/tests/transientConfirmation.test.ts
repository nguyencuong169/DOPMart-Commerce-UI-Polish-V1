import { describe,it,expect,vi } from 'vitest';
import { effectScope } from 'vue';
import { useTransientConfirmation } from '../src/composables/useTransientConfirmation';

describe('confirmed control feedback',()=>{
  it('expires automatically and restarts only upon confirmed actions',()=>{
    vi.useFakeTimers();
    const scope=effectScope();
    try{
      const state=scope.run(()=>useTransientConfirmation(1400))!;
      expect(state.confirmed.value).toBe(false);
      state.confirm();
      vi.advanceTimersByTime(1000);
      state.confirm();
      vi.advanceTimersByTime(1000);
      expect(state.confirmed.value).toBe(true);
      vi.advanceTimersByTime(400);
      expect(state.confirmed.value).toBe(false);
      state.confirm();
      state.clear();
      expect(state.confirmed.value).toBe(false);
      expect(vi.getTimerCount()).toBe(0);
    }finally{scope.stop();vi.useRealTimers();}
  });
  it('cleans up when the card or detail view unmounts',()=>{
    vi.useFakeTimers();
    const scope=effectScope();
    try{
      const state=scope.run(()=>useTransientConfirmation())!;
      state.confirm();
      scope.stop();
      expect(state.confirmed.value).toBe(false);
      expect(vi.getTimerCount()).toBe(0);
    }finally{scope.stop();vi.useRealTimers();}
  });
});
