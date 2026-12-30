// Run only on a fresh disposable guest-checkout.fixture.mjs database and local API.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {PrismaClient} from '@prisma/client';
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

// New saved delivery contacts must have a valid digit count. Preserve supported formatting.
// Reject both keyed/legacy creates and reviewed/legacy edits atomically.
const snapshot=await ok(root,'GET',undefined,alice);
for(const phone of ['invalid','12------','12345678901234567']){
  const invalid={...fields,phone};
  for(const payload of [invalid,{...invalid,key:randomUUID()}]){
    const rejected=await call(root,'POST',payload,alice);
    assert.equal(rejected.status,400);
    assert.equal(rejected.data.code,'INVALID_DELIVERY_PHONE');
  }
  for(const payload of [invalid,{...invalid,expected:fields}]){
    const rejected=await call(root+'/'+another.id,'PATCH',payload,alice);
    assert.equal(rejected.status,400);
    assert.equal(rejected.data.code,'INVALID_DELIVERY_PHONE');
  }
  assert.deepEqual(await ok(root,'GET',undefined,alice),snapshot);
}
const validPhone='+84 901-234-567';
const updated=await ok(root+'/'+another.id,'PATCH',{...fields,phone:validPhone,expected:fields},alice);
assert.equal(updated.phone,validPhone);
assert.equal((await ok(root,'GET',undefined,alice)).find(row=>row.id===another.id).phone,validPhone);
console.log('PASS saved-address phone policy rejects malformed keyed/legacy writes atomically and accepts +84');

// V43 sends unkeyed creates and edits with the display formatting intact.
const formatted={...fields,phone:'(028) 1234 5678'};
const unkeyed=await ok(root,'POST',formatted,alice);
assert.equal(unkeyed.phone,formatted.phone);
const formattedEdit={...formatted,address:'New office'};
await ok(root+'/'+unkeyed.id,'PATCH',formattedEdit,alice);
assert.equal((await ok(root,'GET',undefined,alice)).find(row=>row.id===unkeyed.id).phone,formatted.phone);
const formattedKey=randomUUID();
const keyed=await ok(root,'POST',{...formatted,key:formattedKey},alice);
assert.equal((await ok(root,'POST',{...formatted,key:formattedKey},alice)).id,keyed.id);
const reviewed=await ok(root+'/'+keyed.id,'PATCH',{...formattedEdit,expected:formatted},alice);
assert.equal(reviewed.phone,formatted.phone);
assert.equal(reviewed.address,formattedEdit.address);

// Simulate rows saved before address validation was introduced. An unrelated
// edit or exact replay must not fail, but an invalid new value must never persist.
const legacyKey=randomUUID();
const legacyRow=await ok(root,'POST',{...fields,key:legacyKey},alice);
const prisma=new PrismaClient();
try{
  await prisma.customerAddress.update({where:{id:legacyRow.id},data:{phone:'legacy-number'}});
}finally{await prisma.$disconnect();}
const old={...fields,phone:'legacy-number'};
assert.equal((await ok(root,'POST',{...old,key:legacyKey},alice)).id,legacyRow.id);
await ok(root+'/'+legacyRow.id,'PATCH',{...old,address:'Legacy office'},alice);
const before={...old,address:'Legacy office'};
const after={...before,address:'Legacy office 2'};
assert.equal((await ok(root+'/'+legacyRow.id,'PATCH',{...after,expected:before},alice)).address,after.address);
assert.equal((await call(root+'/'+legacyRow.id,'PATCH',{...after,phone:'bad-change'},alice)).status,400);
assert.equal((await call(root+'/'+legacyRow.id,'PATCH',{...after,phone:'bad-change',expected:after},alice)).status,400);
assert.equal((await call(root+'/'+legacyRow.id,'PATCH',after,bob)).status,404);
const repaired=await ok(root+'/'+legacyRow.id,'PATCH',{...after,phone:fields.phone,expected:after},alice);
assert.equal(repaired.phone,fields.phone);
console.log('PASS V43 formatted address create/edit; legacy unchanged phone, exact retry, repair and ownership');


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
