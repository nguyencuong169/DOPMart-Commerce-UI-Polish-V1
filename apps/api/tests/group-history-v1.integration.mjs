// Run with a fresh guest-checkout.fixture.mjs database and its local API.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {PrismaClient} from '@prisma/client';
const url=new URL(process.env.DATABASE_URL),api=new URL(process.env.DOP_GUEST_API);
assert.equal(process.env.DOP_GUEST_FIXTURE,'1');assert.equal(url.hostname,'127.0.0.1');assert.match(url.pathname,/^\/dopmart_qa_guest_[a-z0-9_]+$/);assert.equal(api.hostname,'127.0.0.1');
const db=new PrismaClient(),groups='/commerce/group-orders';
async function ok(path,method='GET',body,token){
 const r=await fetch(api.href.replace(/\/$/,'')+path,{method,headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:body===undefined?undefined:JSON.stringify(body)});
 const data=await r.json();assert.ok(r.ok,path+' '+r.status+' '+JSON.stringify(data));return data;
}
async function user(name){
 const auth={name,email:randomUUID()+'@example.test',password:'fixture-'+randomUUID()};
 const profile=await ok('/customer/register','POST',auth);
 return {id:profile.id,token:(await ok('/customer/login','POST',auth)).token};
}
const create=(name,t)=>ok(groups,'POST',{name,durationMinutes:30,key:randomUUID()},t);
try{
 const owner=await user('Group history owner'),member=await user('Group history member'),outsider=await user('Group history outsider'),seller=await user('Group history seller');
 const staff=(await ok('/auth/login','POST',{email:process.env.DOP_GUEST_STAFF_EMAIL,password:process.env.DOP_GUEST_STAFF_PASSWORD})).accessToken;
 await db.partnerStore.update({where:{id:'fixture-partner'},data:{ownerCustomerId:seller.id}});
 await db.productUnit.upsert({where:{id:'guest-partner-unit'},update:{},create:{id:'guest-partner-unit',productId:'GUEST-PARTNER-QA',name:'Lon',price:12000,isDefault:true}});
 const open=await create('Active room',owner.token);
 const mixed=await create('Partially cancelled room',owner.token);
 await ok(groups+'/join','POST',{inviteCode:mixed.inviteCode},member.token);
 for(const [id,unitId] of [['GUEST-QA','guest-unit'],['GUEST-PARTNER-QA','guest-partner-unit']])await ok(groups+'/'+mixed.id+'/items/'+id,'PUT',{quantity:1,unitId,expectedQuantity:0},owner.token);
 await ok(groups+'/'+mixed.id+'/ready','POST',{},owner.token);await ok(groups+'/'+mixed.id+'/ready','POST',{},member.token);
 const q=await ok(groups+'/'+mixed.id+'/quote','POST',{},owner.token);
 const order=await ok(groups+'/'+mixed.id+'/checkout','POST',{key:randomUUID(),recipient:'QA',phone:'0900000000',address:'Bàn QA',payment:'cod',expectedTotal:q.total,reviewToken:q.reviewToken},owner.token);
 assert.equal(order.total,24000);
 const partner=order.sellerOrders.find(p=>p.partnerStoreId==='fixture-partner');assert.ok(partner);
 assert.ok((await ok(groups+'/active','GET',undefined,member.token)).some(g=>g.id===mixed.id));
 await ok('/admin/orders/'+order.id,'PATCH',{status:'cancelled',expectedStatus:'pending'},staff);
 for(const [expectedStatus,status] of [['pending','confirmed'],['confirmed','shipping'],['shipping','completed']])await ok('/seller/orders/'+partner.id,'PATCH',{expectedStatus,status},seller.token);
 for(const u of [owner,member]){
   const list=await ok(groups,'GET',undefined,u.token),row=list.find(g=>g.id===mixed.id);
   assert.equal(row.isOwner,u.id===owner.id);assert.equal(row.order.status,'completed');assert.equal(row.order.total,24000);
   assert.deepEqual(row.order.sellerOrders.map(p=>[p.status,p.total]).sort(),[['cancelled',12000],['completed',12000]]);
   const active=await ok(groups+'/active','GET',undefined,u.token);assert.equal(active.some(g=>g.id===mixed.id),false);assert.equal(active.some(g=>g.id===open.id),u.id===owner.id);
 }
 assert.deepEqual(await ok(groups,'GET',undefined,outsider.token),[]);
 assert.deepEqual(await ok(groups+'/active','GET',undefined,outsider.token),[]);
 console.log('PASS group history active/terminal membership, original total, surviving seller total and scoped outsider privacy');
}finally{await db.$disconnect();}
