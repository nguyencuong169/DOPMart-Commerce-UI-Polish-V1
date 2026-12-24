import test from 'node:test';
import assert from 'node:assert/strict';
import { gunzipSync } from 'node:zlib';
import { RateLimiter, SseConnectionLimiter, clientIp } from '../src/rate-limit.ts';
import { httpCompression } from '../src/http-compression.ts';

test('RateLimiter enforces per-window limit and resets after expiry', () => {
  const limiter = new RateLimiter(2, 1000, 10);
  assert.equal(limiter.take('ip-1', 100), true);
  assert.equal(limiter.take('ip-1', 200), true);
  assert.equal(limiter.take('ip-1', 300), false);
  assert.equal(limiter.take('ip-1', 1101), true);
});

test('RateLimiter evicts oldest bucket under capacity pressure instead of failing closed', () => {
  const limiter = new RateLimiter(1, 60_000, 2, 'evict');
  assert.equal(limiter.take('ip-a', 1000), true);
  assert.equal(limiter.take('ip-b', 1000), true);
  // Capacity is 2 and neither bucket is expired; a new IP must still be admitted by evicting oldest.
  assert.equal(limiter.take('ip-c', 1000), true);
  assert.equal(limiter.take('ip-c', 1000), false);
});

test('SseConnectionLimiter enforces per-owner and global caps and releases cleanly', () => {
  const limiter = new SseConnectionLimiter(2, 3);
  assert.equal(limiter.acquire('customer:1'), true);
  assert.equal(limiter.acquire('customer:1'), true);
  assert.equal(limiter.acquire('customer:1'), false);
  assert.equal(limiter.acquire('customer:2'), true);
  // Global cap (3) reached
  assert.equal(limiter.acquire('customer:3'), false);
  assert.equal(limiter.activeTotal(), 3);

  limiter.release('customer:1');
  assert.equal(limiter.activeFor('customer:1'), 1);
  assert.equal(limiter.acquire('customer:3'), true);
});

test('clientIp prefers req.ip and normalizes IPv4-mapped IPv6', () => {
  assert.equal(clientIp({ ip: '::ffff:10.0.0.5' }), '10.0.0.5');
  assert.equal(clientIp({ socket: { remoteAddress: '::ffff:192.168.1.2' } }), '192.168.1.2');
  assert.equal(clientIp(undefined), 'unknown');
});

test('httpCompression gzips large JSON responses and skips SSE streams', async () => {
  const mw = httpCompression();
  const largePayload = JSON.stringify({ items: Array.from({ length: 120 }, (_, i) => ({ id: `sku-${i}`, name: 'Bánh quy bơ DOP Mart' })) });

  const compressed = await new Promise((resolve) => {
    const headers = new Map([['content-type', 'application/json; charset=utf-8']]);
    const res = {
      statusCode: 200,
      getHeader: (k) => headers.get(k.toLowerCase()),
      setHeader: (k, v) => headers.set(k.toLowerCase(), v),
      removeHeader: (k) => headers.delete(k.toLowerCase()),
      send: (body) => { resolve({ body, headers }); return res; },
    };
    mw({ method: 'GET', headers: { 'accept-encoding': 'gzip, deflate' } }, res, () => {
      res.send(largePayload);
    });
  });

  assert.equal(compressed.headers.get('content-encoding'), 'gzip');
  assert.equal(gunzipSync(compressed.body).toString('utf8'), largePayload);

  const sse = await new Promise((resolve) => {
    const headers = new Map([['content-type', 'text/event-stream']]);
    const res = {
      statusCode: 200,
      getHeader: (k) => headers.get(k.toLowerCase()),
      setHeader: (k, v) => headers.set(k.toLowerCase(), v),
      removeHeader: (k) => headers.delete(k.toLowerCase()),
      send: (body) => { resolve({ body, headers }); return res; },
    };
    mw({ method: 'GET', headers: { 'accept-encoding': 'gzip' } }, res, () => {
      res.send(largePayload);
    });
  });

  assert.equal(sse.headers.get('content-encoding'), undefined);
  assert.equal(sse.body, largePayload);
});

test('gzip negotiation honors q=0, ranges, auth and no-transform', async () => {
 const mw=httpCompression();
 const payload = JSON.stringify({rows:Array(200).fill('DOP Mart')});
 async function response(req, cacheControl) {
  return new Promise(resolve=>{
   const headers = new Map([['content-type','application/json']]);
   if(cacheControl) headers.set('cache-control',cacheControl);
   const res={statusCode:200,getHeader:k=>headers.get(k.toLowerCase()),setHeader:(k,v)=>headers.set(k.toLowerCase(),v),
    removeHeader:k=>headers.delete(k.toLowerCase()),send(body){resolve({body,headers});return res;}};
   mw(req,res,()=>res.send(payload));
  });
 }
 const rejected=await response({method:'GET',headers:{'accept-encoding':'gzip;q=0, *;q=1'}});
 assert.equal(rejected.headers.get('content-encoding'),undefined);
 assert.match(rejected.headers.get('vary'),/Accept-Encoding/i);
 assert.equal(rejected.body,payload);
 for(const req of [
  {method:'HEAD',headers:{'accept-encoding':'gzip'}},
  {method:'GET',headers:{'accept-encoding':'gzip',range:'bytes=0-99'}},
  {method:'GET',headers:{'accept-encoding':'gzip',authorization:'Bearer fixture'}},
  {method:'GET',headers:{'accept-encoding':'gzip',cookie:'session=x'}},
 ]) assert.equal((await response(req)).headers.get('content-encoding'),undefined);
 assert.equal((await response({method:'GET',headers:{'accept-encoding':'gzip'}},'no-store, no-transform')).headers.get('content-encoding'),undefined);
});
