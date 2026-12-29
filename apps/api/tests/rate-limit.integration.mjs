// Exercise actual middleware only against a freshly initialized local QA DB/API.
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { PrismaClient } from '@prisma/client';

const url = new URL(process.env.DATABASE_URL);
const base = new URL(process.env.DOP_RATE_API);
assert.equal(process.env.DOP_RATE_FIXTURE, '1');
assert.equal(url.protocol, 'postgresql:');
assert.equal(url.hostname, '127.0.0.1');
assert.match(url.pathname, /^\/dopmart_qa_(?:guest_[a-z0-9_]+|seller)$/);
assert.equal(url.search, '');
assert.equal(base.hostname, '127.0.0.1');
assert.equal(base.pathname.replace(/\/$/, ''), '/api');
const db = new PrismaClient();
const apiOrigin = base.origin;
const password = 'RateLimit-QA-password-' + randomUUID();
const userAgent = 'Mozilla/5.0 HeadlessChrome/120.0.0.0 Playwright/QA';
const hash = value => createHash('sha256').update(value).digest('hex');
async function req(path, body, token, method=body===undefined?'GET':'POST', extraHeaders={}) {
 const response = await fetch(apiOrigin+path, {method, headers:{
  'Content-Type':'application/json','User-Agent':userAgent,
  ...(token ? {Authorization:'Bearer '+token} : {}),...extraHeaders,
 },body:body===undefined?undefined:JSON.stringify(body)});
 return {status:response.status,body:await response.json(),headers:response.headers};
}
async function ok(...args) {
 const r=await req(...args);
 assert.ok(r.status>=200&&r.status<300, args[0]+' '+r.status+' '+JSON.stringify(r.body));
 return r.body;
}
try {
 const catalog=await req('/API/categories');
 assert.equal(catalog.status,200);
 assert.equal(catalog.headers.get('cache-control'),'no-store');
 // Distinct colleagues share the same socket IP; do not exhaust one auth bucket.
 const customers=[];
 for(let i=0;i<12;i++){
  const email=randomUUID()+'@example.test';
  const c=await ok('/api/customer/register',{email,name:'Rate QA '+i,password});
  const {token}=await ok('/api/customer/login',{email,password});
  assert.equal(await db.customerSession.count({where:{hash:hash(token),customerId:c.id}}),1);
  customers.push({email,token,id:c.id});
 }
 // Group SSE must stop when a member loses access, and release the per-owner
 // connection quota. Keep this on other accounts so the 300-write probe is exact.
 const owner=customers[2].token,member=customers[3].token;
 const room=await ok('/api/commerce/group-orders',{name:'Nhóm kiểm thử rate limit',durationMinutes:30},owner);
 const groupPath='/api/commerce/group-orders/'+room.id;
 await ok('/api/commerce/group-orders/join',{inviteCode:room.inviteCode},member);
 const streams=[];
 async function openGroupStream(token){
  const abort=new AbortController();
  const response=await fetch(apiOrigin+groupPath+'/events',{headers:{Authorization:'Bearer '+token,'User-Agent':userAgent},signal:AbortSignal.any([abort.signal,AbortSignal.timeout(8000)])});
  assert.equal(response.status,200);
  const reader=response.body.getReader(),decoder=new TextDecoder();
  const stream={abort,reader};streams.push(stream);
  let text='';
  while(!text.includes('sync')){
   const r=await reader.read();assert.equal(r.done,false);text+=decoder.decode(r.value);
  }
  return stream;
 }
 try{
  const opened=await Promise.all(Array.from({length:5},()=>openGroupStream(member)));
  const capped=await req(groupPath+'/events',undefined,member);
  assert.equal(capped.status,429);
  await ok(groupPath+'/leave',{},member);
  assert.equal((await req(groupPath,undefined,member)).status,403);
  for(const stream of opened) assert.equal((await stream.reader.read()).done,true,'Removed member must receive no further group signal');
  await ok('/api/commerce/group-orders/join',{inviteCode:room.inviteCode},member);
  await openGroupStream(member); // the prior five leases must have been released
  console.log('PASS group SSE per-owner cap, immediate membership revocation, connection capacity released on leave');
 }finally{
  for(const {abort,reader} of streams){abort.abort();await reader.cancel().catch(()=>{});}
 }
 const staff=await ok('/api/auth/login',{email:process.env.DOP_QA_STAFF_EMAIL??process.env.DOP_GUEST_STAFF_EMAIL,password:process.env.DOP_QA_STAFF_PASSWORD??process.env.DOP_GUEST_STAFF_PASSWORD});
 const rotated=await ok('/api/auth/refresh',{refreshToken:staff.refreshToken});
 assert.equal(await db.staffSession.count({where:{refreshHash:hash(rotated.refreshToken)}}),1);
 const session=await ok('/api/auth/session',undefined,rotated.accessToken);
 assert.equal(session.role,'SUPER_ADMIN');
 // Changing only case and spoofing X-Forwarded-For without trust proxy must not evade quota.
 const target=randomUUID()+'@example.test';
 for(let i=0;i<10;i++){
  const r=await req(i%2===0?'/api/customer/login':'/API/CUSTOMER/LOGIN/',{email:i%2===0?target:target.toUpperCase(),password:'incorrect'},undefined,'POST',{'X-Forwarded-For':'198.51.100.'+(i+1)});
  assert.equal(r.status,401);
 }
 const blocked=await req('/API/CUSTOMER/LOGIN',{email:target,password:'wrong'},undefined,'POST',{'X-Forwarded-For':'203.0.113.9'});
 assert.equal(blocked.status,429);
 assert.equal(blocked.headers.get('retry-after'),'60');
 assert.equal(blocked.headers.get('cache-control'),'no-store');
 await ok('/api/customer/login',{email:customers[0].email,password});
 const malformed=rotated.accessToken.slice(0,rotated.accessToken.lastIndexOf('.')+1)+'bad-signature';
 assert.equal((await req('/api/auth/session',undefined,malformed)).status,401);
 assert.equal((await req('/api/auth/session',undefined,customers[0].token)).status,401);
 assert.equal((await req('/api/commerce/cart',undefined,rotated.accessToken)).status,401);
 await ok('/api/auth/logout',{},rotated.accessToken);
 assert.equal((await req('/api/auth/session',undefined,rotated.accessToken)).status,401);
 await ok('/api/commerce/cart',undefined,customers[1].token);
 // Real write middleware: a live customer reaches their exact 300-request
 // ceiling, while another account on the same IP remains usable. The no-op
 // probe is a deliberately nonexistent route: it cannot change inventory/orders.
 for(let i=0;i<290;i++) assert.equal((await req('/api/qa-rate-probe',{},customers[0].token)).status,404);
 const boundary=await Promise.all(Array.from({length:21},()=>req('/API/qa-rate-probe',{},customers[0].token)));
 assert.equal(boundary.filter(r=>r.status===404).length,10);
 assert.equal(boundary.filter(r=>r.status===429).length,11);
 assert.equal((await req('/api/qa-rate-probe',{},customers[1].token)).status,404);
 // A revoked but still correctly signed JWT must not poison its staff account.
 for(let i=0;i<300;i++) assert.equal((await req('/api/auth/logout',{},rotated.accessToken)).status,401);
 const renewed=await ok('/api/auth/login',{email:process.env.DOP_QA_STAFF_EMAIL??process.env.DOP_GUEST_STAFF_EMAIL,password:process.env.DOP_QA_STAFF_PASSWORD??process.env.DOP_GUEST_STAFF_PASSWORD});
 await ok('/api/auth/logout',{},renewed.accessToken);
 // Ten account-specific failures already occurred; password spraying across
 // twenty new targets then saturates the customer-login failure/IP ceiling.
 const spray=await Promise.all(Array.from({length:60},()=>req('/api/customer/login',{email:randomUUID()+'@example.test',password:'incorrect'})));
 assert.equal(spray.filter(r=>r.status===401).length,20);
 assert.equal(spray.filter(r=>r.status===429).length,40);
 assert.equal((await req('/api/customer/login',{email:customers[1].email,password})).status,429);
 await ok('/api/auth/login',{email:process.env.DOP_QA_STAFF_EMAIL??process.env.DOP_GUEST_STAFF_EMAIL,password:process.env.DOP_QA_STAFF_PASSWORD??process.env.DOP_GUEST_STAFF_PASSWORD});
 console.log('PASS HeadlessChrome catalog, 12 coworkers on one shared IP, persisted customer sessions, Admin login/rotation/logout, forged JWT, token isolation, case-insensitive path + spoofed proxy header, account-specific 429, 300-write concurrency boundary + other account unaffected, revoked JWT cannot exhaust staff quota, 60 concurrent login spray respects 30 failure budget');
} finally {await db.$disconnect();}
