// Run only against a freshly seeded disposable loopback QA database and its API.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import pg from 'pg';
const url=new URL(process.env.DATABASE_URL),base=new URL(process.env.DOP_VOUCHER_API);
assert.equal(process.env.DOP_VOUCHER_FIXTURE,'1');assert.equal(url.hostname,'127.0.0.1');assert.match(url.pathname,/^\/dopmart_qa_/);assert.equal(base.hostname,'127.0.0.1');
const db=new pg.Client(url.href);await db.connect();
const q=(sql,params=[])=>db.query(sql,params);
const req=async(path,method='GET',body,token)=>{
 const res=await fetch(base.href.replace(/\/$/,'')+path,{method,headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},...(body===undefined?{}:{body:JSON.stringify(body)})});
 return {status:res.status,data:await res.json()};
};
const ok=async(...args)=>{const r=await req(...args);assert.ok(r.status<300,args[0]+' '+r.status+' '+JSON.stringify(r.data));return r.data;};
const fail=async(status,...args)=>{const r=await req(...args);assert.equal(r.status,status,args[0]+' '+JSON.stringify(r.data));return r.data;};
const account=async(name)=>{const p={name,email:randomUUID()+'@example.test',password:'fixture-'+randomUUID()};const c=await ok('/customer/register','POST',p);return {id:c.id,token:(await ok('/customer/login','POST',p)).token};};
const delivery={recipient:'Wallet QA',phone:'0900000000',address:'Tầng QA',payment:'cod'};
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const code='SAME-'+randomUUID().slice(0,8).toUpperCase();
const endsAt=new Date(Date.now()+600000).toISOString();
async function createDop(code,value=1000,expiry=null){
 await q(`INSERT INTO "Promotion"(id,code,kind,value,minimum,active,"endsAt") VALUES($1,$2,'fixed',$3,0,true,$4::timestamptz AT TIME ZONE 'UTC')`,[randomUUID(),code,value,expiry]);
}
try{
 const staff=(await ok('/auth/login','POST',{email:process.env.ADMIN_EMAIL,password:process.env.ADMIN_PASSWORD})).accessToken;
 const buyer=await account('Buyer voucher'),other=await account('Other account');
 async function shop(name,value){
  const owner=await account(name),id='qa-voucher-'+randomUUID().slice(0,8);
  await ok('/seller/register','POST',{id,name,operationsContact:'QA'},owner.token);
  await ok('/admin/partner-stores/'+id+'/status','PATCH',{status:'ACTIVE',expectedStatus:'PENDING'},staff);
  const p=await ok('/seller/products','POST',{name:'Món '+name,category:'dry',unit:'Gói',price:20000,active:true,units:[{name:'Gói',multiplier:1,price:20000,isDefault:true}]},owner.token);
  await ok('/seller/products/'+p.id+'/stock','POST',{delta:12,reason:'QA',key:randomUUID()},owner.token);
  const v=await ok('/seller/vouchers','POST',{code,kind:'fixed',value,minimum:0,quantityLimit:0,endsAt,active:true},owner.token);
  return {owner,id,p,v};
 }
 const a=await shop('Gian A',2000),b=await shop('Gian B',3000);
 await createDop(code,1000,endsAt);
 const catalog=token=>ok('/commerce/partner-voucher-catalog','GET',undefined,token);
 const dopCatalog=token=>ok('/commerce/voucher-catalog','GET',undefined,token).then(r=>r.offers);
 const save=(id,t)=>ok('/commerce/saved-partner-vouchers/'+id,'PUT',undefined,t);
 const remove=(id,t)=>ok('/commerce/saved-partner-vouchers/'+id,'DELETE',undefined,t);
 const publicOffers=(await catalog()).filter(x=>x.code===code);assert.equal(publicOffers.length,2);assert.deepEqual(new Set(publicOffers.map(x=>x.issuerName)),new Set(['Gian A','Gian B']));
 await ok('/commerce/saved-vouchers/'+code,'PUT',undefined,buyer.token);
 await save(a.v.id,buyer.token);await save(b.v.id,buyer.token);await save(b.v.id,buyer.token);
 assert.equal((await catalog(buyer.token)).filter(x=>x.code===code&&x.saved).length,2);
 assert.equal((await dopCatalog(buyer.token)).find(x=>x.code===code).saved,true);
 assert.equal((await catalog(other.token)).filter(x=>x.code===code&&x.saved).length,0);
 await remove(a.v.id,buyer.token);await remove(a.v.id,buyer.token);
 assert.equal((await catalog(buyer.token)).find(x=>x.id===b.v.id).saved,true);assert.equal((await catalog(buyer.token)).find(x=>x.id===a.v.id).saved,false);
 await save(a.v.id,buyer.token);
 console.log('PASS anonymous discovery, three issuer-identical codes save independently, account isolation and idempotent remove.');
 for(let i=0;i<26;i++){const c='CAP-'+randomUUID().slice(0,8).toUpperCase();await createDop(c);await ok('/commerce/saved-vouchers/'+c,'PUT',undefined,buyer.token);}
 const capDop='CAP-LAST-'+randomUUID().slice(0,8).toUpperCase();await createDop(capDop);
 const capPartner=await ok('/seller/vouchers','POST',{code:'CAP-ANOTHER',kind:'fixed',value:1000,minimum:0,active:true},a.owner.token);
 const race=await Promise.all([req('/commerce/saved-vouchers/'+capDop,'PUT',undefined,buyer.token),req('/commerce/saved-partner-vouchers/'+capPartner.id,'PUT',undefined,buyer.token)]);
 assert.equal(race.filter(r=>r.status<300).length,1);assert.equal(race.filter(r=>r.status===409&&r.data.code==='VOUCHER_WALLET_LIMIT').length,1);
 console.log('PASS one combined 30-slot cap under simultaneous DOP and GHLK saves.');
 const notices=async()=> (await ok('/commerce/notifications','GET',undefined,buyer.token)).items.filter(x=>x.kind==='voucher_expiring'&&x.body.includes(code));
 for(let i=0;i<68&&(await notices()).length<3;i++)await delay(1000);
 const reminders=await notices();assert.equal(reminders.length,3);
 assert.ok(reminders.some(x=>x.href==='/account?tab=vouchers&partnerVoucher='+a.v.id));
 assert.ok(reminders.some(x=>x.href==='/account?tab=vouchers&partnerVoucher='+b.v.id));
 console.log('PASS three issuer-distinct reminders from real scheduled API worker.');
 const set=async(t,p,unitId,quantity)=>ok('/commerce/cart/'+p,'PUT',{unitId,quantity},t);
 async function fill(t){await set(t,'sku-04990','unit-04990-can',4);await set(t,a.p.id,a.p.units[0].id,1);await set(t,b.p.id,b.p.units[0].id,1);}
 await fill(buyer.token);
 const opts={code,sellerVoucherCodes:{[a.id]:code,[b.id]:code}};
 const quote=body=>ok('/commerce/quote','POST',body,buyer.token);
 const all=await quote(opts);assert.equal(all.discount,6000);
 assert.deepEqual(Object.fromEntries(all.sellerOrders.map(p=>[p.partnerStoreId??'DOP',p.discount])),{DOP:1000,[a.id]:2000,[b.id]:3000});
 const setExpiry=(id,expired)=>q(`UPDATE "PartnerVoucher" SET "endsAt"=CASE WHEN $2 THEN NOW()-interval '1 second' ELSE NULL END WHERE id=$1`,[id,expired]);
 await setExpiry(a.v.id,true);
 const submit=(opts,quote)=>({...delivery,key:randomUUID(),...opts,expectedTotal:quote.total,reviewToken:quote.reviewToken});
 const expired=await fail(400,'/commerce/checkout','POST',submit(opts,all),buyer.token);
 assert.equal(expired.code,'VOUCHER_EXPIRED');assert.equal(expired.sellerStoreId,a.id);assert.match(expired.message,/Gian A/);
 assert.equal((await catalog(buyer.token)).find(p=>p.id===a.v.id).status,'expired');
 const cleared={code,sellerVoucherCodes:{[b.id]:code}};
 const left=await quote(cleared);assert.equal(left.discount,4000);
 await setExpiry(a.v.id,false);
 const r=await quote(opts),order=await ok('/commerce/checkout','POST',submit(opts,r),buyer.token);
 assert.equal(order.discount,6000);
 assert.equal((await catalog(buyer.token)).find(p=>p.id===a.v.id).status,'used');
 assert.equal((await catalog(buyer.token)).find(p=>p.id===b.v.id).status,'used');
 assert.equal((await dopCatalog(buyer.token)).find(p=>p.code===code).status,'used');
 const part=order.sellerOrders.find(p=>p.partnerStoreId===a.id);
 await ok('/seller/orders/'+part.id,'PATCH',{status:'cancelled',expectedStatus:'pending'},a.owner.token);
 assert.equal((await catalog(buyer.token)).find(p=>p.id===a.v.id).status,'available');
 assert.equal((await catalog(buyer.token)).find(p=>p.id===b.v.id).status,'used');
 assert.equal((await dopCatalog(buyer.token)).find(p=>p.code===code).status,'used');
 console.log('PASS three scoped discounts; A expires at checkout, only A removed for re-quote; cancelling only A restores only A.');
 await fill(other.token);
 const group=await ok('/commerce/group-orders','POST',{durationMinutes:30,name:'QA 3 issuers'},other.token);
 const path='/commerce/group-orders/'+group.id;
 await ok(path+'/ready','POST',{},other.token);
 const gr=await ok(path+'/quote','POST',opts,other.token);assert.equal(gr.discount,6000);
 await setExpiry(a.v.id,true);
 const ge=await fail(400,path+'/checkout','POST',submit(opts,gr),other.token);assert.equal(ge.sellerStoreId,a.id);
 const fresh=await ok(path+'/quote','POST',cleared,other.token);assert.equal(fresh.discount,4000);
 const placed=await ok(path+'/checkout','POST',submit(cleared,fresh),other.token);
 assert.equal(placed.discount,4000);assert.equal(placed.total,fresh.total);
 assert.deepEqual(Object.fromEntries(placed.sellerOrders.map(p=>[p.partnerStoreId??'DOP',p.discount])),{DOP:1000,[a.id]:0,[b.id]:3000});
 console.log('PASS group checkout with three issuers, expiry rejected with exact shop identifier and valid other discounts preserved.');
}finally{await db.end();}
