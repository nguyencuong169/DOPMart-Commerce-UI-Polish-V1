import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import pg from 'pg';
const url=new URL(process.env.DATABASE_URL);
assert.equal(url.hostname,'127.0.0.1');assert.match(url.pathname,/^\/dopmart_qa_/);assert.equal(process.env.DOP_VOUCHER_FIXTURE,'1');
const base=process.env.DOP_VOUCHER_API;assert.equal(new URL(base).hostname,'127.0.0.1');const db=new pg.Client({connectionString:url.href});await db.connect();
const q=(s,v)=>db.query(s,v); let count=0;
async function call(p,m='GET',body,token,expected){
 const r=await fetch(base+p,{method:m,headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:body===undefined?undefined:JSON.stringify(body)});
 const data=await r.json();if(expected!==undefined)assert.equal(r.status,expected,p+' '+JSON.stringify(data));else assert.ok(r.ok,p+' '+r.status+' '+JSON.stringify(data));count++;return {status:r.status,data};
}
async function buyer(){
 const b={name:'Voucher QA',email:randomUUID()+'@example.test',password:'QA-'+randomUUID()};
 await call('/customer/register','POST',b);const {data}=await call('/customer/login','POST',b);const id=(await q('SELECT id FROM "Customer" WHERE email=$1',[b.email])).rows[0].id;
 return {id,token:data.token};
}
const code=()=> 'QA-'+randomUUID().slice(0,8).toUpperCase();
async function seed(k,extra={}){const {value=1000,minimum=0,limit=0,accountLimit=1,active=true,start=null,end=null}=extra;await q('INSERT INTO "Promotion"(id,code,kind,value,minimum,"quantityLimit",active,"startsAt","endsAt","accountLimit") VALUES($1,$2,$3,$4,$5,$6,$7,$8::timestamptz AT TIME ZONE \'UTC\',$9::timestamptz AT TIME ZONE \'UTC\',$10)',[randomUUID(),k,'fixed',value,minimum,limit,active,start?.toISOString()??null,end?.toISOString()??null,accountLimit]);}
const save=(t,k,expected)=>call('/commerce/saved-vouchers/'+encodeURIComponent(k),'PUT',undefined,t,expected);
const del=(t,k)=>call('/commerce/saved-vouchers/'+encodeURIComponent(k),'DELETE',undefined,t);
const wallet=async t=>(await call('/commerce/saved-vouchers','GET',undefined,t)).data;
const catalog=async t=>(await call('/commerce/voucher-catalog','GET',undefined,t)).data.offers;
const cart=(t,n=2)=>call('/commerce/cart/sku-04990','PUT',{unitId:'unit-04990-can',quantity:n},t);
const quote=async(t,body)=>(await call('/commerce/quote','POST',body,t)).data;
const checkout=(t,body,expected)=>call('/commerce/checkout','POST',body,t,expected);
const delivery={recipient:'Voucher QA',phone:'0900000000',address:'QA office',payment:'cod'};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const start=new Date(Date.now()-1000), expires=ms=>new Date(Date.now()+ms);
try{
 const a=await buyer(), codes=Array.from({length:31},code);
 for(const k of codes)await seed(k);
 for(const k of codes.slice(0,29))await save(a.token,k);
 const saveOutcomes=await Promise.all(codes.slice(29).map(k=>fetch(base+'/commerce/saved-vouchers/'+k,{method:'PUT',headers:{Authorization:'Bearer '+a.token}})));
 assert.equal(saveOutcomes.filter(r=>r.ok).length,1);assert.equal(saveOutcomes.filter(r=>r.status===409).length,1);
 const returned=await wallet(a.token);assert.equal(returned.length,30);
 const all=(await catalog(a.token)).filter(x=>x.saved);assert.equal(all.length,30);
 const existing=returned[0].promotionCode, rejected=codes.find(k=>!returned.some(r=>r.promotionCode===k));
 await save(a.token,existing);await save(a.token,rejected,409);
 // Expiration frees a live slot but preserves the saved history.
 await q(`UPDATE "Promotion" SET "endsAt"=NOW()-interval '1 second' WHERE code=$1`,[existing]);
 await save(a.token,rejected);assert.equal((await wallet(a.token)).length,31);
 assert.equal((await catalog(a.token)).find(r=>r.code===existing).status,'expired');
 await del(a.token,existing);await del(a.token,existing);assert.equal((await wallet(a.token)).length,30);
 console.log('PASS concurrent saves cap at 30; expired history remains visible; idempotent save/remove');
 const b=await buyer();
 assert.equal((await wallet(b.token)).length,0);
 const ended=code(),paused=code(),scheduled=code(); await seed(ended,{end:new Date(Date.now()-1000)});await seed(paused,{active:false});await seed(scheduled,{start:expires(50000)});
 for(const k of [ended,paused,scheduled,'DOES-NOT-EXIST'])await save(b.token,k,404);
 await cart(b.token);
 const x=code(),end=expires(3000);await seed(x,{start,end});await save(b.token,x);const review=await quote(b.token,{code:x});
 assert.equal(review.discount,1000);
 await sleep(Math.max(0,+end-Date.now()+250));
 const fail=await checkout(b.token,{...delivery,key:randomUUID(),code:x,expectedTotal:review.total,reviewToken:review.reviewToken},400);
 assert.equal(fail.data.code,'VOUCHER_EXPIRED');assert.match(fail.data.message,/hết hạn/);
 assert.equal((await q('SELECT count(*)::int n FROM "Order" WHERE "customerId"=$1',[b.id])).rows[0].n,0);
 assert.ok((await wallet(b.token)).some(r=>r.promotionCode===x));
 assert.equal((await catalog(b.token)).find(r=>r.code===x).status,'expired');
 assert.ok(!(await call('/promotions')).data.some(r=>r.code===x));
 const c=await buyer();assert.ok(!(await catalog(c.token)).some(r=>r.code===x));
 const notices=(await call('/commerce/notifications','GET',undefined,b.token)).data.items;

 console.log('PASS real clock personal quote→expiry→checkout rejects VOUCHER_EXPIRED; zero orders, saved expired status, public offer hidden');
 const gp=(await call('/commerce/group-orders','POST',{durationMinutes:30,name:'Expiry group QA'},b.token)).data;
 const path='/commerce/group-orders/'+gp.id;await call(path+'/ready','POST',{},b.token);
 const y=code(),end2=expires(3000);await seed(y,{start,end:end2});await save(b.token,y);const gr=(await call(path+'/quote','POST',{code:y},b.token)).data;
 await sleep(Math.max(0,+end2-Date.now()+250));const gfail=await call(path+'/checkout','POST',{...delivery,code:y,key:randomUUID(),expectedTotal:gr.total,reviewToken:gr.reviewToken},b.token,400);
 assert.equal(gfail.data.code,'VOUCHER_EXPIRED');assert.equal((await q('SELECT count(*)::int n FROM "Order" WHERE "customerId"=$1',[b.id])).rows[0].n,0);
 assert.equal((await catalog(b.token)).find(r=>r.code===y).status,'expired');console.log('PASS group quote→expiry→checkout rejects, zero order, expired saved voucher');
 const d=await buyer(),e=await buyer(),last=code();await seed(last,{limit:1,accountLimit:0});await cart(d.token);await cart(e.token);await save(d.token,last);await save(e.token,last);
 const dq=await quote(d.token,{code:last}),eq=await quote(e.token,{code:last});
 const outcomes=await Promise.all([d,e].map(async (who,i)=>{const z=i?eq:dq;const r=await fetch(base+'/commerce/checkout',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+who.token},body:JSON.stringify({...delivery,key:randomUUID(),code:last,expectedTotal:z.total,reviewToken:z.reviewToken})});return {status:r.status,body:await r.json()}}));
 assert.equal(outcomes.filter(r=>r.status<300).length,1);assert.equal(outcomes.filter(r=>r.status===409).length,1);
 assert.equal((await q('SELECT count(*)::int n FROM "Order" WHERE "promotionCode"=$1 AND status<>\'cancelled\'',[last])).rows[0].n,1);
 assert.equal((await catalog(d.token)).find(r=>r.code===last).status,'exhausted');assert.equal((await catalog(e.token)).find(r=>r.code===last).status,'exhausted');
 console.log('PASS global last-use race: one successful checkout + one 409, one persisted redemption, exhausted status in both saved wallets');
 // A normal unrestricted offer is not one-use-per-account.
 const unrestricted=code();await seed(unrestricted,{limit:3,accountLimit:0});const u=await buyer();
 for(let i=0;i<2;i++){await cart(u.token,1);const r=await quote(u.token,{code:unrestricted});await checkout(u.token,{...delivery,key:randomUUID(),code:unrestricted,expectedTotal:r.total,reviewToken:r.reviewToken})}
 assert.equal((await catalog(u.token)).find(r=>r.code===unrestricted).ownUses,2);
 console.log('PASS explicit unrestricted exception can be redeemed twice');
 const limited=code();await seed(limited,{value:18000,accountLimit:1});
 const limitedBuyer=await buyer();await cart(limitedBuyer.token,2);await save(limitedBuyer.token,limited);
 const suggested=await quote(limitedBuyer.token,{autoVoucher:true,includeVoucherRecommendation:true});
 assert.notEqual(suggested.appliedVoucherCode,limited);
 assert.equal(suggested.voucherRecommendation.code,limited);
 assert.equal(suggested.voucherRecommendation.requiresConfirmation,true);
 const selected=await quote(limitedBuyer.token,{code:limited});
 await checkout(limitedBuyer.token,{...delivery,key:randomUUID(),code:limited,expectedTotal:selected.total,reviewToken:selected.reviewToken});
 assert.equal((await catalog(limitedBuyer.token)).find(r=>r.code===limited).status,'used');
 await cart(limitedBuyer.token,1);
 assert.equal((await call('/commerce/quote','POST',{code:limited},limitedBuyer.token,409)).data.code,'VOUCHER_ACCOUNT_LIMIT');
 console.log('PASS limited voucher suggested, explicit consent consumes once, second quote refused');
 // DOP code + partner code apply independently, never cross-discount.
 const mixedBuyer=await buyer();await cart(mixedBuyer.token,4);
 await call('/commerce/cart/demo-seller-poca-68','PUT',{unitId:'demo-seller-poca-68-unit',quantity:1},mixedBuyer.token);
 const splitCode=code();await seed(splitCode,{value:1000});
 const sellerCodes={'gian-hang-demo-tu-giao':'XECHIEU2K'};
 const split=await quote(mixedBuyer.token,{code:splitCode,sellerVoucherCodes:sellerCodes});
 assert.equal(split.sellerOrders.find(p=>!p.partnerStoreId).discount,1000);
 assert.equal(split.sellerOrders.find(p=>p.partnerStoreId).discount,2000);
 assert.equal(split.discount,3000);
 assert.equal((await call('/commerce/quote','POST',{code:splitCode,sellerVoucherCodes:sellerCodes,usePrepaid:true},mixedBuyer.token,400)).data.code,'PREPAID_VOUCHER_EXCLUSIVE');
 // A new reference price marks this partner unit discounted: DOP keeps its own discount,
 // but the partner voucher can no longer discount this line.
 await q('UPDATE "ProductUnit" SET "oldPrice"=price+1000 WHERE id=$1',['demo-seller-poca-68-unit']);
 assert.equal((await call('/commerce/quote','POST',{code:splitCode,sellerVoucherCodes:sellerCodes},mixedBuyer.token,400)).data.code,'VOUCHER_MINIMUM_NOT_MET');
 await q('UPDATE "ProductUnit" SET "oldPrice"=NULL WHERE id=$1',['demo-seller-poca-68-unit']);
 console.log('PASS separate DOP/partner codes, no cross-seller, Gift excludes both; discounted partner line excluded');
 const reminder=code(), reminderBuyer=await buyer();await seed(reminder,{end:expires(600000)});await save(reminderBuyer.token,reminder);
 const reminderCount=async()=> (await q(`SELECT count(*)::int n FROM "CustomerNotification" WHERE "customerId"=$1 AND kind='voucher_expiring' AND body LIKE $2`,[reminderBuyer.id,'%'+reminder+'%'])).rows[0].n;
 for(let i=0;i<68&&!(await reminderCount());i++)await sleep(1000);
 assert.equal(await reminderCount(),1);
 await del(reminderBuyer.token,reminder);await save(reminderBuyer.token,reminder);
 assert.equal(await reminderCount(),1);
 console.log('PASS actual API worker delivered one reminder to the saved owner');
 console.log('PASS policy assertions; HTTP requests '+count);
}finally{await db.end()}
