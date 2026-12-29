// Disposable local PostgreSQL only. Validates signed-in order phone checks and
// durable group creation idempotency without changing legacy invitation links.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import pg from 'pg';
assert.equal(process.env.DOP_GROUP_CART_FIXTURE,'1');
const base=new URL(process.env.DOP_GROUP_CART_API),dbUrl=new URL(process.env.DATABASE_URL);
assert.equal(base.hostname,'127.0.0.1');assert.equal(dbUrl.hostname,'127.0.0.1');assert.match(dbUrl.pathname,/^\/dopmart_qa_/);
const db=new pg.Client({connectionString:dbUrl.href});
const call=async(t,p,m='GET',b)=>{const r=await fetch(base.href.replace(/\/$/,'')+p,{method:m,headers:{'Content-Type':'application/json',...(t?{Authorization:'Bearer '+t}:{})},body:b===undefined?undefined:JSON.stringify(b)});return {status:r.status,body:await r.json()};};
const ok=async(...x)=>{const r=await call(...x);assert.ok(r.status>=200&&r.status<300,JSON.stringify({path:x[1],status:r.status,body:r.body}));return r.body};
const register=async name=>{const p={name,email:randomUUID()+'@example.test',password:'fixture-'+randomUUID()};const {id}=await ok(null,'/customer/register','POST',p);return {id,token:(await ok(null,'/customer/login','POST',p)).token}};
const root='/commerce/group-orders',cart='/commerce/cart',sku='sku-04990',unit='unit-04990-can';
await db.connect();
try{
  const {rows:[marker]}=await db.query("SELECT current_database() AS db, obj_description(to_regnamespace('public'),'pg_namespace') AS marker");
  assert.equal(marker.db,dbUrl.pathname.slice(1));assert.equal(marker.marker,'DOP Mart disposable demo database');
  const owner=await register('Chủ nhóm kiểm thử'),member=await register('Thành viên kiểm thử'),fresh=await register('Thành viên mới');
  const set=(u,q)=>ok(u.token,cart+'/'+sku,'PUT',{quantity:q,unitId:unit});
  const group=(u,id)=>ok(u.token,root+'/'+id);
  const join=(u,g)=>ok(u.token,root+'/join','POST',{inviteCode:g.inviteCode});
  const make=(u,key)=>ok(u.token,root,'POST',{name:'Nhóm kiểm thử',durationMinutes:30,key});
  const counts=async()=>({orders:Number((await db.query('SELECT COUNT(*) AS count FROM "Order" WHERE "customerId"=$1',[owner.id])).rows[0].count),reserved:(await db.query('SELECT "reservedQuantity" FROM "Inventory" WHERE "productId"=$1',[sku])).rows[0].reservedQuantity});
  await set(owner,1);
  const createKey=randomUUID();
  const results=await Promise.all([call(owner.token,root,'POST',{name:'Nhóm kiểm thử',durationMinutes:30,key:createKey}),call(owner.token,root,'POST',{name:'Nhóm kiểm thử',durationMinutes:30,key:createKey})]);
  const room=results.find(r=>r.status>=200&&r.status<300)?.body;assert.ok(room);
  const replay=await make(owner,createKey);
  assert.equal(replay.id,room.id);assert.equal(replay.inviteCode,room.inviteCode);assert.equal(replay.items.length,1);
  assert.equal(Number((await db.query('SELECT COUNT(*) FROM "GroupOrder" WHERE "ownerId"=$1',[owner.id])).rows[0].count),1);
  const other=await make(member,createKey);assert.notEqual(other.id,room.id);
  await ok(member.token,root+'/'+other.id+'/cancel','POST',{});
  assert.equal((await call(owner.token,root,'POST',{name:'Nhóm mã không hợp lệ',durationMinutes:30,key:'not-a-key'})).status,400);
  await join(member,room);
  await ok(member.token,root+'/'+room.id+'/items/'+sku,'PUT',{unitId:unit,quantity:2});
  await ok(member.token,root+'/'+room.id+'/ready','POST',{});await ok(owner.token,root+'/'+room.id+'/ready','POST',{});
  const q=await ok(owner.token,root+'/'+room.id+'/quote','POST',{autoVoucher:false});
  const body={key:randomUUID(),recipient:'QA',phone:'abc',address:'Bàn QA',payment:'cod',expectedTotal:q.total,reviewToken:q.reviewToken};
  const before=await counts();
  const bad=await call(owner.token,root+'/'+room.id+'/checkout','POST',body);
  assert.equal(bad.status,400);assert.equal(bad.body.code,'INVALID_DELIVERY_PHONE');
  assert.deepEqual(await counts(),before);assert.equal((await group(owner,room.id)).status,'LOCKED');assert.equal((await ok(owner.token,cart)).length,1);
  const first=await ok(owner.token,root+'/'+room.id+'/checkout','POST',{...body,phone:'0900000000'});
  assert.equal((await group(member,room.id)).status,'ORDERED');assert.equal((await ok(owner.token,cart)).length,0);
  // The old creation key always returns the original room, never a new one.
  assert.equal((await make(owner,createKey)).id,room.id);
  // Existing committed order is replayed, even if a historical client now sends an invalid phone.
  assert.equal((await ok(owner.token,root+'/'+room.id+'/checkout','POST',body)).id,first.id);
  const next=await make(owner,randomUUID());assert.notEqual(next.id,room.id);
  await join(member,next);await join(fresh,next);
  const snapshot=await group(owner,next.id);assert.equal(snapshot.members.length,3);assert.equal(snapshot.items.length,0);assert(snapshot.members.every(m=>!m.readyAt));
  await set(owner,1);
  const pq=await ok(owner.token,'/commerce/quote','POST',{autoVoucher:false});
  const personal={...body,key:randomUUID(),expectedTotal:pq.total,reviewToken:pq.reviewToken};
  const beforePersonal=await counts();
  const pbad=await call(owner.token,'/commerce/checkout','POST',personal);
  assert.equal(pbad.status,400);assert.equal(pbad.body.code,'INVALID_DELIVERY_PHONE');
  assert.deepEqual(await counts(),beforePersonal);assert.equal((await ok(owner.token,cart)).length,1);
  const pgood=await ok(owner.token,'/commerce/checkout','POST',{...personal,phone:'+84 912 345 678'});
  assert.equal(pgood.phone,'+84 912 345 678');
  assert.equal((await ok(owner.token,'/commerce/checkout','POST',personal)).id,pgood.id);
  console.log('PASS durable group create retry/concurrency, owner isolation, new room reset, signed-in phone rejection before any writes, legacy committed-order replay');
}finally{await db.end()}
