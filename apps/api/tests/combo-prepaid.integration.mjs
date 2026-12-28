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
assert.equal((await wallet()).cards.length,0);
await post('/admin/prepaid/purchases/'+purchase.id+'/confirm',{paymentReference:'QA-'+randomUUID()},staff);
const discountedCard=()=>wallet().then(w=>w.cards.find(c=>c.purchaseId===purchase.id));
assert.equal((await discountedCard()).balance,200000);
assert.equal((await discountedCard()).fullPriceOnly,true);
const productId='combo:combo-demo-nang-luong';
const item=encodeURIComponent(productId);
await ok('/commerce/cart/'+item,{method:'PUT',token,body:{quantity:1}});
const restricted=await post('/commerce/quote',{productIds:[productId],usePrepaid:true},token);
assert.equal(restricted.total,53400);assert.equal(restricted.prepaid.applied,0);assert.equal(restricted.amountDue,53400);
const ineligible=await request('/commerce/checkout',{method:'POST',token,body:{key:randomUUID(),recipient:'Gift QA',phone:'0900000000',address:'QA Office',payment:'cod',productIds:[productId],usePrepaid:true,expectedTotal:restricted.total,expectedPrepaidAmount:0,expectedAmountDue:restricted.total,reviewToken:restricted.reviewToken}});
assert.equal(ineligible.status,400);assert.equal(ineligible.body.code,'PREPAID_NO_ELIGIBLE');
assert.equal((await discountedCard()).balance,200000);
await ok('/commerce/cart/sku-04990',{method:'PUT',token,body:{unitId:'unit-04990-can',quantity:4}});
const mixed=await post('/commerce/quote',{productIds:[productId,'sku-04990:unit-04990-can'],usePrepaid:true},token);
assert.equal(mixed.prepaid.applied,50000);assert.equal(mixed.amountDue,53400);
const facePlan=plans.find(p=>p.faceValue===100000&&p.price===100000);
assert.ok(facePlan);
const face=await post('/commerce/prepaid/purchases',{planId:facePlan.id,mode:'self',key:randomUUID()},token);
await post('/admin/prepaid/purchases/'+face.id+'/confirm',{paymentReference:'QA-'+randomUUID()},staff);
const card=()=>wallet().then(w=>w.cards.find(c=>c.purchaseId===face.id));
assert.equal((await card()).fullPriceOnly,false);
assert.equal((await card()).balance,100000);
const both=await post('/commerce/quote',{productIds:[productId,'sku-04990:unit-04990-can'],usePrepaid:true},token);
assert.equal(both.prepaid.applied,103400);assert.equal(both.amountDue,0);
const quote=await post('/commerce/quote',{productIds:[productId],usePrepaid:true},token);
assert.equal(quote.total,53400);
assert.equal(quote.prepaid.applied,53400);
const body={key:randomUUID(),recipient:'Combo QA',phone:'0900000000',address:'QA Office',payment:'cod',
 usePrepaid:true,expectedTotal:quote.total,expectedPrepaidAmount:quote.prepaid.applied,expectedAmountDue:quote.amountDue,
 reviewToken:quote.reviewToken,productIds:[productId]};
const stale = await request('/commerce/checkout',{method:'POST',token,
  body:{...body,expectedPrepaidAmount:quote.prepaid.applied-1}});
assert.equal(stale.status,409);
assert.equal((await card()).balance,100000);
assert.equal((await ok('/commerce/orders',{token})).length,0);
const [order, retry] = await Promise.all([
  post('/commerce/checkout',body,token),
  post('/commerce/checkout',body,token),
]);
assert.equal(order.id,retry.id);
assert.equal((await ok('/commerce/orders',{token})).filter(o=>o.checkoutKey===body.key).length,1);
assert.equal(order.prepaidAmount,53400);assert.equal(order.amountDue,0);
assert.equal((await card()).balance,46600);
assert.equal((await post('/commerce/checkout',body,token)).id,order.id);
assert.equal((await discountedCard()).balance,200000);
await ok('/commerce/cart/sku-04990',{method:'PUT',token,body:{unitId:'unit-04990-can',quantity:0}});
const group=await post('/commerce/group-orders',{name:'Combo QA',durationMinutes:30},token);
const room='/commerce/group-orders/'+group.id;
await ok(room+'/items/'+item,{method:'PUT',token,body:{quantity:1}});
await post(room+'/close',{},token);
const groupQuote=await post(room+'/quote',{},token);
assert.equal(groupQuote.total,53400);
const g=await post(room+'/checkout',{key:randomUUID(),recipient:'Group Combo QA',phone:'0900000000',
 address:'QA Office',payment:'cod',expectedTotal:groupQuote.total,reviewToken:groupQuote.reviewToken},token);
assert.equal((await card()).balance,46600);
const grouped=(await ok('/commerce/orders',{token})).find(x=>x.id===(g.orderId??g.id));
assert.equal(grouped.total,53400);
assert.equal(grouped.prepaidAmount,0);
console.log('PASS discounted Gift excludes combo; full-face Gift covers combo; group stays COD');

const cancel = () => request('/admin/orders/'+order.id, {method:'PATCH',token:staff,
  body:{status:'cancelled',expectedStatus:'pending'}});
assert.equal((await cancel()).status,200);
assert.notEqual((await cancel()).status,200);
assert.equal((await card()).balance,100000);
assert.equal((await post('/commerce/checkout',body,token)).id,order.id);
assert.equal((await card()).balance,100000);
console.log('PASS stale combo quote, simultaneous retries, one debit, one refund and replay after cancellation');

assert.equal((await discountedCard()).balance,200000);
