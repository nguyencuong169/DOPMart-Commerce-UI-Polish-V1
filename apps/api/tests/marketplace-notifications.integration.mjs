// Local Nest + PostgreSQL with demo DDL/DML. Check real SSE delivery, not fallback polling.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {setTimeout as wait} from 'node:timers/promises';

assert.equal(process.env.DOP_MARKETPLACE_NOTIFICATIONS_FIXTURE,'1');
const database=new URL(process.env.DATABASE_URL??'https://invalid.example');
assert.equal(database.hostname,'127.0.0.1');
assert.match(database.pathname,/^\/dopmart_qa_/);
const root='http://127.0.0.1:3000/api';
const aborters=[];
const shop='gian-hang-demo-tu-giao', sellerSku='demo-seller-poca-68', sellerUnit='demo-seller-poca-68-unit';
const dopSku='sku-04990',dopUnit='unit-04990-pack';
const shipping='order_fulfillment_shipping', partialCancel='order_fulfillment_cancelled';
const address={recipient:'Người nhận giả lập',address:'Địa chỉ riêng thử nghiệm',phone:'0900000099',payment:'cod'};
const feed=(token,staff=false)=>call(staff?'/admin/notifications':'/commerce/notifications','GET',undefined,token).then(f=>f.items);
async function call(path,method='GET',body,token,expected){
  const res=await fetch(root+path,{method,headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},...(body===undefined?{}:{body:JSON.stringify(body)})});
  const json=await res.json();
  if(expected)assert.equal(res.status,expected,path+' '+JSON.stringify(json));else assert.ok(res.ok,path+' '+JSON.stringify(json));
  return json;
}
async function account(name){
  const auth={email:randomUUID()+'@example.test',password:'fixture-'+randomUUID()};
  await call('/customer/register','POST',{...auth,name});
  return (await call('/customer/login','POST',auth)).token;
}
function seededPassword(email){
  const report=readFileSync(process.env.DOP_DEMO_ACCOUNT_REPORT ?? new URL('../../../TEST_LOGIN_ACCOUNTS.generated.md',import.meta.url),'utf8');
  assert(report.includes('DB: '+database.pathname.slice(1)+'.'));
  return report.split('\n').find(line=>line.includes('`'+email+'`')).split('`')[3];
}
async function connected(prefix,token){
  const stop=new AbortController();
  aborters.push(stop);
  const res=await fetch(root+prefix+'/notifications/events',{
    signal:AbortSignal.any([stop.signal,AbortSignal.timeout(75_000)]),headers:{Authorization:'Bearer '+token,Accept:'text/event-stream'},
  });
  assert.equal(res.status,200);
  assert.match(res.headers.get('content-type'),/^text\/event-stream/);
  const reader=res.body.getReader(),decoder=new TextDecoder();
  let n=0,buffer='';
  void(async()=>{
    for(;;){
      const next=await reader.read();if(next.done)return;
      buffer+=decoder.decode(next.value,{stream:true}).replace(/\r/g,'');
      const frames=buffer.split('\n\n');buffer=frames.pop()??'';
      for(const frame of frames){
        const data=frame.split('\n').find(line=>line.startsWith('data:'));
        if(data&&JSON.parse(data.slice(5)).kind==='sync')n++;
      }
    }
  })().catch(()=>{});
  const updated=async from=>{
    const start=Date.now();
    while(n<=from&&Date.now()-start<3500)await wait(20);
    assert(n>from,'No scoped realtime event for '+prefix);
  };
  await updated(0);
  return {updated,count:()=>n,close:()=>stop.abort()};
}
const ownerEmail='customer03@dopmart.vn';
const owner=(await call('/customer/login','POST',{email:ownerEmail,password:seededPassword(ownerEmail)})).token;
const admin=(await call('/auth/login','POST',{email:process.env.ADMIN_EMAIL,password:process.env.ADMIN_PASSWORD})).accessToken;
const [buyer,member,unrelated]=await Promise.all([account('Buyer'),account('Member'),account('Other seller')]);
const beforeOwner=await feed(owner);
try {
  const [buyerEvents,ownerEvents,staffEvents,memberEvents,otherEvents]=await Promise.all([
    connected('/commerce',buyer),connected('/commerce',owner),connected('/admin',admin),
    connected('/commerce',member),connected('/commerce',unrelated),
  ]);
  // The existing unrelated member stream occupies one slot. Four additional
  // tabs are permitted, the sixth is rejected, and disconnect releases capacity.
  const extraStreams=await Promise.all(Array.from({length:4},()=>connected('/commerce',unrelated)));
  try {
    const refused=await fetch(root+'/commerce/notifications/events',{
      signal:AbortSignal.timeout(5000),headers:{Authorization:'Bearer '+unrelated,Accept:'text/event-stream'},
    });
    assert.equal(refused.status,429,'Sixth stream for the same owner must be rejected');
    await refused.body?.cancel();
    extraStreams.pop().close();
    await wait(300);
    const replacement=await connected('/commerce',unrelated);
    replacement.close();
    console.log('PASS scoped SSE cap and capacity release on disconnect.');
  } finally { for(const stream of extraStreams)stream.close(); }
  async function add(sku,unit){return call('/commerce/cart/'+sku,'PUT',{unitId:unit,quantity:1},buyer);}
  async function checkout(groupPath='',opts={}){
    const pre='/commerce'+groupPath;
    const reviewed=await call(pre+'/quote','POST',opts,buyer);
    const body={...opts,...address,reviewToken:reviewed.reviewToken,expectedTotal:reviewed.total,key:randomUUID()};
    const result=await call(pre+'/checkout','POST',body,buyer);
    assert.equal((await call(pre+'/checkout','POST',body,buyer)).id,result.id);
    return result;
  }
  function sellerPart(order){return order.sellerOrders.find(p=>p.partnerStoreId===shop);}
  const notifyFor=order=>'/my-store?order='+sellerPart(order).id;
  await add(sellerSku,sellerUnit); await add(dopSku,dopUnit);
  const baseline=[buyerEvents.count(),ownerEvents.count(),staffEvents.count(),otherEvents.count()];
  const mixed=await checkout('',{code:'DOP10',sellerVoucherCodes:{[shop]:'XECHIEU2K'}});
  await Promise.all([buyerEvents.updated(baseline[0]),ownerEvents.updated(baseline[1]),staffEvents.updated(baseline[2])]);
  await wait(120);
  assert.equal(otherEvents.count(),baseline[3]);
  assert.equal((await feed(buyer)).filter(x=>x.kind==='order_placed'&&x.href==='/orders?order='+mixed.id).length,1);
  const notification=(await feed(owner)).filter(x=>x.kind==='seller_order_placed'&&x.href===notifyFor(mixed));
  assert.equal(notification.length,1);
  assert.doesNotMatch(notification[0].body,/0900000099|Địa chỉ riêng|SKU|7\.000|DOP Mart/);
  assert.equal(beforeOwner.filter(x=>x.href===notifyFor(mixed)).length,0);
  assert.equal((await feed(admin,true)).filter(n=>n.kind==='order_placed'&&n.href==='/orders?order='+mixed.id).length,1);
  assert.equal((await feed(unrelated)).filter(n=>n.href===notifyFor(mixed)).length,0);
  const ownerHistory=await call('/commerce/notifications/history?kind=order','GET',undefined,owner);
  assert(ownerHistory.items.some(n=>n.id===notification[0].id));
  assert.equal(mixed.status,'pending');

  const staffStatus=(id,status,expectedStatus)=>call('/admin/orders/'+id,'PATCH',{status,expectedStatus},admin);
  const sellerStatus=(p,status,expectedStatus)=>call('/seller/orders/'+p.id,'PATCH',{status,expectedStatus},owner);
  const part=sellerPart(mixed);
  await staffStatus(mixed.id,'confirmed','pending');
  let b=buyerEvents.count();
  await staffStatus(mixed.id,'shipping','confirmed');
  await buyerEvents.updated(b);
  await staffStatus(mixed.id,'completed','shipping');
  await sellerStatus(part,'confirmed','pending');
  b=buyerEvents.count();
  await sellerStatus(part,'shipping','confirmed');
  await buyerEvents.updated(b);
  await call('/seller/orders/'+part.id,'PATCH',{status:'shipping',expectedStatus:'confirmed'},owner,409);
  const mixedFeed=(await feed(buyer)).filter(n=>n.href==='/orders?order='+mixed.id);
  assert.deepEqual(mixedFeed.filter(n=>n.kind===shipping).map(n=>n.title).sort(),['DOP Mart đang giao','Quầy Xế Chiều Demo đang giao'].sort());
  assert.equal(mixedFeed.filter(n=>n.kind==='order_shipping').length,0);
  assert.equal(mixedFeed.filter(n=>n.kind==='order_completed').length,0);
  await sellerStatus(part,'completed','shipping');
  assert((await feed(buyer)).some(n=>n.kind==='order_completed'&&n.href==='/orders?order='+mixed.id));
  const staffRead=await call('/admin/orders/'+mixed.id,'GET',undefined,admin);
  assert(staffRead.partialFulfillment);
  assert.deepEqual(staffRead.items.map(i=>i.productId),[dopSku]);
  assert.equal(staffRead.total,63630);

  const partnerNotice = async (order, isGroup = false) => {
    const ref = "Mã đơn #…" + order.id.slice(-8) + ".";
    const notices=(await feed(admin,true)).filter(n=>n.body?.endsWith(ref));
    assert.equal(notices.length,1);
    const [n]=notices;
    assert.equal(n.kind,'partner_order_placed');
    assert.equal(n.title,isGroup?'Gian hàng liên kết có đơn nhóm mới':'Gian hàng liên kết có đơn mới');
    assert.equal(n.href,null);
    assert.match(n.body,/DOP Mart chỉ theo dõi/);
    assert.doesNotMatch(n.body,/0900000099|Địa chỉ riêng/);
    assert.equal((await feed(buyer)).filter(n=>n.kind==='order_placed'&&n.href==='/orders?order='+order.id).length,1);
    assert.equal((await feed(owner)).filter(n=>n.kind==='seller_order_placed'&&n.href===notifyFor(order)).length,1);
  };
  let adminBellCount=staffEvents.count();
  await add(sellerSku,sellerUnit);
  const solo=await checkout();
  await staffEvents.updated(adminBellCount);
  await partnerNotice(solo);
  await call('/admin/orders/'+solo.id,'GET',undefined,admin,404);
  await sellerStatus(sellerPart(solo),'cancelled','pending');
  assert(!(await feed(buyer)).some(n=>n.kind===shipping&&n.href==='/orders?order='+solo.id));
  assert((await feed(buyer)).some(n=>n.kind==='order_cancelled'&&n.href==='/orders?order='+solo.id));
  assert(!(await feed(buyer)).some(n=>n.kind===partialCancel&&n.href==='/orders?order='+solo.id));

  const onlySellerGroup=await call('/commerce/group-orders','POST',{name:'QA nhóm chỉ có món gian hàng',durationMinutes:30},buyer);
  const onlySellerRoom='/group-orders/'+onlySellerGroup.id;
  await call('/commerce'+onlySellerRoom+'/items/'+sellerSku,'PUT',{unitId:sellerUnit,quantity:1},buyer);
  await call('/commerce'+onlySellerRoom+'/ready','POST',{},buyer);
  adminBellCount=staffEvents.count();
  const sellerGroupOrder=await checkout(onlySellerRoom);
  await staffEvents.updated(adminBellCount);
  await partnerNotice(sellerGroupOrder,true);
  await call('/admin/orders/'+sellerGroupOrder.id,'GET',undefined,admin,404);
  await sellerStatus(sellerPart(sellerGroupOrder),'cancelled','pending');

  const group=await call('/commerce/group-orders','POST',{name:'QA giao từng quầy',durationMinutes:30},buyer);
  const room='/group-orders/'+group.id;
  await call('/commerce/group-orders/join','POST',{inviteCode:group.inviteCode},member);
  await call('/commerce'+room+'/items/'+sellerSku,'PUT',{unitId:sellerUnit,quantity:1},buyer);
  await call('/commerce'+room+'/items/'+dopSku,'PUT',{unitId:dopUnit,quantity:1},member);
  await call('/commerce'+room+'/ready','POST',{},member);
  await call('/commerce'+room+'/ready','POST',{},buyer);
  let mb=memberEvents.count();
  const groupOrder=await checkout(room);
  await memberEvents.updated(mb);
  const groupPart=sellerPart(groupOrder);
  await sellerStatus(groupPart,'confirmed','pending');
  mb=memberEvents.count();
  await sellerStatus(groupPart,'shipping','confirmed');
  await memberEvents.updated(mb);
  const inRoom=(await feed(member)).find(x=>x.kind===shipping);
  assert.equal(inRoom.href,'/group-order/'+group.inviteCode);
  const buyerLink=(await feed(buyer)).find(x=>x.kind===shipping&&x.href==='/orders?order='+groupOrder.id);
  assert(buyerLink);
  mb=memberEvents.count();
  b=buyerEvents.count();
  await staffStatus(groupOrder.id,'cancelled','pending');
  await Promise.all([memberEvents.updated(mb),buyerEvents.updated(b)]);
  await call('/admin/orders/'+groupOrder.id,'PATCH',{status:'cancelled',expectedStatus:'pending'},admin,409);
  assert.equal((await call('/commerce'+room,'GET',undefined,member)).order.status,'shipping');
  const cancelTargets=[[buyer,'/orders?order='+groupOrder.id],[member,'/group-order/'+group.inviteCode]];
  for (const [audience,href] of cancelTargets) {
    const notices=(await feed(audience)).filter(n=>n.kind===partialCancel&&n.href===href);
    assert.equal(notices.length,1);
    assert.match(notices[0].body,/DOP Mart đã hủy và không thu tiền/);
  }
  assert(!(await feed(unrelated)).some(n=>n.kind===partialCancel));
  await sellerStatus(groupPart,'completed','shipping');
  const groupRead=(await call('/commerce'+room,'GET',undefined,member)).order;
  assert.equal(groupRead.status,'completed');
  assert.deepEqual(groupRead.sellerOrders.map(p=>p.status),['cancelled','completed']);
  assert.equal((await feed(owner)).filter(x=>x.kind==='seller_order_placed'&&x.href===notifyFor(groupOrder)).length,1);
  // Ranking is per delivered slice, never inferred from the containing checkout's status.
  const fresh=await call('/seller/products','POST',{name:'Xếp hạng thử',category:'dry',unit:'Gói',price:19000,active:true},owner);
  const baseUnit=fresh.units.find(u=>u.isDefault);
  assert(baseUnit?.id&&baseUnit.multiplier===1&&baseUnit.name===fresh.baseUnit);
  await call('/seller/products/'+fresh.id+'/stock','POST',{key:randomUUID(),delta:5,reason:'Dữ liệu thử'},owner);
  await add(fresh.id,baseUnit.id);await add(dopSku,dopUnit);
  const notDelivered=await checkout();
  for(const [next,last] of [['confirmed','pending'],['shipping','confirmed'],['completed','shipping']])await staffStatus(notDelivered.id,next,last);
  await sellerStatus(sellerPart(notDelivered),'cancelled','pending');
  const closedByCancellation=(await feed(buyer)).filter(n=>n.href==='/orders?order='+notDelivered.id);
  assert.equal(closedByCancellation.filter(n=>n.kind===partialCancel).length,1);
  assert.match(closedByCancellation.find(n=>n.kind===partialCancel).body,/Các phần còn lại đã giao/);
  assert(!closedByCancellation.some(n=>n.kind==='order_completed'));
  // A newly listed product stays on the new shelf even after a sale.
  const listing=async()=> (await call('/products')).find(row=>row.id===fresh.id);
  assert.equal((await listing()).salesRank,null,'Canceled merchandise is not a sale.');
  await add(fresh.id,baseUnit.id);await add(dopSku,dopUnit);
  const independent=await checkout();
  for(const [next,last] of [['confirmed','pending'],['shipping','confirmed'],['completed','shipping']])await sellerStatus(sellerPart(independent),next,last);
  const delivered=await listing();
  assert.equal(delivered.homeShelf,'new');
  assert.ok(Number.isInteger(delivered.salesRank) && delivered.salesRank>0,'Delivered slice counts even while another seller is pending.');
  console.log('PASS exact seller base unit; catalog ranking excludes canceled slices and recognizes independently delivered slices.');
  console.log('PASS real SSE: buyer + seller + DOP inbox scoped; mixed, seller-only, group, retries, independent shipping and cancellation.');
} finally {
  for(const controller of aborters)controller.abort();
}
