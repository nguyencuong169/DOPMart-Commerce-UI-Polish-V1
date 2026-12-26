import test from 'node:test';
import assert from 'node:assert/strict';
import { gunzipSync } from 'node:zlib';
import { RateLimiter, SseConnectionLimiter, clientIp, extractUserIdFromToken, isLikelyBot, UserRateLimiter, RedisRateLimiter, isApiPath } from '../src/rate-limit.ts';
import { httpCompression } from '../src/http-compression.ts';
import { issueAccess } from '../src/security.ts';

test('API policy matches case-insensitive Express routes without matching assets', () => {
 for (const path of ['/api','/api/','/api/customer/login','/API/customer/login','/Api/commerce/quote'])
  assert.equal(isApiPath(path),true,path);
 for (const path of ['/apix','/api-assets/logo.png','/uploads/products/api.webp','/'])
  assert.equal(isApiPath(path),false,path);
});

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

test('extractUserIdFromToken parses JWT sub claim', () => {
  process.env.JWT_SECRET = "test-only-secret-".repeat(4);
  const token = issueAccess('staff-42', 'sess-99');
  assert.equal(extractUserIdFromToken(token), 'staff-42');
});

test('extractUserIdFromToken returns null for malformed tokens', () => {
 assert.equal(extractUserIdFromToken('not-a-jwt'), null);
 assert.equal(extractUserIdFromToken('a.b.c'), null);
 assert.equal(extractUserIdFromToken(''), null);
});

test('isLikelyBot detects common bot user agents', () => {
 assert.ok(isLikelyBot('Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)'));
 assert.ok(isLikelyBot('python-requests/2.31.0'));
 assert.ok(isLikelyBot('curl/7.88.1'));
 assert.ok(isLikelyBot('HeadlessChrome/120.0.0.0'));
 assert.ok(isLikelyBot(undefined));
 assert.ok(isLikelyBot(''));
 assert.ok(!isLikelyBot('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120 Safari/537.36'));
 assert.ok(!isLikelyBot('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15'));
});

test('UserRateLimiter keys by authenticated user when token present', async () => {
  process.env.JWT_SECRET = "test-only-secret-".repeat(4);
  const rl = new UserRateLimiter(2, 2, 1000, 10);
  const reqWithUser = { ip: '1.2.3.4', headers: { authorization: 'Bearer ' + issueAccess('user-7', 'sess-1') } };
  assert.equal((await rl.take(reqWithUser, 100)).allowed, true);
  assert.equal((await rl.take(reqWithUser, 200)).allowed, true);
  assert.equal((await rl.take(reqWithUser, 300)).allowed, false);
});

test('UserRateLimiter falls back to IP when no token', async () => {
  const rl = new UserRateLimiter(2, 2, 1000, 10);
  const reqNoUser = { ip: '5.6.7.8', headers: {} };
  assert.equal((await rl.take(reqNoUser, 100)).allowed, true);
  assert.equal((await rl.take(reqNoUser, 200)).allowed, true);
  assert.equal((await rl.take(reqNoUser, 300)).allowed, false);
});

test('RedisRateLimiter falls back to in-memory when no client', async () => {
  const rl = new RedisRateLimiter(2, 1000, 'test:rl');
  assert.ok(rl.client === null);
  const r1 = await rl.take('ip', '1.2.3.4', 100);
  assert.equal(r1.allowed, true);
  const r2 = await rl.take('ip', '1.2.3.4', 200);
  assert.equal(r2.allowed, true);
  const r3 = await rl.take('ip', '1.2.3.4', 300);
  assert.equal(r3.allowed, false);
});

test('verified customer session and staff identity share quotas only with the same account', async () => {
 const {randomToken,digest}=await import('../src/security.ts');
 const a=randomToken(),b=randomToken(),c=randomToken();
 const sessions=new Map([[digest(a),{customerId:'customer-a',expiresAt:new Date(Date.now()+60000)}],[digest(b),{customerId:'customer-a',expiresAt:new Date(Date.now()+60000)}],[digest(c),{customerId:'customer-b',expiresAt:new Date(Date.now()+60000)}]]);
 const rl=new UserRateLimiter(10,2,1000,10,undefined,async hash=>sessions.get(hash)??null);
 const req=token=>({ip:'127.0.0.1',headers:{authorization:'Bearer '+token}});
 assert.equal((await rl.take(req(a),100)).allowed,true);
 assert.equal((await rl.take(req(b),200)).allowed,true);
 assert.deepEqual(await rl.take(req(a),300),{allowed:false,key:'user:customer:customer-a',limit:'user'});
 assert.equal((await rl.take(req(c),400)).allowed,true);
});
test('invalid unsigned identity cannot select an authenticated quota', async()=>{
 const header=issueAccess('sample-user','sample-session');
 const malformed=header.slice(0,header.lastIndexOf('.')+1)+'invalid';
 assert.equal(extractUserIdFromToken(malformed),null);
 const limiter=new UserRateLimiter(3,1,1000,10);
 const req={ip:'127.0.0.1',headers:{authorization:'Bearer '+malformed}};
 assert.equal((await limiter.take(req,100)).limit,'ip');
 assert.equal((await limiter.take(req,200)).allowed,true);
 assert.equal((await limiter.take(req,300)).allowed,true);
 assert.equal((await limiter.take(req,400)).allowed,false);
});
test('aggregate IP limit is still enforced for authenticated writes', async()=>{
 const rl=new UserRateLimiter(1,10,1000,10);
 const token=issueAccess('staff-42','test-session');
 const req={ip:'127.0.0.1',headers:{authorization:'Bearer '+token}};
 assert.equal((await rl.take(req,100)).allowed,true);
 assert.equal((await rl.take(req,200)).limit,'ip');
 assert.equal((await rl.take(req,300)).allowed,false);
});
