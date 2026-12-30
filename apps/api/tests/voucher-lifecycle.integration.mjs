// Run only against a freshly seeded, disposable local QA database and its API.
import assert from 'node:assert/strict';
import {randomUUID,randomBytes} from 'node:crypto';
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

  // Three codes share the same per-account Vietnam calendar allowance.
  const today=new Date(Math.floor((Date.now()+7*3600000)/86400000)*86400000-7*3600000);
  const startsAt=today.toISOString(),endsAt=new Date(+today+3*86400000).toISOString();
  const campaign='qa-opening-'+randomUUID(), codeA='QA-'+randomUUID().slice(0,8), codeB='QA-'+randomUUID().slice(0,8);
  const codes=[codeA,codeB].map(s=>s.toUpperCase());
  const draft={kind:'fixed',value:4000,minimum:0,quantityLimit:0,active:false,startsAt:null,endsAt:null};
  const ids=[randomUUID(),randomUUID()];
  for(let i=0;i<2;i++)await db.query('INSERT INTO "Promotion"(id,code,kind,value,minimum,"quantityLimit",active,"dailyAccountGroup") VALUES ($1,$2,$3,$4,$5,$6,$7,$8)',[ids[i],codes[i],draft.kind,draft.value,draft.minimum,0,false,campaign]);
  const update=(i,expected,changes,error)=>request('/admin/promotions/'+codes[i],'PATCH',{id:ids[i],expected,changes},error,accessToken);
  await update(0,draft,{active:true},'VOUCHER_CAMPAIGN_CONFIGURATION');
  const valid={...draft,active:true,quantityLimit:5,startsAt,endsAt};
  const changes={active:true,quantityLimit:5,startsAt,endsAt};
  await update(0,draft,changes);
  const tomorrow=new Date(+today+86400000).toISOString(), fourth=new Date(+today+4*86400000).toISOString();
  await update(1,draft,{...changes,startsAt:tomorrow,endsAt:fourth},'VOUCHER_CAMPAIGN_WINDOW');
  await update(1,draft,changes);
  await request('/commerce/cart/sku-04990','PUT',{unitId:'unit-04990-can',quantity:3});
  const first=await quote({...basket,code:codes[0]});
  const firstPayload={...payload,code:codes[0],key:randomUUID(),expectedTotal:first.total,reviewToken:first.reviewToken};
  const firstSale=await request('/commerce/checkout','POST',firstPayload);
  assert.equal((await request('/commerce/checkout','POST',firstPayload)).id,firstSale.id);
  const snapshot=await db.query('SELECT "promotionDailyAccountGroup" FROM "Order" WHERE id=$1',[firstSale.id]);
  assert.equal(snapshot.rows[0].promotionDailyAccountGroup,campaign);
  await request('/commerce/cart/sku-04990','PUT',{unitId:'unit-04990-can',quantity:3});
  await quote({...basket,code:codes[1]},'VOUCHER_DAILY_LIMIT');
  assert.ok(!codes.includes((await quote({...basket,autoVoucher:true})).appliedVoucherCode));
  const groupAgain=await request('/commerce/group-orders','POST',{durationMinutes:30,name:'Daily voucher QA'});
  const gp='/commerce/group-orders/'+groupAgain.id;
  await request(gp+'/ready','POST',{});
  await request(gp+'/quote','POST',{code:codes[1]},'VOUCHER_DAILY_LIMIT');
  await db.query(`UPDATE "Order" SET "createdAt"=$1::timestamptz AT TIME ZONE 'UTC' WHERE id=$2`,[new Date(+today-1).toISOString(),firstSale.id]);
  assert.equal((await quote({...basket,code:codes[1]})).discount,4000);
  await db.query(`UPDATE "Order" SET "createdAt"=$1::timestamptz AT TIME ZONE 'UTC' WHERE id=$2`,[new Date(+today+1).toISOString(),firstSale.id]);
  await admin('orders/'+firstSale.id,'PATCH',{status:'cancelled',expectedStatus:'pending'});
  const groupReview=await request(gp+'/quote','POST',{code:codes[1]});
  assert.equal(groupReview.discount,4000);
  const groupOrder=await request(gp+'/checkout','POST',{key:randomUUID(),recipient:'QA',phone:'0900000000',address:'QA',payment:'cod',code:codes[1],expectedTotal:groupReview.total,reviewToken:groupReview.reviewToken});
  await request('/commerce/cart/sku-04990','PUT',{unitId:'unit-04990-can',quantity:3});
  await quote({...basket,code:codes[0]},'VOUCHER_DAILY_LIMIT');
  const used=await db.query(`SELECT count(*)::int n FROM "Order" WHERE "promotionDailyAccountGroup"=$1 AND status<>'cancelled' AND discount>0`,[campaign]);
  assert.equal(used.rows[0].n,1);
  await request('/commerce/guest/quote','POST',{key:randomBytes(32).toString('hex'),code:codes[0]},'VOUCHER_LOGIN_REQUIRED',null);
  for (const route of ['quote', 'checkout']) {
    await request('/commerce/guest/'+route,'POST',{
      key:randomBytes(32).toString('hex'),sellerVoucherCodes:{shop:codes[0]}
    },'VOUCHER_LOGIN_REQUIRED',null);
  }
  const second={name:'Concurrent voucher QA',email:randomUUID()+'@example.test',password:'fixture-'+randomUUID()};
  await request('/customer/register','POST',second);
  ({token}=await request('/customer/login','POST',second));
  await request('/commerce/cart/sku-04990','PUT',{unitId:'unit-04990-can',quantity:3});
  const personalQuote=await quote({...basket,code:codes[0]});
  const concurrentGroup=await request('/commerce/group-orders','POST',{durationMinutes:30,name:'Parallel voucher QA'});
  const cp='/commerce/group-orders/'+concurrentGroup.id;
  await request(cp+'/ready','POST',{});
  const concurrentQuote=await request(cp+'/quote','POST',{code:codes[1]});
  const orderBody={recipient:'QA',phone:'0900000000',address:'QA',payment:'cod'};
  const outcomes=await Promise.all([
    [ '/commerce/checkout', {...basket,...orderBody,key:randomUUID(),code:codes[0],expectedTotal:personalQuote.total,reviewToken:personalQuote.reviewToken}],
    [cp+'/checkout',{...orderBody,key:randomUUID(),code:codes[1],expectedTotal:concurrentQuote.total,reviewToken:concurrentQuote.reviewToken}],
  ].map(async ([path,body])=>{
    const res=await fetch(base.href.replace(/\/$/,'')+path,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:JSON.stringify(body)});
    return {status:res.status,data:await res.json()};
  }));
  assert.equal(outcomes.filter(o=>o.status<300).length,1,JSON.stringify(outcomes));
  assert.equal((await db.query(`SELECT count(*)::int n FROM "Order" WHERE "customerId"=(SELECT id FROM "Customer" WHERE email=$1) AND "promotionDailyAccountGroup"=$2 AND status<>'cancelled'`,[second.email,campaign])).rows[0].n,1);
  console.log('PASS simultaneous personal and group checkout across different codes, one successful persisted use');
  console.log('PASS opening quota/date activation, common schedule, cross-code personal/group, auto skip, replay, Vietnam midnight, cancellation releases, guest gate');
  // Approved non-stacking policy: actual sale unit and source combo, not full basket.
  const policyCustomer={name:'Voucher scope QA',email:randomUUID()+'@example.test',password:'fixture-'+randomUUID()};
  await request('/customer/register','POST',policyCustomer);
  ({token}=await request('/customer/login','POST',policyCustomer));
  const regular='sku-04990:unit-04990-can', discountedPack='sku-04990:unit-04990-pack';
  const combo='combo:combo-demo-nang-luong';
  await db.query('UPDATE "ProductUnit" SET "oldPrice"=price+10000 WHERE id=$1',['unit-04990-pack']);
  await request('/commerce/cart/sku-04990','PUT',{unitId:'unit-04990-can',quantity:4});
  await request('/commerce/cart/sku-04990','PUT',{unitId:'unit-04990-pack',quantity:1});
  await request('/commerce/cart/'+encodeURIComponent(combo),'PUT',{quantity:1});
  const onlyRegular=await quote({productIds:[regular],code:'DOP10'});
  assert.deepEqual([onlyRegular.voucherEligibleSubtotal,onlyRegular.discount,onlyRegular.total],[50000,5000,45000]);
  const excluded=[combo,discountedPack];
  const ineligible=await quote({productIds:excluded,autoVoucher:true,includeVoucherRecommendation:true});
  assert.equal(ineligible.voucherEligibleSubtotal,0);
  assert.equal(ineligible.discount,0);
  assert.equal(ineligible.appliedVoucherCode,null);
  assert.equal(ineligible.voucherRecommendation,null);
  const rejected=await quote({productIds:excluded,code:'DOP10'},'VOUCHER_MINIMUM_NOT_MET');
  assert.deepEqual([rejected.eligibleSubtotal,rejected.shortfall],[0,50000]);
  const mixedIds=[regular,...excluded];
  const scopeQuote=await quote({productIds:mixedIds,code:'DOP10'});
  assert.deepEqual([scopeQuote.subtotal,scopeQuote.voucherEligibleSubtotal,scopeQuote.discount,scopeQuote.total],[174100,50000,5000,169100]);
  const autoRegular=await quote({productIds:[regular],autoVoucher:true});
  const autoMixed=await quote({productIds:mixedIds,autoVoucher:true});
  assert.equal(autoMixed.discount,autoRegular.discount);
  assert.equal(autoMixed.appliedVoucherCode,autoRegular.appliedVoucherCode);
  const rec=await quote({productIds:mixedIds,includeVoucherRecommendation:true});
  assert.equal(rec.voucherRecommendation.discount,autoRegular.discount);
  assert.equal(rec.voucherRecommendation.total,rec.total-autoRegular.discount);
  // A fixed coupon cannot consume value from excluded rows, even with minimum=0.
  const capCode='QA-CAP-'+randomUUID().slice(0,8).toUpperCase();
  await db.query('INSERT INTO "Promotion"(id,code,kind,value,minimum,active,"quantityLimit") VALUES ($1,$2,$3,$4,0,true,0)',[randomUUID(),capCode,'fixed',60000]);
  const capped=await quote({productIds:mixedIds,code:capCode});
  assert.equal(capped.discount,50000);
  await quote({productIds:excluded,code:capCode},'VOUCHER_NO_BENEFIT');
  await db.query('UPDATE "Promotion" SET active=false WHERE code=$1',[capCode]);
  const mixedPayload={...payload,key:randomUUID(),productIds:mixedIds,code:'DOP10',expectedTotal:scopeQuote.total,reviewToken:scopeQuote.reviewToken};
  const order=await request('/commerce/checkout','POST',mixedPayload);
  assert.equal(order.total,169100);
  assert.equal((await request('/commerce/checkout','POST',mixedPayload)).id,order.id);
  await admin('orders/'+order.id,'PATCH',{expectedStatus:'pending',status:'cancelled'});
  // The identical policy must hold when moving from a personal basket to the group cart.
  await request('/commerce/cart/sku-04990','PUT',{unitId:'unit-04990-can',quantity:4});
  await request('/commerce/cart/sku-04990','PUT',{unitId:'unit-04990-pack',quantity:1});
  await request('/commerce/cart/'+encodeURIComponent(combo),'PUT',{quantity:1});
  const scopeGroup=await request('/commerce/group-orders','POST',{name:'Voucher scope group QA',durationMinutes:30});
  const scopePath='/commerce/group-orders/'+scopeGroup.id;
  await request(scopePath+'/ready','POST',{});
  const teamQuote=await request(scopePath+'/quote','POST',{code:'DOP10'});
  assert.deepEqual([teamQuote.subtotal,teamQuote.voucherEligibleSubtotal,teamQuote.discount,teamQuote.total],[174100,50000,5000,169100]);
  const teamAuto=await request(scopePath+'/quote','POST',{autoVoucher:true});
  assert.equal(teamAuto.discount,autoRegular.discount);
  const teamPayload={key:randomUUID(),recipient:'QA',phone:'0900000000',address:'QA',payment:'cod',code:'DOP10',expectedTotal:teamQuote.total,reviewToken:teamQuote.reviewToken};
  const teamOrder=await request(scopePath+'/checkout','POST',teamPayload);
  assert.equal(teamOrder.total,169100);
  assert.equal((await request(scopePath+'/checkout','POST',teamPayload)).id,teamOrder.id);
  await admin('orders/'+teamOrder.id,'PATCH',{expectedStatus:'pending',status:'cancelled'});
  console.log('PASS full-price DOP voucher scope: selected regular unit only, same SKU discounted pack, combo, minimum, manual/auto, recommendation, discount cap, replay/cancel and group');
  // The order was placed in December but delivered exactly at midnight in Vietnam.
  // Use the disposable order only, leaving its amounts and promotion untouched.
  const midnight='2025-12-31T17:00:00.000Z';
  await db.query(`UPDATE "Order" SET "createdAt"='2025-12-31 16:59:59.999',
    "completedAt"=$1::timestamp WHERE id=$2`,[midnight,delivered.id]);
  for(const [from,to,included] of [
    ['2025-12-30T17:00:00.000Z',midnight,false],
    [midnight,'2026-01-01T17:00:00.000Z',true],
  ]){
    const workbook=await admin('reports/revenue?'+new URLSearchParams({from,to,format:'workbook-data'}),'GET');
    const dashboard=await admin('dashboard?'+new URLSearchParams({from,to,chartFrom:from,chartTo:to}),'GET');
    // The operation screen filters by placement, the financial screen by delivery.
    const orders=await admin('orders/worklist?'+new URLSearchParams({
      from,to,channel:'all',status:'completed',page:'1',q:delivered.id,
    }),'GET');
    assert.equal(orders.rows.some(row=>row.id===delivered.id),!included);
    const matches=workbook.rows.filter(row=>row.id===delivered.id);
    assert.equal(matches.length,Number(included));
    if(included){
      assert.equal(matches[0].recognizedAt,midnight);
      assert.equal(matches[0].netMerchandiseRevenue,subtotal-1500);
    }
    for(const [key,value] of Object.entries(workbook.summary)) assert.equal(dashboard[key],value,key);
    assert.equal(dashboard.dailyCompletedOrders.length,workbook.total);
    assert.equal(dashboard.dailyCompletedOrders.filter(row=>row.createdAt===midnight).length,Number(included));
  }
  console.log('PASS Vietnam midnight at year-end: discounted order counted once by delivery across workbook and dashboard');
} finally {await db.end()}
