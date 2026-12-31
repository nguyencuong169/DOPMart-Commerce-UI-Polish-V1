import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { effectScope } from 'vue';
import { useAsyncAction } from '../src/composables/useAsyncAction';

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}

describe('useAsyncAction', () => {
  const scopes: ReturnType<typeof effectScope>[] = [];
  function controller() {
    const scope = effectScope();
    scopes.push(scope);
    return { scope, action: scope.run(() => useAsyncAction())! };
  }
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => { scopes.splice(0).forEach(scope => scope.stop()); vi.useRealTimers(); });

  it('holds successful feedback before returning to idle', async () => {
    const { action } = controller();
    const result = deferred<number>();
    expect(action.phase.value).toBe('idle');
    const pending = action.run(() => result.promise, { successHoldMs: 800, announce: { pending: 'Đang lưu', success: 'Đã lưu' } });
    expect(action.phase.value).toBe('pending');
    expect(action.busy.value).toBe(true);
    expect(action.announcement.value).toBe('Đang lưu');
    result.resolve(42);
    expect(await pending).toBe(42);
    expect(action.phase.value).toBe('success');
    expect(action.busy.value).toBe(false);
    expect(action.announcement.value).toBe('Đã lưu');
    vi.advanceTimersByTime(799);
    expect(action.phase.value).toBe('success');
    vi.advanceTimersByTime(1);
    expect(action.phase.value).toBe('idle');
  });

  it('holds successful feedback then enters the locked redirect phase', async () => {
    const { action } = controller();
    await action.run(async () => true, { redirectAfterSuccess: true, successHoldMs: 20 });
    expect(action.phase.value).toBe('success');
    vi.advanceTimersByTime(20);
    expect(action.phase.value).toBe('redirecting');
    expect(action.busy.value).toBe(true);
    const second = vi.fn(async () => true);
    expect(await action.run(second)).toBeUndefined();
    expect(second).not.toHaveBeenCalled();
    action.reset();
    expect(await action.run(second, { successHoldMs: 0 })).toBe(true);
    expect(second).toHaveBeenCalledTimes(1);
  });

  it.each([undefined, 408, 500, 503])('treats status %s as an uncertain outcome', async status => {
    const { action } = controller();
    const failure = { status, message: 'Unknown outcome' };
    const onError = vi.fn();
    expect(await action.run(async () => { throw failure; }, { onError })).toBeUndefined();
    expect(action.phase.value).toBe('recovery');
    expect(action.uncertain.value).toBe(true);
    expect(action.errorMessage.value).toBe('Unknown outcome');
    expect(onError).toHaveBeenCalledWith(failure, true);
  });

  it('requires a deliberate retry after a verified rejection', async () => {
    const { action } = controller();
    await action.run(async () => { throw { status: 400 }; }, { formatError: () => 'Kiểm tra dữ liệu' });
    expect(action.phase.value).toBe('retry');
    expect(action.uncertain.value).toBe(false);
    expect(action.errorMessage.value).toBe('Kiểm tra dữ liệu');
  });

  it('latches three invocations in the same tick to one mutation', async () => {
    const { action } = controller();
    const result = deferred<number>();
    const work = vi.fn(() => result.promise);
    const one = action.run(work);
    const two = action.run(work);
    const three = action.run(work);
    expect(work).toHaveBeenCalledTimes(1);
    result.resolve(7);
    expect(await Promise.all([one, two, three])).toEqual([7, undefined, undefined]);
  });

  it('ignores stale context results and does not call success or error handlers', async () => {
    const { action } = controller();
    let context = 'account-a';
    const pending = deferred<number>();
    const onSuccess = vi.fn(), onError = vi.fn();
    const first = action.run(() => pending.promise, { contextKey: () => context, onSuccess, onError });
    context = 'account-b';
    action.reset();
    await action.run(async () => 22, { successHoldMs: 10 });
    pending.resolve(11);
    expect(await first).toBeUndefined();
    expect(action.phase.value).toBe('success');
    expect(onSuccess).not.toHaveBeenCalled();
    expect(onError).not.toHaveBeenCalled();
    vi.advanceTimersByTime(10);
    expect(action.phase.value).toBe('idle');
  });

  it.each(['resolve', 'reject'] as const)('ignores a late %s when context changes without a reset', async outcome => {
    const { action } = controller();
    let context = 1;
    const pending = deferred<number>();
    const onSuccess = vi.fn(), onError = vi.fn();
    const result = action.run(() => pending.promise, { contextKey: () => context, onSuccess, onError });
    context = 2;
    if (outcome === 'resolve') pending.resolve(11);
    else pending.reject({ status: 500 });
    expect(await result).toBeUndefined();
    expect(action.phase.value).toBe('pending');
    expect(action.errorMessage.value).toBe('');
    expect(onSuccess).not.toHaveBeenCalled();
    expect(onError).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
    action.reset();
    expect(await action.run(async () => 22, { successHoldMs: 0 })).toBe(22);
    expect(action.phase.value).toBe('idle');
  });

  it('ignores a context change during the success hold', async () => {
    const { action } = controller();
    let context = 1;
    await action.run(async () => 'ok', { contextKey: () => context, redirectAfterSuccess: true, successHoldMs: 20 });
    expect(action.phase.value).toBe('success');
    context = 2;
    vi.advanceTimersByTime(20);
    expect(action.phase.value).toBe('success');
    expect(vi.getTimerCount()).toBe(0);
  });

  it('does not overwrite a next phase set by the success callback', async () => {
    const { action } = controller();
    await action.run(async () => 1, { onSuccess: () => action.setPhase('next') });
    vi.runAllTimers();
    expect(action.phase.value).toBe('next');
  });

  it('honors a guard and an explicit checking mode', async () => {
    const { action } = controller();
    const work = vi.fn(async () => true);
    expect(await action.run(work, { guard: () => false })).toBeUndefined();
    expect(work).not.toHaveBeenCalled();
    const pending = deferred<boolean>();
    const first = action.run(() => pending.promise, { mode: 'checking', successHoldMs: 0 });
    expect(action.phase.value).toBe('checking');
    pending.resolve(true);
    await first;
    expect(action.phase.value).toBe('idle');
  });

  it('cancels timers and ignores late actions after the scope is disposed', async () => {
    const { action, scope } = controller();
    await action.run(async () => 'ok');
    expect(vi.getTimerCount()).toBe(1);
    scope.stop();
    expect(vi.getTimerCount()).toBe(0);
    const second = controller();
    const pending = deferred<number>();
    const onSuccess = vi.fn();
    const first = second.action.run(() => pending.promise, { onSuccess });
    second.scope.stop();
    pending.resolve(5);
    expect(await first).toBeUndefined();
    expect(onSuccess).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });
});
