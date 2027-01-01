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
const customerNotices=async token=>(await ok(token,'/commerce/notifications')).items;
const staffNotices=async token=>(await ok(token,'/admin/notifications')).items;
const purchaseHref=id=>'/prepaid?purchase='+id;
const cardHref=id=>'/prepaid?card='+id;
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const streams=[];
async function observe(prefix,token) {
  const controller=new AbortController();
  streams.push(controller);
  const response=await fetch(base.href.replace(/\/$/,'')+prefix+'/notifications/events',{
    headers:{Authorization:'Bearer '+token,Accept:'text/event-stream'},
    signal:AbortSignal.any([controller.signal,AbortSignal.timeout(20000)]),
  });
  assert.equal(response.status,200);
  const events=[];
  const decoder=new TextDecoder();
  let pending='';
  void (async()=>{
    const reader=response.body.getReader();
    while(true){
      const chunk=await reader.read();
      if(chunk.done)return;
      pending+=decoder.decode(chunk.value,{stream:true}).replace(/\r/g,'');
      const frames=pending.split('\n\n');
      pending=frames.pop()??'';
      for(const frame of frames){
        const line=frame.split('\n').find(l=>l.startsWith('data:'));
        if(line)events.push(JSON.parse(line.slice(5)).kind);
      }
    }
  })().catch(()=>{});
  const count=kind=>events.filter(e=>e===kind).length;
  const until=async(kind,n)=>{
    for(let i=0;i<100&&count(kind)<n;i++)await wait(20);
    assert.ok(count(kind)>=n,'Missing SSE '+prefix+' '+kind);
  };
  await until('sync',1);
  return {count,until,close:()=>controller.abort()};
}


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

  {
  // Versioned offers: old purchases retain the original immutable terms.
  const versionBuyer=await customer();
  const old=await ok(admin,adminPrefix+'/plans','POST',{name:'QA phiên bản cũ',faceValue:123000,price:115000});
  const oldPurchase=await ok(versionBuyer.token,prefix+'/purchases','POST',{planId:old.id,mode:'self',key:randomUUID()});
  await status(409,admin,adminPrefix+'/plans','POST',{name:'QA trùng',faceValue:123000,price:110000});
  await status(409,admin,adminPrefix+'/plans','POST',{name:'QA stale',faceValue:123000,price:110000,replacePlanIds:[testPlan.id]});
  const replacement=await ok(admin,adminPrefix+'/plans','POST',{name:'QA phiên bản mới',faceValue:123000,price:110000,replacePlanIds:[old.id]});
  assert.deepEqual((await ok(null,prefix+'/plans')).filter(p=>p.faceValue===123000).map(p=>p.id),[replacement.id]);
  await status(409,admin,adminPrefix+'/plans/'+old.id,'PATCH',{active:true});
  await status(404,versionBuyer.token,prefix+'/purchases','POST',{planId:old.id,mode:'self',key:randomUUID()});
  const historical=(await ok(versionBuyer.token,prefix)).purchases.find(p=>p.id===oldPurchase.id);
  assert.equal(historical.price,115000);assert.equal(historical.faceValue,123000);
  const race=await Promise.allSettled([1,2].map(n=>ok(admin,adminPrefix+'/plans','POST',{name:'QA race '+n,faceValue:124000,price:120000})));
  assert.equal(race.filter(r=>r.status==='fulfilled').length,1);
  assert.equal((await ok(null,prefix+'/plans')).filter(p=>p.faceValue===124000).length,1);
  await ok(versionBuyer.token,prefix+'/purchases/'+oldPurchase.id+'/cancel','POST',{});
  console.log('PASS exclusive denomination, exact replacement snapshot, concurrent create and historical terms');
  }

  const initialSummary=(await ok(admin,adminPrefix)).summary;
  const body={planId:plan.id,mode:'self',key:randomUUID()};
  await status(400,buyer.token,prefix+'/purchases','POST',{...body,price:1});
  const [managerStream,floorStream,buyerStream,rivalStream]=await Promise.all([
    observe('/admin',admin),observe('/admin',floor),observe('/commerce',buyer.token),observe('/commerce',rival.token),
  ]);
  await managerStream.until('dashboard-resync',1);
  await wait(80);
  const beforeStreams=[managerStream.count('sync'),floorStream.count('sync'),buyerStream.count('sync')];
  const beforePrepaid=managerStream.count('dashboard-prepaid');
  const beforeBuyerGift=buyerStream.count('customer-prepaid'), beforeRivalGift=rivalStream.count('customer-prepaid');
  const firsts=await Promise.all([ok(buyer.token,prefix+'/purchases','POST',body),ok(buyer.token,prefix+'/purchases','POST',body)]);
  await Promise.all([managerStream.until('sync',beforeStreams[0]+1),buyerStream.until('sync',beforeStreams[2]+1),
    managerStream.until('dashboard-prepaid',beforePrepaid+1),buyerStream.until('customer-prepaid',beforeBuyerGift+1)]);
  await wait(120);
  assert.equal(floorStream.count('sync'),beforeStreams[1],'floor staff get no prepaid request event');
  assert.equal(floorStream.count('dashboard-prepaid'),0);
  assert.equal(buyerStream.count('customer-prepaid'),beforeBuyerGift+1,'same-key request emits one scoped Gift invalidation');
  assert.equal(rivalStream.count('customer-prepaid'),beforeRivalGift,'unrelated customer receives no Gift invalidation');
  for(const stream of [managerStream,floorStream,buyerStream,rivalStream])stream.close();

  const self=firsts[0];
  assert.equal(firsts[1].id,self.id);
  assert.equal(self.status,'PENDING');
  assert.equal(self.price,190000);
  assert.equal(self.claimCode,undefined);
  assert.deepEqual((await ok(buyer.token,prefix)).cards,[]);
  const createdBuyer=(await customerNotices(buyer.token)).filter(n=>n.href===purchaseHref(self.id));
  assert.equal(createdBuyer.length,1,'same-key retry emits one buyer notification');
  assert.match(createdBuyer[0].body,/200\.000đ.+190\.000đ/);
  const adminAlerts=(await staffNotices(admin)).filter(n=>n.href===purchaseHref(self.id));
  assert.equal(adminAlerts.length,1,'same-key retry creates one staff task');
  assert.equal(adminAlerts[0].kind,'prepaid_request');
  assert.match(adminAlerts[0].body,/200\.000đ.+190\.000đ/);
  const floorBefore=await ok(floor,'/admin/notifications');
  assert.ok(floorBefore.items.every(n=>n.kind!=='prepaid_request'));
  await ok(floor,'/admin/notifications/'+adminAlerts[0].id+'/read','PATCH',{});
  await ok(floor,'/admin/notifications/read-all','POST',{});
  assert.equal((await db.query('SELECT COUNT(*)::int AS n FROM "StaffNotificationRead" WHERE "notificationId"=$1',[adminAlerts[0].id])).rows[0].n,0,
    'staff without prepaid access cannot mark protected notifications, even by guessed ID');

  assert.deepEqual((await ok(admin,adminPrefix)).summary,initialSummary,'pending requests do not credit card or collect cash');
  await status(409,buyer.token,prefix+'/purchases','POST',{...body,mode:'gift'});
  await ok(admin,'/admin/notifications/'+adminAlerts[0].id+'/read','PATCH',{});
  const marked=(await staffNotices(admin)).find(n=>n.id===adminAlerts[0].id);
  assert.ok(marked.readAt);
  const selfConfirm=adminPrefix+'/purchases/'+self.id+'/confirm';
  await status(403,floor,selfConfirm,'POST',{paymentReference:fixtureRef()});
  const paymentReference=fixtureRef();
  const approvals=await Promise.all([ok(admin,selfConfirm,'POST',{paymentReference}),ok(admin,selfConfirm,'POST',{paymentReference:paymentReference.toUpperCase()})]);
  assert.ok(approvals.every(p=>p.status==='CONFIRMED'&&p.claimed&&p.claimCode===undefined));
  const resolvedAlerts=(await staffNotices(admin)).filter(n=>n.href===purchaseHref(self.id));
  assert.equal(resolvedAlerts.length,1,'approval updates the exact request rather than adding another alert');
  assert.equal(resolvedAlerts[0].id,marked.id);
  assert.equal(resolvedAlerts[0].readAt,marked.readAt);
  assert.match(resolvedAlerts[0].title,/đã đối soát/);
  assert.match(resolvedAlerts[0].body,/Đã thu 190\.000đ và phát hành thẻ 200\.000đ/);

  await status(409,admin,selfConfirm,'POST',{paymentReference:fixtureRef()});
  const own=await ok(buyer.token,prefix);
  assert.equal(own.cards.length,1);
  assert.equal(own.cards[0].status,'ACTIVE');
  assert.equal(own.cards[0].balance,200000);
  assert.deepEqual(own.entries.map(e=>[e.kind,e.amount,e.balanceAfter]),[['ISSUE',200000,200000]]);
  const confirmed=(await customerNotices(buyer.token)).filter(n=>n.href===purchaseHref(self.id)&&n.title==='Thẻ đã được kích hoạt');
  assert.equal(confirmed.length,1);assert.match(confirmed[0].body,/190\.000đ.+200\.000đ/);
  assert.equal((await ok(buyer.token,prefix+'/cards/'+own.cards[0].id)).pagination.entryCount,1);
  await status(404,recipient.token,prefix+'/cards/'+own.cards[0].id);
  assert.equal((await ok(admin,adminPrefix+'/cards/'+own.cards[0].id)).card.ownerCustomerId,buyer.id);

  const gift=await ok(buyer.token,prefix+'/purchases','POST',{planId:'demo-prepaid-300',mode:'gift',key:randomUUID()});
  assert.equal(gift.claimCode,undefined);
  const giftConfirm=adminPrefix+'/purchases/'+gift.id+'/confirm';
  await status(409,admin,giftConfirm,'POST',{paymentReference});
  assert.equal((await ok(admin,adminPrefix+'/purchases/'+gift.id)).status,'PENDING');
  const giftPaymentReference='NOEL_2026_200K_'+randomUUID();
  await ok(admin,giftConfirm,'POST',{paymentReference:giftPaymentReference});
  const staffOverview=await ok(admin,adminPrefix);
  assert.ok(staffOverview.purchases.every(p=>p.claimCode===undefined));
  const buyerWallet=await ok(buyer.token,prefix), code=buyerWallet.purchases.find(p=>p.id===gift.id).claimCode;
  assert.equal(typeof code,'string');
  assert.notEqual(code,giftPaymentReference);
  await status(404,null,prefix+'/claim-preview','POST',{code:giftPaymentReference});
  await status(404,recipient.token,prefix+'/claim','POST',{code:giftPaymentReference});
  assert.equal(buyerWallet.cards.length,1,'gift never credits the purchaser');
  assert.deepEqual(await ok(null,prefix+'/claim-preview','POST',{code}),{faceValue:300000,fullPriceOnly:true});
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
  const winnerWallet=await ok(winner.token,prefix);
  assert.equal(winnerWallet.entries.length,1);
  const winnerCard=winnerWallet.cards[0];
  // The notification ID selects a record within the current wallet, never grants access.
  assert.equal((await ok(winner.token,prefix+'/cards/'+winnerCard.id)).card.id,winnerCard.id);
  assert.ok(!winnerWallet.purchases.some(p=>p.id===gift.id),'recipient cannot see the buyer request');
  for(const user of [buyer,loser]){
    const wallet=await ok(user.token,prefix);
    assert.ok(!wallet.cards.some(c=>c.id===winnerCard.id));
    assert.ok(!wallet.entries.some(e=>e.cardId===winnerCard.id));
    await status(404,user.token,prefix+'/cards/'+winnerCard.id);
  }
  assert.deepEqual(winnerWallet.entries.map(e=>[e.kind,e.amount,e.balanceAfter]),[['ISSUE',300000,300000]]);
  const claimAlerts=(await customerNotices(winner.token)).filter(n=>n.href===cardHref(winnerCard.id));
  assert.equal(claimAlerts.length,1,'claim retry emits only one recipient receipt');
  assert.match(claimAlerts[0].body,/300\.000đ/);
  assert.equal((await customerNotices(loser.token)).length,0,'unclaimed and unauthorized recipient sees no notice');
  const buyerGift=(await customerNotices(buyer.token)).filter(n=>n.href===purchaseHref(gift.id));
  assert.equal(buyerGift.length,3);assert.ok(buyerGift.every(n=>!JSON.stringify(n).includes(code)));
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
  const cancelledAlerts=(await staffNotices(admin)).filter(n=>n.href===purchaseHref(cancel.id));
  assert.equal(cancelledAlerts.length,1);
  assert.match(cancelledAlerts[0].title,/đã hủy/);
  assert.match(cancelledAlerts[0].body,/Không cần thu 280\.000đ/);

  const confirm=id=>request(admin,adminPrefix+'/purchases/'+id+'/confirm','POST',{paymentReference:fixtureRef()});
  assert.equal((await confirm(cancel.id)).status,409);
  const expired=await create();
  await db.query('UPDATE "PrepaidPurchase" SET "expiresAt"=now()-interval \'1 day\' WHERE id=$1',[expired.id]);
  assert.equal((await confirm(expired.id)).status,409);
  const expiredAlerts=(await staffNotices(admin)).filter(n=>n.href===purchaseHref(expired.id));
  assert.equal(expiredAlerts.length,1);
  assert.match(expiredAlerts[0].title,/đã hết hạn/);
  assert.match(expiredAlerts[0].body,/Không thu 280\.000đ/);
  assert.equal((await customerNotices(buyer.token)).filter(n=>n.href===purchaseHref(expired.id)&&n.title==='Yêu cầu mua thẻ đã hết hạn').length,1);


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
  const reversedHistory=await ok(admin,adminPrefix+'/cards/'+card.id);
  assert.deepEqual(reversedHistory.entries.map(e=>[e.kind,e.balanceAfter]),[['REVERSAL',0],['ISSUE',300000]]);
  console.log('PASS lifecycle, restricted claim, rotation, expiry, cancellation, permissions and reversal');
  // Populate a long, reconciled ledger in the disposable DB using valid
  // canceled order/DEBIT/REFUND pairs. The page boundary must not reset the running balance.
  const longCard=own.cards[0].id;
  const prefixId='qa-ledger-'+randomUUID();
  await db.query('BEGIN');
  try{
    await db.query(`INSERT INTO "Order"(id,"customerId",status,payment,subtotal,total,"prepaidAmount","createdAt")
      SELECT $1||'-'||n,$2,'cancelled','prepaid',1000,1000,1000,now() FROM generate_series(1,60) n`,[prefixId,buyer.id]);
    await db.query(`INSERT INTO "PrepaidEntry"(id,"cardId","orderId",kind,amount,"createdAt")
      SELECT $1||'-debit-'||n,$2,$1||'-'||n,'DEBIT',-1000,now()+((2*n)::text||' milliseconds')::interval
        FROM generate_series(1,60) n
      UNION ALL
      SELECT $1||'-refund-'||n,$2,$1||'-'||n,'REFUND',1000,now()+((2*n+1)::text||' milliseconds')::interval
        FROM generate_series(1,60) n`,[prefixId,longCard]);
    await db.query('COMMIT');
  }catch(error){await db.query('ROLLBACK');throw error;}
  const firstPage=await ok(buyer.token,prefix+'/cards/'+longCard);
  const nextPage=await ok(buyer.token,prefix+'/cards/'+longCard+'?page=2');
  assert.equal(firstPage.pagination.entryCount,121);
  assert.equal(firstPage.entries.length,100);
  assert.equal(nextPage.entries.length,21);
  for(const entry of [...firstPage.entries,...nextPage.entries]){
    assert.equal(entry.balanceAfter,entry.kind==='DEBIT'?199000:200000);
  }
  assert.equal(nextPage.entries.at(-1).kind,'ISSUE');
  const adminPage2=await ok(admin,adminPrefix+'/cards/'+longCard+'?page=2');
  assert.deepEqual(adminPage2.entries.map(e=>e.balanceAfter),nextPage.entries.map(e=>e.balanceAfter));
  console.log('PASS scoped prepaid SSE, 121-entry balanceAfter history across customer/admin pagination');
  // W01: a debit/refund pair changes history despite leaving the balance intact.
  const versionedWallet=await ok(buyer.token,prefix);
  const beforeVersion=versionedWallet.cards.find(c=>c.id===longCard);
  assert.equal(beforeVersion.ledgerVersion,firstPage.pagination.snapshot);
  assert.equal(beforeVersion.ledgerCount,121);
  const historyPath=prefix+'/cards/'+longCard;
  const stablePage=await ok(buyer.token,historyPath+'?page=2&snapshot='+beforeVersion.ledgerVersion);
  assert.deepEqual(stablePage.entries,nextPage.entries);
  const addedOrder=prefixId+'-61';
  await db.query('BEGIN');
  try{
    await db.query(`INSERT INTO "Order"(id,"customerId",status,payment,subtotal,total,"prepaidAmount","createdAt") VALUES ($1,$2,'cancelled','prepaid',1000,1000,1000,now())`,[addedOrder,buyer.id]);
    await db.query(`INSERT INTO "PrepaidEntry"(id,"cardId","orderId",kind,amount,"createdAt") VALUES
      ($1||'-debit',$2,$1,'DEBIT',-1000,now()+interval '2 seconds'),
      ($1||'-refund',$2,$1,'REFUND',1000,now()+interval '3 seconds')`,[addedOrder,longCard]);
    await db.query('COMMIT');
  }catch(error){await db.query('ROLLBACK');throw error;}
  const stalePage=await request(buyer.token,historyPath+'?page=2&snapshot='+beforeVersion.ledgerVersion);
  assert.equal(stalePage.status,409);
  const currentWallet=await ok(buyer.token,prefix);
  const currentCard=currentWallet.cards.find(c=>c.id===longCard);
  assert.equal(currentCard.balance,beforeVersion.balance);
  assert.equal(currentCard.ledgerCount,123);
  assert.notEqual(currentCard.ledgerVersion,beforeVersion.ledgerVersion);
  const page1=await ok(buyer.token,historyPath+'?snapshot='+currentCard.ledgerVersion);
  const page2=await ok(buyer.token,historyPath+'?page=2&snapshot='+currentCard.ledgerVersion);
  assert.equal(new Set([...page1.entries,...page2.entries].map(e=>e.id)).size,123);
  assert.equal(page1.entries[0].balanceAfter,currentCard.balance);
  assert.equal((await request(recipient.token,historyPath+'?snapshot='+currentCard.ledgerVersion)).status,404);
  console.log('PASS W01 versioned wallet/ledger rejects stale pagination after net-zero activity, all 123 entries and authorization');


  // Exact recovery key with two indistinguishable same-plan purchases.
  const a=await customer(), b=await customer();
  const firstKey=randomUUID(), secondKey=randomUUID();
  const intent=key=>({planId:plan.id,mode:'gift',key});
  const oldIntent=await ok(a.token,prefix+'/purchases','POST',intent(firstKey));
  const newIntent=await ok(a.token,prefix+'/purchases','POST',intent(secondKey));
  assert.notEqual(oldIntent.id,newIntent.id);
  assert.equal(oldIntent.requestKey,firstKey);
  assert.equal(newIntent.requestKey,secondKey);
  const replay=await ok(a.token,prefix+'/purchases','POST',intent(secondKey));
  assert.equal(replay.id,newIntent.id);
  assert.equal(replay.requestKey,secondKey);
  const crossIntent=await ok(b.token,prefix+'/purchases','POST',intent(secondKey));
  assert.notEqual(crossIntent.id,newIntent.id);
  const rowsA=(await ok(a.token,prefix)).purchases;
  const rowsB=(await ok(b.token,prefix)).purchases;
  assert.deepEqual(rowsA.map(p=>[p.id,p.requestKey]).sort(),[[oldIntent.id,firstKey],[newIntent.id,secondKey]].sort());
  assert.deepEqual(rowsB.map(p=>[p.id,p.requestKey]),[[crossIntent.id,secondKey]]);
  const staffRows=(await ok(admin,adminPrefix+'?q='+newIntent.id)).purchases;
  assert.equal(staffRows.length,1);
  assert.equal(staffRows[0].id,newIntent.id);
  assert.ok(!('requestKey' in staffRows[0]));
  assert.ok(!JSON.stringify(await staffNotices(admin)).includes(secondKey));
  const buyerAlerts=(await customerNotices(a.token)).filter(n=>n.href===purchaseHref(newIntent.id));
  assert.equal(buyerAlerts.length,1);
  const persisted=(await db.query('SELECT id, key, "buyerCustomerId" FROM "PrepaidPurchase" WHERE "buyerCustomerId" IN ($1,$2)',[a.id,b.id])).rows;
  assert.equal(persisted.length,3);
  assert.equal(persisted.filter(row=>row.key===secondKey).length,2);
  assert.equal(persisted.find(row=>row.id===newIntent.id).buyerCustomerId,a.id);
  console.log('PASS exact purchase recovery key: same-plan distinct intents, same-key retry, buyer isolation, same-key distinct buyer, no admin DTO/notification key leak');

} finally {for(const stream of streams)stream.abort();await db.end();}
