import { ref } from 'vue';
const base = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000/api';
export const staff = ref<{ id: string; name: string; email: string; role: string } | null>(null);
let access = localStorage.getItem('dopmart_access') || '';
let refresh = localStorage.getItem('dopmart_refresh') || '';
if (!staff.value && localStorage.getItem('dopmart_staff')) {
  try { staff.value = JSON.parse(localStorage.getItem('dopmart_staff')!); } catch { staff.value = null; }
}
async function request(path: string, body?: unknown) {
  const r = await fetch(base + path, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + access },
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  if (!r.ok) throw Error('Y\u00eau c\u1ea7u th\u1ea5t b\u1ea1i (' + r.status + ')');
  return r.json();
}
export async function login(email: string, password: string) {
  const t = await request('/auth/login', { email, password });
  access = t.accessToken;
  refresh = t.refreshToken;
  localStorage.setItem('dopmart_access', access);
  localStorage.setItem('dopmart_refresh', refresh);
  staff.value = await request('/auth/session');
  localStorage.setItem('dopmart_staff', JSON.stringify(staff.value));
}
export async function checkSession() {
  if (!access) return false;
  try {
    staff.value = await request('/auth/session');
    localStorage.setItem('dopmart_staff', JSON.stringify(staff.value));
    return true;
  } catch {
    try {
      const t = await request('/auth/refresh', { refreshToken: refresh });
      access = t.accessToken;
      refresh = t.refreshToken;
      localStorage.setItem('dopmart_access', access);
      localStorage.setItem('dopmart_refresh', refresh);
      staff.value = await request('/auth/session');
      localStorage.setItem('dopmart_staff', JSON.stringify(staff.value));
      return true;
    } catch {
      access = '';
      refresh = '';
      staff.value = null;
      localStorage.removeItem('dopmart_access');
      localStorage.removeItem('dopmart_refresh');
      localStorage.removeItem('dopmart_staff');
      return false;
    }
  }
}
export async function logout() {
  try { await request('/auth/logout', {}); } finally {
    access = '';
    refresh = '';
    staff.value = null;
    localStorage.removeItem('dopmart_access');
    localStorage.removeItem('dopmart_refresh');
    localStorage.removeItem('dopmart_staff');
  }
}
export async function adminRequest<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  if (!await checkSession()) throw Error('Ph\u00ean \u0111\u0103ng nh\u1eadp h\u1ebft h\u1ea1n');
  const r = await fetch(base + '/admin' + path, {
    method,
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + access },
    body: body === undefined ? undefined : JSON.stringify(body)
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

export async function adminUpload<T>(path: string, file: File): Promise<T> {
  if (!await checkSession()) throw Error('Phiên đăng nhập hết hạn');
  const form = new FormData();
  form.append('file', file);
  const r = await fetch(base + '/admin' + path, {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + access },
    body: form,
  });
  if (!r.ok) {
    let message = 'API: ' + r.status;
    try { const payload = await r.json(); if (typeof payload?.message === 'string') message = payload.message; } catch {}
    throw Error(message);
  }
  return r.json() as Promise<T>;
}
const PRODUCT_IMAGE_PATH = /^\/uploads\/products\/[a-f0-9]{32}\/[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}\.(?:jpg|png|webp)$/i;
export function adminImageUrl(path?: string | null): string {
  const normalized = typeof path === 'string' ? path.trim() : '';
  if (!normalized || !PRODUCT_IMAGE_PATH.test(normalized)) return '';
  const origin = base.replace(/\/api\/?$/i, '').replace(/\/$/, '');
  return origin + normalized;
}
