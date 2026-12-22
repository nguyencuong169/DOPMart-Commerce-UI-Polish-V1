import { ref } from 'vue';
const configuredBase = (import.meta.env.VITE_API_BASE_URL || '').trim().replace(/\/+$/, '');
const base = (() => {
  if (!configuredBase) return '/api';
  const host = typeof window !== 'undefined' ? window.location.hostname : '';
  if (host && !['localhost', '127.0.0.1', '::1', '[::1]'].includes(host)) {
    try {
      const u = new URL(configuredBase);
      if (['localhost', '127.0.0.1', '::1', '[::1]'].includes(u.hostname)) return u.pathname.replace(/\/+$/, '') || '/api';
    } catch { /* relative */ }
  }
  return configuredBase;
})();

function getStorageItem(key: string): string {
  return typeof localStorage !== 'undefined' ? localStorage.getItem(key) || '' : '';
}
function setStorageItem(key: string, value: string): void {
  if (typeof localStorage !== 'undefined') localStorage.setItem(key, value);
}
function removeStorageItem(key: string): void {
  if (typeof localStorage !== 'undefined') localStorage.removeItem(key);
}

const SESSION_CACHE_MS = 30_000;

export const staff = ref<{ id: string; name: string; email: string; role: string } | null>(null);
let access = getStorageItem('dopmart_access');
let refresh = getStorageItem('dopmart_refresh');
let sessionEpoch = 0;
let sessionVerifiedAt = 0;
let sessionTask: Promise<boolean> | null = null;
let refreshTask: Promise<boolean> | null = null;

const storedStaff = getStorageItem('dopmart_staff');
if (!staff.value && storedStaff) {
  try { staff.value = JSON.parse(storedStaff); } catch { staff.value = null; }
}

function clearSession() {
  sessionEpoch++;
  access = '';
  refresh = '';
  sessionVerifiedAt = 0;
  staff.value = null;
  removeStorageItem('dopmart_access');
  removeStorageItem('dopmart_refresh');
  removeStorageItem('dopmart_staff');
}

async function request(path: string, body?: unknown, useAuth = true) {
  const headers: Record<string, string> = {};
  if (!(body instanceof FormData)) headers['Content-Type'] = 'application/json';
  if (useAuth && access) headers.Authorization = 'Bearer ' + access;
  const r = await fetch(base + path, {
    method: body === undefined ? 'GET' : 'POST',
    headers,
    body: body === undefined ? undefined : body instanceof FormData ? body : JSON.stringify(body),
  });
  if (!r.ok) throw Error('Y\u00eau c\u1ea7u th\u1ea5t b\u1ea1i (' + r.status + ')');
  return r.json();
}

export async function login(email: string, password: string) {
  const t = await request('/auth/login', { email, password }, false);
  sessionEpoch++;
  access = t.accessToken;
  refresh = t.refreshToken;
  setStorageItem('dopmart_access', access);
  setStorageItem('dopmart_refresh', refresh);
  staff.value = await request('/auth/session');
  sessionVerifiedAt = Date.now();
  setStorageItem('dopmart_staff', JSON.stringify(staff.value));
}

function refreshSession(): Promise<boolean> {
  if (refreshTask) return refreshTask;
  const epoch = sessionEpoch;
  const token = refresh;
  if (!token) {
    clearSession();
    return Promise.resolve(false);
  }
  refreshTask = (async () => {
    try {
      const t = await request('/auth/refresh', { refreshToken: token }, false);
      if (epoch !== sessionEpoch) return Boolean(access && staff.value);
      access = t.accessToken;
      refresh = t.refreshToken;
      setStorageItem('dopmart_access', access);
      setStorageItem('dopmart_refresh', refresh);
      staff.value = await request('/auth/session');
      sessionVerifiedAt = Date.now();
      setStorageItem('dopmart_staff', JSON.stringify(staff.value));
      return true;
    } catch {
      if (epoch === sessionEpoch) clearSession();
      return false;
    } finally {
      refreshTask = null;
    }
  })();
  return refreshTask;
}

export async function checkSession(force = false): Promise<boolean> {
  if (!access) return refresh ? refreshSession() : false;
  if (!force && staff.value && sessionVerifiedAt > 0 && Date.now() - sessionVerifiedAt < SESSION_CACHE_MS) {
    return true;
  }
  if (refreshTask) return refreshTask;
  if (sessionTask) return sessionTask;
  const epoch = sessionEpoch;
  sessionTask = (async () => {
    try {
      const current = await request('/auth/session');
      if (epoch !== sessionEpoch) return Boolean(access && staff.value);
      staff.value = current;
      sessionVerifiedAt = Date.now();
      setStorageItem('dopmart_staff', JSON.stringify(staff.value));
      return true;
    } catch {
      if (epoch !== sessionEpoch) return Boolean(access && staff.value);
      return refreshSession();
    } finally {
      sessionTask = null;
    }
  })();
  return sessionTask;
}

export async function logout() {
  try {
    if (access) await request('/auth/logout', {});
  } finally {
    clearSession();
  }
}

/** Connect with the current staff token. Refreshes once on 401 so idle streams recover cleanly. */
export async function connectAdminNotificationEvents(staffId: string, signal: AbortSignal): Promise<Response> {
  signal.throwIfAborted();
  if (!access || staff.value?.id !== staffId) throw new DOMException('Phiên đã thay đổi', 'AbortError');
  const open = () => fetch(base + '/admin/notifications/events', {
    headers: { Accept: 'text/event-stream', Authorization: 'Bearer ' + access },
    cache: 'no-store',
    redirect: 'error',
    signal,
  });
  const response = await open();
  if (response.status !== 401) return response;
  await response.body?.cancel().catch(() => undefined);
  const refreshed = await refreshSession();
  signal.throwIfAborted();
  if (!refreshed || !access || staff.value?.id !== staffId) {
    throw new DOMException('Phiên đã thay đổi', 'AbortError');
  }
  return open();
}

export class AdminRequestError extends Error {
  constructor(message: string, readonly status: number, readonly code?: string) {
    super(message);
    this.name = 'AdminRequestError';
  }
}

async function parseAdminError(r: Response): Promise<AdminRequestError> {
  let message = 'API: ' + r.status;
  let code: string | undefined;
  try {
    const payload = await r.json();
    if (typeof payload?.code === 'string') code = payload.code;
    const detail = Array.isArray(payload?.message) ? payload.message.join(', ') : payload?.message;
    if (typeof detail === 'string' && detail.trim()) message = detail;
  } catch { /* keep status fallback */ }
  return new AdminRequestError(message, r.status, code);
}

export async function adminRequest<T>(path: string, method = 'GET', body?: unknown, signal?: AbortSignal): Promise<T> {
  if (!access && !await checkSession()) {
    throw new AdminRequestError('Ph\u00ean \u0111\u0103ng nh\u1eadp h\u1ebft h\u1ea1n', 401);
  }
  const send = () => fetch(base + '/admin' + path, {
    method,
    signal,
    headers: { ...(body instanceof FormData ? {} : { 'Content-Type': 'application/json' }), Authorization: 'Bearer ' + access },
    body: body === undefined ? undefined : body instanceof FormData ? body : JSON.stringify(body),
  });
  let r = await send();
  if (r.status === 401) {
    const refreshed = await refreshSession();
    if (!refreshed) throw new AdminRequestError('Ph\u00ean \u0111\u0103ng nh\u1eadp h\u1ebft h\u1ea1n', 401);
    r = await send();
  }
  if (!r.ok) throw await parseAdminError(r);
  return r.json() as Promise<T>;
}
