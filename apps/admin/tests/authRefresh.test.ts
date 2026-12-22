import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

function createMemoryStorage(initial: Record<string, string>) {
  const store = new Map(Object.entries(initial));
  return {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => { store.set(key, value); },
    removeItem: (key: string) => { store.delete(key); },
  };
}

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

beforeEach(() => {
  vi.resetModules();
  vi.stubEnv('VITE_API_BASE_URL', '/api');
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('Admin auth single-flight refresh and 401 retry', () => {
  it('coalesces concurrent 401 refreshes into a single /auth/refresh call without logging out', async () => {
    const storage = createMemoryStorage({
      dopmart_access: 'expired-access',
      dopmart_refresh: 'refresh-1',
      dopmart_staff: JSON.stringify({ id: 'admin-1', name: 'Admin', email: 'a@dopmart.vn', role: 'SUPER_ADMIN' }),
    });
    vi.stubGlobal('localStorage', storage);

    let refreshCalls = 0;
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const authHeader = (init?.headers as Record<string, string> | undefined)?.Authorization;
      if (url === '/api/auth/refresh') {
        refreshCalls++;
        expect(refreshCalls).toBe(1);
        return jsonResponse({ accessToken: 'fresh-access', refreshToken: 'refresh-2' });
      }
      if (url === '/api/auth/session') {
        return jsonResponse({ id: 'admin-1', name: 'Admin', email: 'a@dopmart.vn', role: 'SUPER_ADMIN' });
      }
      if (url.startsWith('/api/admin/')) {
        if (authHeader === 'Bearer expired-access') return jsonResponse({ message: 'Expired' }, 401);
        if (authHeader === 'Bearer fresh-access') return jsonResponse({ ok: true, path: url });
      }
      return jsonResponse({ message: 'Unexpected' }, 500);
    });
    vi.stubGlobal('fetch', fetchMock);

    const { adminRequest, staff } = await import('../src/auth');
    const [a, b, c] = await Promise.all([
      adminRequest<{ ok: boolean; path: string }>('/products'),
      adminRequest<{ ok: boolean; path: string }>('/categories'),
      adminRequest<{ ok: boolean; path: string }>('/partner-stores'),
    ]);

    expect(refreshCalls).toBe(1);
    expect([a.ok, b.ok, c.ok]).toEqual([true, true, true]);
    expect(staff.value?.id).toBe('admin-1');
    expect(storage.getItem('dopmart_access')).toBe('fresh-access');
    expect(storage.getItem('dopmart_refresh')).toBe('refresh-2');
  });

  it('refreshes once and reconnects SSE when /admin/notifications/events returns 401', async () => {
    const storage = createMemoryStorage({
      dopmart_access: 'expired-access',
      dopmart_refresh: 'refresh-1',
      dopmart_staff: JSON.stringify({ id: 'sales-1', name: 'Sales', email: 's@dopmart.vn', role: 'SALES_STAFF' }),
    });
    vi.stubGlobal('localStorage', storage);

    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const authHeader = (init?.headers as Record<string, string> | undefined)?.Authorization;
      if (url === '/api/admin/notifications/events') {
        return authHeader === 'Bearer fresh-access'
          ? new Response(null, { status: 200 })
          : new Response(null, { status: 401 });
      }
      if (url === '/api/auth/refresh') {
        return jsonResponse({ accessToken: 'fresh-access', refreshToken: 'refresh-2' });
      }
      if (url === '/api/auth/session') {
        return jsonResponse({ id: 'sales-1', name: 'Sales', email: 's@dopmart.vn', role: 'SALES_STAFF' });
      }
      return new Response(null, { status: 500 });
    });
    vi.stubGlobal('fetch', fetchMock);

    const { connectAdminNotificationEvents } = await import('../src/auth');
    const controller = new AbortController();
    const res = await connectAdminNotificationEvents('sales-1', controller.signal);

    expect(res.status).toBe(200);
    expect(storage.getItem('dopmart_access')).toBe('fresh-access');
  });

  it('caches verified session briefly to avoid spamming /auth/session on back-to-back checks', async () => {
    const storage = createMemoryStorage({
      dopmart_access: 'valid-access',
      dopmart_refresh: 'refresh-1',
    });
    vi.stubGlobal('localStorage', storage);

    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      if (String(input) === '/api/auth/session') {
        return jsonResponse({ id: 'admin-1', name: 'Admin', email: 'a@dopmart.vn', role: 'SUPER_ADMIN' });
      }
      return new Response(null, { status: 500 });
    });
    vi.stubGlobal('fetch', fetchMock);

    const { checkSession } = await import('../src/auth');
    expect(await checkSession()).toBe(true);
    expect(await checkSession()).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe('Admin session boundaries', () => {
  const oldStaff = { id: 'a', name: 'QA A', email: 'a@example.invalid', role: 'SUPER_ADMIN' };
  const newStaff = { id: 'b', name: 'QA B', email: 'b@example.invalid', role: 'SALES_STAFF' };

  it('does not replay a previous session write after a different staff member logs in', async () => {
    const storage = createMemoryStorage({
      dopmart_access: 'old-access', dopmart_refresh: 'old-refresh', dopmart_staff: JSON.stringify(oldStaff),
    });
    vi.stubGlobal('localStorage', storage);
    let finish!: (value: Response) => void;
    const delayed = new Promise<Response>(resolve => { finish = resolve; });
    const writeTokens: unknown[] = [];
    vi.stubGlobal('fetch', vi.fn(async (input, init) => {
      const auth = init?.headers?.Authorization;
      switch (String(input)) {
        case '/api/admin/products': writeTokens.push(auth); return delayed;
        case '/api/auth/login': return jsonResponse({ accessToken: 'new-access', refreshToken: 'new-refresh' });
        case '/api/auth/session': return jsonResponse(newStaff);
        default: return jsonResponse({}, 500);
      }
    }));
    const { adminRequest, login, staff } = await import('../src/auth');
    const write = adminRequest('/products', 'POST', {});
    const rejected = expect(write).rejects.toMatchObject({ status: 401 });
    await login('b@example.invalid', 'fixture-password');
    finish(jsonResponse({}, 401));
    await rejected;
    expect(writeTokens).toEqual(['Bearer old-access']);
    expect(staff.value?.id).toBe('b');
  });

  it('cannot restore the staff profile if logout happens during refresh verification', async () => {
    const storage = createMemoryStorage({
      dopmart_access: 'old-access', dopmart_refresh: 'old-refresh', dopmart_staff: JSON.stringify(oldStaff),
    });
    vi.stubGlobal('localStorage', storage);
    let finish!: (value: Response) => void;
    const delayed = new Promise<Response>(resolve => { finish = resolve; });
    const fetchMock = vi.fn(async input => {
      switch (String(input)) {
        case '/api/admin/products': return jsonResponse({}, 401);
        case '/api/auth/refresh': return jsonResponse({ accessToken: 'rotated-access', refreshToken: 'rotated-refresh' });
        case '/api/auth/session': return delayed;
        case '/api/auth/logout': return jsonResponse({});
        default: return jsonResponse({}, 500);
      }
    });
    vi.stubGlobal('fetch', fetchMock);
    const { adminRequest, logout, staff } = await import('../src/auth');
    const read = adminRequest('/products');
    const rejected = expect(read).rejects.toMatchObject({ status: 401 });
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledWith('/api/auth/session', expect.anything()));
    await logout();
    finish(jsonResponse(oldStaff));
    await rejected;
    expect(staff.value).toBeNull();
    expect(storage.getItem('dopmart_staff')).toBeNull();
    expect(storage.getItem('dopmart_access')).toBeNull();
  });
});
