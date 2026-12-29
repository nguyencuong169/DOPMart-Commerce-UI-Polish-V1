import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CUSTOMER_ACCESS_TOKEN_KEY as KEY } from '../src/utils/customerSession';

const store = new Map<string, string>();
const reply = (status: number, body: unknown = {}) => new Response(JSON.stringify(body), { status });
const profile = { name: 'Khách', email: 'khach@example.test', phone: '0900000000' };
/** A server that accepts the connection and never answers; only an abort ends it. */
const hang = (_url: string, init: RequestInit) => new Promise<Response>((_resolve, reject) => {
  init.signal?.addEventListener('abort', () => reject(init.signal!.reason));
});

async function load(fetcher: (url: string, init: RequestInit) => Promise<Response>) {
  const fetchMock = vi.fn(fetcher);
  vi.stubGlobal('fetch', fetchMock);
  const customer = await import('../src/services/customer');
  const { auth } = await import('../src/stores/auth');
  return { customer, auth, fetchMock };
}

describe('restoring a customer session', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.useFakeTimers();
    // Node's own AbortSignal.timeout ignores fake timers.
    vi.spyOn(AbortSignal, 'timeout').mockImplementation(ms => {
      const controller = new AbortController();
      setTimeout(() => controller.abort(new DOMException('Timed out', 'TimeoutError')), ms);
      return controller.signal;
    });
    store.clear();
    store.set(KEY, 'saved-token');
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
    });
  });
  afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

  it.each([
    ['a 500', async () => reply(500)],
    ['a 429', async () => reply(429)],
    ['a dropped connection', async () => { throw new TypeError('Failed to fetch'); }],
  ])('keeps the customer signed in after %s', async (_name, fetcher) => {
    const { customer } = await load(fetcher);
    expect(await customer.restoreSession()).toBe(true);
    expect(store.get(KEY)).toBe('saved-token');
    expect(customer.connected.value).toBe(true);
    expect(customer.sessionReady.value).toBe(true);
    expect(customer.profileReady.value).toBe(false);
  });

  it('ends the session on a 401', async () => {
    const { customer, auth } = await load(async () => reply(401));
    expect(await customer.restoreSession()).toBe(false);
    expect(store.has(KEY)).toBe(false);
    expect(customer.connected.value).toBe(false);
    expect(auth.signedIn).toBe(false);
    expect(customer.sessionReady.value).toBe(true);
  });

  it('does not expire an authenticated session on group authorization denial',async()=>{
    const {customer}=await load(async url=>url.includes('/group-orders/')?reply(403):reply(200,profile));
    expect(await customer.restoreSession()).toBe(true);
    await expect(customer.request('/commerce/group-orders/removed')).rejects.toMatchObject({status:403});
    expect(customer.connected.value).toBe(true);
    expect(customer.expiredSession.value).toBe(0);
    expect(store.get(KEY)).toBe('saved-token');
  });

  it('stops waiting when the profile request never answers', async () => {
    const { customer } = await load(hang);
    let settled = false;
    const restoring = customer.restoreSession().then(result => { settled = true; return result; });
    await vi.advanceTimersByTimeAsync(5_000);
    expect(settled).toBe(true);
    expect(await restoring).toBe(true);
    expect(store.get(KEY)).toBe('saved-token');
  });

  it('loads the missing profile in the background without blocking later navigation', async () => {
    let online = false;
    const { customer, auth } = await load(async () => online ? reply(200, profile) : reply(500));
    await customer.restoreSession();
    online = true;
    await vi.advanceTimersByTimeAsync(3_000);
    expect(customer.profileReady.value).toBe(true);
    expect(auth.profile.phone).toBe(profile.phone);
  });

  it('retries on the next navigation, and a late 401 still ends the session', async () => {
    let status = 500;
    const { customer } = await load(async () => reply(status));
    await customer.restoreSession();
    status = 401;
    expect(await customer.restoreSession()).toBe(true); // Resolves at once; the retry runs behind it.
    await vi.advanceTimersByTimeAsync(0);
    expect(customer.connected.value).toBe(false);
    expect(store.has(KEY)).toBe(false);
  });

  it('asks for the profile once when it loads', async () => {
    const { customer, fetchMock } = await load(async () => reply(200, profile));
    await Promise.all([customer.restoreSession(), customer.restoreSession()]);
    await customer.restoreSession();
    await vi.advanceTimersByTimeAsync(10_000);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(customer.profileReady.value).toBe(true);
  });
  it.each([200, 401])('ignores a previous owner profile response (%s) after a new login', async status => {
    let finishOld!: (response: Response) => void;
    let oldStarted!: () => void;
    const oldPending = new Promise<Response>(resolve => { finishOld = resolve; });
    const oldRequested = new Promise<void>(resolve => { oldStarted = resolve; });
    const { customer, auth } = await load(async (url, init) => {
      if (url.endsWith('/customer/login')) return reply(200, { token: 'new-token' });
      if (new Headers(init.headers).get('Authorization') === 'Bearer saved-token') {
        oldStarted();
        return oldPending;
      }
      return reply(200, { ...profile, id: 'new-owner', name: 'New owner' });
    });
    const previous = customer.restoreSession();
    await oldRequested;
    await customer.login('new@example.test', 'fixture-new-password');
    expect(await customer.restoreSession()).toBe(true);
    finishOld(reply(status, { ...profile, id: 'old-owner', name: 'Old owner' }));
    await previous;
    expect(customer.connected.value).toBe(true);
    expect(customer.checkoutOwner.value).toBe('new-owner');
    expect(auth.profile.name).toBe('New owner');
    expect(store.get(KEY)).toBe('new-token');
  });

});


describe('V1 customer event stream', () => {
  afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });
  it('shares one connection across inbox and commerce, ignores heartbeat and closes on logout', async () => {
    vi.resetModules();
    vi.useFakeTimers();
    const storage = new Map([[KEY,'saved-token']]);
    vi.stubGlobal('localStorage',{getItem:(k:string)=>storage.get(k)??null, setItem:(k:string,v:string)=>storage.set(k,v),removeItem:(k:string)=>storage.delete(k)});
    let streamController!: ReadableStreamDefaultController<Uint8Array>;
    let eventSignal: AbortSignal | undefined;
    const stream = new ReadableStream<Uint8Array>({start(c){streamController=c;}});
    const {customer,fetchMock} = await load(async (url,init) => {
      if(url.endsWith('/notifications/events')){
        eventSignal = init.signal ?? undefined;
        return new Response(stream,{headers:{'content-type':'text/event-stream'}});
      }
      return reply(200,profile);
    });
    await customer.restoreSession();
    const inbox=vi.fn(), orders=vi.fn(), wallet=vi.fn();
    const stop1=customer.subscribeCustomerNotifications(inbox), stop2=customer.subscribeCustomerCommerce(orders), stop3=customer.subscribeCustomerCommerce(wallet);
    await vi.advanceTimersByTimeAsync(0);
    expect(fetchMock.mock.calls.filter(([u])=>u.endsWith('/notifications/events'))).toHaveLength(1);
    const encoder=new TextEncoder();
    for(const kind of ['heartbeat','sync','customer-orders','customer-wallet','customer-cart','customer-preferences','customer-wishlist','customer-prepaid'])streamController.enqueue(encoder.encode('data: '+JSON.stringify({kind})+'\n\n'));
    await vi.advanceTimersByTimeAsync(0);
    expect(inbox).toHaveBeenCalledTimes(1);
    expect(orders.mock.calls.map(c=>c[0])).toEqual(['customer-orders','customer-wallet','customer-cart','customer-preferences','customer-wishlist','customer-prepaid']);
    expect(wallet).toHaveBeenCalledTimes(6);
    customer.connected.value=false;
    expect(eventSignal?.aborted).toBe(true);
    stop1();stop2();stop3();
    streamController.close();
  });
});
