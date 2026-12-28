// Run only on a fresh disposable guest-checkout.fixture.mjs database and local API.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
const db=new URL(process.env.DATABASE_URL),api=new URL(process.env.DOP_GUEST_API);
assert.equal(process.env.DOP_GUEST_FIXTURE,'1');assert.equal(db.hostname,'127.0.0.1');assert.match(db.pathname,/^\/dopmart_qa_guest_[a-z0-9_]+$/);assert.equal(api.hostname,'127.0.0.1');
async function call(path,method='GET',body,token){
 const r=await fetch(api.href.replace(/\/$/,'')+path,{method,headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:body===undefined?undefined:JSON.stringify(body)});
 return {status:r.status,data:await r.json()};
}
async function ok(...args){const r=await call(...args);assert.ok(r.status>=200&&r.status<300,args[0]+' '+r.status);return r.data;}
async function user(name){const payload={name,email:randomUUID()+'@example.test',password:'fixture-'+randomUUID()};await ok('/customer/register','POST',payload);return(await ok('/customer/login','POST',payload)).token;}
const [alice,bob]=await Promise.all([user('Address QA A'),user('Address QA B')]);
const root='/commerce/addresses',key=randomUUID(),fields={recipient:'QA',phone:'0901234567',address:'Bàn QA'};
const [first,retry]=await Promise.all([ok(root,'POST',{...fields,key},alice),ok(root,'POST',{...fields,key},alice)]);
assert.equal(first.id,retry.id);assert.deepEqual(await ok(root,'GET',undefined,alice),[first]);
assert.equal((await call(root,'POST',{...fields,address:'Wrong',key},alice)).status,409);
const unrelated=await ok(root,'POST',{...fields,key},bob);assert.notEqual(first.id,unrelated.id);
assert.deepEqual(await ok(root,'GET',undefined,bob),[unrelated]);
// Read-only recovery is scoped to the exact creation key and authenticated buyer.
const lookup=root+'?creationKey='+encodeURIComponent(key);
assert.deepEqual(await ok(lookup,'GET',undefined,alice),[first]);
assert.deepEqual(await ok(lookup,'GET',undefined,bob),[unrelated]);
assert.deepEqual(await ok(root+'?creationKey='+randomUUID(),'GET',undefined,alice),[]);
assert.equal((await call(root+'?creationKey=invalid','GET',undefined,alice)).status,400);
assert.equal((await call(lookup,'GET')).status,401);
assert.equal((await call(root+'/'+first.id,'PATCH',{...fields,address:'Unauthorized'},bob)).status,404);
assert.equal((await call(root,'POST',{...fields,key:'invalid'},alice)).status,400);
const another=await ok(root,'POST',{...fields,key:randomUUID()},alice);assert.notEqual(another.id,first.id);
const legacy=await ok(root,'POST',fields,alice);assert.notEqual(legacy.id,another.id);
await ok(root+'/'+first.id,'DELETE',undefined,alice);
assert.deepEqual(await ok(lookup,'GET',undefined,alice),[]);
assert.deepEqual(await ok(lookup,'GET',undefined,bob),[unrelated]);
assert.equal((await ok(root,'GET',undefined,alice)).length,2);
console.log('PASS address retry and concurrent create are idempotent; account isolation, changed payload conflict and legacy create');

const profile = '/commerce/profile';
const saved = await ok(profile, 'PATCH', { name: 'QA Profile', phone: '+84 901-234-567' }, alice);
for (const phone of ['invalid', '12------', '12345678901234567']) {
  assert.equal((await call(profile, 'PATCH', { name: 'Invalid edit', phone }, alice)).status, 400);
  assert.deepEqual(await ok(profile, 'GET', undefined, alice), saved);
}
assert.equal((await ok(profile, 'PATCH', { name: saved.name, phone: null }, alice)).phone, null);
assert.equal((await ok(profile, 'GET', undefined, bob)).name, 'Address QA B');
await ok('/seller', 'GET', undefined, alice);
await ok('/commerce/logout', 'POST', {}, alice);
for (const path of [profile, root, '/commerce/orders', '/seller']) {
  assert.equal((await call(path, 'GET', undefined, alice)).status, 401, path);
}
assert.equal((await ok(profile, 'GET', undefined, bob)).name, 'Address QA B');
console.log('PASS profile validation, atomic rejection, phone removal, customer isolation and logout across Seller Hub and V1');
