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
 await ok(groups+'/'+mixed.id+'/items/GUEST-PARTNER-QA','PUT',{quantity:1,unitId:'guest-partner-unit',expectedQuantity:0},member.token);
 await ok(groups+'/'+mixed.id+'/ready','POST',{},owner.token);await ok(groups+'/'+mixed.id+'/ready','POST',{},member.token);
 const q=await ok(groups+'/'+mixed.id+'/quote','POST',{},owner.token);
 const order=await ok(groups+'/'+mixed.id+'/checkout','POST',{key:randomUUID(),recipient:'QA',phone:'0900000000',address:'Bàn QA',payment:'cod',expectedTotal:q.total,reviewToken:q.reviewToken},owner.token);
 assert.equal(order.total,36000);
 const partner=order.sellerOrders.find(p=>p.partnerStoreId==='fixture-partner');assert.ok(partner);
 // Admin can identify a room but may only see packing lines for its own fulfillment.
 const adminDetail=await ok('/admin/orders/'+order.id,'GET',undefined,staff);
 const verifyPacking=row=>{
   assert.equal(row.groupOrder.name,'Partially cancelled room');
   assert.equal(row.groupOrder.memberCount,2);
   assert.equal(row.groupOrder.allocationSource,'snapshot');
   assert.deepEqual(row.groupOrder.memberAllocations,[{customerName:'Group history owner',items:[{productName:'Red Bull 250ml',unitName:'Lon',quantity:1}]}]);
   assert.equal(row.total,12000);
   assert.ok(!JSON.stringify(row.groupOrder).includes('Món liên kết'));
   assert.ok(!JSON.stringify(row.groupOrder).includes(owner.id));
   assert.ok(!JSON.stringify(row.groupOrder).includes('Group history member'));
 };
 verifyPacking(adminDetail);
 verifyPacking((await ok('/admin/orders','GET',undefined,staff)).find(r=>r.id===order.id));
 verifyPacking((await ok('/admin/orders/worklist?scope=backlog','GET',undefined,staff)).rows.find(r=>r.id===order.id));
 // Names and units are historical, not the current catalog/profile. No guessed packing for old rooms.
 await db.customer.update({where:{id:owner.id},data:{name:'Renamed owner'}});
 verifyPacking(await ok('/admin/orders/'+order.id,'GET',undefined,staff));
 const snapshot=(await db.groupOrder.findUniqueOrThrow({where:{id:mixed.id}})).memberAllocationSnapshot;
 await db.$executeRaw`UPDATE "GroupOrder" SET "memberAllocationSnapshot" = NULL WHERE id = ${mixed.id}`;
 const legacy=await ok('/admin/orders/'+order.id,'GET',undefined,staff);
 assert.equal(legacy.groupOrder.memberCount,2);
 assert.equal(legacy.groupOrder.allocationSource,'unavailable');assert.equal(legacy.groupOrder.memberAllocations,null);
 await db.groupOrder.update({where:{id:mixed.id},data:{memberAllocationSnapshot:snapshot}});
 console.log('PASS Admin group identity and immutable DOP-only packing; legacy unavailable');
 assert.ok((await ok(groups+'/active','GET',undefined,member.token)).some(g=>g.id===mixed.id));
 await ok('/admin/orders/'+order.id,'PATCH',{status:'cancelled',expectedStatus:'pending'},staff);
 for(const [expectedStatus,status] of [['pending','confirmed'],['confirmed','shipping'],['shipping','completed']])await ok('/seller/orders/'+partner.id,'PATCH',{expectedStatus,status},seller.token);
 for(const u of [owner,member]){
   const list=await ok(groups,'GET',undefined,u.token),row=list.find(g=>g.id===mixed.id);
   assert.equal(row.isOwner,u.id===owner.id);assert.equal(row.order.status,'completed');assert.equal(row.order.total,36000);
   assert.deepEqual(row.order.sellerOrders.map(p=>[p.status,p.total]).sort(),[['cancelled',12000],['completed',24000]]);
   const active=await ok(groups+'/active','GET',undefined,u.token);assert.equal(active.some(g=>g.id===mixed.id),false);assert.equal(active.some(g=>g.id===open.id),u.id===owner.id);
 }
 assert.deepEqual(await ok(groups,'GET',undefined,outsider.token),[]);
 assert.deepEqual(await ok(groups+'/active','GET',undefined,outsider.token),[]);
 // A DOP-only group with a combo must expose exact per-member unit/quantity
 // and components without prices or customer identifiers, after delivery/cancel too.
 const combo=await ok('/admin/combos','POST',{name:'Combo chia món QA',comboPrice:20000,items:[{productId:'GUEST-QA',qty:1},{productId:'GUEST-OTHER',qty:2}]},staff);
 const packing=await create('Nhóm hai người',owner.token);
 const path=groups+'/'+packing.id;
 await ok(groups+'/join','POST',{inviteCode:packing.inviteCode},member.token);
 await ok(path+'/items/GUEST-QA','PUT',{quantity:2,unitId:'guest-unit',expectedQuantity:0},owner.token);
 await ok(path+'/items/'+encodeURIComponent('combo:'+combo.id),'PUT',{quantity:1,expectedQuantity:0},member.token);
 await ok(path+'/ready','POST',{},owner.token);await ok(path+'/ready','POST',{},member.token);
 const quote=await ok(path+'/quote','POST',{},owner.token);
 const receipt=await ok(path+'/checkout','POST',{key:randomUUID(),recipient:'QA',phone:'0900000000',address:'Bàn QA',payment:'cod',expectedTotal:quote.total,reviewToken:quote.reviewToken},owner.token);
 const packingDetail=await ok('/admin/orders/'+receipt.id,'GET',undefined,staff);
 assert.equal(packingDetail.total,44000);assert.equal(packingDetail.groupOrder.memberCount,2);
 const byName=new Map(packingDetail.groupOrder.memberAllocations.map(m=>[m.customerName,m.items]));
 assert.deepEqual(byName.get('Renamed owner'),[{productName:'Red Bull 250ml',unitName:'Lon',quantity:2}]);
 const [item]=byName.get('Group history member');
 assert.equal(item.productName,'Combo chia món QA');assert.equal(item.quantity,1);
 assert.deepEqual(item.components.map(c=>[c.productName,c.quantity]).sort(),[['Món chưa chọn',2],['Red Bull 250ml',1]]);
 assert.ok(!JSON.stringify(packingDetail.groupOrder).includes('unitPrice'));
 for(const [expectedStatus,status] of [['pending','confirmed'],['confirmed','shipping'],['shipping','completed']])await ok('/admin/orders/'+receipt.id,'PATCH',{expectedStatus,status},staff);
 assert.deepEqual((await ok('/admin/orders/'+receipt.id,'GET',undefined,staff)).groupOrder,packingDetail.groupOrder);
 // Entirely seller-fulfilled group orders remain inaccessible to DOP operations.
 const onlySeller=await create('Chỉ gian hàng liên kết',owner.token);
 await ok(groups+'/'+onlySeller.id+'/items/GUEST-PARTNER-QA','PUT',{quantity:1,unitId:'guest-partner-unit',expectedQuantity:0},owner.token);
 await ok(groups+'/'+onlySeller.id+'/ready','POST',{},owner.token);
 const onlyQuote=await ok(groups+'/'+onlySeller.id+'/quote','POST',{},owner.token);
 const onlyReceipt=await ok(groups+'/'+onlySeller.id+'/checkout','POST',{key:randomUUID(),recipient:'QA',phone:'0900000000',address:'Bàn QA',payment:'cod',expectedTotal:onlyQuote.total,reviewToken:onlyQuote.reviewToken},owner.token);
 const denied=await fetch(api.href.replace(/\/$/,'')+'/admin/orders/'+onlyReceipt.id,{headers:{Authorization:'Bearer '+staff}});
 assert.equal(denied.status,404);
 assert.ok(!(await ok('/admin/orders','GET',undefined,staff)).some(r=>r.id===onlyReceipt.id));
 console.log('PASS Admin DOP combo packing survives delivery; seller-only order remains excluded');
 console.log('PASS group history active/terminal membership, original total, surviving seller total and scoped outsider privacy');
}finally{await db.$disconnect();}
