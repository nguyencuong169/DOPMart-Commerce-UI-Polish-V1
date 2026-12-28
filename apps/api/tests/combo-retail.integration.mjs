// Fresh db:setup only. All products, prices, costs and stock below are test data.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {PrismaClient} from '@prisma/client';

const url=new URL(process.env.DATABASE_URL);
const api=new URL(process.env.DOP_COMBO_API_ORIGIN || 'http://127.0.0.1:3000');
assert.equal(api.protocol,'http:');
assert.equal(api.hostname,'127.0.0.1');
assert.equal(api.pathname,'/');
assert.equal(api.search,'');
assert.equal(process.env.DOP_COMBO_FIXTURE,'1');
assert.equal(process.env.DOPMART_DB_PROFILE,'environment');
assert.equal(url.protocol,'postgresql:');
assert.equal(url.hostname,'127.0.0.1');
assert.match(url.pathname,/^\/dopmart_qa_combo_[a-z0-9_]+$/);
assert.equal(url.search,'');
const report=readFileSync(new URL('../../../TEST_LOGIN_ACCOUNTS.generated.md',import.meta.url),'utf8');
assert.ok(report.includes('DB: '+url.pathname.slice(1)+'.'));
const [email,password]=Array.from(report.split('\n').find(s=>s.startsWith('| SUPER_ADMIN |')).matchAll(/`([^`]+)`/g),m=>m[1]);
const db=new PrismaClient({datasourceUrl:url.href});
const sum=(rows,fn)=>rows.reduce((s,r)=>s+fn(r),0);
const item=(productId,discountPct,qty=1)=>({productId,discountPct,qty});
const offers=[
 ['Giải khát tuyệt đối',22000,25000,20000,4,[item('qa-bull',12),item('qa-sting',12)]],
 ['Cứu đói',19000,20000,16500,5,[item('qa-cup',5),item('qa-stick',5)]],
 ['Nhai mỏi miệng',28000,30000,27900,3,[item('qa-bbq',10),item('qa-coco',5),item('qa-cheese',5)]],
];
async function request(path,token,body,method=body?'POST':'GET',expected){
 const response=await fetch(api.origin+'/api'+path,{method,redirect:'error',
  headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},
  body:body?JSON.stringify(body):undefined});
 const result=await response.json();
 assert.ok(expected?response.status===expected:response.ok,path+' '+response.status+' '+JSON.stringify(result.message));
 return result;
}
try {
 const [target]=await db.$queryRaw`SELECT current_database() AS name, obj_description(to_regnamespace('public'),'pg_namespace') AS marker`;
 assert.equal(target.name,url.pathname.slice(1));
 assert.equal(target.marker,'DOP Mart disposable demo database');
 const nonce=randomUUID();
 for(const [id,name,unit,price,costPrice,quantity,art] of [
  ['qa-bull','Red Bull','Lon',13000,10500,4,'04990/can'],
  ['qa-sting','Sting','Lon',12000,9500,6,'12255/packshot'],
  ['qa-cup','Mì ly','Ly',10000,8500,5,'51138/packshot'],
  ['qa-stick','Ponnie','Cây',10000,8000,7,'75708/packshot'],
  ['qa-bbq','Pinattsu BBQ','Gói',10000,8900,3,'64384/packshot'],
  ['qa-coco','Pinattsu cốt dừa','Gói',10000,8900,3,'23732/packshot'],
  ['qa-cheese','Poca phô mai','Gói',10000,10100,4,'22331/packshot'],
  ['qa-pack','Ponnie QA','Cây',9800,7000,19,'75708/packshot'],
  ['qa-odd','Snack QA','Gói',9301,4000,120,'12255/packshot'],
 ]){
  const imagePath='uploads/products/sku-'+art+'.webp';
  await db.product.create({data:{id,name,unit,price,costPrice,costKnown:true,imagePath,brand:'QA',origin:'',shelfLife:'',
   calories:'',sugar:'',sodium:'',protein:'',badge:'',desc:nonce,category:unit==='Lon'?'drinks':'snacks',
   inventory:{create:{quantity,reservedQuantity:id==='qa-pack'?2:0}},
   units:{create:[{id:id+'-single',name:unit,price,imagePath,isDefault:id!=='qa-pack'},
    ...(id==='qa-pack'?[{id:'qa-four',name:'Gói 4 cây',multiplier:4,price:33300,imagePath,isDefault:true,sortOrder:1}]:[])]}}});
 }
 // Bind API to this DB before sending credentials or issuing any HTTP write.
 assert.equal((await request('/products/qa-bull')).desc,nonce);
 const {accessToken:staff}=await request('/auth/login',null,{email,password});
 const customer={name:'Combo QA',email:nonce+'@example.test',password:'Qa-'+randomUUID()};
 await request('/customer/register',null,customer);
 const {token}=await request('/customer/login',null,customer);
 const create=(name,comboPrice,items,quantityLimit=0)=>request('/admin/combos',staff,{name,comboPrice,items,quantityLimit});
 const cart=(id,quantity,expected,unitId='')=>request('/commerce/cart/'+encodeURIComponent(id),token,{quantity,unitId},'PUT',expected);
 const quote=productIds=>request('/commerce/quote',token,{productIds});
 const orderBody=q=>({key:randomUUID(),recipient:'Combo QA',phone:'0900000000',address:'QA Office',payment:'cod',expectedTotal:q.total,reviewToken:q.reviewToken});
 const status=(id,expectedStatus,status)=>request('/admin/orders/'+id,staff,{expectedStatus,status},'PATCH');
 const stock=productId=>db.inventory.findUniqueOrThrow({where:{productId}});
 const sold=async id=>(await db.combo.findUniqueOrThrow({where:{id}})).quantitySold;
 const ids=[];
 for(const [name,price,retail,cost,sets,items] of offers){
  const admin=await create(name,price,items);
  const id='combo:'+admin.id;
  ids.push(id);
  const pub=await request('/combos/'+admin.id);
  const listing=await request('/products/'+encodeURIComponent(id));
  for(const row of [admin,pub]){
   assert.deepEqual([row.comboPrice,row.totalRetail,row.totalDiscount,row.savePct,row.availableSets],
    [price,retail,retail-price,Math.floor((retail-price)*100/retail),sets]);
   assert.equal(sum(row.itemsResolved,i=>i.lineNet),price);
  }
  assert.equal(sum(admin.itemsResolved,i=>i.lineCost),cost);
  assert.doesNotMatch(JSON.stringify(pub),/costPrice|costKnown|lineCost/);
  assert.deepEqual([listing.price,listing.oldPrice,listing.inventory.quantity],[price,retail,sets]);
  assert.deepEqual(listing.comboItems.map(i=>[i.productId,i.lineNet]),pub.itemsResolved.map(i=>[i.productId,i.lineNet]));
  await cart(id,1);
  console.log('PASS',name,{retail,price,cost,profit:price-cost,sets});
 }
 const rows=await request('/commerce/cart',token);
 assert.equal(sum(rows,r=>r.product.price*r.quantity),69000);
 const q=await quote(ids);
 assert.equal(q.total,69000);
 // Combo-only baskets cannot use DOP vouchers, even when the total meets the minimum.
 await db.promotion.create({data:{code:'QA69',kind:'fixed',minimum:69000,value:9000,active:true}});
 const denied=await request('/commerce/quote',token,{productIds:ids,code:'QA69'},'POST',400);
 assert.equal(denied.code,'VOUCHER_MINIMUM_NOT_MET');
 assert.equal(denied.eligibleSubtotal,0);
 const automatic=await request('/commerce/quote',token,{productIds:ids,autoVoucher:true});
 assert.deepEqual([automatic.total,automatic.discount,automatic.voucherEligibleSubtotal],[69000,0,0]);
 console.log('PASS no manual or automatic voucher on combo-only basket');
 const body={...orderBody(q),productIds:ids};
 const receipt=await request('/commerce/checkout',token,body);
 assert.equal((await request('/commerce/checkout',token,body)).id,receipt.id);
 assert.equal(receipt.total,69000);
 assert.doesNotMatch(JSON.stringify(receipt),/unitCostAtSale/);
 const lines=await db.orderItem.findMany({where:{orderId:receipt.id}});
 assert.equal(sum(lines,l=>l.quantity*l.unitCostAtSale),64400);
 assert.equal(sum(lines,l=>l.quantity*l.unitPrice),69000);
 for(const line of lines)assert.equal((await stock(line.productId)).reservedQuantity,1);
 const range=new URLSearchParams({from:new Date(Date.now()-3600000).toISOString(),to:new Date(Date.now()+3600000).toISOString()});
 const finance=async()=> (await request('/admin/reports/revenue?'+range,staff)).summary;
 const before=await finance();
 for(const [from,to] of [['pending','confirmed'],['confirmed','shipping'],['shipping','completed']])await status(receipt.id,from,to);
 const after=await finance();
 for(const [field,delta] of Object.entries({completedOrderRevenue:69000,completedOrderCogs:64400,completedOrderNetProfit:4600}))
  assert.equal(after[field]-before[field],delta,field);
 for(const line of lines)assert.equal((await stock(line.productId)).reservedQuantity,0);
 assert.equal((await stock('qa-bbq')).quantity,2);
 console.log('PASS cart, checkout replay, delivery, revenue +69000, COGS +64400, profit +4600');

 const pack=await create('QA quy cách',64591,[item('qa-pack',10,2),item('qa-odd',50)],3);
 const pid='combo:'+pack.id;
 const view=async()=>request('/combos/'+pack.id);
 const edit=async()=>request('/admin/combos/'+pack.id,staff);
 const part=pack.itemsResolved.find(i=>i.productId==='qa-pack');
 assert.deepEqual([part.unitMultiplier,part.retailPrice,part.lineCost,part.maxBundlesBySku,pack.availableSets],[4,33300,56000,2,2]);
 const half=await view();
 console.log('Half VND',half.totalDiscount,half.itemsResolved.map(i=>[i.productId,i.lineNet]));
 await db.productUnit.update({where:{id:'qa-four'},data:{price:35000}});
 const current=await view(),admin=await edit();
 assert.equal((await request('/products/'+encodeURIComponent(pid))).oldPrice,79301);
 assert.deepEqual(current.itemsResolved.map(i=>i.lineNet),admin.itemsResolved.map(i=>i.lineNet));
 console.log('Repriced', {retail:current.totalRetail,price:current.comboPrice,publicSaving:current.totalDiscount,adminSaving:admin.totalDiscount,publicNet:sum(current.itemsResolved,i=>i.lineNet)});
 assert.equal(half.totalDiscount,11310);
 assert.equal(half.itemsResolved.find(i=>i.productId==='qa-odd').lineNet,4651);
 assert.equal(current.totalDiscount,14710);
 assert.equal(admin.totalDiscount,current.totalDiscount);
 assert.equal(sum(current.itemsResolved,i=>i.lineNet),64591);
 await cart(pid,1,400,'qa-four');
 await cart(pid,3,409);
 await cart(pid,2);
 // Two extra single sticks collide with two sets needing 16 of 17 free sticks.
 await cart('qa-pack',2,undefined,'qa-pack-single');
 await request('/commerce/quote',token,{productIds:[pid,'qa-pack:qa-pack-single']},'POST',409);
 await cart('qa-pack',0,undefined,'qa-pack-single');
 const packQuote=await quote([pid]);
 assert.equal(packQuote.total,129182);
 const checkout={...orderBody(packQuote),productIds:[pid]};
 await request('/commerce/checkout',token,{...checkout,expectedTotal:1},'POST',409);
 assert.equal((await stock('qa-pack')).reservedQuantity,2);
 // Changing the advertised unit invalidates the old checkout, even at the same total.
 const selectUnit=async id=>db.$transaction([
  db.productUnit.updateMany({where:{productId:'qa-pack'},data:{isDefault:false}}),
  db.productUnit.update({where:{id},data:{isDefault:true}}),
 ]);
 await selectUnit('qa-pack-single');
 await request('/commerce/checkout',token,checkout,'POST',409);
 assert.equal((await stock('qa-pack')).reservedQuantity,2);
 await selectUnit('qa-four');
 const order=await request('/commerce/checkout',token,checkout);
 assert.equal(await sold(pack.id),2);
 assert.equal((await stock('qa-pack')).reservedQuantity,18);
 assert.equal((await view()).availableSets,0);
 await status(order.id,'pending','cancelled');
 assert.equal(await sold(pack.id),0);
 assert.equal((await stock('qa-pack')).reservedQuantity,2);
 const group=await request('/commerce/group-orders',token,{name:'Combo QA',durationMinutes:30});
 const room='/commerce/group-orders/'+group.id;
 await request(room+'/items/'+encodeURIComponent(pid),token,{quantity:1,unitId:'qa-four'},'PUT',400);
 await request(room+'/items/'+encodeURIComponent(pid),token,{quantity:1},'PUT');
 await request(room+'/close',token,{});
 const gq=await request(room+'/quote',token,{});
 assert.equal(gq.total,64591);
 const g=await request(room+'/checkout',token,orderBody(gq));
 const groupId=g.orderId??g.id;
 const physical=await db.orderItem.findMany({where:{orderId:groupId}});
 for(const i of current.itemsResolved){
  const matched=physical.filter(l=>l.productId===i.productId);
  assert.equal(sum(matched,l=>l.quantity*l.unitPrice),i.lineNet);
  assert.equal(admin.itemsResolved.find(a=>a.productId===i.productId).lineNet,i.lineNet);
  assert.equal(sum(matched,l=>l.quantity*l.unitMultiplier),i.qty*i.unitMultiplier);
 }
 assert.equal(sum(physical,l=>l.quantity*l.unitCostAtSale),60000);
 await status(groupId,'pending','cancelled');
 assert.equal((await stock('qa-pack')).reservedQuantity,2);
 await db.product.update({where:{id:'qa-odd'},data:{costKnown:false}});
 assert.equal((await edit()).itemsResolved.find(i=>i.productId==='qa-odd').lineCost,null);
 await db.product.update({where:{id:'qa-odd'},data:{costKnown:true}});
 console.log('PASS unknown costs, shared stock, changed default unit rejected, no extra reservations');
 console.log('PASS pack ×4, repeated qty, stale total, reservation, cancel, group checkout, price and stock snapshots');
 // A physical inventory of >99 sets must be visible to merchandise managers;
 // the per-cart cap intentionally remains 99, not the stock display cap.
 const bulkStock=await Promise.all(['qa-cup','qa-odd'].map(stock));
 let bulk;
 try{
  await db.inventory.updateMany({where:{productId:{in:['qa-cup','qa-odd']}},data:{quantity:180,reservedQuantity:0}});
  bulk=await create('QA >99 suất',15000,[{productId:'qa-cup',qty:1},{productId:'qa-odd',qty:1}]);
  const bulkPublic=await request('/combos/'+bulk.id);
  const bulkListing=await request('/products/'+encodeURIComponent('combo:'+bulk.id));
  assert.deepEqual([bulk.availableSets,bulkPublic.availableSets,bulkListing.inventory.quantity],[180,180,99]);
  console.log('PASS 180 available sets reported by Admin/public detail; order quantity remains capped');
 }finally{
  // The live Chromium fixture checks the original sample stocks after this test.
  if(bulk)await request('/admin/combos/'+bulk.id+'/selling-status',staff,{status:'paused'},'PATCH');
  await db.$transaction(bulkStock.map(({productId,quantity,reservedQuantity})=>
   db.inventory.update({where:{productId},data:{quantity,reservedQuantity}})));
 }

 // Opt in on a disposable run because the browser fixture needs the original stock.
 if(process.env.DOP_COMBO_FULFILLMENT==='1'){
  const baseline=await finance();
  await cart(pid,2);
  const basket={productIds:[pid]};
  const review=await request('/commerce/quote',token,basket);
  assert.equal(review.total,129182);
  const payload={...orderBody(review),...basket};
  const paid=await request('/commerce/checkout',token,payload);
  assert.equal((await request('/commerce/checkout',token,payload)).id,paid.id);
  const checkStock=async(quantity,reserved)=>{
   const row=await stock('qa-pack');
   assert.deepEqual([row.quantity,row.reservedQuantity],[quantity,reserved]);
  };
  await checkStock(19,18);
  await status(paid.id,'pending','confirmed');
  await checkStock(19,18);
  await status(paid.id,'confirmed','shipping');
  await checkStock(19,18);
  await status(paid.id,'shipping','completed');
  await checkStock(3,2);
  assert.equal((await stock('qa-odd')).quantity,bulkStock[1].quantity-2);
  assert.equal(await sold(pack.id),2);
  const final=await finance();
  for(const [field,delta] of Object.entries({completedOrderRevenue:129182,completedOrderCogs:120000,completedOrderNetProfit:9182}))
   assert.equal(final[field]-baseline[field],delta,field);
  console.log('PASS two sets × two four-packs, no coupon, replay, physical delivery and net profit');
 }
} finally {await db.$disconnect();}
