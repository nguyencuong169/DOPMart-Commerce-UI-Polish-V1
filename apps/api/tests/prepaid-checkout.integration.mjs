// Standalone integration; use a freshly seeded, disposable PostgreSQL/API.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
const db=new URL(process.env.DATABASE_URL);
const base=new URL(process.env.DOP_PREPAID_API);
assert.equal(process.env.DOP_PREPAID_FIXTURE,'1');
assert.equal(db.hostname,'127.0.0.1');
assert.match(db.pathname,/^\/dopmart_qa_/);
assert.equal(base.hostname,'127.0.0.1');
const report=readFileSync(new URL('../../../TEST_LOGIN_ACCOUNTS.generated.md',import.meta.url),'utf8');
assert.ok(report.includes('DB: '+db.pathname.slice(1)+'.'));
const adminRow=report.split('\n').find(line=>line.startsWith('| SUPER_ADMIN |'));
const [adminEmail,adminPassword]=Array.from(adminRow.matchAll(/`([^`]+)`/g),m=>m[1]);
async function request(path,options={}){
  const response=await fetch(base.href.replace(/\/$/,'')+path,{method:options.method??'GET',
    headers:{'Content-Type':'application/json',...(options.token?{Authorization:'Bearer '+options.token}:{})},
    body:options.body===undefined?undefined:JSON.stringify(options.body)});
  return {status:response.status,body:await response.json()};
}
async function ok(path,options){const r=await request(path,options);
  assert.ok(r.status>=200&&r.status<300,path+' -> '+r.status+' '+JSON.stringify(r.body));return r.body;}
const post=(path,body,token)=>ok(path,{method:'POST',body,token});
const credentials={name:'Kiểm thử thẻ',email:randomUUID()+'@example.test',password:'QA-'+randomUUID()};
const {accessToken:staff}=await post('/auth/login',{email:adminEmail,password:adminPassword});
await post('/customer/register',credentials);
const {token}=await post('/customer/login',credentials);
const plans=await ok('/commerce/prepaid/plans');
const plan=plans.find(p=>p.faceValue===200000&&p.price===190000);
assert.ok(plan);
const purchase=await post('/commerce/prepaid/purchases',{planId:plan.id,mode:'self',key:randomUUID()},token);
assert.equal(purchase.status,'PENDING');
const wallet=()=>ok('/commerce/prepaid',{token});
const notices=async()=> (await ok('/commerce/notifications',{token})).items;
const orderNotice=async(id,kind)=> (await notices()).filter(n=>n.href==='/orders?order='+id&&n.kind===kind);
const fmt=n=>n.toLocaleString('vi-VN')+'đ';
assert.equal((await wallet()).cards.length,0);
await post('/admin/prepaid/purchases/'+purchase.id+'/confirm',{paymentReference:'QA-'+randomUUID()},staff);
const card=()=>wallet().then(w=>w.cards.find(c=>c.purchaseId===purchase.id));
assert.equal((await card()).balance,200000);
const unsupported=await request('/commerce/group-orders/fixture-group/quote',{method:'POST',token,body:{usePrepaid:true}});
assert.equal(unsupported.status,400);assert.match(unsupported.body.message,/đơn cá nhân/);
assert.equal((await card()).balance,200000);
const dop=['sku-04990','unit-04990-can'];
const dop2=['sku-07617','unit-07617-can'];
const store=['demo-seller-poca-68','demo-seller-poca-68-unit'];
const put=([sku,unitId],quantity)=>ok('/commerce/cart/'+sku,{method:'PUT',body:{unitId,quantity},token});
const query=(opts={})=>post('/commerce/quote',{usePrepaid:true,...opts},token);
const buy=(quote,opts={})=>({key:randomUUID(),recipient:'Khách thử',phone:'0900000000',address:'Văn phòng QA',
  payment:'cod',usePrepaid:true,expectedTotal:quote.total,expectedPrepaidAmount:quote.prepaid.applied,expectedAmountDue:quote.amountDue,
  reviewToken:quote.reviewToken,...opts});
const buyNow=body=>request('/commerce/checkout',{method:'POST',token,body});
const cancel=id=>request('/admin/orders/'+id,{method:'PATCH',token:staff,body:{status:'cancelled',expectedStatus:'pending'}});
await put(dop,8);await put(store,1);
const sellerOnly=await query({productIds:[store.join(':')]});
assert.equal(sellerOnly.prepaid.applied,0);assert.equal(sellerOnly.amountDue,sellerOnly.total);
const promos={code:'DOP10',sellerVoucherCodes:{'gian-hang-demo-tu-giao':'XECHIEU2K'}};
const voucherOnlyBasket={productIds:[dop.join(':')],code:'DOP10',usePrepaid:false};
const voucherOnlyQuote=await query(voucherOnlyBasket);
const voucherBody=buy(voucherOnlyQuote,voucherOnlyBasket);
const voucherOrder=await post('/commerce/checkout',voucherBody,token);
assert.equal((await post('/commerce/checkout',voucherBody,token)).id,voucherOrder.id);
assert.equal(voucherOrder.amountDue,voucherOnlyQuote.total);
assert.equal(voucherOrder.prepaidAmount,0);
assert.equal(voucherOrder.promotionCode,'DOP10');
assert.ok(voucherOrder.discount>0);
assert.equal((await card()).balance,200000);
assert.equal((await cancel(voucherOrder.id)).status,200);
await put(dop,8);
const falseQuote=await query({...promos,usePrepaid:false});
assert.equal(falseQuote.prepaid.applied,0);
assert.equal(falseQuote.amountDue,falseQuote.total);
assert.ok(falseQuote.discount>0);
// Only DOP changes. The partner's COD stays fixed while the debit increases.
await put(dop,7);
const stale=await query();
await put(dop,8);
const requireReview=async body=>{
  const rejected=await buyNow(body);
  assert.equal(rejected.status,409);
  assert.equal(rejected.body.code,'CHECKOUT_REVIEW_REQUIRED');
};
await requireReview(buy(stale));
const mixed=await query();
assert.equal(mixed.amountDue,stale.amountDue);
assert.ok(mixed.amountDue>0 && mixed.prepaid.applied>stale.prepaid.applied);
assert.notEqual(mixed.reviewToken,stale.reviewToken);
const dopPart=mixed.sellerOrders.find(p=>p.partnerStoreId===null);
const sellerPart=mixed.sellerOrders.find(p=>p.partnerStoreId!==null);
assert.equal(mixed.discount,0);
assert.equal(mixed.prepaid.applied,dopPart.subtotal);
assert.equal(mixed.amountDue,sellerPart.total);
for(const forbidden of [{code:'DOP10'},{autoVoucher:true},{sellerVoucherCodes:promos.sellerVoucherCodes},promos]){
  const attemptedQuote=await request('/commerce/quote',{method:'POST',token,body:{usePrepaid:true,...forbidden}});
  assert.equal(attemptedQuote.status,400);assert.equal(attemptedQuote.body.code,'PREPAID_VOUCHER_EXCLUSIVE');
  const attemptedOrder=await buyNow(buy(mixed,forbidden));
  assert.equal(attemptedOrder.status,400);assert.equal(attemptedOrder.body.code,'PREPAID_VOUCHER_EXCLUSIVE');
}
assert.equal((await card()).balance,200000);
assert.equal((await wallet()).entries.filter(e=>e.kind==='DEBIT').length,0);
// Change one field at a time so amount checks cannot mask a stale token.
for(const mismatch of [{reviewToken:stale.reviewToken},{expectedTotal:stale.total},
  {expectedPrepaidAmount:stale.prepaid.applied},{expectedAmountDue:mixed.amountDue+1}])
  await requireReview(buy(mixed,mismatch));
const orderIds=async()=> (await ok('/commerce/orders',{token})).map(o=>o.id).sort();
assert.deepEqual(await orderIds(),[voucherOrder.id]);
assert.equal((await wallet()).entries.filter(e=>e.kind==='DEBIT').length,0);
assert.equal((await card()).balance,200000);
const requestBody=buy(mixed);
const [order,duplicate]=await Promise.all([
  post('/commerce/checkout',requestBody,token),post('/commerce/checkout',requestBody,token),
]);
assert.equal(duplicate.id,order.id);
assert.equal(order.prepaidAmount,mixed.prepaid.applied);
assert.equal(order.total,mixed.total);
assert.equal(order.amountDue,sellerPart.total);
assert.equal(order.promotionCode,null);
assert.equal((await card()).balance,200000-order.prepaidAmount);
assert.equal((await post('/commerce/checkout',requestBody,token)).id,order.id);
assert.equal((await card()).balance,200000-order.prepaidAmount);
assert.deepEqual(await orderIds(),[voucherOrder.id,order.id].sort());
assert.deepEqual((await wallet()).entries.filter(e=>e.kind==='DEBIT').map(e=>[e.orderId,e.amount]),
  [[order.id,-mixed.prepaid.applied]]);
console.log('PASS renewed quote, concurrent duplicate and retry', {
  cod:mixed.amountDue,previousDebit:stale.prepaid.applied,debit:order.prepaidAmount,orderCount:1,debitCount:1,
});
const placed=await orderNotice(order.id,'order_placed');
assert.equal(placed.length,1);
assert.ok(placed[0].body.includes(fmt(order.prepaidAmount)));
assert.ok(placed[0].body.includes(fmt(200000-order.prepaidAmount)));
assert.ok(placed[0].body.includes(fmt(order.amountDue)));
const staffPlaced=(await ok('/admin/notifications',{token:staff})).items.find(n=>n.href==='/orders?order='+order.id);
assert.match(staffPlaced.body,/DOP Mart không cần thu thêm/,'do not tell staff to collect another seller’s COD');
const adminView=await ok('/admin/orders/'+order.id,{token:staff});
assert.equal(adminView.total,dopPart.total);
assert.equal(adminView.amountDue,0);
assert.equal(adminView.prepaidAmount,order.prepaidAmount);
assert.equal((await cancel(order.id)).status,200);
assert.notEqual((await cancel(order.id)).status,200);
const returned=(await ok('/commerce/orders',{token})).find(row=>row.id===order.id);
assert.equal(returned.prepaidRefunded,order.prepaidAmount);
assert.equal(returned.remainingAmountDue,sellerPart.total);
assert.equal((await card()).balance,200000);
const ledger=(await wallet()).entries.filter(row=>row.orderId===order.id);
assert.deepEqual(ledger.map(e=>[e.kind,e.amount]).sort((a,b)=>a[0].localeCompare(b[0])),
  [['DEBIT',-order.prepaidAmount],['REFUND',order.prepaidAmount]]);
assert.deepEqual(ledger.map(e=>[e.kind,e.balanceAfter]).sort((a,b)=>a[0].localeCompare(b[0])),
  [['DEBIT',200000-order.prepaidAmount],['REFUND',200000]]);
const restoredNotice=await orderNotice(order.id,'order_fulfillment_cancelled');
assert.equal(restoredNotice.length,1);
assert.match(restoredNotice[0].body,/Đã hoàn/);
assert.ok(restoredNotice[0].body.includes(fmt(order.prepaidAmount)));
assert.ok(restoredNotice[0].body.includes(fmt(200000)));

await put(dop,8);
const direct=await query();
const full=await post('/commerce/checkout',buy(direct),token);
assert.equal(full.payment,'prepaid');assert.equal(full.amountDue,0);
// Two staff screens act on the same pending order. A stale action must never refund twice.
const changeFull=(status,expectedStatus)=>request('/admin/orders/'+full.id,{
  method:'PATCH',token:staff,body:{status,expectedStatus},
});
const [confirmResult,cancelResult]=await Promise.all([
  changeFull('confirmed','pending'),cancel(full.id),
]);
assert.deepEqual([confirmResult.status,cancelResult.status].sort(),[200,409]);
const customerFull=async()=>(await ok('/commerce/orders',{token})).find(row=>row.id===full.id);
if(confirmResult.status===200){
  assert.equal((await customerFull()).status,'confirmed');
  assert.equal((await card()).balance,200000-full.prepaidAmount);
  assert.equal((await changeFull('cancelled','confirmed')).status,200);
}
assert.equal((await cancel(full.id)).status,409);
assert.equal((await changeFull('confirmed','pending')).status,409);
const cancelledFull=await customerFull();
assert.equal(cancelledFull.status,'cancelled');
assert.equal(cancelledFull.prepaidRefunded,full.prepaidAmount);
assert.equal((await card()).balance,200000);
const fullEntries=(await wallet()).entries.filter(e=>e.orderId===full.id);
assert.deepEqual(fullEntries.map(e=>[e.kind,e.amount]).sort((a,b)=>a[0].localeCompare(b[0])),
  [['DEBIT',-full.prepaidAmount],['REFUND',full.prepaidAmount]]);
assert.equal((await orderNotice(full.id,'order_cancelled')).length,1);
console.log('PASS concurrent confirm/cancel, stale actions rejected, one refund and notification, customer history');
// Two different, individually affordable disjoint baskets cannot consume more than one balance.
await put(dop,8);await put(dop2,10);
const baskets=[dop,dop2].map(ids=>({productIds:[ids.join(':')]}));
const quotes=await Promise.all(baskets.map(query));
assert.ok(quotes[0].prepaid.applied+quotes[1].prepaid.applied>200000);
const attempts=await Promise.all(quotes.map((q,i)=>buyNow(buy(q,baskets[i]))));
assert.equal(attempts.filter(r=>r.status===201).length,1,JSON.stringify(attempts));
assert.equal(attempts.filter(r=>r.status===409).length,1);
const won=attempts.find(r=>r.status===201).body;
assert.equal((await card()).balance,200000-won.prepaidAmount);
assert.equal((await cancel(won.id)).status,200);assert.equal((await card()).balance,200000);
const summary=(await ok('/admin/prepaid',{token:staff})).summary;
assert.equal(summary.cashCollected,190000);
assert.equal(summary.faceValueIssued,200000);
assert.equal(summary.unspent,200000);
console.log('PASS prepaid personal and mixed, exclusive Gift/voucher choices and rejection of conflicting quotes/orders, quote mismatch, retry idempotency, two distinct concurrent orders, exact DOP refund, sales vs COD reporting, notifications and balance after each entry');

const restored=await card();
const control=(operation,revision)=>request('/admin/prepaid/cards/'+restored.id+'/control',{
  method:'POST',token:staff,body:{operation,revision,reason:'QA after order refund'}});
assert.equal((await control('freeze',restored.revision)).status,201);
assert.equal((await control('reverse',restored.revision+1)).status,400);
assert.equal((await card()).balance,200000);
assert.equal((await control('resume',restored.revision+1)).status,201);
console.log('PASS reversal refused after a refunded debit');

// Spend the remaining balance over two orders; the final order is split between thẻ and COD.
await put(dop,5);
const dopBasket={productIds:[dop.join(':')]};
const firstQuote=await query(dopBasket);
const first=await post('/commerce/checkout',buy(firstQuote,dopBasket),token);
const prior=(await card()).balance;
assert.ok(prior>0 && first.amountDue===0);
await put(dop,16);
const lastQuote=await query(dopBasket);
assert.equal(lastQuote.prepaid.applied,prior);
assert.ok(lastQuote.amountDue>0);
const last=await post('/commerce/checkout',buy(lastQuote,dopBasket),token);
assert.equal((await card()).balance,0);
const lastNotice=await orderNotice(last.id,'order_placed');
assert.equal(lastNotice.length,1);
assert.ok(lastNotice[0].body.includes(fmt(prior)));
assert.ok(lastNotice[0].body.includes(fmt(last.amountDue)));
assert.match(lastNotice[0].body,/Đã dùng hết số dư/);
const history=await ok('/commerce/prepaid/cards/'+restored.id,{token});
assert.equal(history.card.balance,0);
assert.equal(history.entries[0].balanceAfter,0);
assert.equal(history.entries.find(e=>e.orderId===first.id).balanceAfter,prior);
assert.equal((await cancel(last.id)).status,200);
assert.equal((await card()).balance,prior);
assert.equal((await cancel(first.id)).status,200);
assert.equal((await card()).balance,200000);
console.log('PASS split final payment, order notification exact amounts, exhausted and restored ledger');
