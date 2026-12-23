// Requires an explicit disposable, loopback Nest/PostgreSQL fixture. Never run on live inventory.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import pg from 'pg';
const {Client}=pg;
assert.equal(process.env.DOP_SALE_UNIT_FIXTURE,'1','Explicit disposable fixture required');
const root='http://127.0.0.1:5175/api';
assert.equal(new URL(process.env.DATABASE_URL).hostname,'127.0.0.1');
assert.equal(new URL(process.env.DATABASE_URL).port,'55486');
const db=new Client({connectionString:process.env.DATABASE_URL});
const id='sku-00355',box='unit-00355-box',pack='unit-00355-pack',carton='unit-00355-carton';
const line=(p,u)=>u?p+':'+u:p;
const review=q=>({expectedTotal:q.total,reviewToken:q.reviewToken});
const person={recipient:'Người nhận kiểm thử',phone:'0900000000',address:'Tầng 5, địa chỉ kiểm thử',payment:'cod'};
async function query(sql,args=[]){return (await db.query(sql,args)).rows;}
async function api(path,{method='GET',token,body,status}={}){
 const response=await fetch(root+path,{method,headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:body===undefined?undefined:JSON.stringify(body)});
 const data=await response.json();
 if(status!==undefined)assert.equal(response.status,status,path+' '+JSON.stringify(data));
 else assert.ok(response.ok,path+' '+JSON.stringify(data));
 return data;
}
async function account(label){
 const u={name:label,email:randomUUID()+'@example.test',password:'fixture-'+randomUUID()};
 const p=await api('/customer/register',{method:'POST',body:u});
 const {token}=await api('/customer/login',{method:'POST',body:u});
 return {id:p.id,token};
}
async function stock(list){return Object.fromEntries((await query('SELECT "productId",quantity,"reservedQuantity" FROM "Inventory" WHERE "productId"=ANY($1::text[]) ORDER BY "productId"',[list])).map(x=>[x.productId,[x.quantity,x.reservedQuantity]]));}
async function expectedStock(before,deltas,stage){
 const keys=Object.keys(deltas); const current=await stock(keys);
 for(const p of keys){
  const [physical,reserved]=before[p],n=deltas[p];
  assert.deepEqual(current[p],stage==='pending'?[physical,reserved+n]:stage==='completed'?[physical-n,reserved]:[physical,reserved],p+' '+stage);
 }
 return current;
}
async function checkOrder(id,customer,quote,code=null){
 const [o]=await query('SELECT * FROM "Order" WHERE id=$1',[id]);assert.ok(o);
 assert.equal(o.customerId,customer.id);
 for(const [k,v] of Object.entries(person))assert.equal(o[k],v);
 for(const k of ['subtotal','shippingFee','merchandiseDiscount','shippingDiscount','discount','total'])assert.equal(o[k],quote[k],k);
 assert.equal(o.promotionCode,code);
 const rows=await query('SELECT i.*,p.name,p."costKnown",p."costPrice" FROM "OrderItem" i JOIN "Product" p ON p.id=i."productId" WHERE i."orderId"=$1',[id]);
 assert.equal(rows.reduce((sum,i)=>sum+i.quantity*i.unitPrice,0),o.subtotal);
 for(const i of rows){
  assert.equal(i.productNameAtSale,i.name);
  assert.equal(i.unitCostAtSale,i.costKnown?i.costPrice*i.unitMultiplier:null);
 }
 return {o,rows};
}
async function main(){
 await db.connect();
 const staff=(await api('/auth/login',{method:'POST',body:{email:process.env.DOP_QA_STAFF_EMAIL,password:process.env.DOP_QA_STAFF_PASSWORD}})).accessToken;
 const a=await account('Chủ nhóm kiểm thử'), b=await account('Thành viên kiểm thử');
 const change=(id,status,expected)=>api('/admin/orders/'+id,{method:'PATCH',token:staff,body:{status},status:expected});
 const set=(p,u,n)=>api('/commerce/cart/'+encodeURIComponent(p),{method:'PUT',token:a.token,body:{unitId:u,quantity:n}});
 const v='STOCKQA';
 await api('/admin/promotions/'+v,{method:'PUT',token:staff,body:{kind:'fixed',value:5000,minimum:0,active:true}});
 await set(id,box,1);await set(id,pack,2);
 const before=await stock([id]);
 const productIds=[line(id,box),line(id,pack)];
 const q=await api('/commerce/quote',{method:'POST',token:a.token,body:{productIds,code:v}});
 const units=await query('SELECT id,price,multiplier FROM "ProductUnit" WHERE id=ANY($1::text[])',[[box,pack]]);
 assert.equal(q.subtotal,units.find(x=>x.id===box).price+2*units.find(x=>x.id===pack).price);
 const body={...person,...review(q),productIds,code:v,key:randomUUID()};
 const result=await api('/commerce/checkout',{method:'POST',token:a.token,body});
 const checked=await checkOrder(result.id,a,q,v);
 assert.equal(checked.o.status,'pending');
 assert.deepEqual(checked.rows.map(i=>[i.unitId,i.quantity,i.unitMultiplier,i.unitPrice]).sort(),[
  [box,1,1,units.find(x=>x.id===box).price],[pack,2,4,units.find(x=>x.id===pack).price],
 ].sort());
 await expectedStock(before,{[id]:9},'pending');
 const replay=await api('/commerce/checkout',{method:'POST',token:a.token,body});
 assert.equal(replay.id,result.id);await expectedStock(before,{[id]:9},'pending');
 for(const status of ['confirmed','shipping']){await change(result.id,status);await expectedStock(before,{[id]:9},'pending');}
 await change(result.id,'completed'); const delivered=await expectedStock(before,{[id]:9},'completed');
 await change(result.id,'completed',409);
 assert.deepEqual(await query('SELECT delta FROM "StockMovement" WHERE reason=$1',['ORDER_DELIVERED:'+result.id]),[{delta:-9}]);
 const accountOrders=await api('/commerce/orders',{token:a.token});
 assert.equal(accountOrders[0].id,result.id);assert.equal(accountOrders[0].status,'completed');assert.equal(accountOrders[0].total,q.total);
 console.log('PASS personal stored: recipient/phone/address/customer, COD and voucher, price and cost snapshots, unit ids/multipliers, totals.');
 console.log('PASS 1 hộp + 2 lốc × 4:',JSON.stringify(before[id]),'at order',JSON.stringify([before[id][0],before[id][1]+9]),'after delivery',JSON.stringify(delivered[id]),'one ledger delta -9; retries did not double deduct.');
 await set(id,pack,1);
 const beforeCancel=await stock([id]),cancelIds=[line(id,pack)];
 const cancelQuote=await api('/commerce/quote',{method:'POST',token:a.token,body:{productIds:cancelIds}});
 const cancel=await api('/commerce/checkout',{method:'POST',token:a.token,body:{...person,...review(cancelQuote),key:randomUUID(),productIds:cancelIds}});
 await expectedStock(beforeCancel,{[id]:4},'pending');
 await change(cancel.id,'cancelled');
 await expectedStock(beforeCancel,{[id]:4},'cancelled');
 assert.equal((await query('SELECT delta FROM "StockMovement" WHERE reason=$1',['ORDER_DELIVERED:'+cancel.id])).length,0);
 console.log('PASS cancellation releases 4 held units without changing physical stock.');
 // The cart refuses to grow past what is on the shelf; a line that outgrew stock afterwards is
 // simulated with a direct row so checkout's own stock check is still exercised.
 await api('/commerce/cart/'+encodeURIComponent(id),{method:'PUT',token:a.token,status:409,body:{unitId:carton,quantity:1}});
 await query('INSERT INTO "CartItem"("customerId","productId","unitId",quantity) VALUES ($1,$2,$3,1) ON CONFLICT DO NOTHING',[a.id,id,carton]);
 const shortBefore=await stock([id]),ordersBefore=(await api('/commerce/orders',{token:a.token})).length;
 await api('/commerce/checkout',{method:'POST',token:a.token,status:409,body:{...person,expectedTotal:0,key:randomUUID(),productIds:[line(id,carton)]}});
 assert.deepEqual(await stock([id]),shortBefore);
 assert.equal((await api('/commerce/orders',{token:a.token})).length,ordersBefore);
 await set(id,carton,0);
 console.log('PASS insufficient stock for 48-unit carton: no order and no stock mutation.');
 const combo='combo-demo-nang-luong';
 const parts=await query('SELECT "productId",qty FROM "ComboItem" WHERE "comboId"=$1',[combo]);
 assert.ok(parts.length>=2);
 const deltas=Object.fromEntries(parts.map(p=>[p.productId,p.qty]));
 deltas[parts[0].productId]++;
 const group=await api('/commerce/group-orders',{method:'POST',token:a.token,body:{name:'Nhóm QA đối soát kho',durationMinutes:30}});
 const groupPath='/commerce/group-orders/'+group.id;
 await api('/commerce/group-orders/join',{method:'POST',token:b.token,body:{inviteCode:group.inviteCode}});
 await api(groupPath+'/items/'+encodeURIComponent('combo:'+combo),{method:'PUT',token:a.token,body:{quantity:1}});
 await api(groupPath+'/items/'+encodeURIComponent(parts[0].productId),{method:'PUT',token:b.token,body:{quantity:1}});
 await api(groupPath+'/ready',{method:'POST',token:b.token,body:{}});
 await api(groupPath+'/ready',{method:'POST',token:a.token,body:{}});
 const gq=await api(groupPath+'/quote',{method:'POST',token:a.token,body:{}});
 const beforeGroup=await stock(Object.keys(deltas));
 const go=await api(groupPath+'/checkout',{method:'POST',token:a.token,body:{...person,...review(gq),key:randomUUID()}});
 await checkOrder(go.id,a,gq);
 const [link]=await query('SELECT "ownerId","orderId",status FROM "GroupOrder" WHERE id=$1',[group.id]);
 assert.deepEqual(link,{ownerId:a.id,orderId:go.id,status:'ORDERED'});
 const [comboRow]=await query('SELECT "comboId",quantity,"unitPrice" FROM "OrderCombo" WHERE "orderId"=$1',[go.id]);assert.equal(comboRow.comboId,combo);assert.equal(comboRow.quantity,1);
 assert.deepEqual(await api('/commerce/orders',{token:b.token}),[]);
 await expectedStock(beforeGroup,deltas,'pending');
 for(const status of ['confirmed','shipping','completed'])await change(go.id,status);
 await expectedStock(beforeGroup,deltas,'completed');
 const ledger=await query('SELECT "productId",delta FROM "StockMovement" WHERE reason=$1',['ORDER_DELIVERED:'+go.id]);assert.equal(ledger.length,Object.keys(deltas).length);
 for(const row of ledger)assert.equal(row.delta,-deltas[row.productId]);
 console.log('PASS group owner/order link, membership scope, combo snapshot and overlapping item deductions: '+JSON.stringify(deltas));
 // Enable the time-limited seed only within the isolated fixture.
 const cb='combo-demo-sang-sua', comboPid='combo:'+cb;
 const [fixture]=await query('SELECT p.unit,p.price,u.multiplier,u.name,c."desc" AS description FROM "Product" p JOIN "ProductUnit" u ON u."productId"=p.id AND u."isDefault" JOIN "Combo" c ON c.id=$2 WHERE p.id=$1',[id,cb]);
 assert.equal(fixture.multiplier,4);assert.match(fixture.description,/1 lốc 4 hộp/i);
 await query('UPDATE "Combo" SET "dailyHours"=NULL,"startDate"=NULL,"endDate"=NULL WHERE id=$1',[cb]);
 const adjust=qty=>query('UPDATE "Inventory" SET quantity=$2 WHERE "productId"=$1 AND "reservedQuantity"=0',[id,qty]);
 await adjust(2);
 assert.equal((await api('/products?availableOnly=1')).some(p=>p.id===comboPid),false);
 assert.equal((await api('/products/'+encodeURIComponent(comboPid))).inventory.quantity,0);
 await api('/commerce/cart/'+encodeURIComponent(comboPid),{method:'PUT',token:a.token,status:409,body:{unitId:'',quantity:1}});
 assert.deepEqual((await stock([id]))[id],[2,0]);
 await adjust(4);
 assert.equal((await api('/products/'+encodeURIComponent(comboPid))).inventory.quantity,1);
 await set(comboPid,'',1);
 const cq=await api('/commerce/quote',{method:'POST',token:a.token,body:{productIds:[comboPid]}});
 const co=await api('/commerce/checkout',{method:'POST',token:a.token,body:{...person,...review(cq),key:randomUUID(),productIds:[comboPid]}});
 const milk=(await checkOrder(co.id,a,cq)).rows.filter(i=>i.productId===id);
 assert.equal(milk.reduce((n,x)=>n+x.quantity*x.unitMultiplier,0),4);
 assert.ok(milk.every(x=>x.unitId===pack&&x.unitMultiplier===4&&x.unitCostAtSale===38000));
 assert.deepEqual((await stock([id]))[id],[4,4]);
 for(const status of ['confirmed','shipping','completed'])await change(co.id,status);
 assert.deepEqual((await stock([id]))[id],[0,0]);
 assert.deepEqual(await query('SELECT delta FROM "StockMovement" WHERE reason=$1 AND "productId"=$2',['ORDER_DELIVERED:'+co.id,id]),[{delta:-4}]);
 console.log('PASS morning combo: 2 boxes unavailable, 4 boxes give one pack; exact pack snapshot and movement -4.');
 await adjust(3);
 const g2=await api('/commerce/group-orders',{method:'POST',token:a.token,body:{name:'Nhóm QA lốc/thùng',durationMinutes:30}});
 const g2p='/commerce/group-orders/'+g2.id;
 await api(g2p+'/items/'+id,{method:'PUT',token:a.token,status:409,body:{quantity:1}});
 assert.deepEqual((await stock([id]))[id],[3,0]);
 await adjust(4);
 await api(g2p+'/items/'+id,{method:'PUT',token:a.token,body:{quantity:1}});
 await api(g2p+'/ready',{method:'POST',token:a.token,body:{}});
 const gq2=await api(g2p+'/quote',{method:'POST',token:a.token,body:{}});
 assert.equal(gq2.subtotal,(await query('SELECT price FROM "ProductUnit" WHERE id=$1',[pack]))[0].price);
 const g2o=await api(g2p+'/checkout',{method:'POST',token:a.token,body:{...person,...review(gq2),key:randomUUID()}});
 const g2check=await checkOrder(g2o.id,a,gq2);
 assert.equal(g2check.rows[0].unitMultiplier,4);
 assert.equal(g2check.rows[0].unitId,pack);
 assert.deepEqual((await stock([id]))[id],[4,4]);
 await change(g2o.id,'cancelled');
 assert.deepEqual((await stock([id]))[id],[4,0]);
 console.log('PASS old group API without unitId: advertised default pack, rejects 3 boxes, holds 4 and cancellation restores the hold.');
 await adjust(40);
 await set(id,box,1);await set(id,pack,2);
 const mix=await api('/commerce/group-orders',{method:'POST',token:a.token,body:{name:'Nhóm QA hộp và lốc',durationMinutes:30}});
 const mp='/commerce/group-orders/'+mix.id;
 assert.deepEqual(Object.fromEntries(mix.items.map(x=>[x.unitId,x.quantity])),{[box]:1,[pack]:2});
 await set(id,box,3); // Subsequent personal cart change must not be cleaned up.
 await api(mp+'/items/'+id,{method:'PUT',token:a.token,body:{unitId:pack,quantity:1,expectedQuantity:2}});
 await api(mp+'/items/'+id,{method:'PUT',token:a.token,status:409,body:{unitId:carton,quantity:1,expectedQuantity:0}});
 await api(mp+'/ready',{method:'POST',token:a.token,body:{}});
 const mq=await api(mp+'/quote',{method:'POST',token:a.token,body:{}});
 const mo=await api(mp+'/checkout',{method:'POST',token:a.token,body:{...person,...review(mq),key:randomUUID()}});
 const mi=(await checkOrder(mo.id,a,mq)).rows;
 assert.deepEqual(Object.fromEntries(mi.map(i=>[i.unitId,[i.quantity,i.unitMultiplier]])),{[box]:[1,1],[pack]:[1,4]});
 assert.deepEqual((await stock([id]))[id],[40,5]);
 assert.deepEqual(Object.fromEntries((await api('/commerce/cart',{token:a.token})).map(x=>[x.unitId,x.quantity])),{[box]:3,[pack]:1});
 for(const status of ['confirmed','shipping','completed'])await change(mo.id,status);
 assert.deepEqual((await stock([id]))[id],[35,0]);
 console.log('PASS mixed-unit group copied distinct lines, rejects insufficient carton, holds/deducts 5 and preserves edited personal box line.');
}
main().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>db.end());
