// Real disposable DB/API only. Preserve old exact-unit/lineage reorder ranking.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {PrismaClient} from '@prisma/client';
import {digest, randomToken} from '../dist/src/security.js';
import {publishCustomerCommerce} from '../dist/src/notification-events.js';
import {setTimeout as wait} from 'node:timers/promises';
const url=new URL(process.env.DATABASE_URL),api=new URL(process.env.DOP_SECURITY_API);
assert.equal(process.env.DOP_SECURITY_FIXTURE,'1');assert.equal(url.hostname,'127.0.0.1');
assert.match(url.pathname,/^\/dopmart_qa_guest_(?:hardening_)?[a-z0-9_]+$/);assert.equal(api.hostname,'127.0.0.1');
const db=new PrismaClient();
const token=randomToken(),otherToken=randomToken();
const key=randomUUID();
try{
 const user=await db.customer.create({data:{name:'QA rebuy',email:key+'@example.invalid'}});
 const outsider=await db.customer.create({data:{name:'QA outsider',email:'other-'+key+'@example.invalid'}});
 for(const [t,id] of [[token,user.id],[otherToken,outsider.id]])await db.customerSession.create({data:{hash:digest(t),customerId:id,expiresAt:new Date(Date.now()+3600000)}});
 await db.productUnit.create({data:{id:'guest-rebuy-pack',productId:'GUEST-QA',name:'Vỉ 4',price:48000,multiplier:4,isDefault:false}});
 const combo=await db.combo.create({data:{id:'guest-rebuy-combo',code:'QA-REBUY',name:'Combo QA',comboPrice:20000,quantityLimit:10,items:{create:[{productId:'GUEST-QA',qty:1},{productId:'GUEST-OTHER',qty:1}]}}});
 const single={productId:'GUEST-QA',unitId:'guest-unit',unitName:'Lon',unitMultiplier:1,quantity:1,unitPrice:12000};
 const legacy={...single,unitId:null};
 const pack={...single,unitId:'guest-rebuy-pack',unitName:'Vỉ 4',unitMultiplier:4};
 const other={productId:'GUEST-OTHER',quantity:1,unitPrice:12000};
 const add=async(id,at,items,combos=[],status='completed',customerId=user.id)=>db.order.create({data:{id,customerId,createdAt:at,status,total:10000,items:{create:items},combos:{create:combos}}});
 for(let i=0;i<25;i++)await add('frequent-'+i,new Date(Date.UTC(2025,0,i+1)),i===24?[{...single,quantity:2},{...legacy,quantity:3}]:[i%2?single:legacy]);
 for(let i=0;i<21;i++)await add('recent-'+i,new Date(Date.UTC(2026,0,i+1)),[other]);
 const snapshot={comboId:combo.id,name:combo.name,quantity:1,unitPrice:20000};
 await add('combo-with-provenance',new Date(Date.UTC(2026,1,1)),[{...single,sourceComboId:combo.id},pack],[snapshot]);
 await add('combo-legacy-ambiguous',new Date(Date.UTC(2026,1,2)),[single,other],[snapshot]);
 await add('other-pending',new Date(Date.UTC(2026,2,1)),[single],[],'pending');
 await add('outsider',new Date(Date.UTC(2026,2,2)),[single],[],'completed',outsider.id);
 // A finished mixed order can include a cancelled seller share. Keep the
 // receipt intact, but only count the actually received line in suggestions.
 const mixed=await add('mixed-received',new Date(Date.UTC(2026,2,3)),[pack,other,{...single,sourceComboId:combo.id}],[snapshot]);
 const store=await db.partnerStore.create({data:{id:'rebuy-'+key,name:'Partner QA'}});
 const dop=await db.sellerOrder.create({data:{orderId:mixed.id,sellerKey:'dop',sellerName:'DOP',status:'completed',subtotal:48000,total:48000}});
 const cancelled=await db.sellerOrder.create({data:{orderId:mixed.id,sellerKey:'partner',partnerStoreId:store.id,sellerName:'Partner',status:'cancelled',subtotal:32000,total:32000}});
 await db.orderItem.updateMany({where:{orderId:mixed.id,unitId:'guest-rebuy-pack'},data:{sellerOrderId:dop.id}});
 await db.orderItem.updateMany({where:{orderId:mixed.id,OR:[{productId:'GUEST-OTHER'},{sourceComboId:combo.id}]},data:{sellerOrderId:cancelled.id}});
 const get=async(path,t=token)=>{
  const r=await fetch(api.href.replace(/\/$/,'')+path,{headers:{Authorization:'Bearer '+t}});
  assert.equal(r.status,200,await r.clone().text());return r.json();
 };
 const rows=[];for(let page=1;;page++){
   const r=await get('/commerce/orders/rebuy-summary?page='+page+'&limit=1');assert.ok(r.items.length<=1);rows.push(...r.items);if(!r.hasMore)break;
   assert.ok(page<8);
 }
 assert.equal(rows.length,4);
 const frequent=rows.find(x=>x.item.unitId==='guest-unit');
 assert.equal(frequent.orderId,'frequent-24');assert.equal(frequent.purchases,25);assert.equal(frequent.item.qty,5);
 const packRow=rows.find(x=>x.item.unitId==='guest-rebuy-pack');
 assert.equal(packRow.purchases,2);assert.equal(packRow.orderId,'mixed-received');
 const comboRow=rows.find(x=>x.item.id==='combo:'+combo.id);
 assert.equal(comboRow.purchases,2);assert.equal(comboRow.orderId,'combo-legacy-ambiguous');
 const recent=rows.find(x=>x.item.id==='GUEST-OTHER');
 assert.equal(recent.purchases,21);
 assert.ok(rows.every(row=>!('phone' in row)&&!('address' in row)&&!('items' in row)));
 const out=await get('/commerce/orders/rebuy-summary',otherToken);
 assert.deepEqual(out.items.map(x=>x.orderId),['outsider']);
 const invalid=await fetch(api.href.replace(/\/$/,'')+'/commerce/orders/rebuy-summary?limit=101',{headers:{Authorization:'Bearer '+token}});
 assert.equal(invalid.status,400);
 // A real authenticated SSE verifies that the invalidation carries no other buyer's data.
 const open=async t=>{
   const ctrl=new AbortController(), events=[];
   const response=await fetch(api.href.replace(/\/$/,'')+'/commerce/notifications/events',{headers:{Authorization:'Bearer '+t,Accept:'text/event-stream'},signal:ctrl.signal});
   assert.equal(response.status,200);
   const reader=response.body.getReader(), decoder=new TextDecoder();
   void(async()=>{
     let buffer='';
     for(;;){
       const r=await reader.read(); if(r.done)break;
       buffer+=decoder.decode(r.value,{stream:true}).replace(/\r/g,'');
       const frames=buffer.split('\n\n');buffer=frames.pop()??'';
       for(const frame of frames){const data=frame.split('\n').find(line=>line.startsWith('data:'));if(data)events.push(JSON.parse(data.slice(5)).kind);}
     }
   })().catch(()=>{});
   const until=async kind=>{for(let i=0;i<150&&!events.includes(kind);i++)await wait(20);assert.ok(events.includes(kind),kind);};
   await until('customer-resync');return {ctrl,events,until};
 };
 const mine=await open(token), theirs=await open(otherToken);
 try{
   await db.$transaction(async tx=>{await publishCustomerCommerce(tx,user.id,'orders','wallet');});
   await mine.until('customer-orders');await mine.until('customer-wallet');await wait(150);
   assert.ok(!theirs.events.includes('customer-orders')&&!theirs.events.includes('customer-wallet'),'Unrelated account received commerce signal');
 }finally{mine.ctrl.abort();theirs.ctrl.abort();}
 console.log('PASS one scoped SSE receives order and wallet invalidations; unrelated account receives neither');
 console.log('PASS all-delivered summary across 48+ orders, aliases counted once + latest summed qty, exact pack, combo lineage + ambiguous legacy, cancelled shares excluded, bounded pages, owner access only');
}finally{await db.$disconnect();}
