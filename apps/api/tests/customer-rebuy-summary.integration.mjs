// Real disposable DB/API only. Preserve old exact-unit/lineage reorder ranking.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {PrismaClient} from '@prisma/client';
import {digest, randomToken} from '../dist/src/security.js';
const url=new URL(process.env.DATABASE_URL),api=new URL(process.env.DOP_SECURITY_API);
assert.equal(process.env.DOP_SECURITY_FIXTURE,'1');assert.equal(url.hostname,'127.0.0.1');
assert.match(url.pathname,/^\/dopmart_qa_guest_hardening_[a-z0-9_]+$/);assert.equal(api.hostname,'127.0.0.1');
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
 assert.equal(packRow.purchases,1);assert.equal(packRow.orderId,'combo-with-provenance');
 const comboRow=rows.find(x=>x.item.id==='combo:'+combo.id);
 assert.equal(comboRow.purchases,2);assert.equal(comboRow.orderId,'combo-legacy-ambiguous');
 const recent=rows.find(x=>x.item.id==='GUEST-OTHER');
 assert.equal(recent.purchases,21);
 assert.ok(rows.every(row=>!('phone' in row)&&!('address' in row)&&!('items' in row)));
 const out=await get('/commerce/orders/rebuy-summary',otherToken);
 assert.deepEqual(out.items.map(x=>x.orderId),['outsider']);
 const invalid=await fetch(api.href.replace(/\/$/,'')+'/commerce/orders/rebuy-summary?limit=101',{headers:{Authorization:'Bearer '+token}});
 assert.equal(invalid.status,400);
 console.log('PASS all-delivered summary across 48+ orders, aliases counted once + latest summed qty, exact pack, combo lineage + ambiguous legacy, bounded pages, owner access only');
}finally{await db.$disconnect();}
