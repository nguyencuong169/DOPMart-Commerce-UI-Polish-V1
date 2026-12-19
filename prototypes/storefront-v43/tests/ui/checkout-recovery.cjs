// Exercise a real COD POST, with the response dropped after PostgreSQL commits.
// Run only against the disposable loopback database/API and the V43 preview.
const assert=require('node:assert/strict')
const fs=require('node:fs')
const {randomUUID}=require('node:crypto')
const {execFileSync}=require('node:child_process')
const {chromium}=require('playwright')
const db=new URL(process.env.DATABASE_URL)
assert.equal(db.hostname,'127.0.0.1')
assert.match(db.pathname,/^\/dopmart_qa_/)
const site='http://127.0.0.1:5175/'
const chosen='sku-04990',unit='unit-04990-can',other='sku-03188'
const send='Xác nhận đặt hàng',uncertain='Chưa xác nhận được kết quả lần gửi trước.'
const createCustomer=()=>({name:'Khách QA V43',email:randomUUID()+'@example.test',password:'test-'+randomUUID()})
async function req(path,{method='GET',body,token}={}){
 const r=await fetch('http://127.0.0.1:3000/api'+path,{method,headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:body===undefined?undefined:JSON.stringify(body)})
 assert.ok(r.ok,method+' '+path+': '+r.status)
 return r.json()
}
const availability=async()=>{
 const products=await req('/products')
 const item=products.find(x=>x.id===chosen)
 assert.ok(item?.inventory,'seeded Red Bull inventory')
 return item.inventory
}
async function screenshot(page,name){
 const folder=process.env.V43_PREVIEW_DIR
 if(!folder)return
 fs.mkdirSync(folder,{recursive:true})
 await page.evaluate(()=>document.fonts.ready)
 await page.screenshot({path:folder+'/'+name+'.png',animations:'disabled'})
}
;(async()=>{
 const browser=await chromium.launch({executablePath:process.env.DOP_BROWSER,args:['--no-sandbox','--disable-dev-shm-usage']})
 try{
 for(const committed of [true,false]){
  const customer=createCustomer()
  await req('/customer/register',{method:'POST',body:customer})
  const {token}=await req('/customer/login',{method:'POST',body:customer})
  const put=(sku,body)=>req('/commerce/cart/'+sku,{method:'PUT',body,token})
  const orders=()=>req('/commerce/orders',{token})
  const cart=()=>req('/commerce/cart',{token})
  await req('/commerce/addresses',{method:'POST',token,body:{recipient:customer.name,phone:'0900000000',address:'Tầng QA · Bàn A12'}})
  await put(chosen,{unitId:unit,quantity:1})
  await put(other,{quantity:1})
  // The second case proves an existing unavailable line also stays in the basket.
  if(!committed)execFileSync('psql',[process.env.DATABASE_URL,'-v','ON_ERROR_STOP=1','-c',
   `UPDATE "Inventory" SET quantity = "reservedQuantity" WHERE "productId" = '${other}'`])
  const stock=await availability()
  const page=await browser.newPage({viewport:committed?{width:390,height:844}:{width:320,height:568},isMobile:true,hasTouch:true,reducedMotion:'reduce'})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.setDefaultTimeout(10000)
  // Seed the authenticated browser once, not on every document navigation.
  await page.goto(site)
  await page.evaluate(t=>localStorage.setItem('dop_customer_access_token',t),token)
  await page.goto(site+'#gio-hang')
  await page.reload()
  const proceed=page.getByRole('button',{name:'Tiếp tục',exact:true})
  await proceed.waitFor()
  const checklist=page.getByRole('checkbox',{name:/Chọn tất cả/})
  const first=page.locator('[data-cart-key^="'+chosen+':"] input[type=checkbox]')
  if(committed){
   if(process.env.V43_BEFORE_URL){
    const baseline=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce'})
    await baseline.addInitScript(t=>localStorage.setItem('dop_customer_access_token',t),token)
    await baseline.goto(process.env.V43_BEFORE_URL+'#gio-hang')
    await baseline.getByRole('button',{name:'Tiếp tục',exact:true}).waitFor()
    await screenshot(baseline,'390-cart-before')
    await baseline.close()
   }
   await checklist.uncheck()
   assert.ok(await proceed.isDisabled(),'no selected lines cannot enter checkout')
   await first.check()
   assert.equal(await checklist.evaluate(el=>el.indeterminate),true)
   assert.equal(await page.locator('[data-cart-key^="'+other+'"] input').isChecked(),false)
   await screenshot(page,'390-cart-after')
   await page.getByRole('button',{name:'Xóa đã chọn',exact:true}).click()
   await first.waitFor({state:'hidden'})
   assert.deepEqual((await cart()).map(line=>line.productId),[other])
   await page.getByRole('button',{name:'Hoàn tác',exact:true}).click()
   await first.waitFor()
   assert.ok(await first.isChecked(),'undo restores the same unit and its selected state')
   assert.equal(await page.locator('[data-cart-key^="'+other+'"] input').isChecked(),false)
   assert.equal((await cart()).find(line=>line.productId===chosen).unitId,unit)
  }else{
   await page.getByRole('heading',{name:'Sản phẩm không khả dụng',exact:true}).waitFor()
   assert.equal(await first.isChecked(),true)
   assert.equal(await page.locator('[data-cart-key^="'+other+'"]').count(),0)
   await screenshot(page,'320-cart-unavailable')
  }
  assert.ok(await page.locator('.dialog-content').evaluate(el=>el.scrollWidth<=el.clientWidth+1),'no cart overflow')
  await proceed.click()
  await page.getByRole('button',{name:'Đến thanh toán',exact:true}).click()
  await page.getByRole('button',{name:send,exact:true}).waitFor()
  const selectedSummary=page.locator('.purchase-summary-item')
  const disclosure=page.locator('.order-toggle')
  if(await disclosure.count())await disclosure.click()
  assert.equal(await selectedSummary.count(),1)
  assert.match(await selectedSummary.first().innerText(),/Red Bull/i)
  if(committed){
   const back=page.getByRole('button',{name:'Quay lại',exact:true})
   await back.click()
   await page.getByRole('button',{name:'Đến thanh toán',exact:true}).waitFor()
   await back.click()
   await proceed.waitFor()
   assert.equal(await page.locator('[data-cart-key^="'+other+'"] input').isChecked(),false,'selection survives going back')
   await proceed.click()
   await page.getByRole('button',{name:'Đến thanh toán',exact:true}).click()
  }
  const posts=[]
  let upstream
  await page.route(/\/api\/commerce\/checkout$/,async route=>{
   if(route.request().method()!=='POST')return route.continue()
   posts.push(route.request().postDataJSON())
   if(posts.length>1)return route.continue()
   if(committed)upstream=await route.fetch()
   return route.abort('connectionreset')
  })
  await page.getByRole('button',{name:send,exact:true}).click()
  await page.getByText(uncertain,{exact:false}).waitFor()
  assert.equal(posts.length,1)
  assert.equal(posts[0].productIds.length,1)
  assert.ok(posts[0].productIds[0].includes(chosen))
  assert.equal(await page.evaluate(()=>sessionStorage.getItem('dop-v43-personal-receipt-key')),posts[0].key)
  if(committed){
   assert.ok(upstream?.ok(), 'checkout committed upstream: '+upstream?.status())
   const placed=await upstream.json()
   await screenshot(page,'390-response-lost')
   // Do not retry the request. Reload on Orders to recover the existing receipt.
   await page.getByRole('button',{name:'Kiểm tra đơn hàng của tôi',exact:true}).click()
   await page.getByRole('heading',{name:'Đã tạo đơn hàng',exact:true}).waitFor()
   await page.getByRole('heading',{name:'Đã tạo đơn hàng',exact:true}).waitFor()
   await page.getByRole('button',{name:'Sao chép mã đơn '+placed.id,exact:true}).waitFor()
   assert.equal(posts.length,1)
   assert.equal((await orders())[0].id,placed.id)
   await screenshot(page,'390-order-recovered')
  }else{
   assert.equal((await orders()).length,0)
   assert.deepEqual(await availability(),stock)
   assert.equal((await cart()).length,2)
   await page.getByRole('button',{name:'Kiểm tra lại lần gửi',exact:true}).click()
   await page.getByRole('heading',{name:'Đã tạo đơn hàng',exact:true}).waitFor()
   assert.equal(posts.length,2)
   assert.deepEqual(posts[1],posts[0],'retry keeps exact payload and checkout key')
  }
  const placed=await orders()
  assert.equal(placed.length,1)
  assert.equal(placed[0].checkoutKey,posts[0].key)
  assert.equal(placed[0].items.length,1)
  assert.equal(placed[0].items[0].productId,chosen)
  assert.equal(placed[0].items[0].unitId,unit)
  assert.deepEqual((await cart()).map(line=>line.productId),[other])
  const after=await availability()
  assert.equal(after.quantity,stock.quantity,'physical stock is unchanged before fulfillment')
  assert.equal(after.availableQuantity,stock.availableQuantity-1,'reservation happens only once')
  assert.equal(await page.evaluate(()=>sessionStorage.getItem('dop-v43-personal-receipt-key')),null)
  assert.deepEqual(errors,[])
  console.log('PASS',committed?'lost response after commit: recovered receipt without retry':'no request reached server: retry reused the exact key','; one order, one stock reservation, unchecked or unavailable cart line retained')
  await page.close()
 }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
