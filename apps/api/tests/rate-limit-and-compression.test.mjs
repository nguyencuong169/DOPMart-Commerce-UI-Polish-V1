import test from 'node:test';
import assert from 'node:assert/strict';
import { gunzipSync } from 'node:zlib';
import { createHmac } from 'node:crypto';
import { RateLimiter, SseConnectionLimiter, clientIp, extractUserIdFromToken, isLikelyBot, UserRateLimiter, RedisRateLimiter, AuthRateLimiter, authRateLimitScope, isApiPath, resolveRateLimitIdentity } from '../src/rate-limit.ts';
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

const activeStaff = async sid => ({staffId:sid === 'sess-1' ? 'user-7' : 'staff-42',expiresAt:new Date(Date.now()+60000),revokedAt:null,staff:{active:true,role:'SUPER_ADMIN'}});
test('UserRateLimiter keys by authenticated user when token present', async () => {
  process.env.JWT_SECRET = "test-only-secret-".repeat(4);
  const rl = new UserRateLimiter(10, 2, 1000, 10, undefined, undefined, activeStaff);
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
  const rl = new RedisRateLimiter(2, 1000, 'test:rl', '');
  assert.ok(rl.client === null);
  const r1 = await rl.take('ip', '1.2.3.4', 100);
  assert.deepEqual(r1,{allowed:true,remaining:1});
  const r2 = await rl.take('ip', '1.2.3.4', 200);
  assert.deepEqual(r2,{allowed:true,remaining:0});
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
 const rl=new UserRateLimiter(1,10,1000,10,undefined,undefined,activeStaff);
 const token=issueAccess('staff-42','test-session');
 const req={ip:'127.0.0.1',headers:{authorization:'Bearer '+token}};
 assert.equal((await rl.take(req,100)).allowed,true);
 assert.equal((await rl.take(req,200)).limit,'ip');
 assert.equal((await rl.take(req,300)).allowed,false);
});

function authAttempt(limiter,scope,req,now,status=201){
 const settle=limiter.begin(scope,req,now);
 if(!settle)return false;
 settle(status);
 return true;
}
test('auth middleware matches case-insensitive Express paths and preserves separate account scopes', () => {
 assert.equal(isApiPath('/API/CUSTOMER/LOGIN'),true);
 assert.equal(isApiPath('/api'),true);
 assert.equal(isApiPath('/apiary'),false);
 assert.equal(authRateLimitScope('/API/CUSTOMER/LOGIN/'),'customer-login');
 assert.equal(authRateLimitScope('/api/auth/refresh'),'staff-refresh');
 assert.equal(authRateLimitScope('/api/commerce/guest/checkout'),null);
 const limit=new AuthRateLimiter(120,10,1000,100);
 const req=(email,ip='10.2.0.1')=>({ip,body:{email}});
 for(let i=0;i<30;i++) assert.ok(authAttempt(limit,'customer-login',req('office'+i+'@example.test'),100));
 for(let i=0;i<10;i++) assert.ok(authAttempt(limit,'customer-login',req('  TARGET@EXAMPLE.TEST '),200));
 assert.equal(authAttempt(limit,'customer-login',req('target@example.test','10.2.0.2'),201),false);
 assert.ok(authAttempt(limit,'staff-login',req('target@example.test'),202));
 assert.ok(authAttempt(limit,'customer-register',req('target@example.test'),203));
 assert.ok(authAttempt(limit,'customer-login',req('target@example.test'),1200));
});
test('auth aggregate, missing credential and capacity caps remain bounded', () => {
 const rl=new AuthRateLimiter(4,2,1000,20);
 const req=(body,ip='10.1.1.1')=>({ip,body});
 assert.ok(authAttempt(rl,'staff-refresh',req({}),0));
 assert.ok(authAttempt(rl,'staff-refresh',req({refreshToken:'malformed'}),1));
 assert.equal(authAttempt(rl,'staff-refresh',req({refreshToken:42}),2),false);
 assert.ok(authAttempt(rl,'customer-login',req({email:'valid@example.test'}),3));
 assert.equal(authAttempt(rl,'customer-login',req({email:'other@example.test'}),4),false);
 assert.ok(authAttempt(rl,'customer-login',req({email:'other@example.test'}),1001));
 const bounded=new AuthRateLimiter(10,2,1000,1);
 assert.ok(authAttempt(bounded,'customer-login',req({email:'first@example.test'}),0));
 assert.equal(authAttempt(bounded,'customer-login',req({email:'second@example.test'}),1),false);
});
test('failed auth attempts across distinct targets are bounded without charging successful office logins', () => {
 const rl=new AuthRateLimiter(100,10,1000,50,3);
 const req=(email,ip='10.1.1.1')=>({ip,body:{email}});
 for(let i=0;i<12;i++)assert.ok(authAttempt(rl,'customer-login',req('success'+i+'@example.test'),1,201));
 for(let i=0;i<3;i++)assert.ok(authAttempt(rl,'customer-login',req('bad'+i+'@example.test'),3,401));
 assert.equal(authAttempt(rl,'customer-login',req('another@example.test'),5),false);
 assert.ok(authAttempt(rl,'staff-login',req('another@example.test'),5));
 assert.ok(authAttempt(rl,'customer-login',req('another@example.test','10.1.1.2'),5));
 assert.ok(authAttempt(rl,'customer-login',req('another@example.test'),1005));
});
test('in-flight auth reserves failure quota, handles disconnect, refunds success exactly once', () => {
 const rl=new AuthRateLimiter(120,10,1000,100,3);
 const req=i=>({ip:'10.1.1.1',body:{email:'qa'+i+'@example.test'}});
 const admitted=Array.from({length:20},(_,i)=>rl.begin('customer-login',req(i),10)).filter(Boolean);
 assert.equal(admitted.length,3);
 admitted[0](201); admitted[0](201); // duplicate finish must not refund the other request
 admitted[1](401); admitted[2](); // abandoned request still consumes one slot
 const fourth=rl.begin('customer-login',req(21),11);
 assert.ok(fourth);
 assert.equal(rl.begin('customer-login',req(22),11),null);
 fourth(503); // transient server error is not credential failure
 const last=rl.begin('customer-login',req(23),11);assert.ok(last);last(429);
 assert.ok(rl.begin('customer-login',req(24),12));
 assert.equal(rl.begin('customer-login',req(25),12),null);
 assert.ok(rl.begin('customer-login',req(26),1011));
});
test('late successful auth response cannot refund a replacement window', () => {
 const rl=new AuthRateLimiter(100,10,1000,20,1);
 const req=i=>({ip:'10.1.1.1',body:{email:'qa'+i+'@example.test'}});
 const first=rl.begin('customer-login',req(0),0);assert.ok(first);
 const next=rl.begin('customer-login',req(1),1001);assert.ok(next);
 first(200);
 assert.equal(rl.begin('customer-login',req(2),1002),null);
 next(200);
 assert.ok(rl.begin('customer-login',req(3),1003));
});
test('signed staff identity is only accepted for its live session and valid role; invalid JWT does not hit DB', async () => {
 const token=issueAccess('staff-42','sid-test');
 const req={ip:'10.1.1.1',headers:{authorization:'Bearer '+token}};
 const valid={staffId:'staff-42',expiresAt:new Date(Date.now()+60000),revokedAt:null,staff:{active:true,role:'SUPER_ADMIN'}};
 assert.equal(await resolveRateLimitIdentity(req,undefined,async sid=>{assert.equal(sid,'sid-test');return valid;}),'staff:staff-42');
 for(const session of [null,{...valid,staffId:'another-id'},{...valid,revokedAt:new Date()},{...valid,expiresAt:new Date(Date.now()-1)},{...valid,staff:{active:false,role:'SUPER_ADMIN'}},{...valid,staff:{active:true,role:'invalid'}}])
  assert.equal(await resolveRateLimitIdentity(req,undefined,async()=>session),null);
 assert.equal(await resolveRateLimitIdentity(req,undefined,async()=>{throw new Error('DB unavailable')}),null);
 let dbCalls=0;
 const invalid=token.slice(0,token.lastIndexOf('.')+1)+'bad-signature';
 assert.equal(await resolveRateLimitIdentity({...req,headers:{authorization:'Bearer '+invalid}},async()=>{dbCalls++;return null;},async()=>{dbCalls++;return null;}),null);
 assert.equal(dbCalls,0);
});
test('correctly signed but expired, wrong-issuer or wrong-audience JWTs never select staff quota', async () => {
 const secret='fixture-only-signed-claims-test-secret'.repeat(2);
 const previous=process.env.JWT_SECRET;
 process.env.JWT_SECRET=secret;
 try {
  const encode=x=>Buffer.from(JSON.stringify(x)).toString('base64url');
  const claims={sub:'staff-42',sid:'test-sid',iss:'dopmart',aud:'admin',exp:Math.floor(Date.now()/1000)+60};
  const sign=(header,payload)=>{
   const data=encode(header)+'.'+encode(payload);
   return data+'.'+createHmac('sha256',secret).update(data).digest('base64url');
  };
  let calls=0;
  const lookup=async()=>{calls++;return null;};
  for(const token of [
   sign({alg:'HS256',typ:'JWT'},{...claims,exp:Math.floor(Date.now()/1000)-1}),
   sign({alg:'HS256',typ:'JWT'},{...claims,aud:'customer'}),
   sign({alg:'HS256',typ:'JWT'},{...claims,iss:'other'}),
   sign({alg:'none',typ:'JWT'},claims),
  ]){
   assert.equal(await resolveRateLimitIdentity({headers:{authorization:'Bearer '+token}},lookup,lookup),null);
  }
  assert.equal(calls,0);
 }finally{if(previous===undefined)delete process.env.JWT_SECRET;else process.env.JWT_SECRET=previous;}
});
test('expired opaque customer sessions cannot consume a live account quota and namespaces do not collide', async () => {
 const {randomToken}=await import('../src/security.ts');
 const valid=randomToken(),expired=randomToken();
 const lookup=async hash=>hash === (await import('../src/security.ts')).digest(valid)
  ? {customerId:'staff-42',expiresAt:new Date(Date.now()+60000)}
  : {customerId:'staff-42',expiresAt:new Date(Date.now()-1)};
 const rate=new UserRateLimiter(10,1,1000,20,undefined,lookup,activeStaff);
 const req=token=>({ip:'10.1.1.1',headers:{authorization:'Bearer '+token}});
 assert.equal((await rate.take(req(expired),100)).limit,'ip');
 assert.equal((await rate.take(req(valid),101)).allowed,true);
 assert.equal((await rate.take(req(valid),102)).allowed,false);
 assert.equal((await rate.take(req(issueAccess('staff-42','another-session')),103)).allowed,true);
});
test('Redis fallback keeps accurate local remaining quota, bounds new keys and does not reset on disconnect', async () => {
 const rl=new RedisRateLimiter(2,1000,'test:capacity','',1);
 assert.deepEqual(await rl.take('user','a',0),{allowed:true,remaining:1});
 assert.equal((await rl.take('user','b',1)).allowed,false);
 rl.close();
 assert.deepEqual(await rl.take('user','a',2),{allowed:true,remaining:0});
 assert.equal((await rl.take('user','a',3)).allowed,false);
 assert.equal((await rl.take('user','b',1001)).allowed,true);
});
test('Redis loss and recovery preserve local shadow and honor remote denial', async () => {
 // Test only the Redis client contract, independently of a service dependency.
 // No real Redis is contacted by this unit case.
 const rl=new RedisRateLimiter(3,1000,'test:shadow','');
 let remoteCalls=0;
 rl.client={status:'ready',eval:async()=>{remoteCalls++;return [1,1,1000];},disconnect(){}};
 assert.deepEqual(await rl.take('user','a',100),{allowed:true,remaining:2});
 rl.client.status='reconnecting';
 assert.deepEqual(await rl.take('user','a',200),{allowed:true,remaining:1});
 rl.client.status='ready';
 rl.client.eval=async()=>{remoteCalls++;return [0,3,800];};
 assert.deepEqual(await rl.take('user','a',300),{allowed:false,remaining:0});
 assert.equal((await rl.take('user','a',400)).allowed,false);
 assert.equal(remoteCalls,2);
 rl.close();
});

test('Redis observed remote exhaustion cannot become an allow during a disconnect', async () => {
 const learner=new RedisRateLimiter(5,1000,'test:remote','');
 learner.client={status:'ready',eval:async()=>[0,5,700],disconnect(){}};
 assert.deepEqual(await learner.take('user','a',0),{allowed:false,remaining:0});
 learner.client.status='reconnecting';
 assert.deepEqual(await learner.take('user','a',1),{allowed:false,remaining:0});
 assert.deepEqual(await learner.take('user','other',1),{allowed:true,remaining:4});
 assert.deepEqual(await learner.take('user','a',1001),{allowed:true,remaining:4});
 learner.close();
});
test('Redis observed partial remote quota is retained during disconnect', async () => {
 const learner=new RedisRateLimiter(5,1000,'test:partial','');
 learner.client={status:'ready',eval:async()=>[1,4,700],disconnect(){}};
 assert.deepEqual(await learner.take('user','a',0),{allowed:true,remaining:1});
 learner.client.status='reconnecting';
 assert.deepEqual(await learner.take('user','a',1),{allowed:true,remaining:0});
 assert.deepEqual(await learner.take('user','a',2),{allowed:false,remaining:0});
 learner.close();
});

test('late Redis participant resets at the shared expiry, including after denial', async () => {
 const rl=new RedisRateLimiter(3,1000,'test:late','');
 let reply=[0,3,100];
 rl.client={status:'ready',eval:async()=>reply,disconnect(){}};
 assert.deepEqual(await rl.take('user','a',900),{allowed:false,remaining:0});
 rl.client.status='reconnecting';
 assert.equal((await rl.take('user','a',999)).allowed,false);
 rl.client.status='ready';
 reply=[1,1,1000];
 assert.deepEqual(await rl.take('user','a',1000),{allowed:true,remaining:2});
 rl.close();
});

test('a delayed Redis reply cannot exhaust a replacement window', async () => {
 const rl=new RedisRateLimiter(3,1000,'test:delayed','');
 let finish;
 rl.client={status:'ready',eval:()=>new Promise(resolve=>{finish=resolve;}),disconnect(){}};
 const old=rl.take('user','a',0);
 rl.client.status='reconnecting';
 assert.deepEqual(await rl.take('user','a',1000),{allowed:true,remaining:2});
 finish([0,3,10]);
 assert.deepEqual(await old,{allowed:false,remaining:0});
 assert.deepEqual(await rl.take('user','a',1001),{allowed:true,remaining:1});
 rl.close();
});

test('API routes enforce mixed-case read and auth limits with independent office NAT budgets', async () => {
 const { ApiRatePolicy } = await import('../src/rate-limit.ts');
 const policy = new ApiRatePolicy({
  API_RATE_LOGIN_IP: '2', API_RATE_REGISTER_IP: '1',
  API_RATE_REFRESH_IP:'2', API_RATE_EXPENSIVE_READ_IP:'2',
  API_RATE_EXPENSIVE_READ_GLOBAL:'3', API_RATE_READ_IP:'2',
 }, 1000);
 const office = 'office-NAT';
 assert.ok(policy.take('POST','/api/auth/login',office,0));
 assert.ok(policy.take('POST','/API/customer/login',office,0));
 assert.equal(policy.take('POST','/API/AUTH/LOGIN',office,0),false);
 assert.ok(policy.take('POST','/api/auth/refresh',office,0));
 assert.ok(policy.take('POST','/api/customer/register',office,0));
 assert.equal(policy.take('POST','/api/customer/register',office,0),false);
 assert.ok(policy.take('GET','/API/products',office,0));
 assert.ok(policy.take('HEAD','/api/products/sku',office,0));
 assert.equal(policy.take('GET','/api/products/sku',office,0),false);
 assert.ok(policy.take('GET','/api/products','another-ip',0));
 assert.equal(policy.take('GET','/api/products','third-ip',0),false);
 assert.ok(policy.take('GET','/api/categories',office,0));
 assert.ok(policy.take('GET','/api/commerce/notifications/events',office,0));
 assert.ok(policy.take('GET','/api/products',office,1000));
 assert.ok(policy.take('GET','/assets/image.webp',office,0));
});

test('API global budget caps admitted requests even with distinct IP and route classes', async () => {
 const { ApiRatePolicy } = await import('../src/rate-limit.ts');
 const policy = new ApiRatePolicy({API_RATE_TOTAL_GLOBAL:'2'}, 1000);
 assert.ok(policy.take('GET','/api/products','a',0));
 assert.ok(policy.take('POST','/api/customer/login','b',0));
 assert.equal(policy.take('POST','/api/commerce/checkout','c',0),false);
 assert.ok(policy.take('POST','/api/commerce/checkout','c',1000));
 assert.throws(()=>new ApiRatePolicy({API_RATE_TOTAL_GLOBAL:'0'}));
});

test('trust proxy defaults off and only accepts explicit valid addresses or CIDRs', async () => {
 const { resolveTrustProxy } = await import('../src/rate-limit.ts');
 assert.equal(resolveTrustProxy({}),false);
 assert.equal(resolveTrustProxy({TRUST_PROXY_HOPS:'false'}),false);
 assert.deepEqual(resolveTrustProxy({TRUST_PROXY_CIDRS:'127.0.0.1,10.21.2.0/24,2001:db8::/64'}),['127.0.0.1','10.21.2.0/24','2001:db8::/64']);
 for(const env of [{TRUST_PROXY_HOPS:'1'},{TRUST_PROXY_HOPS:'true'},{TRUST_PROXY_CIDRS:'0.0.0.0/0'},{TRUST_PROXY_CIDRS:'10.0.0.1/33'},{TRUST_PROXY_CIDRS:'::/0'},{TRUST_PROXY_CIDRS:'*'}])
  assert.throws(()=>resolveTrustProxy(env));
});


test('guest receipt polling cannot consume checkout or login quota', async () => {
 const {ApiRatePolicy,apiBudgetName}=await import('../src/rate-limit.ts');
 assert.equal(apiBudgetName('POST','/API/commerce/guest/status'),'guestStatus');
 assert.equal(apiBudgetName('POST','/API/commerce/guest/reconcile'),'guestCheckout');
 const policy=new ApiRatePolicy({API_RATE_GUEST_STATUS_IP:'2',API_RATE_GUEST_STATUS_GLOBAL:'4'});
 assert.ok(policy.take('POST','/api/commerce/guest/status','office',0));
 assert.ok(policy.take('POST','/api/commerce/guest/status','office',0));
 assert.equal(policy.take('POST','/API/commerce/guest/status','office',0),false);
 assert.ok(policy.take('POST','/api/commerce/guest/checkout','office',0));
 assert.ok(policy.take('POST','/api/customer/login','office',0));
});
