const assert=require('node:assert/strict');
const {randomUUID,randomBytes,createHash}=require('node:crypto');
const {Client}=require('pg');
const {chromium}=require('playwright');
const root='http://127.0.0.1:5175';
const endpoint='/commerce/classifieds';
async function req(path,method='GET',body,token){
 const r=await fetch(root+'/api'+path,{method,headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:body===undefined?undefined:JSON.stringify(body)});
 const json=await r.json();assert.ok(r.ok,method+' '+path+' '+r.status+' '+JSON.stringify(json));return json;
}
async function customer(){
 const data={name:'QA Browser',email:randomUUID()+'@example.test',password:'Fixture-'+randomUUID()};
 await req('/customer/register','POST',data);return (await req('/customer/login','POST',data)).token;
}
// Never write to a production API: match the preview proxy to a marked QA DB first.
(async()=>{
 assert.equal(process.env.DOP_CLASSIFIEDS_FIXTURE,'1');
 const database=new URL(process.env.DATABASE_URL);
 assert.equal(database.hostname,'127.0.0.1');
 assert.match(database.pathname,/^\/dopmart_qa_[a-z0-9_]+$/);
 const db=new Client({connectionString:database.href});
 await db.connect();
 try {
  const {rows:[marker]}=await db.query("SELECT current_database() AS name, obj_description(to_regnamespace('public'),'pg_namespace') AS marker");
  assert.equal(marker.name,database.pathname.slice(1));
  assert.equal(marker.marker,'DOP Mart disposable demo database');
  const {rows:[seed]}=await db.query('SELECT id FROM "Customer" LIMIT 1');
  assert.ok(seed);
  const probe=randomBytes(32).toString('base64url'),hash=createHash('sha256').update(probe).digest('hex');
  await db.query('INSERT INTO "CustomerSession"(hash,"customerId","expiresAt") VALUES($1,$2,$3)',[hash,seed.id,new Date(Date.now()+60000).toISOString()]);
  try {assert.equal((await req('/commerce/profile','GET',undefined,probe)).id,seed.id);}
  finally {await db.query('DELETE FROM "CustomerSession" WHERE hash=$1',[hash]);}
 }finally{await db.end();}
 const [aToken,bToken]=await Promise.all([customer(),customer()]);
 const browser=await chromium.launch({executablePath:process.env.DOP_BROWSER||'/usr/bin/chromium',args:['--no-sandbox','--disable-dev-shm-usage']});
 const errors=[],title='QA đồng bộ '+randomUUID().slice(0,8);
 async function page(token,width,height,demo=false){
  const context=await browser.newContext({viewport:{width,height},reducedMotion:'reduce',isMobile:width<600,hasTouch:width<600});
  if(token)await context.addInitScript(t=>localStorage.setItem('dop_customer_access_token',t),token);
  const p=await context.newPage();p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(18000);
  if(demo)p.on('request',r=>{if(r.url().includes('/api/commerce/classifieds'))errors.push('Demo made a live request')});
  await p.goto(root+(demo?'/?demo=1':'/')+'#rao-vat');
  await p.getByRole('tab',{name:'Bảng tin'}).waitFor();return p;
 }
 const button=(p,name)=>p.getByRole('button',{name,exact:true});
 try{
  const a=await page(aToken,1440,900), b=await page(bToken,390,844);
  await button(a,'Đăng tin mới').waitFor();
  await button(b,'Đăng tin mới').waitFor();
  await button(a,'Đăng tin mới').click();
  await a.locator('#new-ad [name=title]').fill(title);
  await a.locator('#new-ad [name=detail]').fill('10000đ');
  await a.locator('#new-ad [name=body]').fill('Nội dung QA thật');
  await a.locator('#new-ad [name=contact]').fill('QA tầng 3');
  // Drop first response after actual PostgreSQL commit, then retry identical request.
  let lost=false;
  await a.route('**/api/commerce/classifieds',async r=>{
   if(r.request().method()!=='POST'||lost)return r.continue();
   const response=await r.fetch();assert.equal(response.status(),201);
   lost=true;await r.abort();
  });
  await button(a,'Đăng tin lên bảng').click();
  await a.locator('.form-error').waitFor();
  assert.equal(await a.locator('#new-ad [name=title]').inputValue(),title);
  await button(a,'Đăng tin lên bảng').click();
  await a.getByText(title,{exact:true}).waitFor();
  const own=(await req(endpoint,'GET',undefined,aToken)).mine.filter(x=>x.title===title);
  assert.equal(own.length,1,'backend persisted only one despite retry');
  const start=Date.now();
  // Natural polling, not focus or manual reload.
  await b.getByText(title,{exact:true}).waitFor({timeout:16000});
  assert.equal(await b.getByRole('button',{name:'Sửa tin của bạn'}).count(),0);
  assert.equal((await req(endpoint,'GET',undefined,bToken)).entries.find(x=>x.id===own[0].id).own,false);
  console.log('Two-account polling PASS; waited '+(Date.now()-start)+' ms for second browser');
  await b.locator('.v43-ad-card').filter({hasText:title}).getByRole('button',{name:'Ẩn / Báo cáo',exact:true}).click();
  await button(b,'Báo cáo và ẩn').click();
  await b.getByText('Đã gửi báo cáo và ẩn tin khỏi bảng tin của bạn.').waitFor();
  assert.equal(await b.getByText(title,{exact:true}).count(),0);
  assert.equal(await a.getByText(title,{exact:true}).count(),1);
  await button(b,'Hiện lại 1 tin đã ẩn').click();
  await b.getByText(title,{exact:true}).waitFor();
  await a.getByRole('button',{name:'Sửa tin của bạn'}).click();
  await a.locator('#new-ad [name=title]').fill(title+' đã sửa');
  await button(a,'Lưu thay đổi').click();
  await a.getByText(title+' đã sửa',{exact:true}).waitFor();
  await b.getByText(title+' đã sửa',{exact:true}).waitFor({timeout:16000});
  await button(a,'Kết thúc tin').click();
  await button(a,'Đăng lại 7 ngày').waitFor();
  await b.getByText(title+' đã sửa',{exact:true}).waitFor({state:'hidden',timeout:16000});
  await button(a,'Đăng lại 7 ngày').click();
  await button(a,'Kết thúc tin').waitFor();
  await b.getByText(title+' đã sửa',{exact:true}).waitFor({timeout:16000});
  for(const p of [a,b])assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  await a.getByRole('button',{name:'Xóa tin của bạn'}).click();
  await button(a,'Giữ lại').click();
  await a.getByText(title+' đã sửa',{exact:true}).waitFor();
  await a.getByRole('button',{name:'Xóa tin của bạn'}).click();
  await button(a,'Xóa tin').click();
  await a.getByText('Bạn chưa đăng tin nào',{exact:true}).waitFor();
  await b.getByText(title+' đã sửa',{exact:true}).waitFor({state:'hidden',timeout:16000});
  const guest=await page(null,320,568);await guest.getByText('Đăng nhập để xem bảng tin',{exact:true}).waitFor();
  assert.equal(await guest.locator('.v43-ad-card').count(),0);
  const demo=await page(aToken,390,844,true);await demo.locator('.v43-ad-card').first().waitFor();
  await button(demo,'Tạo tin mẫu').click();
  await demo.locator('#new-ad [name=title]').fill('Demo QA');await demo.locator('#new-ad [name=detail]').fill('Demo detail');
  await demo.locator('#new-ad [name=body]').fill('Demo body');await demo.locator('#new-ad [name=contact]').fill('Demo contact');
  await button(demo,'Lưu tin mẫu').click();await demo.getByText('Demo QA',{exact:true}).waitFor();
  assert.equal((await req(endpoint,'GET',undefined,aToken)).mine.some(x=>x.title==='Demo QA'),false);
  assert.deepEqual(errors,[]);
  console.log('Real browser+API+PostgreSQL PASS: 1440x900, 390x844, 320x568; lost response/retry, 2-account polling, report, restore, edit, end, renew, delete/cancel, guest, demo isolation.');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
