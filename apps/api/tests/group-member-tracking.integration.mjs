// Run only against a freshly seeded named local QA DB and its own API.
import assert from 'node:assert/strict';
import {randomUUID,randomBytes,createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import pg from 'pg';
assert.equal(process.env.DOP_GROUP_CART_FIXTURE,'1');
const url=new URL(process.env.DATABASE_URL),api=new URL(process.env.DOP_GROUP_CART_API);
assert.equal(url.hostname,'127.0.0.1');assert.match(url.pathname,/^\/dopmart_qa_/);assert.equal(api.hostname,'127.0.0.1');
const db=new pg.Client({connectionString:url.href});
const report=readFileSync(new URL('../../../TEST_LOGIN_ACCOUNTS.generated.md',import.meta.url),'utf8');
assert.ok(report.includes('DB: '+url.pathname.slice(1)+'.'));
async function call(t,p,m='GET',b) {
 const r=await fetch(api.href.replace(/\/$/,'')+p,{method:m,headers:{'Content-Type':'application/json',...(t?{Authorization:'Bearer '+t}:{})},body:b===undefined?undefined:JSON.stringify(b)});
 return {status:r.status,body:await r.json().catch(()=>null)};
}
async function ok(...args){const r=await call(...args);assert.ok(r.status>=200&&r.status<300,args[1]+' '+r.status+' '+JSON.stringify(r.body));return r.body;}
const post=(t,p,b)=>ok(t,p,'POST',b);
async function user(name){
 const payload={name,email:randomUUID()+'@example.test',password:'fixture-'+randomUUID()};
 const {id}=await post(null,'/customer/register',payload);
 return {id,token:(await post(null,'/customer/login',payload)).token,...payload};
}
const base='/commerce/group-orders',cart='/commerce/cart',milk='sku-00355',box='unit-00355-box',pack='unit-00355-pack',coke='sku-04990',can='unit-04990-can',combo='combo:combo-demo-nang-luong',seller='demo-seller-poca-68',sellerUnit='demo-seller-poca-68-unit';
const set=(u,p,unitId,quantity)=>ok(u.token,cart+'/'+encodeURIComponent(p),'PUT',{quantity,unitId});
const groupSet=(u,id,p,unitId,quantity)=>ok(u.token,base+'/'+id+'/items/'+encodeURIComponent(p),'PUT',{quantity,unitId});
const ownCart=u=>ok(u.token,cart);
const group=(u,id)=>ok(u.token,base+'/'+id);
const rows=items=>items.map(i=>[i.productId,i.unitId,i.quantity]).sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b)));
function checkoutInput(q,key=randomUUID()){return {key,recipient:'Kiểm thử',phone:'0900000000',address:'Bàn QA',payment:'cod',expectedTotal:q.total,reviewToken:q.reviewToken};}
await db.connect();
try{
 const {rows:[marker]}=await db.query("SELECT current_database() AS db, obj_description(to_regnamespace('public'),'pg_namespace') AS marker");
 assert.equal(marker.db,url.pathname.slice(1));assert.equal(marker.marker,'DOP Mart disposable demo database');
 const owner=await user('Trưởng nhóm QA'),guest=await user('Đồng nghiệp QA'),outsider=await user('Ngoài nhóm QA');
 const adminRow=report.split('\n').find(l=>l.startsWith('| SUPER_ADMIN |'));
 const [email,password]=Array.from(adminRow.matchAll(/`([^`]+)`/g),m=>m[1]);const staff=(await post(null,'/auth/login',{email,password})).accessToken;
 // Distinct members share an identical SKU/unit, and one buys another packaging.
 await set(owner,milk,box,1);
 await set(guest,milk,pack,1);
 const room=await post(owner.token,base,{name:'Theo dõi phần món',durationMinutes:30});
 await post(guest.token,base+'/join',{inviteCode:room.inviteCode});
 // Add a personal item after group creation; it is not part of the shared order.
 await set(owner,coke,can,1);
 await groupSet(guest,room.id,milk,box,2);
 await groupSet(guest,room.id,milk,pack,1);
 await groupSet(owner,room.id,combo,'',1);
 await groupSet(guest,room.id,combo,'',1);
 await post(owner.token,base+'/'+room.id+'/ready',{});
 await post(guest.token,base+'/'+room.id+'/ready',{});
 assert.equal((await group(owner,room.id)).status,'LOCKED');
 const q=await post(owner.token,base+'/'+room.id+'/quote',{});
 const body=checkoutInput(q);
 // Non-owner/non-member and failed review must not mutate personal carts, stock or order.
 assert.equal((await call(guest.token,base+'/'+room.id+'/checkout','POST',body)).status,401);
 const beforeCart=rows(await ownCart(owner)),guestCart=rows(await ownCart(guest));
 const stockBefore=(await db.query('SELECT "productId",quantity,"reservedQuantity" FROM "Inventory" ORDER BY "productId"')).rows;
 assert.equal((await call(owner.token,base+'/'+room.id+'/checkout','POST',{...body,expectedTotal:q.total+1})).status,409);
 assert.deepEqual(rows(await ownCart(owner)),beforeCart);assert.deepEqual(rows(await ownCart(guest)),guestCart);
 assert.deepEqual((await db.query('SELECT "productId",quantity,"reservedQuantity" FROM "Inventory" ORDER BY "productId"')).rows,stockBefore);
 // Two tabs can submit different keys. A late request may replay the same order.
 const attempts=await Promise.all([body,{...body,key:randomUUID()}].map(payload=>
   call(owner.token,base+'/'+room.id+'/checkout','POST',payload)));
 const accepted=attempts.filter(r=>r.status===201);
 assert.ok(accepted.length>0 && attempts.every(r=>[201,409].includes(r.status)));
 const order=accepted[0].body;
 assert.ok(accepted.every(r=>r.body.id===order.id));
 const saved=await db.query('SELECT id FROM "Order" WHERE "checkoutKey" LIKE $1',['GROUP:'+room.id+':%']);
 assert.deepEqual(saved.rows,[{id:order.id}]);
 console.log('PASS two concurrent checkout keys produce exactly one group order');
 assert.equal(order.total,q.total);
 // Owner personal cart is entirely gone once only, and member's cart is unchanged.
 assert.deepEqual(await ownCart(owner),[]);assert.deepEqual(rows(await ownCart(guest)),guestCart);
 const snapshot=order.groupOrder.memberAllocations;
 assert.equal(order.groupOrder.ownerId,owner.id);assert.equal(order.groupOrder.inviteCode,room.inviteCode);assert.equal(order.groupOrder.allocationSource,'snapshot');
 assert.equal(snapshot.length,2);
 assert.equal(snapshot.reduce((total,m)=>total+m.subtotal,0),order.subtotal);
 const my=snapshot.find(m=>m.customerId===owner.id),their=snapshot.find(m=>m.customerId===guest.id);
 assert.deepEqual(rows(my.items),[[combo,'',1],[milk,box,1]].sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b))));
 assert.deepEqual(rows(their.items),[[combo,'',1],[milk,box,2],[milk,pack,1]].sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b))));
 const a=my.items.find(i=>i.comboId);assert.equal(a.unitPrice,53400);
 assert.deepEqual(a.components.map(c=>[c.productId,c.quantity]).sort(),[['sku-07617',2],['sku-75708',1]].sort());
 const receipts=await ok(owner.token,'/commerce/orders');
 assert.deepEqual(receipts.find(r=>r.id===order.id).groupOrder.memberAllocations,snapshot);
 assert.equal((await ok(guest.token,'/commerce/orders')).some(r=>r.id===order.id),false);
 assert.equal((await call(outsider.token,base+'/'+room.id)).status,401);
 const outsideInvite=await ok(outsider.token,base+'/invite/'+room.inviteCode);
 assert.equal(outsideInvite.memberAllocations,undefined);
 assert.equal(outsideInvite.items,undefined);
 // Catalog and member changes cannot alter sale snapshots. Use current product data only for the live cart.
 await db.query('UPDATE "Product" SET name=$1,price=price+900 WHERE id=$2',['Tên mới sau giao',milk]);
 await db.query('UPDATE "ProductUnit" SET name=$1,price=price+900 WHERE id=$2',['Quy cách mới',box]);
 await db.query('UPDATE "Combo" SET name=$1,"comboPrice"="comboPrice"+900 WHERE id=$2',['Combo giá mới','combo-demo-nang-luong']);
 await db.query('UPDATE "Customer" SET name=$1 WHERE id=$2',['Tên đồng nghiệp mới',guest.id]);
 for(const user of [owner,guest]){
  const view=await group(user,room.id);
  assert.equal(view.allocationSource,'snapshot');assert.deepEqual(view.memberAllocations,snapshot);
  assert.equal(view.total,order.total);assert.equal(view.items.find(i=>i.productId===milk&&i.unitId===box).product.unit,my.items.find(i=>i.productId===milk).unitName);
 }
 // A retry with the same or new key cannot delete the owner's new personal items or reserve twice.
 await set(owner,coke,can,2);
 const newCart=rows(await ownCart(owner));
 const reserved=(await db.query('SELECT "productId",quantity,"reservedQuantity" FROM "Inventory" ORDER BY "productId"')).rows;
 for(const retry of [body,{...body,key:randomUUID()}]){
  assert.equal((await post(owner.token,base+'/'+room.id+'/checkout',retry)).id,order.id);
  assert.deepEqual(rows(await ownCart(owner)),newCart);
 }
 assert.deepEqual((await db.query('SELECT "productId",quantity,"reservedQuantity" FROM "Inventory" ORDER BY "productId"')).rows,reserved);
 for(const [expectedStatus,status] of [['pending','confirmed'],['confirmed','shipping'],['shipping','completed']]){
  await ok(staff,'/admin/orders/'+order.id,'PATCH',{expectedStatus,status});
 }
 assert.equal((await group(guest,room.id)).order.status,'completed');
 for(const u of [owner,guest]){
  const h=await ok(u.token,base);const entry=h.find(g=>g.id===room.id);
  assert.ok(entry);assert.equal(entry.isOwner,u.id===owner.id);assert.equal(entry.order.status,'completed');
 }
 assert.equal((await ok(outsider.token,base)).some(g=>g.id===room.id),false);
 // A simulated older group with retained selections can reconcile exact receipt metadata.
 await db.query('UPDATE "GroupOrder" SET "memberAllocationSnapshot"=NULL WHERE id=$1',[room.id]);
 const legacy=await group(guest,room.id);
 assert.equal(legacy.allocationSource,'legacy');assert.equal(legacy.memberAllocations.reduce((n,m)=>n+m.subtotal,0),order.subtotal);
 const legacyMilk=legacy.memberAllocations.find(m=>m.customerId===owner.id).items.find(i=>i.productId===milk);
 const originalMilk=my.items.find(i=>i.productId===milk);
 assert.equal(legacyMilk.productName,originalMilk.productName);assert.equal(legacyMilk.unitPrice,originalMilk.unitPrice);
 assert.notEqual(legacyMilk.productName,'Tên mới sau giao');
 const legacyCombo=legacy.memberAllocations.find(m=>m.customerId===guest.id).items.find(i=>i.comboId);
 assert.deepEqual(legacyCombo.components.map(c=>[c.productId,c.quantity]).sort(),a.components.map(c=>[c.productId,c.quantity]).sort());
 // Legacy inconsistency keeps retained quantities, but price/subtotal are explicitly unknown.
 await db.query('UPDATE "GroupOrderItem" SET quantity=quantity+1 WHERE id=$1',[originalMilk.groupItemId]);
 const ambiguous=await group(owner,room.id);
 const uncertain=ambiguous.memberAllocations.find(m=>m.customerId===owner.id);
 assert.equal(uncertain.subtotal,null);assert.equal(uncertain.items.find(i=>i.productId===milk).unitPrice,null);
 assert.equal(uncertain.items.find(i=>i.productId===milk).quantity,2);
 // Known demo legacy fixture has no member lines, fallback must not invent them.
 const seedToken=randomBytes(32).toString('base64url');
 const hash=createHash('sha256').update(seedToken).digest('hex');
 await db.query('INSERT INTO "CustomerSession"(hash,"customerId","expiresAt") VALUES ($1,$2,$3)',[hash,'seed-customer-2',new Date(Date.now()+60000)]);
 try {
  const demo=await ok(seedToken,base+'/demo-group-ordered');assert.equal(demo.allocationSource,'unavailable');
  assert.equal(demo.memberAllocations,null);assert.ok(demo.order.items.length>0);
 }finally{await db.query('DELETE FROM "CustomerSession" WHERE hash=$1',[hash]);}
 // Second group contains seller and DOP; allocations reference the exact seller part.
 await set(owner,coke,can,1);
 const mixed=await post(owner.token,base,{name:'Nhóm hai gian hàng',durationMinutes:30});
 await post(guest.token,base+'/join',{inviteCode:mixed.inviteCode});
 await groupSet(guest,mixed.id,seller,sellerUnit,1);
 await post(owner.token,base+'/'+mixed.id+'/ready',{});await post(guest.token,base+'/'+mixed.id+'/ready',{});
 const mixQuote=await post(owner.token,base+'/'+mixed.id+'/quote',{});
 const mix=await post(owner.token,base+'/'+mixed.id+'/checkout',checkoutInput(mixQuote));
 const part=mix.sellerOrders.find(p=>p.partnerStoreId!==null);
 const sellerRow=mix.groupOrder.memberAllocations.find(m=>m.customerId===guest.id).items[0];
 assert.equal(sellerRow.sellerOrderId,part.id);assert.equal(sellerRow.sellerStoreId,part.partnerStoreId);assert.equal(sellerRow.sellerName,part.sellerName);
 assert.deepEqual(await ownCart(owner),[]);assert.deepEqual(rows(await ownCart(guest)),guestCart);
 console.log('PASS owner cart full atomic cleanup and retry preservation, immutable member/pack/combos/component snapshots, auth/history after delivery, legacy prices + unknown fallback, mixed seller allocation');
 const expired=await post(owner.token,base,{name:'QA hết hạn',durationMinutes:30});
 const path=base+'/'+expired.id;
 await post(guest.token,base+'/join',{inviteCode:expired.inviteCode});
 await groupSet(guest,expired.id,milk,box,1);
 const personal=rows(await ownCart(guest));
 await db.query(`UPDATE "GroupOrder" SET "expiresAt"=now()-interval '1 minute' WHERE id=$1`,[expired.id]);
 assert.equal((await call(owner.token,path+'/extend','POST',{minutes:15})).status,409);
 assert.equal((await call(guest.token,path+'/items/'+milk,'PUT',{quantity:2,unitId:box})).status,409);
 assert.equal((await call(owner.token,path+'/ready','POST',{})).status,409);
 assert.equal((await call(outsider.token,base+'/join','POST',{inviteCode:expired.inviteCode})).status,409);
 const closed=await group(owner,expired.id);
 assert.equal(closed.status,'EXPIRED');
 assert.ok(!closed.orderId);
 assert.deepEqual(rows(await ownCart(guest)),personal);
 console.log('PASS expired room rejects extension, edits, ready and join without changing personal cart');
}finally{await db.end();}
