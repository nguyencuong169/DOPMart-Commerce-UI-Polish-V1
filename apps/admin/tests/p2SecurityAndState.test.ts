import { createPinia, setActivePinia } from 'pinia';
import { nextTick } from 'vue';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { subscribeNotificationEvents } from '../../realtime-notifications';
import { staff } from '../src/auth';
import { safeRedirectTarget } from '../src/router';
import { useAdmin } from '../src/store';

describe('subscribeNotificationEvents auth error handling', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('stops retrying permanently on 401 or 403 responses', async () => {
    for (const status of [401, 403]) {
      const connect = vi.fn().mockResolvedValue(new Response(null, { status }));
      const stop = subscribeNotificationEvents(connect, vi.fn(), undefined, { stopOnAuthError: true });
      await vi.advanceTimersByTimeAsync(0);
      expect(connect).toHaveBeenCalledTimes(1);

      await vi.advanceTimersByTimeAsync(60_000);
      expect(connect).toHaveBeenCalledTimes(1);
      stop();
    }
  });

  it('retries with backoff on transient 503 responses', async () => {
    const connect = vi.fn().mockResolvedValue(new Response(null, { status: 503 }));
    const stop = subscribeNotificationEvents(connect, vi.fn(), undefined, { stopOnAuthError: true });
    await vi.advanceTimersByTimeAsync(0);
    expect(connect).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(1_000);
    expect(connect).toHaveBeenCalledTimes(2);
    stop();
  });
});

describe('safeRedirectTarget', () => {
  it('preserves valid internal paths and query strings', () => {
    expect(safeRedirectTarget('/orders?order=DM-1001&scope=backlog')).toBe('/orders?order=DM-1001&scope=backlog');
    expect(safeRedirectTarget('/inventory')).toBe('/inventory');
  });

  it('rejects external URLs, protocol-relative paths, and login loops', () => {
    expect(safeRedirectTarget('https://evil.example/phish')).toBe('/');
    expect(safeRedirectTarget('//evil.example/phish')).toBe('/');
    expect(safeRedirectTarget('/\\evil.example')).toBe('/');
    expect(safeRedirectTarget('/login')).toBe('/');
    expect(safeRedirectTarget('/login?redirect=/orders')).toBe('/');
    expect(safeRedirectTarget(undefined)).toBe('/');
  });
});

describe('useAdmin session isolation', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    staff.value = { id: 'admin-1', email: 'a@dopmart.vn', name: 'Admin 1', role: 'SUPER_ADMIN' };
  });

  afterEach(() => {
    staff.value = null;
  });

  it('clears cached store data when staff logs out or switches accounts', async () => {
    const store = useAdmin();
    store.products = [{ id: 'P1', sku: 'P1', name: 'Snack', category: 'c1', price: 10000, costPrice: 7000, stock: 5, target: 10, active: true, selling: true, unit: 'gói' }];
    store.categories = [{ id: 'c1', name: 'Snack' }];
    store.promotions = [{ id: 'PR1', code: 'SALE10', title: 'Sale', kind: 'percent', value: 10, minOrder: 0, active: true } as any];

    staff.value = null;
    await nextTick();

    expect(store.products).toEqual([]);
    expect(store.categories).toEqual([]);
    expect(store.promotions).toEqual([]);
  });
});
