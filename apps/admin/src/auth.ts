import { ref } from 'vue';
import { mockAdminRequest, mockLogin, mockRefresh, mockSession } from './mockApi';

const base = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000/api';
const isMockMode = import.meta.env.VITE_API_MODE === 'mock';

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
  if (isMockMode) {
    if (path === '/auth/login') {
      const b = (body ?? {}) as { email: string; password: string };
      return mockLogin(b.email, b.password);
    }
    if (path === '/auth/session') return mockSession(access);
    if (path === '/auth/refresh') {
      const b = (body ?? {}) as { refreshToken: string };
      return mockRefresh(b.refreshToken);
    }
    if (path === '/auth/logout') return { ok: true };
  }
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
export async function adminRequest<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  if (!await checkSession()) throw Error('Ph\u00ean \u0111\u0103ng nh\u1eadp h\u1ebft h\u1ea1n');
  if (isMockMode) {
    if (body instanceof FormData) throw Error('Upload ảnh cần kết nối API thật; mock mode không lưu file ảnh.');
    return mockAdminRequest<T>(path, method, body, access);
  }
  const r = await fetch(base + '/admin' + path, {
    method,
    headers: { ...(body instanceof FormData ? {} : { 'Content-Type': 'application/json' }), Authorization: 'Bearer ' + access },
    body: body === undefined ? undefined : body instanceof FormData ? body : JSON.stringify(body)
  });
  if (!r.ok) {
    let message = 'API: ' + r.status;
    try {
      const payload = await r.json();
      const detail = Array.isArray(payload?.message) ? payload.message.join(', ') : payload?.message;
      if (typeof detail === 'string' && detail.trim()) message = detail;
    } catch { /* keep status fallback */ }
    throw Error(message);
  }
  return r.json() as Promise<T>;
}
