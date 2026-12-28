// Run only against a freshly seeded, disposable local QA database and its API.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import pg from 'pg';
const database = new URL(process.env.DATABASE_URL);
assert.equal(process.env.DOP_VOUCHER_FIXTURE, '1');
assert.equal(database.hostname, '127.0.0.1');
assert.match(database.pathname, /^\/dopmart_qa_/);
const base = new URL(process.env.DOP_VOUCHER_API);
assert.equal(base.hostname, '127.0.0.1');
const db = new pg.Client({connectionString: database.href});
let token;
async function request(path, method='GET', body, errorCode, auth=token) {
  const res = await fetch(base.href.replace(/\/$/,'')+path,{method,headers:{
    'Content-Type':'application/json',...(auth?{Authorization:'Bearer '+auth}:{})
  },body:body===undefined?undefined:JSON.stringify(body)});
  const data=await res.json();
  if(errorCode){assert.ok([400,409].includes(res.status),JSON.stringify(data));assert.equal(data.code,errorCode);assert.ok(data.message);return data}
  assert.ok(res.ok,method+' '+path+': '+res.status+' '+JSON.stringify(data));return data;
}
const quote=(body,error)=>request('/commerce/quote','POST',body,error);
const credentials={name:'Voucher QA',email:randomUUID()+'@example.test',password:'fixture-'+randomUUID()};
await db.connect();
try {
  await request('/customer/register','POST',credentials);
  ({token}=await request('/customer/login','POST',credentials));
  await request('/commerce/cart/sku-04990','PUT',{unitId:'unit-04990-can',quantity:10});
  const raw=await quote({});
  assert.equal(raw.appliedVoucherCode,null);
  assert.equal(raw.discount,0);
  const suggestion=await quote({includeVoucherRecommendation:true});
  assert.ok(suggestion.voucherRecommendation, JSON.stringify({raw,suggestion}));
  const best=await quote({autoVoucher:true});
  assert.equal(best.appliedVoucherCode,suggestion.voucherRecommendation.code);
  assert.equal(best.discount,suggestion.voucherRecommendation.discount);
  const explicit=await quote({code:'DOP10',autoVoucher:true});
  assert.equal(explicit.appliedVoucherCode,'DOP10');
  assert.equal((await quote({autoVoucher:false})).discount,0);
  assert.equal((await quote({autoVoucher:true})).appliedVoucherCode,best.appliedVoucherCode);
  for(const [code,error] of [
    ['DOES-NOT-EXIST','VOUCHER_NOT_FOUND'],['DEMOHETHAN','VOUCHER_EXPIRED'],
    ['DEMOSAPMO','VOUCHER_NOT_STARTED'],['DEMOTAMNGUNG','VOUCHER_PAUSED'],
    ['DEMOHETLUOT','VOUCHER_EXHAUSTED'],
  ])await quote({code},error);
  await db.query('INSERT INTO "Promotion" (id,code,kind,value,minimum,"quantityLimit",active) VALUES ($1,$2,$3,$4,$5,0,true)',[randomUUID(),'QA-MILLION','fixed',1000000,raw.subtotal+1000000]);
  const minimum=await quote({code:'QA-MILLION'},'VOUCHER_MINIMUM_NOT_MET');
  assert.equal(minimum.shortfall,1000000);
  // The DOP voucher cannot gain value from a separate seller's items.
  await request('/commerce/cart/sku-00355','PUT',{unitId:'unit-00355-box',quantity:10});
  const mixed=await quote({autoVoucher:true});
  assert.equal(mixed.appliedVoucherCode,best.appliedVoucherCode);
  assert.equal(mixed.discount,best.discount);
  assert.ok(mixed.sellerOrders.some(s=>s.partnerStoreId && s.discount===0));
  const partnerOnly=await quote({productIds:['sku-00355:unit-00355-box'],autoVoucher:true});
  assert.equal(partnerOnly.appliedVoucherCode,null);
  assert.equal(partnerOnly.discount,0);
  await quote({productIds:['sku-00355:unit-00355-box'],code:'DOP10'},'VOUCHER_SCOPE');
  await request('/commerce/cart/sku-00355','PUT',{unitId:'unit-00355-box',quantity:0});
  await request('/commerce/cart/demo-seller-poca-68','PUT',{unitId:'demo-seller-poca-68-unit',quantity:1});
  const both=await quote({autoVoucher:true,sellerVoucherCodes:{'gian-hang-demo-tu-giao':'XECHIEU2K'}});
  assert.equal(both.appliedVoucherCode,best.appliedVoucherCode);
  assert.equal(both.discount,best.discount+2000);
  assert.equal(both.sellerOrders.find(s=>s.partnerStoreId==='gian-hang-demo-tu-giao').voucherCode,'XECHIEU2K');
  await request('/commerce/cart/demo-seller-poca-68','PUT',{unitId:'demo-seller-poca-68-unit',quantity:0});
  const group=await request('/commerce/group-orders','POST',{durationMinutes:30,name:'Voucher QA'});
  const path='/commerce/group-orders/'+group.id;
  await request(path+'/ready','POST',{});
  const groupBest=await request(path+'/quote','POST',{autoVoucher:true});
  assert.equal(groupBest.appliedVoucherCode,best.appliedVoucherCode);
  assert.equal(groupBest.discount,best.discount);
  const groupRemoved=await request(path+'/quote','POST',{autoVoucher:false});
  assert.equal(groupRemoved.appliedVoucherCode,null);
  assert.equal(groupRemoved.discount,0);
  const restored=await request(path+'/quote','POST',{autoVoucher:true});
  await request(path+'/checkout','POST',{key:randomUUID(),recipient:'QA',phone:'0900000000',address:'QA',payment:'cod',code:restored.appliedVoucherCode,expectedTotal:restored.total,reviewToken:restored.reviewToken});
  const {rows}=await db.query('SELECT "promotionCode",discount FROM "Order" WHERE "customerId"=(SELECT id FROM "Customer" WHERE email=$1)',[credentials.email]);
  assert.ok(rows.some(r=>r.promotionCode===restored.appliedVoucherCode&&r.discount===restored.discount));
  await request('/commerce/cart/sku-04990','PUT',{unitId:'unit-04990-pack',quantity:1});
  const checkout=await quote({autoVoucher:true});
  const ordered=await request('/commerce/checkout','POST',{key:randomUUID(),recipient:'QA',phone:'0900000000',address:'QA',payment:'cod',code:checkout.appliedVoucherCode||undefined,expectedTotal:checkout.total,reviewToken:checkout.reviewToken});
  assert.equal(ordered.total,checkout.total);
  console.log('PASS quote auto, removal, manual override, restore, six structured errors, group quote and persisted order, personal checkout');

  // The admin opens the form before the last use. Usage changes do not edit the terms.
  const {accessToken}=await request('/auth/login','POST',{
    email:process.env.ADMIN_EMAIL,password:process.env.ADMIN_PASSWORD,
  },undefined,null);
  const admin=(path,method,body)=>request('/admin/'+path,method,body,undefined,accessToken);
  const code='QA-'+randomUUID().slice(0,8).toUpperCase();
  await request('/commerce/cart/sku-04990','PUT',{unitId:'unit-04990-can',quantity:3});
  const basket={productIds:['sku-04990:unit-04990-can']};
  const {subtotal}=await quote(basket);
  assert.ok(subtotal>1500);
  const expected={kind:'fixed',value:1500,active:true,quantityLimit:1,minimum:subtotal,startsAt:null,endsAt:null};
  const {id}=await admin('promotions','POST',{code,...expected});
  const toggle=async active=>{
    const updated=await admin('promotions/'+code,'PATCH',{id,expected,changes:{active}});
    expected.active=active;
    return updated.usedCount;
  };
  const visible=async()=> (await request('/promotions')).some(p=>p.code===code);
  const offer=await quote({...basket,code});
  assert.equal(offer.discount,1500);
  const payload={...basket,code,key:randomUUID(),recipient:'QA',phone:'0900000000',address:'QA',
    payment:'cod',expectedTotal:offer.total,reviewToken:offer.reviewToken};
  const sale=await request('/commerce/checkout','POST',payload);
  assert.equal((await request('/commerce/checkout','POST',payload)).id,sale.id);
  assert.equal(await toggle(false),1);
  assert.equal(await toggle(true),1);
  assert.equal(await visible(),false);
  await admin('orders/'+sale.id,'PATCH',{status:'cancelled',expectedStatus:'pending'});
  assert.equal(await toggle(false),0);
  assert.equal(await toggle(true),0);
  assert.equal(await visible(),true);
  await request('/commerce/cart/sku-04990','PUT',{unitId:'unit-04990-can',quantity:3});
  const renewed=await quote({...basket,code});
  const delivered=await request('/commerce/checkout','POST',{
    ...payload,key:randomUUID(),expectedTotal:renewed.total,reviewToken:renewed.reviewToken,
  });
  let expectedStatus='pending';
  for(const status of ['confirmed','shipping','completed']){
    await admin('orders/'+delivered.id,'PATCH',{status,expectedStatus});
    expectedStatus=status;
  }
  const range=new URLSearchParams({from:new Date(Date.now()-3600000).toISOString(),
    to:new Date(Date.now()+3600000).toISOString(),format:'workbook-data'});
  const report=await admin('reports/revenue?'+range,'GET');
  assert.ok(!report.rows.some(row=>row.id===sale.id));
  const recorded=report.rows.filter(row=>row.promotionCode===code);
  assert.deepEqual(recorded.map(row=>[row.id,row.merchandiseDiscount,row.netMerchandiseRevenue]),
    [[delivered.id,1500,subtotal-1500]]);
  console.log('PASS cancelled order excluded, restored voucher used once and delivered net revenue reconciled');
  console.log('PASS minimum met exactly, one use on retry, admin usage and public availability after last use and cancellation');
} finally {await db.end()}
