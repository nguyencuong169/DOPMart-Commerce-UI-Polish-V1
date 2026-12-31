import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ref } from 'vue';
import { commerce } from '../src/stores/commerce';

const session = vi.hoisted(() => ({ revision: 0 }));
vi.mock('../src/runtime/storefront', () => ({ personalCartSession: () => session.revision }));
vi.mock('../src/services/customer', () => ({ connected: ref(false) }));
import { connected } from '../src/services/customer';
import { useCartActionScope } from '../src/composables/useCartActionScope';

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}
const scope = useCartActionScope();

describe('useCartActionScope', () => {
  beforeEach(() => { session.revision++; connected.value = false; scope.resetAll(); commerce.cart = []; });

  it('shows an optimistic quantity but rolls back a rejected write without changing the saved cart', async () => {
    const work = deferred<boolean>();
    const saved = JSON.stringify(commerce.cart);
    const action = scope.runLineMutation('sku:pack', { side: 'inc', confirmedQty: 2, nextQty: 3, work: () => work.promise });
    expect(scope.displayQty('sku:pack', 2)).toBe(3);
    expect(scope.getLineState('sku:pack')).toMatchObject({ busy: true, side: 'inc', optimisticQty: 3 });
    expect(scope.pendingCount.value).toBe(1);
    expect(JSON.stringify(commerce.cart)).toBe(saved);
    work.resolve(false);
    expect(await action).toBe(false);
    expect(scope.displayQty('sku:pack', 2)).toBe(2);
    expect(scope.getLineState('sku:pack')).toEqual({ busy: false, side: null, optimisticQty: null, error: 'Chưa cập nhật được số lượng.', uncertain: false });
    expect(JSON.stringify(commerce.cart)).toBe(saved);
  });

  it('clears a failed preview on thrown errors and exposes the supplied feedback', async () => {
    const pending = deferred<boolean>();
    const action = scope.runLineMutation('sku', { side: 'dec', confirmedQty: 4, nextQty: 3, work: () => pending.promise, errorMessage: 'Tải lại giỏ hàng' });
    expect(scope.displayQty('sku', 4)).toBe(3);
    pending.reject(new Error('connection lost'));
    expect(await action).toBe(false);
    expect(scope.displayQty('sku', 4)).toBe(4);
    expect(scope.getLineState('sku').error).toBe('Tải lại giỏ hàng');
    scope.clearLineError('sku');
    expect(scope.getLineState('sku').error).toBe('');
  });

  it('locks only the exact line across consumers and returns to authoritative quantities', async () => {
    const other = useCartActionScope();
    const first = deferred<boolean>(), second = deferred<void>();
    const one = scope.runLineMutation('sku:pack', { side: 'inc', confirmedQty: 1, nextQty: 2, work: () => first.promise });
    const two = other.runLineMutation('sku:can', { side: 'dec', confirmedQty: 3, nextQty: 2, work: () => second.promise });
    const duplicate = vi.fn(async () => true);
    expect(await other.runLineMutation('sku:pack', { side: 'remove', confirmedQty: 1, work: duplicate })).toBe(false);
    expect(duplicate).not.toHaveBeenCalled();
    expect(other.pendingCount.value).toBe(2);
    expect(other.getLineState('sku:pack').side).toBe('inc');
    expect(scope.getLineState('sku:can').side).toBe('dec');
    first.resolve(true);
    expect(await one).toBe(true);
    expect(other.displayQty('sku:pack', 8)).toBe(8);
    expect(other.getLineState('sku:can').busy).toBe(true);
    second.resolve();
    expect(await two).toBe(true);
    expect(scope.pendingCount.value).toBe(0);
  });

  it('clears pending previews at an account transition and ignores an older response on the same key', async () => {
    connected.value = true;
    const old = deferred<boolean>();
    const first = scope.runLineMutation('sku', { side: 'add', confirmedQty: 0, nextQty: 1, work: () => old.promise });
    session.revision++;
    connected.value = false;
    expect(scope.pendingCount.value).toBe(0);
    expect(scope.displayQty('sku', 6)).toBe(6);
    const fresh = deferred<boolean>();
    const second = scope.runLineMutation('sku', { side: 'dec', confirmedQty: 6, nextQty: 5, work: () => fresh.promise });
    old.resolve(false);
    expect(await first).toBe(false);
    expect(scope.getLineState('sku')).toMatchObject({ busy: true, side: 'dec', optimisticQty: 5, error: '' });
    fresh.resolve(true);
    expect(await second).toBe(true);
    expect(scope.pendingCount.value).toBe(0);
  });

  it('resetAll clears a rejected line and an in-flight preview', async () => {
    await scope.runLineMutation('old', { side: 'remove', confirmedQty: 1, nextQty: 0, work: async () => false });
    const pending = deferred<boolean>();
    const run = scope.runLineMutation('active', { side: 'inc', confirmedQty: 2, nextQty: 3, work: () => pending.promise });
    scope.resetAll();
    expect(scope.getLineState('old').error).toBe('');
    expect(scope.displayQty('active', 2)).toBe(2);
    expect(scope.pendingCount.value).toBe(0);
    pending.resolve(false);
    expect(await run).toBe(false);
    expect(scope.getLineState('active').error).toBe('');
  });

  it('marks 408/5xx failures as uncertain with connection-check feedback when no custom error is supplied', async () => {
    const err = Object.assign(new Error('Service unavailable'), { status: 503 });
    const action = scope.runLineMutation('sku:net', {
      side: 'inc',
      confirmedQty: 1,
      nextQty: 2,
      work: () => Promise.reject(err),
    });
    expect(await action).toBe(false);
    expect(scope.getLineState('sku:net')).toEqual({
      busy: false,
      side: null,
      optimisticQty: null,
      uncertain: true,
      error: 'Kết nối chưa ổn định. Kiểm tra giỏ trước khi thử lại.',
    });
  });
});
