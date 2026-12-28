// Opt-in. Only a disposable loopback PostgreSQL database matched to the Admin preview.
const assert=require('node:assert/strict');
const {randomUUID,randomBytes,createHash}=require('node:crypto');
const {Client}=require('pg');
const {chromium}=require('playwright');
const root='http://127.0.0.1:5174',route='/commerce/classifieds';
async function api(path,method='GET',body,token){
 const r=await fetch(root+'/api'+path,{method,headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:body===undefined?undefined:JSON.stringify(body)});
 const result=await r.json();assert.ok(r.ok,path+' '+r.status+' '+JSON.stringify(result));return result;
}
async function customer(){
 const data={name:'QA Admin board',email:randomUUID()+'@example.test',password:'Fixture-'+randomUUID()};
 await api('/customer/register','POST',data);return (await api('/customer/login','POST',data)).token;
}
(async()=>{
 assert.equal(process.env.DOP_CLASSIFIEDS_FIXTURE,'1');
 const database=new URL(process.env.DATABASE_URL);assert.equal(database.hostname,'127.0.0.1');assert.match(database.pathname,/^\/dopmart_qa_[a-z0-9_]+$/);
 const db=new Client({connectionString:database.href});await db.connect();
 try{
  const {rows:[marker]}=await db.query("SELECT current_database() AS name,obj_description(to_regnamespace('public'),'pg_namespace') AS marker");
  assert.equal(marker.name,database.pathname.slice(1)); assert.equal(marker.marker,'DOP Mart disposable demo database');
  const {rows:[seed]}=await db.query('SELECT id FROM "Customer" LIMIT 1');assert.ok(seed);
  const probe=randomBytes(32).toString('base64url'),hash=createHash('sha256').update(probe).digest('hex');
  await db.query('INSERT INTO "CustomerSession"(hash,"customerId","expiresAt") VALUES($1,$2,$3)',[hash,seed.id,new Date(Date.now()+60000).toISOString()]);
  try{assert.equal((await api('/commerce/profile','GET',undefined,probe)).id,seed.id);}
  finally{await db.query('DELETE FROM "CustomerSession" WHERE hash=$1',[hash]);}
 }finally{await db.end();}
 const [owner,reporter]=await Promise.all([customer(),customer()]);
 const title='QA kiểm duyệt '+randomUUID();
 const draft={type:'Cần bán',detail:'10000đ',body:'QA only',contact:'QA desk'};
 const post=await api(route,'POST',{...draft,title,requestId:randomUUID()},owner);
 await api(route+'/'+post.id+'/report','POST',{reason:'Nội dung không phù hợp'},reporter);
 const slots=[];
 let browser;
 try{
  browser=await chromium.launch({executablePath:process.env.DOP_BROWSER||'/usr/bin/chromium',args:['--no-sandbox','--disable-dev-shm-usage']});
  const page=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'});
  page.setDefaultTimeout(18000);
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(root+'/login');
  await page.locator('#email').fill(process.env.DOP_CLASSIFIEDS_ADMIN_EMAIL);
  await page.locator('#password').fill(process.env.DOP_CLASSIFIEDS_ADMIN_PASSWORD);
  await page.locator('#submitBtn').click();await page.waitForURL(root+'/');
  await page.goto(root+'/classifieds');
  const button=name=>page.getByRole('button',{name,exact:true});
  const remove=button('Gỡ tin: '+title),restore=button('Khôi phục tin: '+title);
  await remove.waitFor();
  await remove.click();
  await page.getByRole('dialog').getByRole('button',{name:'Hủy',exact:true}).click();
  assert.ok((await api(route,'GET',undefined,owner)).mine.some(x=>x.id===post.id));
  await remove.click();
  const revised='Nội dung mới '+randomUUID();
  await api(route+'/'+post.id,'PATCH',{...draft,title,body:revised,version:post.version},owner);
  const conflict=page.waitForResponse(r=>r.url().endsWith('/'+post.id+'/remove'));
  await page.getByRole('dialog').getByRole('button',{name:'Gỡ tin',exact:true}).click();
  assert.equal((await conflict).status(),409);
  await page.getByText('Tin đã thay đổi. Vui lòng xem lại nội dung trước khi gỡ.',{exact:true}).waitFor();
  await page.getByText(revised,{exact:true}).waitFor();
  assert.equal((await api(route+'/'+post.id,'GET',undefined,owner)).body,revised);
  assert.equal(await page.getByRole('dialog').count(),0);
  await remove.click();
  await page.getByRole('dialog').getByRole('button',{name:'Gỡ tin',exact:true}).click();
  await remove.waitFor({state:'hidden'});
  assert.equal((await api(route,'GET',undefined,owner)).mine.some(x=>x.id===post.id),false);
  await button('Tất cả').click();await restore.waitFor();
  for(const width of [768,375]) {
   await page.setViewportSize({width,height:844});
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  }
  for(let i=0;i<10;i++)slots.push(await api(route,'POST',{...draft,title:'QA Admin slot '+i,requestId:randomUUID()},owner));
  await restore.click();
  await page.getByText('Người đăng đã có 10 tin đang hiển thị, chưa thể khôi phục.',{exact:true}).waitFor();
  assert.equal((await api(route,'GET',undefined,owner)).mine.some(x=>x.id===post.id),false);
  await api(route+'/'+slots[0].id+'/finish','POST',{version:slots[0].version},owner);
  await restore.click();await remove.waitFor();
  assert.ok((await api(route,'GET',undefined,owner)).mine.some(x=>x.id===post.id));
  assert.deepEqual(errors,[]);
  console.log('Admin Chromium + PostgreSQL: report, cancel, global remove, 429 cap feedback, restore, 1440/768/375 passed.');
 }finally{
  if(browser)await browser.close();
  const mine=(await api(route,'GET',undefined,owner)).mine;
  for(const r of mine)if([post,...slots].some(x=>x.id===r.id))await api(route+'/'+r.id+'/delete','POST',{version:r.version},owner);
 }
})().catch(e=>{console.error(e);process.exitCode=1});
