// Explicitly local, disposable database; never run this workflow against real orders.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import pg from 'pg';

const dbUrl=new URL(process.env.DATABASE_URL??'https://invalid.example');
assert.ok(process.env.DOP_SELLER_CHECKOUT_FIXTURE==='1'&&dbUrl.hostname==='127.0.0.1'&&dbUrl.pathname==='/dopmart_qa_seller');
const root='http://127.0.0.1:3000/api';
const db=new pg.Client(dbUrl.href);
await db.connect();
const run=(sql,params=[])=>db.query(sql,params).then(r=>r.rows);
const api=async (path,method='GET',body,token,status)=>{
  const response=await fetch(root+path,{method,headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},...(body?{body:JSON.stringify(body)}:{})});
  const value=await response.json();
  if(status)assert.equal(response.status,status,path+' '+JSON.stringify(value));
  else assert.ok(response.ok,path+' '+JSON.stringify(value));
  return value;
};
const account=async (name)=>{
  const data={name,email:randomUUID()+'@example.test',password:'fixture-'+randomUUID()};
  await api('/customer/register','POST',data);
  return (await api('/customer/login','POST',data)).token;
};
const stock=async id=>(await run('SELECT quantity,"reservedQuantity" FROM "Inventory" WHERE "productId"=$1',[id]))[0];
const end=(token,id,part,status,expectedStatus)=>api(part?'/seller/orders/'+part:'/admin/orders/'+id,'PATCH',{status,expectedStatus},token);
const address={recipient:'Khách thử',phone:'0900000000',address:'Tầng 2, địa chỉ thử',payment:'cod'};
const review=q=>({expectedTotal:q.total,reviewToken:q.reviewToken,key:randomUUID()});
try {
  const [buyer,owner,other]=await Promise.all([account('Buyer QA'),account('Owner QA'),account('Other QA')]);
  const staff=(await api('/auth/login','POST',{email:process.env.ADMIN_EMAIL,password:process.env.ADMIN_PASSWORD})).accessToken;
  const store='qa-tu-giao-'+randomUUID().slice(0,8);
  await api('/seller/register','POST',{id:store,name:'Quầy kiểm thử tự giao',operationsContact:'Nội bộ thử'},owner);
  await api('/partner-stores/'+store,'GET',undefined,undefined,404);
  await api('/admin/partner-stores/'+store+'/status','PATCH',{status:'ACTIVE',expectedStatus:'PENDING'},staff);
  const product=await api('/seller/products','POST',{name:'SKU kiểm thử tự giao',category:'dry',unit:'Hũ 150g',price:40000,active:true,units:[{name:'Hũ 150g',multiplier:1,price:40000,isDefault:true}]},owner);
  const set=(p,unitId,n)=>api('/commerce/cart/'+p,'PUT',{unitId:unitId??'',quantity:n},buyer);
  await api('/seller/products/'+product.id+'/stock','POST',{delta:12,reason:'Nhập thử',key:randomUUID()},owner);
  await api('/seller/vouchers','POST',{code:'QUAY4K',kind:'fixed',value:4000,minimum:40000,quantityLimit:1,active:true},owner);
  const uses=async (token,code)=>(await api('/seller','GET',undefined,token)).vouchers.find(row=>row.code===code)?.usedCount;
  assert.equal(await uses(owner,'QUAY4K'),0);
  assert.equal(await uses(other,'QUAY4K'),undefined);
  const publicProduct=await api('/products/'+product.id);
  assert.equal(publicProduct.partnerStore.id,store);
  assert.equal(publicProduct.partnerStore.selfFulfilled,true);
  assert.equal(publicProduct.partnerStore.operationsContact,undefined);
  const unit=product.units[0].id;
  await set(product.id,unit,1);
  assert.equal((await api('/commerce/quote','POST',{},buyer)).total,40000); // Same API, no storefront selection.
  await api('/commerce/quote','POST',{code:'DOP10'},buyer,400);
  await set('sku-04990','unit-04990-pack',1);
  await api('/commerce/quote','POST',{sellerVoucherCodes:{[store]:'DOP10'}},buyer,400);
  const opts={code:'DOP10',sellerVoucherCodes:{[store]:'QUAY4K'}};
  const q=await api('/commerce/quote','POST',opts,buyer);
  assert.deepEqual(q.sellerOrders.map(({partnerStoreId,subtotal,discount,total})=>[partnerStoreId,subtotal,discount,total]),
    [[null,70700,7070,63630],[store,40000,4000,36000]]);
  assert.equal(q.total,99630);
  const data={...address,...opts,...review(q)};
  await api('/commerce/checkout','POST',{...data,reviewToken:undefined},buyer,409);
  await api('/commerce/checkout','POST',{...data,reviewToken:'stale'},buyer,409);
  assert.deepEqual(await stock(product.id),{quantity:12,reservedQuantity:0});
  assert.equal((await api('/commerce/orders','GET',undefined,buyer)).length,0);
  const order=await api('/commerce/checkout','POST',data,buyer);
  assert.equal((await api('/commerce/checkout','POST',data,buyer)).id,order.id);
  assert.equal(order.sellerOrders.length,2);
  const part=order.sellerOrders.find(p=>p.partnerStoreId===store).id;
  assert.equal(await uses(owner,'QUAY4K'),1);
  const quotaBefore = (await api('/seller/vouchers/usage','GET',undefined,owner)).usage;
  assert.deepEqual(quotaBefore.map(row=>row.usedCount),[1]);
  assert.ok(quotaBefore.every(row=>Object.keys(row).sort().join(',')==='id,usedCount'));
  assert.deepEqual((await api('/seller/vouchers/usage','GET',undefined,other)).usage,[]);
  await api('/seller/vouchers/usage','GET',undefined,undefined,401);
  assert.equal((await api('/seller/orders','GET',undefined,other)).length,0);
  await api('/seller/orders/'+part,'PATCH',{status:'confirmed',expectedStatus:'pending'},other,404);
  const visible=(await api('/seller/orders','GET',undefined,owner)).find(p=>p.id===part);
  assert.deepEqual(visible.items.map(i=>i.productId),[product.id]);
  assert.equal(visible.recipient,address.recipient);
  assert.deepEqual(await stock(product.id),{quantity:12,reservedQuantity:1});
  await end(staff,order.id,null,'confirmed','pending');
  await end(staff,order.id,null,'shipping','confirmed');
  await end(staff,order.id,null,'completed','shipping');
  assert.deepEqual(await stock(product.id),{quantity:12,reservedQuantity:1});
  const pos=await api('/admin/orders/'+order.id,'GET',undefined,staff);
  assert.deepEqual(pos.items.map(i=>i.productId),['sku-04990']);
  assert.equal(pos.total,63630);
  assert.equal(pos.status,'completed');
  assert.equal(pos.partialFulfillment,true);
  const remaining=(await api('/seller/orders','GET',undefined,owner)).find(p=>p.id===part);
  assert.equal(remaining.status,'pending');
  assert.equal(remaining.total,36000);
  const from=new Date(Date.now()-3600000).toISOString(),to=new Date(Date.now()+3600000).toISOString();
  const window=new URLSearchParams({from,to,format:'workbook-data'});
  const dopFinance=await api('/admin/reports/revenue?'+window,'GET',undefined,staff);
  assert.equal(dopFinance.rows.find(row=>row.id===order.id).total,63630);
  for(const [next,prev] of [['confirmed','pending'],['shipping','confirmed'],['completed','shipping']]) await end(owner,order.id,part,next,prev);
  await api('/seller/orders/'+part,'PATCH',{status:'completed',expectedStatus:'shipping'},owner,409);
  assert.deepEqual(await stock(product.id),{quantity:11,reservedQuantity:0});
  const settled=(await api('/seller/orders','GET',undefined,owner)).find(p=>p.id===part);
  assert.equal(settled.phone,null);
  assert.equal(settled.total,36000);
  const skuReport=await api('/admin/reports/sku?'+window,'GET',undefined,staff);
  assert.ok(!skuReport.rows.some(row=>row.productId===product.id),'Self-fulfilled SKU excluded even after completion');
  assert.equal(skuReport.summary.net,String(dopFinance.summary.completedOrderNetMerchandiseRevenue));
  assert.equal(skuReport.summary.cost,dopFinance.summary.completedOrderCogs===null?null:String(dopFinance.summary.completedOrderCogs));
  const skuDetails=await api('/admin/reports/sku/sku-04990?'+new URLSearchParams({from,to}),'GET',undefined,staff);
  const soldPack=skuDetails.rows.find(row=>row.orderId===order.id);assert.equal(soldPack.net,'63630');assert.equal(soldPack.discount,'7070');assert.equal(soldPack.quantity,'6');
  const ownSku=await api('/admin/reports/sku/'+product.id+'?'+new URLSearchParams({from,to}),'GET',undefined,staff);assert.equal(ownSku.total,0);
  console.log('PASS SKU reconciliation excludes self-fulfilled part, retains exact DOP voucher and pack units');
  const report=await api('/admin/partner-stores/revenue?period=today','GET',undefined,staff);
  assert.equal(report.rows.find(row=>row.partnerStoreId===store).netMerchandiseRevenue,36000);
  assert.deepEqual((await api('/commerce/orders','GET',undefined,buyer)).find(o=>o.id===order.id).sellerOrders.map(p=>p.status),['completed','completed']);
  await set(product.id,unit,1);
  await api('/commerce/quote','POST',{sellerVoucherCodes:opts.sellerVoucherCodes},buyer,409);
  assert.equal(await uses(owner,'QUAY4K'),1);
  await set(product.id,unit,0);
  console.log('PASS personal COD: voucher scopes, exact split, repeat request, permissions, DOP finance, physical stock and seller quota.');
  const group=await api('/commerce/group-orders','POST',{name:'QA hai bên bán',durationMinutes:30},buyer);
  const g='/commerce/group-orders/'+group.id;
  await api('/commerce/group-orders/join','POST',{inviteCode:group.inviteCode},other);
  await api(g+'/items/'+product.id,'PUT',{quantity:1,unitId:unit},buyer);
  await api(g+'/items/sku-04990','PUT',{quantity:1,unitId:'unit-04990-pack'},other);
  await api(g+'/ready','POST',{},other);
  await api(g+'/ready','POST',{},buyer);
  const gq=await api(g+'/quote','POST',{code:'DOP10'},buyer);
  const go=await api(g+'/checkout','POST',{...address,code:'DOP10',...review(gq)},buyer);
  assert.equal(go.sellerOrders.length,2);
  const gp=go.sellerOrders.find(p=>p.partnerStoreId===store);
  await end(owner,go.id,gp.id,'cancelled','pending');
  assert.deepEqual(await stock(product.id),{quantity:11,reservedQuantity:0});
  const readback=await api(g,'GET',undefined,buyer);
  assert.equal(readback.order.sellerOrders.find(p=>p.id===gp.id).status,'cancelled');
  assert.equal(readback.order.sellerOrders.find(p=>p.partnerStoreId===null).status,'pending');
  console.log('PASS group COD: same partitions, one seller cancels only their reservation, tracked status visible in room.');
  // Keep a much older pending job on the list even with over 100 newer closed jobs.
  // These synthetic rows exist only in this disposable database and do not touch inventory.
  const oldest='qa-queue-'+randomUUID();
  await run(`INSERT INTO "Order" (id,"customerId",total,"createdAt")
    SELECT $1,"customerId",0,NOW()-INTERVAL '1 year' FROM "Order" WHERE id=$2`,[oldest,order.id]);
  await run(`INSERT INTO "SellerOrder" (id,"orderId","sellerKey","partnerStoreId","sellerName","managedBySeller",status,subtotal,discount,total,"createdAt")
    VALUES ($1,$1,'QUEUE',$2,'Quầy thử',true,'pending',0,0,0,NOW()-INTERVAL '1 year')`,[oldest,store]);
  await run(`INSERT INTO "Order" (id,"customerId",total)
    SELECT $1||'-'||n,"customerId",0 FROM "Order" CROSS JOIN generate_series(1,105) n WHERE id=$2`,[oldest,order.id]);
  await run(`INSERT INTO "SellerOrder" (id,"orderId","sellerKey","partnerStoreId","sellerName","managedBySeller",status,subtotal,discount,total)
    SELECT id,id,'QUEUE',$2,'Quầy thử',true,'cancelled',0,0,0 FROM "Order" WHERE id LIKE $1||'-%'`,[oldest,store]);
  assert.equal((await api('/seller/orders','GET',undefined,owner))[0].id,oldest);
  assert.deepEqual(await api('/seller/orders/queue','GET',undefined,owner),{pending:1,open:1});
  assert.deepEqual(await api('/seller/orders/queue','GET',undefined,other),{pending:0,open:0});
  console.log('PASS seller queue scope and old open order priority over 105 newer closed records.');
  const listHistory=(token,q='',page=1)=>api('/seller/orders/history?'+new URLSearchParams({q,page:String(page)}),'GET',undefined,token);
  const first=await listHistory(owner), last=await listHistory(owner,'',99);
  assert.equal(first.total,107);
  assert.equal(first.items.length,20);
  assert.equal(last.page,6);
  assert.equal(last.items.length,7);
  assert.ok(first.items.every(row=>row.id!==oldest));
  assert.ok(!last.items.some(row=>first.items.some(item=>item.id===row.id)));
  assert.equal((await listHistory(owner,oldest.toUpperCase())).total,105);
  assert.deepEqual((await listHistory(owner,part)).items.map(row=>row.id),[part]);
  assert.equal((await listHistory(owner,order.id)).items[0].phone,null);
  assert.equal((await listHistory(owner,'%')).total,0);
  assert.equal((await listHistory(other,part)).total,0);
  await api('/seller/orders/'+part,'GET',undefined,other,404);
  const linked=await api('/seller/orders/'+part,'GET',undefined,owner);
  assert.equal(linked.id,part);
  assert.equal(linked.recipient,null);
  assert.equal(linked.address,null);
  assert.deepEqual((await api('/seller/orders?scope=open','GET',undefined,owner)).map(row=>row.id),[oldest]);
  console.log('PASS seller history beyond 100: exact owner scope, literal search, stable pages and redacted settled contacts.');
  const shopB=store+'-b';
  await api('/seller/register','POST',{id:shopB,name:'Quầy kiểm thử thứ hai',operationsContact:'Nội bộ thử'},other);
  await api('/admin/partner-stores/'+shopB+'/status','PATCH',{status:'ACTIVE',expectedStatus:'PENDING'},staff);
  const goodsB=await api('/seller/products','POST',{
    name:'SKU độc lập quầy B',category:'dry',unit:'Gói',price:15000,active:true,
    units:[{name:'Gói',multiplier:1,price:15000,isDefault:true}],
  },other);
  await api('/seller/products/'+goodsB.id+'/stock','POST',{delta:5,reason:'Nhập thử quầy B',key:randomUUID()},other);
  await api('/seller/vouchers','POST',{code:'TRUNGMA',kind:'fixed',value:1000,quantityLimit:2,active:true},owner);
  await api('/seller/vouchers','POST',{code:'TRUNGMA',kind:'fixed',value:2500,quantityLimit:1,active:true},other);
  await set(product.id,unit,1);
  await set(goodsB.id,goodsB.units[0].id,1);
  const sameCodes={sellerVoucherCodes:{[store]:'TRUNGMA',[shopB]:'TRUNGMA'}};
  const beforePause=await api('/commerce/quote','POST',sameCodes,buyer);
  assert.deepEqual(Object.fromEntries(beforePause.sellerOrders.map(part=>[part.partnerStoreId,part.discount])),{[store]:1000,[shopB]:2500});
  await api('/seller/profile','PATCH',{ownerPaused:true},other);
  await api('/commerce/checkout','POST',{...address,...sameCodes,...review(beforePause)},buyer,409);
  assert.deepEqual(await stock(goodsB.id),{quantity:5,reservedQuantity:0});
  await api('/seller/profile','PATCH',{ownerPaused:false},other);
  const both=await api('/commerce/quote','POST',sameCodes,buyer);
  const saved=await api('/commerce/checkout','POST',{...address,...sameCodes,...review(both)},buyer);
  assert.equal(saved.total,51500);
  assert.equal((await api('/seller/orders','GET',undefined,owner)).find(row=>row.orderId===saved.id).total,39000);
  assert.equal((await api('/seller/orders','GET',undefined,other)).find(row=>row.orderId===saved.id).total,12500);
  assert.equal(await uses(owner,'TRUNGMA'),1);
  assert.equal(await uses(other,'TRUNGMA'),1);
  const partB=saved.sellerOrders.find(row=>row.partnerStoreId===shopB);
  await end(other,saved.id,partB.id,'cancelled','pending');
  assert.equal(await uses(owner,'TRUNGMA'),1);
  assert.equal(await uses(other,'TRUNGMA'),0);
  assert.deepEqual((await api('/seller/vouchers/usage','GET',undefined,other)).usage.map(row=>row.usedCount),[0]);
  assert.deepEqual((await api('/seller/vouchers/usage','GET',undefined,owner)).usage.map(row=>row.usedCount).sort(),[1,1]);
  console.log('PASS two self-operated sellers: same code usage stays scoped, and cancellation restores one use to its own shop.');

  // Both carts can review the last unit, but only one transaction may reserve it.
  const scarce=await api('/seller/products','POST',{
    name:'SKU còn đúng một món',category:'dry',unit:'Gói',price:15000,active:true,
    units:[{name:'Gói',multiplier:1,price:15000,isDefault:true}],
  },owner);
  await api('/seller/products/'+scarce.id+'/stock','POST',{delta:1,reason:'Nhập thử một món',key:randomUUID()},owner);
  const buyers=[buyer,other];
  for(const token of buyers)await api('/commerce/cart/'+scarce.id,'PUT',{unitId:scarce.units[0].id,quantity:1},token);
  const quotes=await Promise.all(buyers.map(token=>api('/commerce/quote','POST',{},token)));
  const requests=await Promise.all(buyers.map((token,index)=>fetch(root+'/commerce/checkout',{
    method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},
    body:JSON.stringify({...address,...review(quotes[index])}),
  })));
  assert.equal(requests.filter(res=>res.ok).length,1);
  assert.equal(requests.filter(res=>res.status===409).length,1);
  const winner=await requests.find(res=>res.ok).json();
  const items=await run('SELECT "orderId" FROM "OrderItem" WHERE "productId"=$1',[scarce.id]);
  assert.deepEqual(items,[{orderId:winner.id}]);
  assert.deepEqual(await stock(scarce.id),{quantity:1,reservedQuantity:1});
  const onlyPart=winner.sellerOrders[0];
  await end(owner,winner.id,onlyPart.id,'cancelled','pending');
  assert.deepEqual(await stock(scarce.id),{quantity:1,reservedQuantity:0});
  assert.equal((await run('SELECT count(*)::int AS n FROM "StockMovement" WHERE reason=$1',['SELLER_ORDER_DELIVERED:'+onlyPart.id]))[0].n,0);
  console.log('PASS last-unit race: only one checkout saves and reserves stock; cancellation releases without a sale.');

  // The losing cart must remain usable once the first reservation is released.
  const waitingBuyer=buyers[requests.findIndex(response=>response.status===409)];
  const fresh=await api('/commerce/quote','POST',{},waitingBuyer);
  const replacement=await api('/commerce/checkout','POST',{...address,...review(fresh)},waitingBuyer);
  assert.notEqual(replacement.id,winner.id);
  assert.deepEqual(await stock(scarce.id),{quantity:1,reservedQuantity:1});
  assert.equal(replacement.sellerOrders.length,1);
  const [replacementPart]=replacement.sellerOrders;
  await end(owner,replacement.id,replacementPart.id,'confirmed','pending');
  await end(owner,replacement.id,replacementPart.id,'shipping','confirmed');
  const deliveries=await Promise.all([1,2].map(()=>fetch(root+'/seller/orders/'+replacementPart.id,{
    method:'PATCH',headers:{'Content-Type':'application/json',Authorization:'Bearer '+owner},
    body:JSON.stringify({status:'completed',expectedStatus:'shipping'}),
  })));
  assert.deepEqual(deliveries.map(r=>r.status).sort(),[200,409]);
  assert.deepEqual(await stock(scarce.id),{quantity:0,reservedQuantity:0});
  assert.deepEqual(await run('SELECT delta FROM "StockMovement" WHERE "productId"=$1 AND reason=$2',
    [scarce.id,'SELLER_ORDER_DELIVERED:'+replacementPart.id]),[{delta:-1}]);
  const history=await api('/commerce/orders','GET',undefined,waitingBuyer);
  assert.equal(history.find(order=>order.id===replacement.id)?.status,'completed');
  console.log('PASS released unit purchased from losing cart, concurrent delivery recorded once, buyer history completed');


} finally {await db.end();}
