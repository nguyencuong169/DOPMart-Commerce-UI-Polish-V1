// Run against a fresh guest-checkout.fixture.mjs database, never a populated DB.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {PrismaClient} from '@prisma/client';
const url=new URL(process.env.DATABASE_URL),base=new URL(process.env.DOP_GUEST_API);
assert.equal(process.env.DOP_GUEST_FIXTURE,'1');
assert.equal(url.hostname,'127.0.0.1');assert.match(url.pathname,/^\/dopmart_qa_guest_[a-z0-9_]+$/);
assert.equal(base.hostname,'127.0.0.1');
const db=new PrismaClient(),sku='GUEST-QA',unit='guest-unit',groups='/commerce/group-orders';
async function call(path,method='GET',body,token){
 const response=await fetch(base.href.replace(/\/$/,'')+path,{method,headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:body===undefined?undefined:JSON.stringify(body)});
 return {status:response.status,data:await response.json()};
}
async function ok(...args){const r=await call(...args);assert.ok(r.status>=200&&r.status<300,args[0]+' '+r.status);return r.data;}
async function customer(name){const c={name,email:randomUUID()+'@example.test',password:'fixture-'+randomUUID()};await ok('/customer/register','POST',c);return (await ok('/customer/login','POST',c)).token;}
const owner=await customer('Group stock owner'),member=await customer('Group stock member');
const {accessToken:staff}=await ok('/auth/login','POST',{email:process.env.DOP_GUEST_STAFF_EMAIL,password:process.env.DOP_GUEST_STAFF_PASSWORD});
const stock=()=>db.inventory.findUniqueOrThrow({where:{productId:sku}});
const adjust=delta=>ok('/admin/inventory/'+sku+'/movements','POST',{delta,reason:'Local group stock test'},staff);
const ready=(g,token)=>ok(groups+'/'+g.id+'/ready','POST',{},token);
const read=(g)=>ok(groups+'/'+g.id,'GET',undefined,owner);
const add=(g,quantity,expectedQuantity)=>ok(groups+'/'+g.id+'/items/'+sku,'PUT',{unitId:unit,quantity,expectedQuantity},owner);
try{
 const initial=await stock();assert.equal(initial.reservedQuantity,0);assert.ok(initial.quantity>=5);
 for(const action of ['ready','remove']){
   const g=await ok(groups,'POST',{name:"Nhóm kiểm thử tồn kho",durationMinutes:30,key:randomUUID()},owner);
   await ok(groups+'/join','POST',{inviteCode:g.inviteCode},member);
   await add(g,5,0);await ready(g,owner);
   await adjust(2-initial.quantity);
   try{
     if(action==='ready')assert.equal((await call(groups+'/'+g.id+'/ready','POST',{},member)).status,409);
     else{
       const id=(await read(g)).members.find(m=>!m.isMe).id;
       await ok(groups+'/'+g.id+'/members/'+id,'DELETE',undefined,owner);
     }
     const state=await read(g);assert.equal(state.status,'OPEN');assert.ok(state.members.every(m=>m.readyAt===null));
     for(const n of [4,3,2]){await add(g,n,n+1);assert.equal((await read(g)).members.find(m=>m.isMe).items[0].quantity,n);}
     assert.equal((await call(groups+'/'+g.id+'/items/'+sku,'PUT',{unitId:unit,quantity:3,expectedQuantity:2},owner)).status,409);
     const ownerReady=await ready(g,owner);if(action==='ready')await ready(g,member);else assert.equal(ownerReady.status,'LOCKED');
     const locked=await read(g);assert.equal(locked.status,'LOCKED');
     const quote=await ok(groups+'/'+g.id+'/quote','POST',{},owner);
     assert.equal(quote.total,24000);
     assert.deepEqual(quote.cartLines.map(row=>[row.id,row.quantity,row.unitPrice]),[[locked.items[0].id,2,12000]]);
     assert.equal((await stock()).reservedQuantity,0);
     await ok(groups+'/'+g.id+'/cancel','POST',{},owner);
   }finally{await adjust(initial.quantity-2);}
   assert.equal((await stock()).quantity,initial.quantity);assert.equal((await stock()).reservedQuantity,0);
 }
 // V1 recovery is opt-in. Legacy clients keep the old locked-room contract.
 for(const phase of ['quote','checkout']){
   const g=await ok(groups,'POST',{name:"Nhóm kiểm thử tồn kho",durationMinutes:30,key:randomUUID()},owner);
   await ok(groups+'/join','POST',{inviteCode:g.inviteCode},member);
   await add(g,5,0);await ready(g,owner);await ready(g,member);
   const path=groups+'/'+g.id;
   const before=await ok(path+'/quote','POST',{reopenOnStockConflict:true},owner);
   const body={key:randomUUID(),recipient:'QA',phone:'0900000000',address:'Bàn QA',payment:'cod',expectedTotal:before.total,reviewToken:before.reviewToken,groupRevision:before.groupRevision};
   await adjust(2-initial.quantity);
   try{
     assert.equal((await call(path+'/quote','POST',{},owner)).status,409);
     assert.equal((await read(g)).status,'LOCKED','old clients do not reopen');
     assert.equal((await call(path+'/quote','POST',{reopenOnStockConflict:true},member)).status,403);
     const result=await call(path+'/'+phase,'POST',{...body,reopenOnStockConflict:true},owner);
     assert.equal(result.status,409);assert.equal(result.data.code,'GROUP_STOCK_REOPENED');
     const reopened=await read(g);assert.equal(reopened.status,'OPEN');assert.ok(reopened.members.every(m=>m.readyAt===null));
     assert.equal(reopened.items[0].quantity,5);assert.equal((await stock()).reservedQuantity,0);
     await add(g,2,5);await ready(g,owner);assert.equal((await read(g)).status,'OPEN');
     await ready(g,member);assert.equal((await read(g)).status,'LOCKED');
     assert.equal((await call(path+'/checkout','POST',{...body,reopenOnStockConflict:true},owner)).data.code,'CHECKOUT_REVIEW_REQUIRED');
     const fresh=await ok(path+'/quote','POST',{reopenOnStockConflict:true},owner);assert.equal(fresh.total,24000);assert.ok(fresh.groupRevision>before.groupRevision);
     await ok(path+'/cancel','POST',{},owner);
   }finally{await adjust(initial.quantity-2);}
   assert.equal((await stock()).reservedQuantity,0);
 }
 // A discontinued unit must be removable one step at a time after reopening.
 const unavailable=await ok(groups,'POST',{name:"Nhóm kiểm thử tồn kho",durationMinutes:30,key:randomUUID()},owner);
 await ok(groups+'/join','POST',{inviteCode:unavailable.inviteCode},member);
 await add(unavailable,3,0);
 await ok(groups+'/'+unavailable.id+'/items/GUEST-OTHER','PUT',{quantity:1},member);
 await ready(unavailable,owner);await ready(unavailable,member);
 await db.product.update({where:{id:sku},data:{active:false}});
 try{
   const r=await call(groups+'/'+unavailable.id+'/quote','POST',{reopenOnStockConflict:true},owner);
   assert.equal(r.data.code,'GROUP_STOCK_REOPENED');
   assert.equal((await read(unavailable)).status,'OPEN');
   await add(unavailable,2,3);
   assert.equal((await call(groups+'/'+unavailable.id+'/items/'+sku,'PUT',{unitId:unit,quantity:3,expectedQuantity:2},owner)).status,404);
   await add(unavailable,1,2);await add(unavailable,0,1);
   assert.equal((await read(unavailable)).items.length,1);
   await ready(unavailable,owner);await ready(unavailable,member);
   assert.equal((await read(unavailable)).status,'LOCKED');
   await ok(groups+'/'+unavailable.id+'/cancel','POST',{},owner);
 }finally{await db.product.update({where:{id:sku},data:{active:true}});}
 console.log('PASS V1 quote/checkout stock conflict reopens exactly once, preserves shares, requires every member to re-ready and rejects the old quote');
 console.log('PASS failed last-ready and remove-idle reset ready state; safe decrement, rejected growth, lock/quote exact lines; no reserved stock');
}finally{await db.$disconnect();}
