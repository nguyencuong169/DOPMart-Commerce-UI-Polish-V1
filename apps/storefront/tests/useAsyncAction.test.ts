import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { effectScope } from 'vue';
import { useAsyncAction } from '../src/composables/useAsyncAction';

describe('useAsyncAction', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('transitions idle -> pending -> success -> idle with hold duration', async () => {
    const action = useAsyncAction();
    expect(action.phase.value).toBe('idle');
    expect(action.busy.value).toBe(false);

    let resolveWork!: (val: string) => void;
    const pendingPromise = action.run(
      () => new Promise<string>((resolve) => { resolveWork = resolve; }),
      { successHoldMs: 500 },
    );

    expect(action.phase.value).toBe('pending');
    expect(action.busy.value).toBe(true);

    resolveWork('ok');
    const result = await pendingPromise;
    expect(result).toBe('ok');
    expect(action.phase.value).toBe('success');

    vi.advanceTimersByTime(499);
    expect(action.phase.value).toBe('success');

    vi.advanceTimersByTime(1);
    expect(action.phase.value).toBe('idle');
    expect(action.busy.value).toBe(false);
  });

  it('transitions idle -> pending -> success -> redirecting when redirectAfterSuccess is true', async () => {
    const action = useAsyncAction();
    await action.run(async () => true, {
      successHoldMs: 300,
      redirectAfterSuccess: true,
      announce: {
        pending: 'Đang xác thực…',
        success: 'Thành công',
        redirecting: 'Đang chuyển đến thanh toán…',
      },
    });

    expect(action.phase.value).toBe('success');
    expect(action.announcement.value).toBe('Thành công');

    vi.advanceTimersByTime(300);
    expect(action.phase.value).toBe('redirecting');
    expect(action.busy.value).toBe(true);
    expect(action.announcement.value).toBe('Đang chuyển đến thanh toán…');
  });

  it('classifies uncertain failures (undefined | 408 | >=500) as recovery and 4xx as retry', async () => {
    const action = useAsyncAction();

    for (const status of [undefined, 408, 502]) {
      await action.run(async () => {
        throw { status, message: 'Mạng chập chờn' };
      });
      expect(action.phase.value).toBe('recovery');
      expect(action.uncertain.value).toBe(true);
      expect(action.errorMessage.value).toBe('Mạng chập chờn');
    }

    await action.run(async () => {
      throw { status: 400, message: 'Mã đã hết lượt' };
    });
    expect(action.phase.value).toBe('retry');
    expect(action.uncertain.value).toBe(false);
    expect(action.errorMessage.value).toBe('Mã đã hết lượt');
  });

  it('enforces synchronous double-click latch within the same tick', async () => {
    const action = useAsyncAction();
    const work = vi.fn(
      () =>
        new Promise<number>((resolve) => {
          setTimeout(() => resolve(42), 100);
        }),
    );

    const p1 = action.run(work, { successHoldMs: 200 });
    const p2 = action.run(work, { successHoldMs: 200 });
    const p3 = action.run(work, { successHoldMs: 200 });

    expect(work).toHaveBeenCalledTimes(1);
    expect(await p2).toBeUndefined();
    expect(await p3).toBeUndefined();

    vi.advanceTimersByTime(100);
    expect(await p1).toBe(42);
    expect(action.phase.value).toBe('success');

    // Also blocks clicks during the brief success confirmation hold
    expect(await action.run(work)).toBeUndefined();
    expect(work).toHaveBeenCalledTimes(1);

    vi.advanceTimersByTime(200);
    expect(action.phase.value).toBe('idle');
  });

  it('ignores stale responses when contextKey changes mid-flight', async () => {
    let activeUser = 'user-a';
    const action = useAsyncAction();
    let finish!: (v: string) => void;

    const promise = action.run(
      () => new Promise<string>((resolve) => { finish = resolve; }),
      { contextKey: () => activeUser, successHoldMs: 400 },
    );

    activeUser = 'user-b';
    finish('stale-payload');
    const out = await promise;

    expect(out).toBeUndefined();
    expect(action.phase.value).not.toBe('success');
  });

  it('cleans up pending hold timers when Vue effectScope is disposed', async () => {
    const scope = effectScope();
    const action = scope.run(() => useAsyncAction())!;

    await action.run(async () => 'done', {
      successHoldMs: 600,
      redirectAfterSuccess: true,
    });
    expect(action.phase.value).toBe('success');

    scope.stop();
    vi.advanceTimersByTime(1000);
    // Timer was cancelled on dispose, so phase never advanced to redirecting
    expect(action.phase.value).toBe('success');
  });
});
