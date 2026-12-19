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

export const staff = ref<{ id: string; name: string; email: string; role: string } | null>(null);
let access = getStorageItem('dopmart_access');
let refresh = getStorageItem('dopmart_refresh');
const storedStaff = getStorageItem('dopmart_staff');
if (!staff.value && storedStaff) {
  try { staff.value = JSON.parse(storedStaff); } catch { staff.value = null; }
}
async function request(path: string, body?: unknown) {
  const r = await fetch(base + path, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { ...(body instanceof FormData ? {} : { 'Content-Type': 'application/json' }), Authorization: 'Bearer ' + access },
    body: body === undefined ? undefined : body instanceof FormData ? body : JSON.stringify(body)
  });
  if (!r.ok) throw Error('Y\u00eau c\u1ea7u th\u1ea5t b\u1ea1i (' + r.status + ')');
  return r.json();
}
export async function login(email: string, password: string) {
  const t = await request('/auth/login', { email, password });
  access = t.accessToken;
  refresh = t.refreshToken;
  setStorageItem('dopmart_access', access);
  setStorageItem('dopmart_refresh', refresh);
  staff.value = await request('/auth/session');
  setStorageItem('dopmart_staff', JSON.stringify(staff.value));
}
export async function checkSession() {
  if (!access) return false;
  try {
    staff.value = await request('/auth/session');
    setStorageItem('dopmart_staff', JSON.stringify(staff.value));
    return true;
  } catch {
    try {
      const t = await request('/auth/refresh', { refreshToken: refresh });
      access = t.accessToken;
      refresh = t.refreshToken;
      setStorageItem('dopmart_access', access);
      setStorageItem('dopmart_refresh', refresh);
      staff.value = await request('/auth/session');
      setStorageItem('dopmart_staff', JSON.stringify(staff.value));
      return true;
    } catch {
      access = '';
      refresh = '';
      staff.value = null;
      removeStorageItem('dopmart_access');
      removeStorageItem('dopmart_refresh');
      removeStorageItem('dopmart_staff');
      return false;
    }
  }
}
export async function logout() {
  try { await request('/auth/logout', {}); } finally {
    access = '';
    refresh = '';
    staff.value = null;
    removeStorageItem('dopmart_access');
    removeStorageItem('dopmart_refresh');
    removeStorageItem('dopmart_staff');
  }
}
/** Connect with the current staff token. Reconnects read it again after session refresh. */
export async function connectAdminNotificationEvents(staffId: string, signal: AbortSignal): Promise<Response> {
  signal.throwIfAborted();
  if (!access || staff.value?.id !== staffId) throw new DOMException('Phiên đã thay đổi', 'AbortError');
  return fetch(base + '/admin/notifications/events', {
    headers: { Accept: 'text/event-stream', Authorization: 'Bearer ' + access },
    cache: 'no-store',
    redirect: 'error',
    signal,
  });
}

export class AdminRequestError extends Error {
  constructor(message: string, readonly status: number, readonly code?: string) {
    super(message);
    this.name = 'AdminRequestError';
  }
}
export async function adminRequest<T>(path: string, method = 'GET', body?: unknown, signal?: AbortSignal): Promise<T> {
  if (!await checkSession()) throw Error('Ph\u00ean \u0111\u0103ng nh\u1eadp h\u1ebft h\u1ea1n');
  const r = await fetch(base + '/admin' + path, {
    method,
    signal,
    headers: { ...(body instanceof FormData ? {} : { 'Content-Type': 'application/json' }), Authorization: 'Bearer ' + access },
    body: body === undefined ? undefined : body instanceof FormData ? body : JSON.stringify(body)
  });
  if (!r.ok) {
    let message = 'API: ' + r.status;
    let code: string | undefined;
    try {
      const payload = await r.json();
      if (typeof payload?.code === 'string') code = payload.code;
      const detail = Array.isArray(payload?.message) ? payload.message.join(', ') : payload?.message;
      if (typeof detail === 'string' && detail.trim()) message = detail;
    } catch { /* keep status fallback */ }
    throw new AdminRequestError(message, r.status, code);
  }
  return r.json() as Promise<T>;
}
