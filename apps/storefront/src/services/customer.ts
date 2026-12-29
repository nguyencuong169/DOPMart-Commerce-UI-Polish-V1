import { withTimeoutSignal } from '../../../request-timeout';
import { ref, watch } from 'vue';
import type { PrepaidQuote } from '../../../prepaid-commerce';
export type { PrepaidQuote } from '../../../prepaid-commerce';
import { subscribeNotificationEvents } from '../../../realtime-notifications';
import type { Product } from '../types';
import type { SellerQuote, SellerOrderSummary } from '../utils/v1SellerDisplay';
import { resolveApiBaseUrl } from '../utils/apiBase';
import { auth } from '../stores/auth';
import { CUSTOMER_ACCESS_TOKEN_KEY as TOKEN_KEY } from '../utils/customerSession';

export const remote = true;
const base = resolveApiBaseUrl(import.meta.env.VITE_API_BASE_URL);
let token = (typeof localStorage !== 'undefined' ? localStorage.getItem(TOKEN_KEY) : null) || '';
// Compare a captured revision without exposing the bearer token to callers.
let authRevision = 0;
export const sessionRevision = () => authRevision;
export function matchesStoredSession() {
  return !!token && (typeof localStorage === 'undefined' || localStorage.getItem(TOKEN_KEY) === token);
}
export const connected = ref(false);
export const sessionReady = ref(false);
// Changes only when the server actually rejects this browser’s current token.
export const expiredSession = ref(0);
/** Stable authenticated customer ID, never inferred from email or display name. */
export const checkoutOwner = ref("");
/** False while a kept session still lacks its profile; forms must not save blanks over it. */
export const profileReady = ref(false);
const PROFILE_TIMEOUT_MS = 5_000;
const PROFILE_RETRY_MS = 3_000;
let profileTask: Promise<boolean> | null = null;
let restorePromise: Promise<boolean> | null = null;

function clearCustomerSessionState() {
  checkoutOwner.value = "";
  auth.signedIn = false;
  profileReady.value = false;
  auth.addresses.splice(0);
  Object.assign(auth.profile, { name: '', email: '', phone: '', dob: '' });
}

// V1 tabs share the browser's login. Never let a tab continue with the
// previous account after another tab changes that login. Reload only on an
// actual token transition; wallet updates use a separate, non-auth event.
const v1Session=typeof __STOREFRONT_DESIGN__==='undefined'||__STOREFRONT_DESIGN__==='v1';
let sessionChanging=false;
function reconcileSharedSession(): boolean {
  if (!v1Session || typeof window === 'undefined') return true;
  if(sessionChanging)return false;
  let stored:string;
  try { stored=localStorage.getItem(TOKEN_KEY)||''; } catch { return true; }
  if(stored===token)return true;
  sessionChanging=true;
  authRevision++;
  token='';
  connected.value=false;
  clearCustomerSessionState();
  restorePromise=null;
  window.location.reload();
  return false;
}
function removeStoredSession(expected:string) {
  if(typeof localStorage==='undefined')return;
  // An older tab's delayed 401/logout must not erase a newer login.
  if(localStorage.getItem(TOKEN_KEY)===expected)
    localStorage.removeItem(TOKEN_KEY);
}
if(v1Session&&typeof window!=='undefined'){
  window.addEventListener('storage',event=>{if(event.key===TOKEN_KEY||event.key===null)reconcileSharedSession();});
  const recheck=()=>{if(reconcileSharedSession())retryMissingProfile();};
  window.addEventListener('pageshow',recheck);
  window.addEventListener('focus',recheck);
  window.addEventListener('online',recheck);
}
function expireUnauthorizedSession(sentToken: string) {
  if (!sentToken || token !== sentToken || !reconcileSharedSession()) return;
  token = '';
  authRevision++;
  removeStoredSession(sentToken);
  connected.value = false;
  clearCustomerSessionState();
  restorePromise = null;
  if(v1Session) expiredSession.value++;
}

async function readProfile() {
  const requestedToken = token;
  const profile = await request<{ id?: string; name?: string; email?: string; phone?: string | null }>(
    '/commerce/profile', 'GET', undefined, AbortSignal.timeout(PROFILE_TIMEOUT_MS),
  );
  if (token !== requestedToken) throw Error("Session changed");
  checkoutOwner.value = profile.id ?? "";
  Object.assign(auth.profile, {
    name: profile.name || '',
    email: profile.email || '',
    phone: profile.phone || '',
  });
  auth.signedIn = true;
  profileReady.value = true;
}

/** Load a profile that failed earlier. Resolves false on failure; never rejects. */
export function refreshProfile(): Promise<boolean> {
  profileTask ??= readProfile().then(() => true, () => false).finally(() => { profileTask = null; });
  return profileTask;
}

function retryMissingProfile() {
  if (connected.value && !profileReady.value) void refreshProfile();
}

export function restoreSession(): Promise<boolean> {
  if (restorePromise) {
    retryMissingProfile();
    return restorePromise;
  }
  const restoringToken = token;
  restorePromise = (async () => {
    if (!restoringToken) {
      connected.value = false;
      clearCustomerSessionState();
      sessionReady.value = true;
      return false;
    }
    try {
      await readProfile();
      if (restoringToken !== token) return connected.value;
      connected.value = true;
      return true;
    } catch {
      // A 401 already ended the session in request(); a newer login owns its own state.
      if (restoringToken !== token) return connected.value;
      // Anything else (5xx, 429, offline, timeout) says nothing about the token, so keep it.
      auth.signedIn = true;
      connected.value = true;
      setTimeout(retryMissingProfile, PROFILE_RETRY_MS);
      return true;
    } finally {
      sessionReady.value = true;
    }
  })();
  return restorePromise;
}

export const busy = ref(false);
export const error = ref('');

export type Quote = {
  groupRevision?: number;
  cartLines?: { id:string; quantity:number; unitPrice:number; unitName?:string; unitMultiplier?:number }[];
  prepaid?: PrepaidQuote;
  giftPossible?:boolean;
  amountDue?: number;
  sellerOrders?: SellerQuote[];
  reviewToken: string;
  appliedVoucherCode?: string | null;
  voucherEligibleSubtotal?: number;
  voucherRecommendation?: {code:string; discount:number; total:number; requiresConfirmation:boolean} | null;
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
  unitId?: string;
  unitName?: string;
  unitMultiplier?: number;
  unitPrice?: number;
  availableUnitStock?: number;
  product: Product & { active: boolean };
}[];

export type GroupAllocationItem = {
  groupItemId?: string; productId: string; unitId: string; productName: string;
  unitName: string | null; unitMultiplier: number | null; quantity: number;
  unitPrice: number | null; imagePath: string | null; comboId?: string;
  sellerStoreId?: string | null; sellerName?: string | null; sellerOrderId?: string | null;
  metadataAtSale?: boolean; components?: Array<{ productId:string; unitId:string; productName:string; unitName:string|null; unitMultiplier:number|null; quantity:number; imagePath:string|null }>;
};
export type GroupMemberAllocation = {
  memberId: string; customerId: string; customerName: string;
  subtotal: number | null; items: GroupAllocationItem[];
};
export type ServerOrder = {
  sellerOrders?: SellerOrderSummary[];
  id: string;
  checkoutKey?: string | null;
  createdAt: string;
  status: string;
  total: number;
  payment: string;
  prepaidAmount?: number;
  amountDue?: number;
  remainingAmountDue?: number;
  prepaidRefunded?: number;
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
  groupOrder?: { id: string; name: string; ownerId?: string; inviteCode?: string; memberAllocations?: GroupMemberAllocation[] | null; allocationSource?: string | null } | null;
  items: { productId: string; quantity: number; productNameAtSale?: string | null; unitPrice?: number; unitId?: string | null; unitName?: string | null; unitMultiplier?: number; sourceComboId?: string | null; sellerOrderId?: string | null }[];
};

/** Absolute URL for an API-relative path, for things a plain <img> must load. */
export const apiUrl = (path: string) => base + path;


export async function request<T>(path: string, method = 'GET', body?: unknown, signal?: AbortSignal): Promise<T> {
  const sentToken = token;
  const sellerPath = path === '/seller' || path.startsWith('/seller/');
  const prepaidPath = path === '/commerce/prepaid' || path.startsWith('/commerce/prepaid/');
  const walletPath=path.startsWith('/commerce/saved-vouchers/')||path.startsWith('/commerce/saved-partner-vouchers/');
  const authenticatedPath = path.startsWith('/commerce/') || sellerPath || (path.startsWith('/customer/auth-methods/passkeys') && !path.startsWith('/customer/auth-methods/passkeys/login/'));
  if(authenticatedPath&&!reconcileSharedSession())throw Error('Session changed');
  // Seller imports and board photos are the only multipart requests; everything else is JSON.
  const fileUpload = (sellerPath || path.startsWith('/commerce/classifieds/')) && body instanceof FormData;
  const { signal: effectiveSignal, cleanup } = withTimeoutSignal(signal, fileUpload ? 60_000 : 30_000);
  try {
    effectiveSignal.throwIfAborted();
    const r = await fetch(base + path, {
      method,
      signal: effectiveSignal,
      headers: {
        ...(!fileUpload ? {'Content-Type': 'application/json'} : {}),
        ...(sentToken ? { Authorization: 'Bearer ' + sentToken } : {}),
      },
      body: body === undefined ? undefined : fileUpload ? body : JSON.stringify(body),
    });
    effectiveSignal.throwIfAborted();
    if (authenticatedPath && (!reconcileSharedSession() || token !== sentToken)) throw Error('Session changed');
    if (!r.ok) {
      if (r.status === 401 && authenticatedPath) expireUnauthorizedSession(sentToken);
      const detail = ((sellerPath || prepaidPath || walletPath) && [400,403,404,409,413,429].includes(r.status)) || r.status === 400 || r.status === 409
        ? await r.json().catch(() => null) : null;
      effectiveSignal.throwIfAborted();
      throw Object.assign(Error('API ' + r.status), {
        status: r.status,
        reason: detail?.code,
        sellerStoreId: typeof detail?.sellerStoreId === "string" ? detail.sellerStoreId : undefined,
        customerMessage: (sellerPath || prepaidPath || walletPath) && typeof detail?.message === 'string' ? detail.message
          : ((v1Session&&path.startsWith('/commerce/group-orders/')&&detail?.code==='CHECKOUT_REVIEW_REQUIRED')||['CART_CLAIM_INVALID','CART_CLAIM_KEY','CART_CLAIM_BUSY','REBUY_INVALID','REBUY_REVIEW_CHANGED','REBUY_STOCK_CHANGED','REBUY_GROUP_CLOSED','REBUY_KEY_CONFLICT','REBUY_BUSY','CART_CHANGED','VOUCHER_NO_BENEFIT','VOUCHER_MINIMUM_NOT_MET','VOUCHER_NOT_FOUND','VOUCHER_PAUSED','VOUCHER_NOT_STARTED','VOUCHER_EXPIRED','VOUCHER_EXHAUSTED','VOUCHER_SCOPE','VOUCHER_DAILY_LIMIT','VOUCHER_ACCOUNT_LIMIT','VOUCHER_WALLET_LIMIT','VOUCHER_UNAVAILABLE','PREPAID_NO_ELIGIBLE','VOUCHER_LOGIN_REQUIRED','VOUCHER_CAMPAIGN_CONFIGURATION','INSUFFICIENT_STOCK','GROUP_STOCK_REOPENED','INVALID_GROUP_NAME','PRODUCT_UNAVAILABLE','STORE_CLOSED'].includes(detail?.code)) && typeof detail?.message === 'string' ? detail.message : undefined,
      });
    }
    const result = await r.json() as T;
    effectiveSignal.throwIfAborted();
    if (authenticatedPath && (!reconcileSharedSession() || token !== sentToken)) throw Error('Session changed');
    return result;
  } finally { cleanup(); }
}

export function register(email: string, password: string, name: string) {
  return request<{ id: string }>('/customer/register', 'POST', { email, password, name });
}

export async function login(email: string, password: string, name?: string) {
  if (name) await register(email, password, name);
  const result = await request<{ token: string }>('/customer/login', 'POST', { email, password });
  acceptSession(result.token);
}

export function acceptSession(nextToken:string) {
  if (connected.value) {
    connected.value = false;
    clearCustomerSessionState();
  }
  token = nextToken;
  authRevision++;
  profileReady.value = false;
  if (typeof localStorage !== 'undefined') localStorage.setItem(TOKEN_KEY, nextToken);
  connected.value = true;
  sessionReady.value = true;
  restorePromise = null;
}

export async function logout() {
  const sentToken=token;
  try {
    await request('/commerce/logout', 'POST');
  } finally {
    if(!v1Session||(token===sentToken&&reconcileSharedSession())){
      token = '';
      authRevision++;
      removeStoredSession(sentToken);
      connected.value = false;
      clearCustomerSessionState();
      restorePromise = null;
    }
  }
}

function openCustomerEvents(onChange: () => void, onSignal?: (kind: string) => void): () => void {
  return subscribeNotificationEvents(async signal => {
    const sentToken = token;
    if (!sentToken || !connected.value || signal.aborted || !reconcileSharedSession()) throw Error('Notification session unavailable');
    const response = await fetch(base + '/commerce/notifications/events', {
      headers: { Accept: 'text/event-stream', Authorization: 'Bearer ' + sentToken },
      signal,
      cache: 'no-store',
      credentials: 'omit',
      redirect: 'error',
    });
    if (!signal.aborted && response.status === 401) expireUnauthorizedSession(sentToken);
    if(v1Session&&(!reconcileSharedSession()||token!==sentToken))throw Error('Session changed');
    return response;
  }, onChange, onSignal);
}

type CustomerCommerceEvent = 'customer-orders' | 'customer-wallet' | 'customer-cart' | 'customer-preferences' | 'customer-wishlist' | 'customer-prepaid' | 'customer-resync';
const inboxListeners = new Set<() => void>();
const commerceListeners = new Set<(kind: CustomerCommerceEvent) => void>();
let stopCustomerEvents: (() => void) | undefined;
function syncCustomerEvents() {
  if (!connected.value || (!inboxListeners.size && !commerceListeners.size)) {
    stopCustomerEvents?.(); stopCustomerEvents = undefined;
    return;
  }
  if (stopCustomerEvents) return;
  stopCustomerEvents = openCustomerEvents(
    () => { for (const listener of [...inboxListeners]) listener(); },
    kind => {
      if (kind === 'customer-orders' || kind === 'customer-wallet' || kind === 'customer-cart' || kind === 'customer-preferences' || kind === 'customer-wishlist' || kind === 'customer-prepaid' || kind === 'customer-resync')
        for (const listener of [...commerceListeners]) listener(kind);
    },
  );
}
if (v1Session) watch(connected, syncCustomerEvents, { flush: 'sync' });
export function subscribeCustomerNotifications(onChange: () => void): () => void {
  if (!v1Session) return openCustomerEvents(onChange);
  inboxListeners.add(onChange);
  syncCustomerEvents();
  return () => { inboxListeners.delete(onChange); syncCustomerEvents(); };
}
export function subscribeCustomerCommerce(onChange: (kind: CustomerCommerceEvent) => void): () => void {
  if (!v1Session) return () => {};
  commerceListeners.add(onChange);
  syncCustomerEvents();
  return () => { commerceListeners.delete(onChange); syncCustomerEvents(); };
}

export async function streamGroupEvents(
  id: string,
  signal: AbortSignal,
  onEvent: (kind: string) => void,
) {
  if(!reconcileSharedSession())throw Error('Session changed');
  const sentToken=token;
  const response = await fetch(
    base + '/commerce/group-orders/' + encodeURIComponent(id) + '/events',
    {
      headers: { Accept: 'text/event-stream', Authorization: 'Bearer ' + sentToken },
      signal,
      cache: 'no-store',
    },
  );
  if(v1Session&&(!reconcileSharedSession()||token!==sentToken))throw Error('Session changed');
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
