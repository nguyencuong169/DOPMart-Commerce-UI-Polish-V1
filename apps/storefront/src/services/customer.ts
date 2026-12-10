import { ref } from 'vue';
import type { Product } from '../types';
import { resolveApiBaseUrl } from '../utils/apiBase';
import {
  firebaseAuth,
  getFirebaseIdToken,
  signInWithGoogle,
  signOutFirebase,
} from '../lib/firebase';
import { onAuthStateChanged } from 'firebase/auth';

export const remote = true;
const base = resolveApiBaseUrl(import.meta.env.VITE_API_BASE_URL);
const TOKEN_KEY = 'dop_customer_access_token';
let token = (typeof localStorage !== 'undefined' ? localStorage.getItem(TOKEN_KEY) : null) || '';
export const connected = ref(false);
export const sessionReady = ref(false);
let restorePromise: Promise<boolean> | null = null;

function waitForFirebaseAuth(): Promise<void> {
  if (typeof window === 'undefined') return Promise.resolve();
  return new Promise((resolve) => {
    const unsub = onAuthStateChanged(firebaseAuth, () => {
      unsub();
      resolve();
    });
  });
}

async function resolveAuthToken(): Promise<string> {
  const fbToken = await getFirebaseIdToken();
  if (fbToken) return fbToken;
  return token;
}

export function restoreSession(): Promise<boolean> {
  if (restorePromise) return restorePromise;
  restorePromise = (async () => {
    await waitForFirebaseAuth();
    const activeToken = await resolveAuthToken();
    if (!activeToken) {
      connected.value = false;
      sessionReady.value = true;
      return false;
    }
    try {
      await request('/commerce/profile');
      connected.value = true;
      return true;
    } catch {
      token = '';
      if (typeof localStorage !== 'undefined') localStorage.removeItem(TOKEN_KEY);
      connected.value = false;
      return false;
    } finally {
      sessionReady.value = true;
    }
  })();
  return restorePromise;
}

export const busy = ref(false);
export const error = ref('');

export type Quote = {
  subtotal: number;
  shippingFee: number;
  discount: number;
  merchandiseDiscount: number;
  shippingDiscount: number;
  total: number;
};

export type ServerCart = {
  productId: string;
  quantity: number;
  product: Product & { active: boolean };
}[];

export type ServerOrder = {
  id: string;
  checkoutKey?: string | null;
  createdAt: string;
  status: string;
  total: number;
  payment: string;
  recipient?: string;
  phone?: string;
  address?: string;
  subtotal?: number;
  shippingFee?: number;
  discount?: number;
  promotionCode?: string | null;
  promotionKind?: string | null;
  promotionValue?: number | null;
  merchandiseDiscount?: number;
  shippingDiscount?: number;
  combos?: { comboId: string; name: string; quantity: number; unitPrice: number }[];
  groupOrder?: { id: string; name: string } | null;
  items: { productId: string; quantity: number; unitPrice?: number; sourceComboId?: string | null }[];
};

export async function request<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const activeToken = await resolveAuthToken();
  const r = await fetch(base + path, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(activeToken ? { Authorization: 'Bearer ' + activeToken } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!r.ok) {
    if (r.status === 401) {
      token = '';
      if (typeof localStorage !== 'undefined') localStorage.removeItem(TOKEN_KEY);
      connected.value = false;
    }
    throw Error('API ' + r.status);
  }
  return r.json() as Promise<T>;
}

export async function login(email: string, password: string, name?: string) {
  if (name) await request('/customer/register', 'POST', { email, password, name });
  const result = await request<{ token: string }>('/customer/login', 'POST', { email, password });
  token = result.token;
  if (typeof localStorage !== 'undefined') localStorage.setItem(TOKEN_KEY, result.token);
  connected.value = true;
  sessionReady.value = true;
}

export async function loginWithGoogle() {
  await signInWithGoogle();
  await request('/commerce/profile');
  connected.value = true;
  sessionReady.value = true;
}

export async function logout() {
  try {
    await request('/commerce/logout', 'POST');
  } finally {
    await signOutFirebase().catch(() => {});
    token = '';
    if (typeof localStorage !== 'undefined') localStorage.removeItem(TOKEN_KEY);
    connected.value = false;
  }
}

export async function streamGroupEvents(
  id: string,
  signal: AbortSignal,
  onEvent: (kind: string) => void,
) {
  const activeToken = await resolveAuthToken();
  const response = await fetch(
    base + '/commerce/group-orders/' + encodeURIComponent(id) + '/events',
    {
      headers: { Accept: 'text/event-stream', Authorization: 'Bearer ' + activeToken },
      signal,
      cache: 'no-store',
    },
  );
  if (
    !response.ok ||
    !response.body ||
    !response.headers.get('content-type')?.includes('text/event-stream')
  ) {
    throw Error('Group stream unavailable');
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  try {
    while (!signal.aborted) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let boundary: RegExpExecArray | null;
      while ((boundary = /\r?\n\r?\n/.exec(buffer))) {
        const frame = buffer.slice(0, boundary.index);
        buffer = buffer.slice(boundary.index + boundary[0].length);
        const data = frame
          .split(/\r?\n/)
          .filter((line) => line.startsWith('data:'))
          .map((line) => line.slice(5).trimStart())
          .join('\n');
        if (!data) continue;
        const event = JSON.parse(data) as { kind?: string };
        if (event.kind === 'sync' || event.kind === 'heartbeat') onEvent(event.kind);
      }
      if (buffer.length > 65536) throw Error('Invalid group event frame');
    }
  } finally {
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}
