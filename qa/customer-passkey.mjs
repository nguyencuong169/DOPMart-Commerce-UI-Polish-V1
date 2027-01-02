import assert from 'node:assert/strict';
import {randomUUID,createHash} from 'node:crypto';
import {PrismaClient} from '@prisma/client';
import {chromium} from 'playwright';
import {mkdir, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
assert.equal(process.env.DOP_PASSKEY_QA,'1','Explicitly opt in to disposable QA database');
const d=new URL(process.env.DATABASE_URL);assert.ok(['localhost','127.0.0.1'].includes(d.hostname));assert.match(d.pathname,/^\/dopmart_(qa|test)[a-z0-9_]*$/);
const db=new PrismaClient(),site=process.env.DOP_PASSKEY_QA_SITE??'http://localhost:4173',base=process.env.DOP_PASSKEY_QA_API??'http://127.0.0.1:3000/api',authBase='/customer/auth-methods',out=process.env.DOP_PASSKEY_QA_REPORT??join(tmpdir(),'dopmart-passkey-qa');
for(const target of [site,base])assert.ok(['localhost','127.0.0.1'].includes(new URL(target).hostname));
await mkdir(join(out,'screens'),{recursive:true});
const results=[];
async function check(id,name,fn){try{const detail=await fn();results.push({id,status:'PASS',name,detail});console.log('PASS',id,name,detail??'')}catch(e){results.push({id,status:'FAIL',name,detail:String(e?.message??e)});console.log('FAIL',id,name,String(e?.message??e));}}
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const account=()=>({name:'QA Passkey',email:'qa-'+randomUUID().slice(0,12)+'@example.invalid',password:'QA-'+randomUUID()});
async function call(path,method='GET',body,token){const r=await fetch(base+path,{method,headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},...(body===undefined?{}:{body:JSON.stringify(body)})});return {status:r.status,ok:r.ok,data:await r.json().catch(()=>null)}}
const digest=s=>createHash('sha256').update(s).digest('hex');
let browser;
async function waitFor(fn,ms=8000){const until=Date.now()+ms;while(Date.now()<until){try{if(await fn())return true}catch{}await sleep(100)}return false}
try{
 const marker=await db.$queryRaw`SELECT obj_description(to_regnamespace('public'),'pg_namespace') AS marker`;assert.equal(marker[0].marker,'DOP Mart disposable demo database');
 const a=account(),b=account();for(const x of [a,b]){const r=await call('/customer/register','POST',x);assert.ok(r.ok);x.id=r.data.id;x.token=(await call('/customer/login','POST',x)).data.token;}
 browser=await chromium.launch({...(process.env.DOP_PASSKEY_QA_CHROMIUM?{executablePath:process.env.DOP_PASSKEY_QA_CHROMIUM}:{}) ,args:['--disable-dev-shm-usage']});
 const context=await browser.newContext({viewport:{width:1440,height:900},reducedMotion:'reduce'});
 const page=await context.newPage();page.setDefaultTimeout(10000);
 const cdp=await context.newCDPSession(page);await cdp.send('WebAuthn.enable');const va=await cdp.send('WebAuthn.addVirtualAuthenticator',{options:{protocol:'ctap2',transport:'internal',hasResidentKey:true,hasUserVerification:true,isUserVerified:true,automaticPresenceSimulation:true}});
 const token=()=>page.evaluate(()=>localStorage.getItem('dop_customer_access_token'));
 const profile=async()=>{await page.goto(site+'/account?tab=profile');await page.locator('#account-prof-name').waitFor();};
 const login=async()=>{await page.goto(site+'/login?ui=v1');await page.locator('#auth-contact').fill(a.email);await page.locator('#auth-pass').fill(a.password);await page.locator('.v1-login-card').getByRole('button',{name:'Đăng nhập',exact:true}).click();await page.waitForURL(u=>u.pathname==='/account');assert.equal((await call('/commerce/profile','GET',undefined,await token())).data.id,a.id);};
 const logout=async()=>{await profile();await page.locator('.acct-logout').click();assert.ok(await waitFor(async()=>!await token()));};
 await check('P01','Feature flags + unauthorized list',async()=>{const r=await call(authBase);assert.equal(r.data.passkey,true);assert.deepEqual(r.data,{passkey:true,origin:site});assert.equal((await call(authBase+'/passkeys')).status,401);return 'config flags, protected enrollment/list';});
 await check('P02','Wrong enrollment password and cross-account challenge',async()=>{
 const wrong=await call(authBase+'/passkeys/enroll/options','POST',{password:'wrong-password',label:'QA'},a.token);assert.equal(wrong.status,403);
 const start=await call(authBase+'/passkeys/enroll/options','POST',{password:a.password,label:'QA'},a.token);assert.ok(start.ok);
 const cross=await call(authBase+'/passkeys/enroll/verify','POST',{requestId:start.data.requestId,response:{}},b.token);assert.equal(cross.status,400);
 assert.equal(await db.customerPasskey.count({where:{customerId:a.id}}),0);return '403 wrong password, cross-owner denied';});
 let actualAssertion,passkeyId;
 await check('P03','Enroll real browser virtual resident credential',async()=>{
 await login();await profile();await page.getByRole('button',{name:'Thêm Passkey'}).click();await page.locator('#auth-method-label').fill('QA laptop');await page.locator('#auth-method-password').fill(a.password);await page.getByRole('button',{name:'Tạo Passkey'}).click();await page.getByText('Đã thêm Passkey.',{exact:true}).waitFor();
 const rows=await db.customerPasskey.findMany({where:{customerId:a.id}});assert.equal(rows.length,1);passkeyId=rows[0].id;assert.ok(rows[0].publicKey.length);assert.equal((await cdp.send('WebAuthn.getCredentials',{authenticatorId:va.authenticatorId})).credentials.length,1);
 await page.evaluate(()=>window.scrollTo(0,0));await page.screenshot({path:out+'/screens/management-desktop.png',fullPage:true});return 'verified creation, stored public key, device label';});
 await check('P04','Passkey login via discoverable credential, redirect and session',async()=>{
 await logout();await page.setViewportSize({width:390,height:844});await page.goto(site+'/login?ui=v1&redirect=%2Faccount%3Ftab%3Dprofile');await page.getByRole('button',{name:'Đăng nhập bằng Passkey'}).waitFor();await page.screenshot({path:out+'/screens/login-mobile.png',fullPage:true});
 page.on('request',r=>{if(r.url().endsWith('/passkeys/login/verify'))actualAssertion=r.postDataJSON()});
 await page.getByRole('button',{name:'Đăng nhập bằng Passkey'}).click();await page.waitForURL(u=>u.pathname==='/account'&&u.searchParams.get('tab')==='profile');assert.ok(actualAssertion);
 const t=await token(),s=await db.customerSession.findUnique({where:{hash:digest(t)}});assert.equal(s.customerId,a.id);assert.ok((await db.customerPasskey.findUnique({where:{id:passkeyId}})).lastUsedAt);return 'same existing customer, exact safe redirect, signed session';});
 await check('P05','Replay, stale challenge and wrong challenge rejected',async()=>{
 const before=await db.customerSession.count({where:{customerId:a.id}});
 assert.ok([400,401].includes((await call(authBase+'/passkeys/login/verify','POST',actualAssertion)).status));
 const fresh=await call(authBase+'/passkeys/login/options','POST');assert.ok(fresh.ok);assert.equal((await call(authBase+'/passkeys/login/verify','POST',{requestId:fresh.data.requestId,response:actualAssertion.response})).status,401);
 const expired=await call(authBase+'/passkeys/login/options','POST');await db.customerAuthChallenge.update({where:{id:digest(expired.data.requestId)},data:{expiresAt:new Date(Date.now()-1000)}});
 assert.equal((await call(authBase+'/passkeys/login/verify','POST',{requestId:expired.data.requestId,response:actualAssertion.response})).status,400);assert.equal(await db.customerSession.count({where:{customerId:a.id}}),before);return 'one-use and expiry, no extra session';});
 await check('P04b','AUTH-01 Passkey returns to the V1 wallet, not the purchase showcase',async()=>{
   const count=()=>db.prepaidPurchase.count({where:{buyerCustomerId:a.id}});
   const before=await count();
   await page.setViewportSize({width:1440,height:900});await logout();
   await page.setViewportSize({width:390,height:844});
   await page.goto(site+'/account/prepaid');
   await page.getByRole('button',{name:'Đăng nhập bằng Passkey'}).click();
   await page.waitForURL(u=>u.pathname==='/account/prepaid');
   await page.locator('.prepaid-wallet').waitFor();
   assert.equal(await page.locator('.prepaid-shop').count(),0);
   assert.equal((await call('/commerce/profile','GET',undefined,await token())).data.id,a.id);
   assert.equal(await count(),before);
   return 'exact return at 390px, same account, no accidental purchase';
 });
 await check('P06','Revoke by owner and recover password',async()=>{
 assert.equal((await call(authBase+'/passkeys/revoke','POST',{id:passkeyId,password:b.password},b.token)).status,404);
 assert.equal((await call(authBase+'/passkeys/revoke','POST',{id:passkeyId,password:'wrong-password'},a.token)).status,403);
 assert.equal(await db.customerPasskey.count({where:{id:passkeyId,customerId:a.id}}),1);
 await page.setViewportSize({width:1440,height:900});await profile();await page.getByRole('button',{name:'Gỡ',exact:true}).click();await page.locator('#auth-method-password').fill(a.password);await page.getByRole('button',{name:'Xác nhận gỡ'}).click();await page.getByText(/Đã gỡ Passkey/).waitFor();assert.equal(await db.customerPasskey.count({where:{customerId:a.id}}),0);await logout();await page.goto(site+'/login?ui=v1');await page.getByRole('button',{name:'Đăng nhập bằng Passkey'}).click();await page.getByText(/Chưa xác thực được Passkey/).waitFor();assert.equal(await token(),null);await login();return 'revoked credential fails fresh native sign-in; password fallback works';});
 await check('P07','Lost enrollment and revoke acknowledgments reconcile exact credential',async()=>{
 await profile();
 await page.route('**/passkeys/enroll/verify',async route=>{const r=await route.fetch();assert.ok(r.ok());await route.abort('failed');},{times:1});
 await page.getByRole('button',{name:'Thêm Passkey'}).click();await page.locator('#auth-method-label').fill('QA phone');await page.locator('#auth-method-password').fill(a.password);await page.getByRole('button',{name:'Tạo Passkey'}).click();await page.getByText('Đã thêm Passkey.',{exact:true}).waitFor();assert.equal(await db.customerPasskey.count({where:{customerId:a.id}}),1);
 await page.route('**/passkeys/revoke',async route=>{const r=await route.fetch();assert.ok(r.ok());await route.abort('failed');},{times:1});
 await page.getByRole('button',{name:'Gỡ',exact:true}).click();await page.locator('#auth-method-password').fill(a.password);await page.getByRole('button',{name:'Xác nhận gỡ'}).click();await page.getByText(/Đã gỡ Passkey/).waitFor();assert.equal(await db.customerPasskey.count({where:{customerId:a.id}}),0);
 return 'lost acknowledgment recovered from exact authoritative credential list';});
  await check('P08','Parallel duplicate assertion produces exactly one session',async()=>{
 await profile();await page.getByRole('button',{name:'Thêm Passkey'}).click();await page.locator('#auth-method-password').fill(a.password);await page.getByRole('button',{name:'Tạo Passkey'}).click();await page.getByText('Đã thêm Passkey.',{exact:true}).waitFor();await logout();
 await page.goto(site+'/login?ui=v1');const before=await db.customerSession.count({where:{customerId:a.id}});
 await page.route('**/passkeys/login/verify',async route=>{const results=await Promise.all([route.fetch(),route.fetch()]);assert.deepEqual(results.map(r=>r.status()).sort(),[201,400]);await route.fulfill({response:results.find(r=>r.ok())});},{times:1});
 await page.getByRole('button',{name:'Đăng nhập bằng Passkey'}).click();await page.waitForURL(u=>u.pathname==='/account');
 assert.equal(await db.customerSession.count({where:{customerId:a.id}}),before+1);return 'identical parallel verify: only one session';
 });
 const unit = await db.productUnit.findFirstOrThrow({
   where: {isDefault:true, multiplier:1, product:{active:true, partnerStoreId:null, category:{not:'combo'}, inventory:{quantity:{gte:8}}}},
   orderBy:{id:'asc'},
 });
 const line = {productId:unit.productId, unitId:unit.id};
 const assertCart = async (customer, quantity) => {
   const rows = await db.cartItem.findMany({where:{customerId:customer.id}, select:{productId:true, unitId:true, quantity:true}});
   assert.deepEqual(rows, [{...line, quantity}]);
 };
 await check('P09','A delayed Passkey response cannot replace the new account or its cart',async()=>{
   await logout();
   for (const [owner,quantity] of [[a,2],[b,4]]) {
     const r = await call('/commerce/cart/'+encodeURIComponent(unit.productId),'PUT',{unitId:unit.id, quantity},owner.token);
     assert.equal(r.status,200);
   }
   await page.goto(site+'/login?ui=v1');
   const second = await context.newPage();
   try {
     await second.goto(site+'/login?ui=v1');
     let settled=false,verifiedOk=false;
     await page.route('**/passkeys/login/verify',async route=>{
       const verified = await route.fetch();
       verifiedOk=verified.ok();
       await second.evaluate(t=>localStorage.setItem('dop_customer_access_token',t),b.token);
       // Changing tabs can cancel the old browser request on navigation. The server reply was
       // already obtained; a missing page-level response event is expected in that case.
       try{await route.fulfill({response:verified});}catch{/* old request was cancelled */}
       settled=true;
     },{times:1});
     const button = page.getByRole('button',{name:'Đăng nhập bằng Passkey'});
     await button.click();
     assert.ok(await waitFor(()=>settled,10000),'The server verification must finish');
     assert.ok(verifiedOk);
     await page.waitForFunction(()=>location.pathname!=='/login'||document.querySelector('.v1-passkey-submit:enabled'));
     assert.ok(await token()===b.token);
     assert.equal((await call('/commerce/profile','GET',undefined,await token())).data.id,b.id);
     await assertCart(a,2);
     await assertCart(b,4);
   } finally { await second.close(); }
 });
 await check('P10','Lost login response retains guest cart, fresh retry claims the exact unit once',async()=>{
   await logout();
   await page.goto(site+'/login?ui=v1');
   const guest = [{...line,id:unit.productId+':'+unit.id,qty:3,stock:8,unitMultiplier:1,checked:true}];
   const guestCart = ()=>page.evaluate(()=>JSON.parse(localStorage.getItem('dop_remote_guest_cart')||'[]'));
   await page.evaluate(rows=>localStorage.setItem('dop_remote_guest_cart',JSON.stringify(rows)),guest);
   const sessions = ()=>db.customerSession.count({where:{customerId:a.id}});
   const before = await sessions();
   let lost;
   await page.route('**/passkeys/login/verify',async route=>{
     lost = route.request().postDataJSON();
     const verified = await route.fetch();
     assert.ok(verified.ok());
     await route.abort('failed');
   },{times:1});
   await page.getByRole('button',{name:'Đăng nhập bằng Passkey'}).click();
   await page.getByText(/Chưa xác nhận được kết quả Passkey/).waitFor();
   assert.ok(await token()===null);
   assert.equal(await sessions(),before+1);
   assert.equal((await call(authBase+'/passkeys/login/verify','POST',lost)).status,400);
   assert.deepEqual(await guestCart(),guest);
   await assertCart(a,2);
   await assertCart(b,4);

   const retry = page.waitForRequest('**/passkeys/login/verify');
   await page.getByRole('button',{name:'Thử lại Passkey'}).click();
   assert.ok((await retry).postDataJSON().requestId!==lost.requestId);
   await page.waitForURL(u=>u.pathname==='/account');
   assert.equal((await call('/commerce/profile','GET',undefined,await token())).data.id,a.id);
   assert.equal(await sessions(),before+2);
   assert.deepEqual(await guestCart(),[]);
   await profile();
   await assertCart(a,5);
   await assertCart(b,4);
   return 'guest 3 + A 2 = 5 after reload, B stays 4';
 });
  console.log('SUMMARY',JSON.stringify(results));if(results.some(x=>x.status==='FAIL'))process.exitCode=1;
}finally{await writeFile(out+'/live-results.json',JSON.stringify(results,null,2));await browser?.close();await db.$disconnect()}
