// Disposable PostgreSQL only. Run from apps/api with node --import tsx.
import assert from 'node:assert/strict';
import {PrismaClient} from '@prisma/client';
import {customerOrderFilter,customerOrderIds} from '../src/customer-order-page.ts';
import {CommerceController} from '../src/commerce.controller.ts';
const url=new URL(process.env.DATABASE_URL);
assert.equal(process.env.DOP_ORDER_PAGE_FIXTURE,'1');
assert.equal(url.hostname,'127.0.0.1');
const db=new PrismaClient();
try{
 assert.equal(await db.customer.count(),0);
 const customer=await db.customer.create({data:{name:'QA',email:'history@example.invalid'}});
 const other=await db.customer.create({data:{name:'Other',email:'other@example.invalid'}});
 const rows=Array.from({length:112},(_,i)=>({id:'history-'+String(i+1).padStart(3,'0'),checkoutKey:'key-'+(i+1),customerId:customer.id,createdAt:new Date(Date.UTC(2025,0,i+1)),status:i===0?'pending':'completed',total:15000}));
 await db.order.createMany({data:[...rows,{id:'other-order',checkoutKey:'key-1',customerId:other.id,total:1}]});
 await db.groupOrder.create({data:{name:'Đồng nghiệp',inviteCode:'qa-invite',ownerId:customer.id,expiresAt:new Date(),orderId:'history-001',memberAllocationSnapshot:{version:1,allocations:[{customerName:'Nguyễn Đức',items:[{productName:'Sữa tươi'}]}]}}});
 const ctl={db,customer:async()=>customer.id};
 const orders=query=>CommerceController.prototype.orders.call(ctl,'qa',query??{});
 assert.equal((await orders()).length,20);
 const first=await orders({meta:'1',limit:'5'});
 assert.equal(first.total,112);assert.equal(first.activeCount,1);assert.equal(first.counts.completed,111);
 assert.equal(first.items[0].id,'history-112');
 assert.equal((await orders({meta:'1',page:'23',limit:'5'})).items[1].id,'history-001');
 assert.equal((await orders({sort:'old',page:'1',limit:'5'}))[0].id,'history-001');
 assert.equal((await orders({status:'active',meta:'1'})).total,1);
 assert.deepEqual((await orders({checkoutKey:'key-1'})).map(r=>r.id),['history-001']);
 assert.deepEqual(await orders({id:'other-order'}),[]);
 for(const q of ['dong nghiep','nguyen duc','sua tuoi']){
   const result=await db.$transaction(tx=>customerOrderIds(tx,customer.id,customerOrderFilter({q,meta:'1'})));
   assert.deepEqual(result,{ids:['history-001'],total:1});
 }
 console.log('PASS PostgreSQL 112 orders, default bounded, page 23, exact lookup owner isolation, accent-insensitive group snapshot names and product search, counts');
}finally{await db.$disconnect();}
