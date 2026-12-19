// Run against a disposable PostgreSQL seed + the real local API and V43.
// No existing customer, order or subscription is changed.
const assert=require('node:assert/strict')
const { chromium }=require('playwright')
const { randomUUID }=require('node:crypto')
const fs=require('node:fs')
const db=new URL(process.env.DATABASE_URL)
assert.equal(db.hostname,'127.0.0.1')
assert.match(db.pathname,/^\/dopmart_qa_/)
const service='http://127.0.0.1:3000/api', site='http://127.0.0.1:5175/'
const out=process.env.V43_PREVIEW_DIR
if(out)fs.mkdirSync(out,{recursive:true})
async function req(path,token,{method='GET',body}={}){
 const res=await fetch(service+path,{method,headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:body===undefined?undefined:JSON.stringify(body)})
 const value=await res.json()
 assert.ok(res.ok,method+' '+path+': '+res.status)
 return value
}
async function customer(){
 const credentials={name:'QA V43',email:randomUUID()+'@example.test',password:'Test-'+randomUUID()}
 await req('/customer/register',null,{method:'POST',body:credentials})
 return {credentials,token:(await req('/customer/login',null,{method:'POST',body:credentials})).token}
}
async function makeOrder(token){
 await req('/commerce/cart/sku-04990',token,{method:'PUT',body:{unitId:'unit-04990-can',quantity:1}})
 const q=await req('/commerce/quote',token,{method:'POST',body:{}})
 return req('/commerce/checkout',token,{method:'POST',body:{key:randomUUID(),address:'Bàn QA',recipient:'QA',phone:'0900000000',payment:'cod',expectedTotal:q.total,reviewToken:q.reviewToken}})
}
;(async()=>{
 const [{token},second]=[await customer(),await customer()]
 const browser=await chromium.launch({executablePath:process.env.DOP_BROWSER,args:['--no-sandbox','--disable-dev-shm-usage']})
 const before=process.env.V43_BEFORE_URL
 try{
  for(const [width,height] of [[320,568],[390,844],[1440,900]]){
   const page=await browser.newPage({viewport:{width,height},reducedMotion:'reduce'})
   await page.addInitScript(t=>{if(!sessionStorage.qaToken){localStorage.setItem('dop_customer_access_token',t);sessionStorage.qaToken='1'}},token)
   page.on('pageerror',e=>console.error('Page error:',e.message))
   const b=width>=801
   if(before&&out&&width!==320){
    await page.goto(before);await page.locator('#stage .hero').first().waitFor()
    assert.equal(await page.getByRole('button',{name:/^Thông báo/}).count(),0)
    await page.screenshot({path:out+'/'+width+'-truoc.png',animations:'disabled'})
   }
   const stream=page.waitForResponse(r=>r.url().endsWith('/commerce/notifications/events')&&r.status()===200,{timeout:8000})
   await page.goto(site)
   const bell=page.getByRole('button',{name:/^Thông báo(,|$)/})
   await bell.waitFor()
   if(width===320) {
    const logo=await page.getByRole('button',{name:'DOP Mart – Trang chủ'}).boundingBox()
    const search=await page.getByRole('button',{name:'Tìm món',exact:true}).boundingBox()
    assert.ok(logo.x+logo.width<=search.x+1,JSON.stringify({logo,search}))
   }
   await stream
   let order
   if(width===320){
    const items=(await req('/commerce/notifications',token)).items
    assert.equal(items.length,0)
    order=await makeOrder(token)
   }
   await page.getByRole('button',{name:'Thông báo, 1 chưa đọc'}).waitFor({timeout:8000})
   await bell.click()
   const panel=page.getByRole('dialog',{name:'Thông báo',exact:true})
   await panel.getByRole('link',{name:/Xem đơn hàng/}).waitFor()
   const [rect,button]=await Promise.all([panel.boundingBox(),bell.boundingBox()])
   assert.ok(rect.x>=0&&rect.x+rect.width<=width+1&&rect.y+rect.height<=height+1,JSON.stringify({rect,width,height}))
   if(b){
    assert.equal(await panel.getAttribute('popover'),'manual')
    assert.ok(Math.abs(rect.y-(button.y+button.height+8))<=1)
   }else{
    assert.equal(await panel.getAttribute('popover'),null)
    assert.ok(Math.abs(rect.y+rect.height-height)<=1)
   }
   await page.keyboard.press('Escape')
   await panel.waitFor({state:'hidden'})
   assert.equal(await bell.evaluate(el=>el===document.activeElement),true)
   await bell.click()
   if(out&&width!==320)await page.screenshot({path:out+'/'+width+'-sau.png',animations:'disabled'})
   if(width===1440){
    await panel.getByRole('button',{name:'Cài đặt thông báo'}).click()
    const prefs=page.getByRole('dialog',{name:'Cài đặt thông báo'})
    const news=prefs.getByRole('switch',{name:'Tin DOP Mart'}),promo=prefs.getByRole('switch',{name:'Khuyến mãi'})
    await news.waitFor()
    assert.equal(await news.getAttribute('aria-checked'),'false')
    await news.click();await prefs.getByText('Đã lưu tùy chọn.').waitFor()
    assert.deepEqual(await req('/commerce/notification-preferences',token),{news:true,promotions:false})
    assert.equal(await promo.getAttribute('aria-checked'),'false')
    if(out)await page.screenshot({path:out+'/1440-tuy-chon.png',animations:'disabled'})
    await prefs.getByRole('button',{name:'Về thông báo'}).click()
    await panel.getByRole('link',{name:/Xem đơn hàng/}).click()
    await page.getByRole('button',{name:'Mua lại',exact:true}).waitFor()
    await page.getByRole('button',{name:'Mua lại',exact:true}).click()
    const submit=page.getByRole('button',{name:'Thêm món đã chọn',exact:true})
    await submit.waitFor()
    const checked=page.locator('#drawer input[type=checkbox]').first()
    assert.equal(await checked.isChecked(),true)
    await checked.uncheck();assert.equal(await submit.isDisabled(),true);await checked.check()
    await submit.click()
    await page.getByText(/Đã thêm 1 phần vào giỏ cá nhân/).waitFor()
    const cart=await req('/commerce/cart',token)
    assert.ok(cart.some(row=>row.productId==='sku-04990'&&row.unitId==='unit-04990-can'&&row.quantity===1))
    assert.equal((await req('/commerce/notifications',token)).unreadCount,0)
    await page.goto(site+'#don-hang');await page.reload()
    const input=page.getByRole('searchbox',{name:'Tìm đơn hàng'})
    await input.waitFor();await input.fill('khong-co-don-nay')
    await page.getByText('Không tìm thấy đơn',{exact:true}).waitFor()
    await page.getByRole('button',{name:'Xóa bộ lọc'}).click()
    assert.equal(await input.inputValue(),'')
    await req('/commerce/wishlist/sku-04990',token,{method:'PUT'})
    if(before&&out){
     await page.goto(before+'#yeu-thich');await page.getByRole('button',{name:'Xem món',exact:true}).waitFor()
     await page.screenshot({path:out+'/1440-yeu-thich-truoc.png',animations:'disabled'})
    }
    await page.goto(site+'#yeu-thich')
    const wish=page.getByRole('searchbox',{name:'Tìm trong yêu thích'})
    await wish.waitFor();await wish.fill('khong-co-du-lieu')
    await page.getByText('Không tìm thấy món',{exact:true}).waitFor()
    await wish.fill('Red Bull')
    const choose=page.getByRole('checkbox',{name:/Chọn Red Bull/i}).first()
    await choose.check()
    if(out)await page.screenshot({path:out+'/1440-yeu-thich-sau.png',animations:'disabled'})
    await page.getByRole('button',{name:'Thêm 1 món vào giỏ cá nhân',exact:true}).click()
    await page.getByText('Đã thêm 1 món vào giỏ cá nhân.',{exact:true}).waitFor()
    assert.equal((await req('/commerce/cart',token)).find(x=>x.productId==='sku-04990').quantity,2)
    await page.getByRole('button',{name:/^Xem Red Bull/}).first().click()
    await page.waitForURL(/#mon-db-/)
    await page.goto(site+'#tai-khoan')
    await page.getByRole('heading',{name:'Đã xem gần đây'}).waitFor()
    await page.getByRole('heading',{name:'Đơn đang xử lý'}).waitFor()
    await page.getByRole('heading',{name:'Có thể bạn thích'}).waitFor()
    if(out)await page.screenshot({path:out+'/1440-tai-khoan-sau.png',animations:'disabled'})
    await page.getByRole('button',{name:'Xóa lịch sử xem'}).click()
    await page.getByRole('heading',{name:'Đã xem gần đây'}).waitFor({state:'hidden'})
    await page.getByRole('link',{name:'Cài đặt thông báo',exact:true}).click()
    const fromAccount=page.getByRole('switch',{name:'Tin DOP Mart'})
    await fromAccount.waitFor()
    assert.equal(await fromAccount.getAttribute('aria-checked'),'true')
   }
   console.log('PASS',width,height,'header and inbox',width===1440?'preferences, receipt, reorder, search':'')
   await page.close()
  }
  assert.equal((await req('/commerce/notifications',second.token)).unreadCount,0)
  const group=await req('/commerce/group-orders',token,{method:'POST',body:{durationMinutes:30}})
  await req('/commerce/group-orders/join',second.token,{method:'POST',body:{inviteCode:group.inviteCode}})
  await req('/commerce/wishlist/sku-04990',second.token,{method:'PUT'})
  const member=await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce'})
  await member.addInitScript(({token,code})=>{
   if(sessionStorage.qaToken)return
   localStorage.setItem('dop_customer_access_token',token)
   localStorage.setItem('dop-v43-group-shopping',JSON.stringify({code,mode:'group'}))
   sessionStorage.qaToken='1'
  },{token:second.token,code:group.inviteCode})
  await member.goto(site)
  await member.getByText('Đang mua cho nhóm',{exact:true}).waitFor()
  await member.goto(site+'#yeu-thich')
  await member.getByRole('checkbox',{name:/Chọn Red Bull/}).first().check()
  await member.getByRole('button',{name:'Thêm 1 món vào giỏ nhóm'}).click()
  await member.getByText('Đã thêm 1 món vào giỏ nhóm.',{exact:true}).waitFor()
  assert.equal((await req('/commerce/cart',second.token)).length,0)
  const room='/commerce/group-orders/'+group.id
  const confirmed=await req(room,token)
  assert.ok(confirmed.members.some(m=>!m.isMe&&m.items.some(row=>row.productId==='sku-04990'&&row.quantity===1)))
  await member.goto(site);await member.getByRole('button',{name:'Thông báo',exact:true}).waitFor()
  await req(room+'/ready',token,{method:'POST',body:{}})
  await req(room+'/ready',second.token,{method:'POST',body:{}})
  const groupQuote=await req(room+'/quote',token,{method:'POST',body:{}})
  await req(room+'/checkout',token,{method:'POST',body:{key:randomUUID(),address:'Bàn QA',recipient:'QA',phone:'0900000000',payment:'cod',expectedTotal:groupQuote.total,reviewToken:groupQuote.reviewToken}})
  await member.getByRole('button',{name:'Thông báo, 1 chưa đọc',exact:true}).click()
  await member.getByRole('link',{name:/^Vào nhóm/}).click()
  await member.waitForURL(new RegExp('#tham-gia/'+group.inviteCode))
  console.log('PASS group wishlist uses shared cart, untouched personal cart; group notice opens the room')
  await member.close()
  const guest=await browser.newPage()
  await guest.goto(site);await guest.locator('#stage .hero').first().waitFor()
  assert.equal(await guest.getByRole('button',{name:/^Thông báo/}).count(),0)
  await guest.goto(site+'?demo=1');await guest.locator('#stage .hero').first().waitFor()
  assert.equal(await guest.getByRole('button',{name:/^Thông báo/}).count(),0)
  console.log('PASS account isolation, guest and demo')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
