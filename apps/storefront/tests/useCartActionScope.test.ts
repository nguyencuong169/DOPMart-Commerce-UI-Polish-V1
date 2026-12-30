import { beforeEach, describe, expect, it } from 'vitest';
import * as customer from '../src/services/customer';
import { commerce } from '../src/stores/commerce';
import { useCartActionScope } from '../src/composables/useCartActionScope';

describe('useCartActionScope', () => {
  const scope = useCartActionScope();

  beforeEach(() => {
    scope.resetAll();
  });

  it('exposes optimisticQty during pending mutation without mutating commerce.cart, then hands back to confirmedQty on success', async () => {
    const beforeCartSnapshot = JSON.stringify(commerce.cart);
    let resolveMutation!: (ok: boolean) => void;

    const runPromise = scope.runLineMutation('sku-01:pack', {
      side: 'inc',
      confirmedQty: 2,
      nextQty: 3,
      work: () => new Promise<boolean>((resolve) => { resolveMutation = resolve; }),
    });

    expect(scope.getLineState('sku-01:pack')).toMatchObject({
      busy: true,
      side: 'inc',
      optimisticQty: 3,
      error: '',
    });
    expect(scope.displayQty('sku-01:pack', 2)).toBe(3);
    expect(scope.pendingCount.value).toBe(1);
    expect(JSON.stringify(commerce.cart)).toBe(beforeCartSnapshot);

    resolveMutation(true);
    expect(await runPromise).toBe(true);

    expect(scope.getLineState('sku-01:pack')).toMatchObject({
      busy: false,
      side: null,
      optimisticQty: null,
      error: '',
    });
    expect(scope.displayQty('sku-01:pack', 3)).toBe(3);
    expect(scope.pendingCount.value).toBe(0);
  });

  it('rolls back displayQty to confirmedQty and sets inline error when work returns false or rejects', async () => {
    const okFalse = await scope.runLineMutation('sku-02', {
      side: 'inc',
      confirmedQty: 4,
      nextQty: 5,
      errorMessage: 'Đã đạt giới hạn tồn kho.',
      work: async () => false,
    });

    expect(okFalse).toBe(false);
    expect(scope.displayQty('sku-02', 4)).toBe(4);
    expect(scope.getLineState('sku-02').error).toBe('Đã đạt giới hạn tồn kho.');

    scope.clearLineError('sku-02');
    expect(scope.getLineState('sku-02').error).toBe('');

    const rejected = await scope.runLineMutation('sku-02', {
      side: 'dec',
      confirmedQty: 4,
      nextQty: 3,
      work: async () => {
        throw new Error('409 Conflict');
      },
    });

    expect(rejected).toBe(false);
    expect(scope.displayQty('sku-02', 4)).toBe(4);
    expect(scope.getLineState('sku-02').error).toBe('Chưa cập nhật được số lượng.');
  });

  it('keeps independent pendingSide and optimisticQty across distinct lineKeys', async () => {
    let finishA!: (v: boolean) => void;
    let finishB!: (v: boolean) => void;

    const pA = scope.runLineMutation('sku-a', {
      side: 'inc',
      confirmedQty: 1,
      nextQty: 2,
      work: () => new Promise<boolean>((r) => { finishA = r; }),
    });
    const pB = scope.runLineMutation('sku-b', {
      side: 'dec',
      confirmedQty: 5,
      nextQty: 4,
      work: () => new Promise<boolean>((r) => { finishB = r; }),
    });

    expect(scope.pendingCount.value).toBe(2);
    expect(scope.getLineState('sku-a').side).toBe('inc');
    expect(scope.getLineState('sku-b').side).toBe('dec');
    expect(scope.displayQty('sku-a', 1)).toBe(2);
    expect(scope.displayQty('sku-b', 5)).toBe(4);

    finishA(true);
    await pA;
    expect(scope.getLineState('sku-a').busy).toBe(false);
    expect(scope.getLineState('sku-b').busy).toBe(true);
    expect(scope.getLineState('sku-b').side).toBe('dec');

    finishB(true);
    await pB;
    expect(scope.pendingCount.value).toBe(0);
  });

  it('clears all line previews automatically when customer session owner changes', async () => {
    const prevOwner = customer.checkoutOwner.value;
    let finish!: (v: boolean) => void;

    const pending = scope.runLineMutation('sku-session', {
      side: 'add',
      confirmedQty: 0,
      nextQty: 1,
      work: () => new Promise<boolean>((r) => { finish = r; }),
    });

    expect(scope.displayQty('sku-session', 0)).toBe(1);

    customer.checkoutOwner.value = prevOwner === 'guest' ? 'user:test-reset' : 'guest';
    expect(scope.displayQty('sku-session', 0)).toBe(0);
    expect(scope.pendingCount.value).toBe(0);

    finish(false);
    await pending;
    // Stale mutation must not write error back after session switch
    expect(scope.getLineState('sku-session').error).toBe('');

    customer.checkoutOwner.value = prevOwner;
  });
});
