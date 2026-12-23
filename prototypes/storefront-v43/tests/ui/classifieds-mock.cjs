// Runs against built V43 on loopback with all /api requests intercepted.
// No external API or PostgreSQL. DOP_BROWSER=/usr/bin/chromium node <this file>
const assert=require('node:assert/strict')
const {chromium}=require('playwright')
const origin='http://127.0.0.1:5175'
const posts=[], hidden=new Map(), requests=[]
let outage=false, loseCreate=false
const feed=(actor)=>{
 const active=p=>!p.ended&&!p.deleted&&p.until>Date.now()
 const list=p=>({...p,own:p.owner===actor,expired:!active(p)})
 const h=hidden.get(actor)||new Set()
 return {entries:posts.filter(p=>active(p)&&!h.has(p.id)).map(list),mine:posts.filter(p=>p.owner===actor&&!p.deleted).map(list),hiddenCount:posts.filter(p=>active(p)&&h.has(p.id)).length}
}
async function intercept(route){
 const req=route.request(), actor=req.headers().authorization?.replace('Bearer ','')
 const path=new URL(req.url()).pathname.replace(/^\/api/,'')
 const method=req.method(), body=req.postDataJSON()
 const json=(data,status=200)=>route.fulfill({status,json:data})
 if(!path.startsWith('/commerce/classifieds')){
  if(path==='/commerce/profile')return json({name:'QA',phone:'0900000000'})
  if(path.includes('notification-preferences'))return json({news:false,promotions:false})
  if(path.includes('/events'))return route.fulfill({status:503,body:''})
  if(path.includes('voucher-catalog'))return json({offers:[],signedIn:true})
  return json([])
 }
 requests.push({actor,path,method,body})
 if(!actor)return json({},401)
 if(outage&&method==='GET')return json({},503)
 if(method==='GET')return json(feed(actor))
 if(path==='/commerce/classifieds'){
  let p=posts.find(p=>p.owner===actor&&p.requestId===body.requestId)
  if(!p){p={...body,id:'opaque_'+posts.length,owner:actor,author:'QA',created:Date.now(),until:Date.now()+7*86400000,version:1,ended:false};posts.push(p)}
  if(loseCreate){loseCreate=false;return route.abort()}
  return json(p,201)
 }
 if(path.endsWith('/restore')){hidden.delete(actor);return json({ok:true})}
 const [,id,action]=path.slice('/commerce/classifieds'.length).split('/')
 const p=posts.find(p=>p.id===id)
 if(!p)return json({},404)
 if(action==='report'){if(!hidden.has(actor))hidden.set(actor,new Set());hidden.get(actor).add(id);return json({ok:true})}
 if(p.owner!==actor||p.version!==body.version)return json({},409)
 if(method==='PATCH')Object.assign(p,body)
 if(action==='finish')p.ended=true
 if(action==='renew'){p.ended=false;p.until=Date.now()+7*86400000}
 if(action==='delete')p.deleted=true
 p.version++
 return json({ok:true})
}
;(async()=>{
 const browser=await chromium.launch({executablePath:process.env.DOP_BROWSER||'/usr/bin/chromium',args:['--no-sandbox','--disable-dev-shm-usage']})
 const errors=[]
 async function page(actor,width,height,demo=false){
  const context=await browser.newContext({viewport:{width,height},reducedMotion:'reduce',isMobile:width<600,hasTouch:width<600})
  await context.route('**/api/**',route=>{if(demo){errors.push('Unexpected demo API request '+route.request().url());return route.abort()}return intercept(route)})
  if(actor)await context.addInitScript(t=>localStorage.setItem('dop_customer_access_token',t),actor)
  const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(15000)
  await page.goto(origin+(demo?'/?demo=1':'/')+'#rao-vat')
  await page.getByRole('tab',{name:'Bảng tin'}).waitFor()
  return page
 }
 const button=(p,label)=>p.getByRole('button',{name:label,exact:true})
 const title='QA - Bàn phím'
 try{
  const a=await page('A',1440,900), b=await page('B',390,844)
  await a.getByText('Chưa có tin đang hiển thị',{exact:true}).waitFor()
  await b.getByText('Chưa có tin đang hiển thị',{exact:true}).waitFor()
  await button(a,'Đăng tin mới').click()
  await a.locator('#new-ad [name=title]').fill(title)
  await a.locator('#new-ad [name=body]').fill('Nội dung QA')
  await a.locator('#new-ad [name=contact]').fill('QA tầng 3')
  await a.locator('#new-ad [name=detail]').fill('250.000đ')
  loseCreate=true
  await button(a,'Đăng tin lên bảng').click()
  await a.locator('.form-error').waitFor()
  assert.equal(await a.locator('#new-ad [name=title]').inputValue(),title)
  await button(a,'Đăng tin lên bảng').click()
  await a.getByText(title,{exact:true}).waitFor()
  assert.equal(posts.length,1,'retry reuses request ID')
  await a.getByRole('tab',{name:/Tin của tôi/}).press('Home')
  assert.equal(await a.getByRole('tab',{name:/Bảng tin/}).getAttribute('aria-selected'),'true')
  const community = button(a,'Góc DOP')
  assert.equal(await community.getAttribute('aria-expanded'),'false')
  await community.click()
  assert.equal(await community.getAttribute('aria-expanded'),'true')
  await community.click()
  const search = a.getByRole('searchbox',{name:'Tìm tin rao vặt'})
  await search.fill('bàn phím')
  await button(a,'Xóa từ khóa tìm tin').click()
  assert.equal(await search.inputValue(),'')
  assert.ok(await search.evaluate(input=>document.activeElement===input))
  assert.equal(requests.filter(r=>r.actor==='A'&&r.path==='/commerce/classifieds'&&r.method==='POST').length,2)
  await b.evaluate(()=>window.dispatchEvent(new Event('focus')))
  await b.getByText(title,{exact:true}).waitFor()
  assert.equal(await b.getByRole('button',{name:'Sửa tin của bạn'}).count(),0)
  assert.ok(await a.locator('.dialog-content').evaluate(el=>el.scrollWidth<=el.clientWidth+1))
  assert.ok(await b.locator('.dialog-content').evaluate(el=>el.scrollWidth<=el.clientWidth+1))
  await button(b,'Ẩn / Báo cáo').click()
  await button(b,'Báo cáo và ẩn').click()
  await b.getByText('Đã gửi báo cáo và ẩn tin khỏi bảng tin của bạn.').waitFor()
  assert.equal(await b.getByText(title,{exact:true}).count(),0)
  // Changing account in the same tab must not retain the prior account's hide or ownership.
  await b.evaluate(()=>{localStorage.setItem('dop_customer_access_token','C');window.dispatchEvent(new Event('storage'))})
  await b.getByText(title,{exact:true}).waitFor()
  assert.equal(await button(b,'Hiện lại 1 tin đã ẩn').count(),0)
  await b.evaluate(()=>{localStorage.setItem('dop_customer_access_token','B');window.dispatchEvent(new Event('storage'))})
  await button(b,'Hiện lại 1 tin đã ẩn').click()
  await b.getByText(title,{exact:true}).waitFor()
  await a.getByRole('button',{name:'Sửa tin của bạn'}).click()
  await a.locator('#new-ad [name=title]').fill(title+' đã sửa')
  await button(a,'Lưu thay đổi').click()
  await a.getByText(title+' đã sửa',{exact:true}).waitFor()
  await b.evaluate(()=>window.dispatchEvent(new Event('focus')))
  await b.getByText(title+' đã sửa',{exact:true}).waitFor()
  await button(a,'Kết thúc tin').click()
  await button(a,'Đăng lại 7 ngày').waitFor()
  await b.evaluate(()=>window.dispatchEvent(new Event('focus')))
  await b.getByText(title+' đã sửa',{exact:true}).waitFor({state:'hidden'})
  await button(a,'Đăng lại 7 ngày').click()
  await button(a,'Kết thúc tin').waitFor()
  await a.getByRole('button',{name:'Xóa tin của bạn'}).click()
  await button(a,'Giữ lại').click()
  await a.getByText(title+' đã sửa',{exact:true}).waitFor()
  await a.getByRole('button',{name:'Xóa tin của bạn'}).click()
  await button(a,'Xóa tin').click()
  await a.getByText('Bạn chưa đăng tin nào',{exact:true}).waitFor()
  outage=true
  await b.evaluate(()=>window.dispatchEvent(new Event('focus')))
  await button(b,'Thử lại').waitFor()
  assert.equal(await b.locator('.v43-ad-card').count(),0,'no seeds on outage')
  outage=false
  await button(b,'Thử lại').click()
  await b.getByText('Chưa có tin đang hiển thị',{exact:true}).waitFor()
  const guest=await page(null,320,568)
  await guest.getByText('Đăng nhập để xem bảng tin',{exact:true}).waitFor()
  assert.equal(await guest.locator('.v43-ad-card').count(),0)
  assert.ok(await guest.locator('.dialog-content').evaluate(el=>el.scrollWidth<=el.clientWidth+1))
  const demo=await page('A',390,844,true)
  await demo.locator('.v43-ad-card').first().waitFor()
  await button(demo,'Tạo tin mẫu').click()
  await demo.locator('#new-ad [name=title]').fill('Demo QA')
  await demo.locator('#new-ad [name=body]').fill('Demo body')
  await demo.locator('#new-ad [name=contact]').fill('Demo contact')
  await demo.locator('#new-ad [name=detail]').fill('250.000đ')
  await button(demo,'Lưu tin mẫu').click()
  await demo.getByText('Demo QA',{exact:true}).waitFor()
  assert.deepEqual(errors,[])
  console.log('Classifieds browser mock passed: 1440x900, 390x844, 320x568; create/retry/ownership/edit/report/restore/end/renew/delete/cancel/outage/demo.')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
