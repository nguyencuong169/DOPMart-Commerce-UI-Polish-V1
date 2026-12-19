import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

beforeEach(() => {
  vi.resetModules();
  vi.stubEnv('VITE_API_BASE_URL', '/api');
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => key === 'dopmart_access' ? 'staff-test-secret' : '',
  });
});

afterEach(() => vi.unstubAllGlobals());

describe('Admin notification stream connection', () => {
  it('uses the authenticated Admin endpoint and passes the abort signal with no URL token', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    const { connectAdminNotificationEvents, staff } = await import('../src/auth');
    staff.value = { id: 'sales-1', role: 'SALES_STAFF', name: 'Nhân viên', email: 'qa@example.invalid' };
    const controller = new AbortController();

    await connectAdminNotificationEvents('sales-1', controller.signal);

    expect(fetchMock).toHaveBeenCalledOnce();
    expect(fetchMock).toHaveBeenCalledWith('/api/admin/notifications/events', {
      headers: { Accept: 'text/event-stream', Authorization: 'Bearer staff-test-secret' },
      cache: 'no-store',
      redirect: 'error',
      signal: controller.signal,
    });
  });

  it('does not open a connection for a previous account or an aborted subscription', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const { connectAdminNotificationEvents, staff } = await import('../src/auth');
    staff.value = { id: 'sales-2', role: 'SALES_STAFF', name: 'Nhân viên', email: 'qa@example.invalid' };
    const controller = new AbortController();

    await expect(connectAdminNotificationEvents('sales-1', controller.signal)).rejects.toMatchObject({ name: 'AbortError' });
    controller.abort();
    await expect(connectAdminNotificationEvents('sales-2', controller.signal)).rejects.toMatchObject({ name: 'AbortError' });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
