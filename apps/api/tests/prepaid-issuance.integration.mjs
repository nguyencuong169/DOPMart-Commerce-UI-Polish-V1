// Opt-in only: API and PostgreSQL must point to the same marked disposable fixture.
import assert from 'node:assert/strict';
import { createHash, randomBytes, randomUUID, scryptSync } from 'node:crypto';
import pg from 'pg';

assert.equal(process.env.DOP_PREPAID_FIXTURE,'1');
const database=new URL(process.env.DATABASE_URL), base=new URL(process.env.DOP_PREPAID_API);
assert.equal(database.hostname,'127.0.0.1');
assert.equal(base.hostname,'127.0.0.1');
assert.equal(base.pathname.replace(/\/$/,''),'/api');
assert.match(database.pathname,/^\/dopmart_qa_[a-z0-9_]+$/);
const db=new pg.Client({connectionString:database.href});
const fixtureRef=()=> 'qa-receipt-'+randomUUID();

async function request(token,path,method='GET',body){
  const r=await fetch(base.href.replace(/\/$/,'')+path,{
    method,
    headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},
    body:body===undefined?undefined:JSON.stringify(body),
  });
  return {status:r.status,data:await r.json().catch(()=>null)};
}
async function ok(...args){
  const response=await request(...args);
  assert.ok(response.status>=200&&response.status<300,`${args[2]??'GET'} ${args[1]}: unexpected status ${response.status}`);
  return response.data;
}
async function status(expected,...args){
  const response=await request(...args);
  assert.equal(response.status,expected,`${args[2]??'GET'} ${args[1]}: unexpected status ${response.status}`);
}
async function customer(){
  const payload={name:'Khách thẻ QA',email:randomUUID()+'@example.test',password:'fixture-'+randomUUID()};
  const {id}=await ok(null,'/customer/register','POST',payload);
  const {token}=await ok(null,'/customer/login','POST',payload);
  return {id,token,email:payload.email};
}
async function staff(role){
  const id=randomUUID(), name='Nhân viên QA', email=id+'@example.test';
  const password='random-fixture-'+randomUUID(), salt=randomBytes(16).toString('hex');
  const hash=salt+':'+scryptSync(password,salt,64).toString('hex');
  await db.query('INSERT INTO "Staff" (id,email,name,role,"passwordHash",active) VALUES ($1,$2,$3,$4,$5,true)',[id,email,name,role,hash]);
  const {accessToken}=await ok(null,'/auth/login','POST',{email,password});
  return accessToken;
}
const prefix='/commerce/prepaid', adminPrefix='/admin/prepaid';

await db.connect();
try {
  const {rows:[marker]}=await db.query("SELECT current_database() AS name, obj_description(to_regnamespace('public'),'pg_namespace') AS marker");
  assert.equal(marker.name,database.pathname.slice(1));
  assert.equal(marker.marker,'DOP Mart disposable demo database');
  const {rows:[seed]}=await db.query('SELECT id FROM "Customer" LIMIT 1');
  assert.ok(seed,'Use a fresh db:setup QA database');
  const probe=randomBytes(32).toString('base64url'), hash=createHash('sha256').update(probe).digest('hex');
  await db.query('INSERT INTO "CustomerSession"(hash,"customerId","expiresAt") VALUES ($1,$2,$3)',[hash,seed.id,new Date(Date.now()+60000)]);
  try {assert.equal((await ok(probe,'/commerce/profile')).id,seed.id,'API must point to this fixture');}
  finally {await db.query('DELETE FROM "CustomerSession" WHERE hash=$1',[hash]);}

  const floor=await staff('SALES_STAFF'), admin=await staff('STORE_MANAGER');
  const buyer=await customer(), recipient=await customer(), rival=await customer();
  await status(401,null,prefix);
  await status(401,buyer.token,adminPrefix);
  await status(403,floor,adminPrefix);
  await status(403,floor,adminPrefix+'/plans','POST',{name:'not permitted',faceValue:10,price:10});

  const plans=await ok(null,prefix+'/plans');
  const plan=plans.find(p=>p.id==='demo-prepaid-200');
  assert.deepEqual({face:plan.faceValue,price:plan.price},{face:200000,price:190000});
  assert.ok(plans.some(p=>p.faceValue===300000&&p.price===280000));
  await status(400,admin,adminPrefix+'/plans','POST',{name:'QA invalid',faceValue:1000,price:2000});
  const testPlan=await ok(admin,adminPrefix+'/plans','POST',{name:'QA gói thử',faceValue:1000,price:800});
  await ok(admin,adminPrefix+'/plans/'+testPlan.id,'PATCH',{active:false});
  assert.equal((await ok(null,prefix+'/plans')).some(p=>p.id===testPlan.id),false);
  await status(404,buyer.token,prefix+'/purchases','POST',{planId:testPlan.id,mode:'self',key:randomUUID()});

  const initialSummary=(await ok(admin,adminPrefix)).summary;
  const body={planId:plan.id,mode:'self',key:randomUUID()};
  await status(400,buyer.token,prefix+'/purchases','POST',{...body,price:1});
  const firsts=await Promise.all([ok(buyer.token,prefix+'/purchases','POST',body),ok(buyer.token,prefix+'/purchases','POST',body)]);
  const self=firsts[0];
  assert.equal(firsts[1].id,self.id);
  assert.equal(self.status,'PENDING');
  assert.equal(self.price,190000);
  assert.equal(self.claimCode,undefined);
  assert.deepEqual((await ok(buyer.token,prefix)).cards,[]);
  assert.deepEqual((await ok(admin,adminPrefix)).summary,initialSummary,'pending requests do not credit card or collect cash');
  await status(409,buyer.token,prefix+'/purchases','POST',{...body,mode:'gift'});
  const selfConfirm=adminPrefix+'/purchases/'+self.id+'/confirm';
  await status(403,floor,selfConfirm,'POST',{paymentReference:fixtureRef()});
  const paymentReference=fixtureRef();
  const approvals=await Promise.all([ok(admin,selfConfirm,'POST',{paymentReference}),ok(admin,selfConfirm,'POST',{paymentReference:paymentReference.toUpperCase()})]);
  assert.ok(approvals.every(p=>p.status==='CONFIRMED'&&p.claimed&&p.claimCode===undefined));
  await status(409,admin,selfConfirm,'POST',{paymentReference:fixtureRef()});
  const own=await ok(buyer.token,prefix);
  assert.equal(own.cards.length,1);
  assert.equal(own.cards[0].status,'ACTIVE');
  assert.equal(own.cards[0].balance,200000);
  assert.deepEqual(own.entries.map(e=>[e.kind,e.amount]),[['ISSUE',200000]]);
  assert.equal((await ok(buyer.token,prefix+'/cards/'+own.cards[0].id)).pagination.entryCount,1);
  await status(404,recipient.token,prefix+'/cards/'+own.cards[0].id);
  assert.equal((await ok(admin,adminPrefix+'/cards/'+own.cards[0].id)).card.ownerCustomerId,buyer.id);

  const gift=await ok(buyer.token,prefix+'/purchases','POST',{planId:'demo-prepaid-300',mode:'gift',key:randomUUID()});
  assert.equal(gift.claimCode,undefined);
  const giftConfirm=adminPrefix+'/purchases/'+gift.id+'/confirm';
  await status(409,admin,giftConfirm,'POST',{paymentReference});
  assert.equal((await ok(admin,adminPrefix+'/purchases/'+gift.id)).status,'PENDING');
  await ok(admin,giftConfirm,'POST',{paymentReference:fixtureRef()});
  const staffOverview=await ok(admin,adminPrefix);
  assert.ok(staffOverview.purchases.every(p=>p.claimCode===undefined));
  const buyerWallet=await ok(buyer.token,prefix), code=buyerWallet.purchases.find(p=>p.id===gift.id).claimCode;
  assert.equal(typeof code,'string');
  assert.equal(buyerWallet.cards.length,1,'gift never credits the purchaser');
  assert.deepEqual(await ok(null,prefix+'/claim-preview','POST',{code}),{faceValue:300000});
  await status(404,null,prefix+'/claim-preview','POST',{code:code.slice(0,-1)+(code.at(-1)==='A'?'B':'A')});
  await status(401,null,prefix+'/claim','POST',{code});
  await status(404,buyer.token,prefix+'/claim','POST',{code});
  const claims=await Promise.all([recipient,rival].map(user=>request(user.token,prefix+'/claim','POST',{code})));
  assert.deepEqual(claims.map(c=>c.status).sort(),[201,404]);
  const winner=claims[0].status===201?recipient:rival, loser=winner===recipient?rival:recipient;
  assert.equal((await ok(winner.token,prefix+'/claim','POST',{code})).balance,300000,'winning claimant can retry safely');
  await status(404,loser.token,prefix+'/claim','POST',{code});
  await status(404,null,prefix+'/claim-preview','POST',{code});
  const claimedGift=(await ok(buyer.token,prefix)).purchases.find(p=>p.id===gift.id);
  assert.equal(claimedGift.claimed,true);
  assert.equal(claimedGift.claimCode,undefined);
  assert.equal(claimedGift.ownerCustomerId,undefined);
  assert.equal((await ok(winner.token,prefix)).entries.length,1);
  assert.deepEqual((await ok(admin,adminPrefix)).summary,{
    cashCollected:initialSummary.cashCollected+470000,
    faceValueIssued:initialSummary.faceValueIssued+500000,
    unspent:initialSummary.unspent+500000,
  });
  assert.equal((await db.query('SELECT COUNT(*)::int AS n FROM "AuditLog" WHERE action=$1',['PREPAID_CONFIRM_PAYMENT:'+self.id])).rows[0].n,1);
  console.log('PASS prepaid issuance: guarded admin, price snapshot, no credit until confirmation, duplicate reference rejected, one concurrent self issue/one gift claim, consistent totals and history');
  const root=await staff('SUPER_ADMIN');
  const create=()=>ok(buyer.token,prefix+'/purchases','POST',{planId:'demo-prepaid-300',mode:'gift',recipientEmail:recipient.email,key:randomUUID()});
  const cancel=await create();
  await status(409,rival.token,prefix+'/purchases/'+cancel.id+'/cancel','POST',{});
  await ok(buyer.token,prefix+'/purchases/'+cancel.id+'/cancel','POST',{});
  const confirm=id=>request(admin,adminPrefix+'/purchases/'+id+'/confirm','POST',{paymentReference:fixtureRef()});
  assert.equal((await confirm(cancel.id)).status,409);
  const expired=await create();
  await db.query('UPDATE "PrepaidPurchase" SET "expiresAt"=now()-interval \'1 day\' WHERE id=$1',[expired.id]);
  assert.equal((await confirm(expired.id)).status,409);
  const target=await create();
  assert.equal((await confirm(target.id)).status,201);
  const link=async()=> (await ok(buyer.token,prefix)).purchases.find(p=>p.id===target.id).claimCode;
  const old=await link();
  await db.query('UPDATE "PrepaidCard" SET "linkIssuedAt"=$1 WHERE "purchaseId"=$2',[new Date(0),target.id]);
  await status(404,recipient.token,prefix+'/claim','POST',{code:old});
  await ok(buyer.token,prefix+'/purchases/'+target.id+'/rotate','POST',{code:old});
  const fresh=await link();assert.notEqual(old,fresh);
  await status(404,recipient.token,prefix+'/claim','POST',{code:old});
  for(const who of [buyer,rival])await status(404,who.token,prefix+'/claim','POST',{code:fresh});
  const card=await ok(recipient.token,prefix+'/claim','POST',{code:fresh});
  const control=(operation,revision,user=root)=>request(user,adminPrefix+'/cards/'+card.id+'/control','POST',{operation,revision,reason:'QA reconciliation'});
  assert.equal((await control('freeze',1,admin)).status,403);
  for(const [i,op] of ['freeze','resume','freeze','reverse'].entries())assert.equal((await control(op,i+1)).status,201);
  assert.equal((await control('reverse',4)).status,409);
  const view=await ok(admin,adminPrefix+'?q='+target.id);
  assert.equal(view.variance,0);assert.equal(view.pagination.purchaseCount,1);
  assert.equal(view.cards[0].balance,0);
  console.log('PASS lifecycle, restricted claim, rotation, expiry, cancellation, permissions and reversal');
} finally {await db.end();}
