// Local browser fixture: no real payments, emails or database writes.
// Use DOP_PREPAID_URL and DOP_BROWSER against a built V43 preview.
const assert=require('node:assert/strict')
const {mkdirSync}=require('node:fs')
const {chromium}=require('playwright')
const site=process.env.DOP_PREPAID_URL??'http://127.0.0.1:5175/'
assert.equal(new URL(site).hostname,'127.0.0.1')
const gift='purchase-fixture.'+'a'.repeat(43)
const data=[200000,300000].map((faceValue,i)=>({id:'plan-'+faceValue,name:'Thẻ '+faceValue/1000+'k',faceValue,price:i?280000:190000,active:true}))
const demoCard={id:'wallet-test-7097',name:'Thẻ DOP 200k',faceValue:200000,balance:70000,status:'ACTIVE',claimedAt:'2026-12-23T02:00:00Z'}
const isDop={productId:'fixture-dop',unitId:'',quantity:1,unitPrice:95000,availableUnitStock:4,product:{name:'Món DOP',partnerStore:null}}
const partner={id:'fixture-seller',name:'Quầy thử',selfFulfilled:true}
const isSeller={productId:'fixture-shop',unitId:'',quantity:1,unitPrice:30000,availableUnitStock:4,product:{name:'Món gian hàng',partnerStore:partner}}
function open(page,fragment){return page.goto(site+'#'+fragment,{waitUntil:'domcontentloaded',timeout:30000})}
function button(page,text){return page.getByRole('button',{name:text,exact:true})}
async function shot(page,name){
 const root=process.env.DOP_PREPAID_SHOTS
 if(!root)return
 mkdirSync(root,{recursive:true})
 await page.evaluate(()=>document.fonts.ready)
 await page.screenshot({path:root+'/'+name+'.png',animations:'disabled'})
}
async function registerGift(browser){
 const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce'})
 page.setDefaultTimeout(15000)
 let claimed=false; const logs=[]
 await page.route('**/uploads/**',r=>r.fulfill({status:204}))
 await page.route('**/api/**',async r=>{
  const path=new URL(r.request().url()).pathname, method=r.request().method()
  let body=[]
  logs.push([path,method,r.request().postDataJSON()])
  if(path.endsWith('/claim-preview')){
   assert.equal(method,'POST');assert.equal(r.request().postDataJSON().code,gift)
   body={faceValue:300000}
  }
  if(path.endsWith('/register'))body={id:'new-buyer'}
  if(path.endsWith('/login'))body={token:'new-token'}
  if(path.endsWith('/claim')){
   assert.equal(method,'POST');assert.equal(r.request().headers().authorization,'Bearer new-token')
   assert.equal(r.request().postDataJSON().code,gift)
   claimed=true;body={...demoCard,balance:300000,faceValue:300000}
  }
  if(path.endsWith('/plans'))body=data
  if(path.endsWith('/prepaid'))body={cards:claimed?[{...demoCard,balance:300000,faceValue:300000}]:[],purchases:[],entries:[]}
  return r.fulfill({json:body})
 })
 await open(page,'nhan-the?ma='+encodeURIComponent(gift))
 await button(page,'Tạo tài khoản để nhận thẻ').waitFor()
 assert.equal(new URL(page.url()).hash,'#nhan-the')
 await shot(page,'v43-390-nhan-the')
 await button(page,'Tạo tài khoản để nhận thẻ').click()
 await page.locator('#register-name').waitFor()
 // Guard the authentication continuation across an actual tab reload.
 await page.reload({waitUntil:'domcontentloaded',timeout:30000})
 await page.locator('#register-name').fill('Người nhận thử')
 await page.locator('#register-email').fill('fixture@example.test')
 await page.locator('#register-password').fill('fixture-password-2026')
 await page.locator('#register-confirm').fill('fixture-password-2026')
 await page.locator('#register').getByRole('button',{name:'Đăng ký',exact:true}).click()
 await button(page,'Nhận thẻ vào tài khoản').click()
 assert.equal(logs.filter(([url])=>url.endsWith('/claim')).length,1)
 await page.getByRole('heading',{name:'Số dư khả dụng'}).waitFor()
 await page.getByText('300.000đ',{exact:true}).first().waitFor()
 assert.equal(new URL(page.url()).hash,'#the-tra-truoc')
 assert.equal(await page.evaluate(()=>sessionStorage.getItem('dop-v43-pending-prepaid')),null)
 await shot(page,'v43-390-da-nhan')
 await page.close()
}
async function purchase(browser){
 const page=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'})
 page.setDefaultTimeout(15000)
 await page.addInitScript(()=>localStorage.setItem('dop_customer_access_token','buyer-token'))
 const posts=[]
 let result
 await page.route('**/uploads/**',r=>r.fulfill({status:204}))
 await page.route('**/api/**',async r=>{
  const path=new URL(r.request().url()).pathname
  let body=[]
  if(path.endsWith('/plans'))body=data
  if(path.endsWith('/prepaid'))body={cards:[demoCard],purchases:result?[result]:[],entries:[]}
  if(path.endsWith('/prepaid/purchases')){
   const sent=r.request().postDataJSON();posts.push(sent)
   result={id:'purchase-pending-2093',planId:sent.planId,name:'Thẻ DOP 300k',createdAt:new Date().toISOString(),
    status:'PENDING',faceValue:300000,price:280000,mode:sent.mode,claimed:false}
   body=result
   // The successful write reply was lost. Retry must use the same request key.
   if(posts.length===1)return r.abort('connectionreset')
  }
  return r.fulfill({json:body})
 })
 await open(page,'the-tra-truoc')
 await page.getByRole('button',{name:/Thẻ 300k.*300/}).click()
 await page.getByRole('radio',{name:'Gửi tặng'}).check()
 await button(page,'Gửi yêu cầu mua thẻ').click()
 await button(page,'Kiểm tra lại yêu cầu').click()
 await page.getByText('#ING-2093',{exact:true}).waitFor()
 assert.deepEqual(posts[1],posts[0])
 await page.locator('.v43-prepaid-request-notice').getByText('280.000đ',{exact:true}).waitFor()
 await page.locator('.v43-prepaid-request-notice').getByRole('button',{name:'Sao chép mã yêu cầu'}).waitFor()
 assert.equal(posts[0].mode,'gift');assert.equal(posts[0].planId,'plan-300000')
 assert.equal(await page.getByRole('button',{name:'Sao chép liên kết'}).count(),0)
 await shot(page,'v43-1440-the-tra-truoc')
 await page.close()
}

async function expectFocused(page,kind,id){
 await page.locator('#v43-'+kind+'-'+id+'[data-focused]:focus').waitFor()
 assert.equal(new URL(page.url()).hash,'#the-tra-truoc?'+kind+'='+id)
 assert.equal(await page.locator('.v43-prepaid [data-focused]').count(),1)
}

async function cardLogin(browser){
 const page=await browser.newPage({viewport:{width:320,height:568},isMobile:true,hasTouch:true,reducedMotion:'reduce'})
 page.setDefaultTimeout(10000)
 const cardId='recipient-card-42', fragment='the-tra-truoc?card='+cardId
 const owners=[],writes=[]
 await page.route('**/uploads/**',r=>r.fulfill({status:204}))
 await page.route('**/api/**',r=>{
  const request=r.request(),path=new URL(request.url()).pathname
  if(path.includes('/prepaid')&&request.method()!=='GET')writes.push(path)
  let body=[]
  if(path.endsWith('/login'))body={token:'recipient-token'}
  if(path.endsWith('/plans'))body=data
  if(path.endsWith('/prepaid')){
   const auth=request.headers().authorization
   owners.push(auth)
   const cards=auth==='Bearer recipient-token'?[demoCard,{...demoCard,id:cardId}]:[demoCard]
   body={cards,purchases:[],entries:[]}
  }
  return r.fulfill({json:body})
 })
 await open(page,fragment)
 await button(page,'Đăng nhập để xem thẻ').click()
 await page.locator('#login-email').waitFor()
 assert.deepEqual(owners,[])
 await page.reload({waitUntil:'domcontentloaded'})
 await page.locator('#login-email').fill('recipient@example.test')
 await page.locator('#login-password').fill('fixture-password-2026')
 await button(page,'Đăng nhập').click()
 await expectFocused(page,'card',cardId)
 assert.equal(owners.at(-1),'Bearer recipient-token')
 assert.equal(await page.evaluate(()=>sessionStorage.getItem('dop-v43-pending-prepaid')),null)
 await page.reload({waitUntil:'domcontentloaded'})
 await expectFocused(page,'card',cardId)
 // A second account opening the same URL must not fall back to its first card.
 await page.evaluate(()=>localStorage.setItem('dop_customer_access_token','other-token'))
 await page.reload({waitUntil:'domcontentloaded'})
 await page.getByText('Không tìm thấy yêu cầu hoặc thẻ này trong tài khoản của bạn.',{exact:true}).waitFor()
 assert.equal(owners.at(-1),'Bearer other-token')
 assert.equal(await page.locator('#v43-card-'+cardId+', .v43-prepaid [data-focused]').count(),0)
 assert.deepEqual(writes,[])
 await page.close()
}

async function realtimeGift(browser,width){
 const page=await browser.newPage({viewport:{width,height:width<800?844:900},isMobile:width<800,hasTouch:width<800,reducedMotion:'reduce'})
 page.setDefaultTimeout(15000)
 await page.addInitScript(()=>{
  localStorage.setItem('dop_customer_access_token','buyer-token')
  Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async value=>{window.__qaCopied=value}}})
 })
 let approved=false, purchases=[], walletLoads=0, notices=[], cardBalance=200000
 const posts=[]
 const purchaseId='purchase-focus-200',cardId='card-focus-200',notice={id:'notice-gift',kind:'prepaid',title:'Thẻ quà tặng đã được cấp',body:'Mệnh giá 200.000đ. Đã xác nhận 190.000đ. Chỉ chia sẻ liên kết với người nhận.',href:'/prepaid?purchase='+purchaseId,createdAt:new Date().toISOString(),readAt:null}
 await page.route('**/uploads/**',r=>r.fulfill({status:204}))
 await page.route('**/api/**',async r=>{
  const path=new URL(r.request().url()).pathname
  let body=[]
  if(path.endsWith('/plans'))body=data
  if(path.endsWith('/notifications/events'))return r.fulfill({status:200,contentType:'text/event-stream',body:'data: {"kind":"sync"}\n\n'})
  if(path.endsWith('/notifications'))body={items:notices,unreadCount:notices.length}
  if(path.includes('/notifications/')&&path.endsWith('/read'))body={ok:true}
  if(path.endsWith('/prepaid/purchases')){
   const sent=r.request().postDataJSON()
   posts.push(sent)
   const requestId=posts.length===1?purchaseId:'purchase-another-20'+posts.length
   body={id:requestId,planId:sent.planId,name:'Thẻ DOP 200k',createdAt:new Date().toISOString(),status:'PENDING',faceValue:200000,price:190000,mode:sent.mode,claimed:false,expiresAt:'2027-12-25T00:00:00Z'}
   purchases.unshift(body)
  }
  if(path.includes('/prepaid/purchases/')&&path.endsWith('/cancel')){
   const id=path.split('/').at(-2)
   purchases=purchases.map(p=>p.id===id?{...p,status:'CANCELLED'}:p)
   body={ok:true}
  }
  if(path.endsWith('/prepaid')){
   walletLoads++
   body={purchases:approved?purchases.map(p=>p.id===purchaseId?({...p,status:'CONFIRMED',claimCode:gift}):p):purchases,
    cards:approved?[{...demoCard,id:cardId,balance:cardBalance,faceValue:200000}]:[],
    entries:approved?[{id:'debit-fixture',cardId,orderId:'order-fixture',kind:'DEBIT',amount:-143750,balanceAfter:56250,createdAt:new Date().toISOString()}]:[]}
  }
  if(path.endsWith('/orders'))body=[{id:'order-fixture',status:'pending',subtotal:170000,total:170000,amountDue:26250,prepaidAmount:143750,createdAt:new Date().toISOString(),items:[],combos:[],sellerOrders:[]}]
  return r.fulfill({json:body})
 })
 await open(page,'the-tra-truoc')
 await page.getByRole('button',{name:/Thẻ 200k.*200/}).click()
 await page.getByRole('radio',{name:'Gửi tặng'}).check()
 await button(page,'Gửi yêu cầu mua thẻ').click()
 const latest=page.locator('.v43-prepaid-request-notice')
 await latest.getByText('190.000đ',{exact:true}).waitFor()
 await latest.getByRole('button',{name:'Sao chép mã yêu cầu'}).click()
 assert.equal(await page.evaluate(()=>window.__qaCopied),purchaseId)
 assert.equal(await button(page,'Gửi yêu cầu mua thẻ').count(),0,'purchase form is replaced')
 assert.equal(await page.getByRole('heading',{name:'Chọn mệnh giá'}).count(),0)
 assert.equal(await page.locator('#v43-purchase-'+purchaseId).count(),1,'request rendered once')
 assert.equal(await page.getByText(purchaseId,{exact:true}).count(),0,'show only short ID')
 assert.equal(posts.length,1)
 await shot(page,'v43-'+width+'-pending-200')
 // Persist the workflow across a real reload, without replaying the purchase POST.
 await page.reload({waitUntil:'domcontentloaded',timeout:30000})
 await latest.getByText('190.000đ',{exact:true}).waitFor()
 assert.equal(await button(page,'Gửi yêu cầu mua thẻ').count(),0)
 assert.equal(posts.length,1)
 assert.equal(await page.getByRole('button',{name:'Sao chép liên kết',exact:true}).count(),0)
 const previousWalletLoads=walletLoads
 approved=true;notices=[notice];cardBalance=56250
 // The finite SSE fixture reconnects and emits another authenticated sync.
 // No manual Cập nhật click or reload allowed before this assertion.
 await button(page,'Sao chép liên kết').waitFor()
 assert.ok(walletLoads>previousWalletLoads)
 assert.equal(await page.getByText(gift,{exact:false}).count(),0,'claim secret must not be rendered')
 await button(page,'Sao chép mã nhận quà').click()
 assert.equal(await page.evaluate(()=>window.__qaCopied),gift)
 await page.getByText('Đã sao chép mã nhận quà.',{exact:true}).waitFor()
 await button(page,'Sao chép liên kết').click()
 assert.match(await page.evaluate(()=>window.__qaCopied),/#nhan-the\?ma=purchase-fixture\.a{43}$/)
 await page.getByText('Đã sao chép liên kết nhận quà.',{exact:true}).waitFor()
 // Capture the confirmed gift record before scrolling down to the ledger.
 await latest.scrollIntoViewIfNeeded()
 await shot(page,'v43-'+width+'-gift-share')
 assert.ok(await latest.getByRole('button',{name:'Sao chép mã nhận quà'}).evaluate(el=>el.getBoundingClientRect().width<el.closest('.v43-request-share').getBoundingClientRect().width))
 await page.getByText('Còn 56.250đ',{exact:true}).waitFor()
 await page.locator('.v43-prepaid-ledger-row').scrollIntoViewIfNeeded()
 await shot(page,'v43-'+width+'-wallet-synced')
 // Only a deliberate start-new action can create another request.
 await button(page,'Tạo yêu cầu khác').click()
 await page.getByRole('button',{name:/Thẻ 200k.*200/}).click()
 await button(page,'Gửi yêu cầu mua thẻ').click()
 await latest.getByText('190.000đ',{exact:true}).waitFor()
 assert.equal(posts.length,2)
 assert.notEqual(posts[1].key,posts[0].key)
 assert.equal(await page.locator('#v43-purchase-'+purchaseId).count(),1)
 await latest.getByRole('button',{name:'Hủy yêu cầu',exact:true}).click()
 await latest.getByRole('button',{name:'Xác nhận hủy yêu cầu',exact:true}).click()
 await latest.getByText('Đã hủy',{exact:true}).waitFor()
 assert.equal(await latest.getByRole('button',{name:/Sao chép mã yêu cầu/}).count(),0)
 await button(page,'Tạo yêu cầu khác').click()
 await page.getByRole('button',{name:/Thẻ 200k.*200/}).click()
 await button(page,'Gửi yêu cầu mua thẻ').click()
 await latest.getByText('190.000đ',{exact:true}).waitFor()
 purchases=purchases.map(p=>p.id==='purchase-another-203'?{...p,status:'EXPIRED'}:p)
 await latest.getByText('Hết hạn thanh toán',{exact:true}).waitFor()
 assert.equal(await latest.getByRole('button',{name:/Sao chép mã yêu cầu/}).count(),0)
 assert.equal(posts.length,3)
 // Exact route works by clicking the actual notice from the home bell.
 await open(page,'trang-chu')
 await page.getByRole('button',{name:/Thông báo/}).first().click()
 const financial=page.locator('.notification-financial-lines')
 await financial.getByText('200.000đ',{exact:true}).waitFor()
 assert.equal(await financial.locator('b').count(),2)
 assert.ok(await financial.locator('p').count()>=3)
 await shot(page,'v43-'+width+'-financial-notification')
 await page.getByRole('link',{name:/Xem thẻ trả trước: Thẻ quà tặng đã được cấp/}).click()
 await expectFocused(page,'purchase',purchaseId)
 notices=[{...notice,id:'notice-card',title:'Đã nhận thẻ tặng',href:'/prepaid?card='+cardId}]
 await page.reload({waitUntil:'domcontentloaded'})
 await expectFocused(page,'purchase',purchaseId)
 assert.equal(posts.length,3)
 await open(page,'trang-chu')
 await page.getByRole('button',{name:/Thông báo/}).first().click()
 await page.getByRole('link',{name:/Xem thẻ trả trước: Đã nhận thẻ tặng/}).press('Enter')
 await expectFocused(page,'card',cardId)
 await page.getByRole('link',{name:/Xem đơn #/}).click()
 await page.waitForURL('**/#don-hang/order-fixture')
 await page.goBack()
 await expectFocused(page,'card',cardId)
 await page.close()
}

async function manualClaimAndHttpShare(browser){
 const sender=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce'})
 sender.setDefaultTimeout(30000)
 let claimed=false,rev=0
 const newGift='purchase-fixture.'+'b'.repeat(43)
 await sender.addInitScript(()=>{
  localStorage.setItem('dop_customer_access_token','sender-token')
  // Reproduce plain office LAN HTTP: Clipboard API is unavailable.
  Object.defineProperty(window,'isSecureContext',{configurable:true,value:false})
  Object.defineProperty(navigator,'clipboard',{configurable:true,value:undefined})
  document.execCommand=action=>{
   if(action!=='copy'||window.__refuseCopy)return false
   const field=document.activeElement
   window.__qaCopied=field.value.slice(field.selectionStart,field.selectionEnd)
   return true
  }
 })
 await sender.route('**/uploads/**',r=>r.fulfill({status:204}))
 await sender.route('**/api/**',async r=>{
  const path=new URL(r.request().url()).pathname
  let body=[]
  if(path.endsWith('/plans'))body=data
  if(path.endsWith('/prepaid')){
   body={cards:[],purchases:[{id:'purchase-fixture',planId:'plan-200000',name:'Thẻ DOP 200k',createdAt:new Date().toISOString(),status:'CONFIRMED',faceValue:200000,price:190000,mode:'gift',claimed,...(!claimed?{claimCode:rev?newGift:gift}:{})}],entries:[]}
  }
  if(path.endsWith('/rotate')){assert.equal(r.request().postDataJSON().code,gift);rev++;body={ok:true}}
  return r.fulfill({json:body})
 })
 await open(sender,'the-tra-truoc?purchase=purchase-fixture')
 const record=sender.locator('#v43-purchase-purchase-fixture')
 await record.getByRole('button',{name:'Sao chép mã nhận quà'}).click()
 assert.equal(await sender.evaluate(()=>window.__qaCopied),gift,'HTTP legacy clipboard copy contains the signed credential')
 await record.getByRole('button',{name:'Sao chép liên kết'}).click()
 const link=await sender.evaluate(()=>window.__qaCopied)
 assert.match(link,/#nhan-the\?ma=purchase-fixture\.a{43}$/)
 await sender.evaluate(()=>window.__refuseCopy=true)
 await record.getByRole('button',{name:'Sao chép mã nhận quà'}).click()
 const fallback=record.getByRole('textbox',{name:'Mã nhận quà',exact:true})
 await fallback.waitFor()
 assert.equal(await fallback.inputValue(),gift)
 assert.equal(await fallback.evaluate(el=>el.selectionEnd-el.selectionStart),gift.length)
 await record.getByRole('button',{name:'Sao chép liên kết'}).click()
 const fallbackLink=record.getByRole('textbox',{name:'Liên kết nhận quà',exact:true})
 assert.equal(await fallbackLink.inputValue(),link)
 await shot(sender,'v43-390-gift-manual-copy')
 await record.getByRole('button',{name:'Đổi liên kết',exact:true}).click()
 await record.getByRole('button',{name:'Xác nhận vô hiệu mã và link cũ',exact:true}).click()
 await fallbackLink.waitFor({state:'detached'})
 await sender.evaluate(()=>window.__refuseCopy=false)
 await record.getByRole('button',{name:'Sao chép mã nhận quà'}).click()
 assert.equal(await sender.evaluate(()=>window.__qaCopied),newGift,'rotation must replace both representations')
 await sender.close()
 const recipient=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce'})
 recipient.setDefaultTimeout(30000)
 await recipient.addInitScript(()=>localStorage.setItem('dop_customer_access_token','recipient-token'))
 const previewed=[]
 await recipient.route('**/uploads/**',r=>r.fulfill({status:204}))
 await recipient.route('**/api/**',async r=>{
  const path=new URL(r.request().url()).pathname
  let body=[]
  if(path.endsWith('/claim-preview')){previewed.push(r.request().postDataJSON().code);body={faceValue:200000}}
  if(path.endsWith('/claim')){assert.equal(r.request().postDataJSON().code,newGift);claimed=true;body=demoCard}
  if(path.endsWith('/plans'))body=data
  if(path.endsWith('/prepaid'))body={cards:claimed?[demoCard]:[],purchases:[],entries:[]}
  return r.fulfill({json:body})
 })
 await open(recipient,'nhan-the')
 const input=recipient.getByLabel('Mã hoặc liên kết nhận quà')
 await input.fill('NOEL_2026_200K')
 await button(recipient,'Kiểm tra mã').click()
 await recipient.getByText('Vui lòng dán mã hoặc liên kết nhận quà từ người tặng.',{exact:true}).waitFor()
 assert.deepEqual(previewed,[],'reconciliation references never reach claim API')
 await input.fill(newGift)
 await button(recipient,'Kiểm tra mã').click()
 await button(recipient,'Nhận thẻ vào tài khoản').waitFor()
 await shot(recipient,'v43-390-gift-manual-claim')
 await button(recipient,'Nhận thẻ vào tài khoản').click()
 await recipient.getByRole('heading',{name:'Số dư khả dụng'}).waitFor()
 assert.deepEqual(previewed,[newGift])
 assert.equal(claimed,true)
 await recipient.close()
}
async function checkout(browser,width,includeSeller,coverDop=false){
 const page=await browser.newPage({viewport:{width,height:844},isMobile:width<800,hasTouch:width<800,reducedMotion:'reduce'})
 page.setDefaultTimeout(15000)
 const posted=[],quotes=[]
 let shouldDropOptOut=false
 const balance=includeSeller&&!coverDop?70000:200000
 let eligible=95000,total=includeSeller?125000:95000
 const lines=includeSeller?[isDop,isSeller]:[isDop]
 await page.addInitScript(()=>localStorage.setItem('dop_customer_access_token','buyer-token'))
 await page.route('**/uploads/**',r=>r.fulfill({status:204}))
 await page.route('**/api/**',async r=>{
  const path=new URL(r.request().url()).pathname
  let body=[]
  if(path.endsWith('/cart'))body=lines
  if(path.endsWith('/profile'))body={name:'Khách thử',phone:'0900000000'}
  if(path.endsWith('/addresses'))body=[{recipient:'Khách thử',phone:'0900000000',address:'Tầng 3'}]
  if(path.endsWith('/quote')){
   const payload=r.request().postDataJSON();quotes.push(payload)
   if(shouldDropOptOut&&payload.usePrepaid===false){shouldDropOptOut=false;return r.abort('connectionreset')}
   if(payload.usePrepaid){assert.equal(payload.code,undefined);assert.equal(payload.autoVoucher,false);assert.equal(payload.sellerVoucherCodes,undefined)}
   const applied=payload.usePrepaid?Math.min(balance,eligible):0
   const discount=payload.usePrepaid?0:10000
   const net=total-discount
   body={subtotal:total,shippingFee:0,discount,merchandiseDiscount:discount,total:net,
    appliedVoucherCode:discount?'DOP10':null,reviewToken:'quote-'+applied,amountDue:net-applied,
    prepaid:{balance,eligible:eligible-discount,applied,remaining:balance-applied},sellerOrders:includeSeller?[
     {partnerStoreId:null,sellerName:'DOP Mart',subtotal:95000,shippingFee:0,discount,total:95000-discount},
     {partnerStoreId:partner.id,sellerName:partner.name,subtotal:30000,shippingFee:0,discount:0,total:30000,voucherEligible:true},
    ]:[]}
  }
  if(path.endsWith('/checkout')){
   const postedBody=r.request().postDataJSON();posted.push(postedBody)
   if(!includeSeller && posted.length===1){
    eligible=total=105000
    lines[0]={...isDop,unitPrice:total}
    return r.fulfill({status:409,json:{code:'CHECKOUT_REVIEW_REQUIRED',message:'Giá hoặc số dư thẻ vừa thay đổi.'}})
   }
   const paid=postedBody.expectedPrepaidAmount
   body={id:'order-prepaid-fixture',status:'pending',subtotal:total,merchandiseDiscount:0,total,amountDue:total-paid,
    prepaidAmount:paid,createdAt:'2026-12-23T02:00:00Z',items:[],combos:[],sellerOrders:[]}
  }
  return r.fulfill({json:body})
 })
 await open(page,'gio-hang')
 await button(page,'Tiếp tục').click()
 await button(page,'Đến thanh toán').click()
 let toggle=page.getByRole('switch',{name:'Dùng số dư thẻ trả trước',exact:true})
 await toggle.waitFor()
 assert.equal(await toggle.getAttribute('aria-checked'),'false')
 await toggle.click()
 await page.getByRole('switch',{name:'Dùng số dư thẻ trả trước',checked:true}).waitFor()
 await page.getByText('Đang dùng thẻ Gift. Bỏ chọn thẻ để dùng voucher.').waitFor()
 const expectedCod=total-Math.min(balance,eligible)
 await page.getByText(includeSeller?'Thẻ trả trước + COD · Thu '+expectedCod.toLocaleString('vi-VN')+'đ khi giao':'Thanh toán đủ bằng thẻ · Không thu khi giao',{exact:true}).waitFor()
 if(includeSeller)assert.equal(await page.getByText('Không thu khi giao',{exact:false}).count(),0,'partner COD remains due even if card covers DOP subtotal')
 assert.equal(await page.locator('#drawer .dialog-foot .grand b').innerText(),expectedCod.toLocaleString('vi-VN')+'đ')
 await shot(page,'v43-'+width+'-thanh-toan'+(coverDop?'-cover-dop':''))
 if(includeSeller){
  shouldDropOptOut=true
  await toggle.click()
  await page.getByText('Vui lòng chọn lại trước khi xác nhận.',{exact:false}).waitFor()
  assert.equal(await button(page,'Xác nhận đặt hàng').isDisabled(),true)
  assert.equal(await toggle.getAttribute('aria-checked'),'true')
 }
 await toggle.click()
 await page.getByRole('switch',{name:'Dùng số dư thẻ trả trước',checked:false}).waitFor()
 assert.equal(quotes.at(-1).usePrepaid,false)
 assert.match(await page.locator('#drawer .dialog-foot .grand').innerText(),includeSeller?/115[.\s]000/:/85[.\s]000/)
 await toggle.click()
 await page.getByRole('switch',{name:'Dùng số dư thẻ trả trước',checked:true}).waitFor()
 await button(page,'Xác nhận đặt hàng').click()
 if(!includeSeller){
  await page.getByText(/Đơn chưa được tạo\. Kiểm tra lại giá và ưu đãi/).waitFor()
  assert.equal(posted.length,1)
  assert.equal(posted[0].reviewToken,'quote-95000')
  assert.equal(posted[0].expectedAmountDue,0)
  assert.equal(await toggle.getAttribute('aria-checked'),'true')
  await button(page,'Xác nhận đặt hàng').click()
 }
 await page.getByText('Đã tạo đơn hàng',{exact:true}).waitFor()
 assert.equal(posted.length,includeSeller?1:2)
 const confirmed=posted.at(-1)
 assert.equal(confirmed.reviewToken,'quote-'+Math.min(balance,eligible))
 assert.equal(confirmed.expectedTotal,total)
 assert.equal(confirmed.expectedPrepaidAmount,Math.min(balance,eligible))
 assert.equal(confirmed.expectedAmountDue,total-Math.min(balance,eligible))
 assert.equal(confirmed.usePrepaid,true);assert.equal(confirmed.code,undefined);assert.equal(confirmed.sellerVoucherCodes,undefined)
 await page.close()
}
;(async()=>{
 const browser=await chromium.launch({executablePath:process.env.DOP_BROWSER,args:['--no-sandbox','--disable-dev-shm-usage']})
 try{
  for(const [label,run] of [
   ['card link, login reload, wallet reload and account isolation',()=>cardLogin(browser)],
   ['same gift workflow desktop',()=>realtimeGift(browser,1440)],
   ['realtime gift approval, private copy, new/cancel/expiry, notification and ledger links mobile',()=>realtimeGift(browser,390)],
   ['HTTP copy fallback, manual receive, rotation and reconciliation separation',()=>manualClaimAndHttpShare(browser)],
   ['signed-out gift → registration after reload → claim',()=>registerGift(browser)],
   ['pending purchase and same-key retry',()=>purchase(browser)],
   ['mixed basket with opt-out/re-enable',()=>checkout(browser,390,true)],
   ['fully-covered DOP checkout after 409 and renewed Gift debit',()=>checkout(browser,320,false)],
   ['mixed basket covered DOP subtotal, partner still COD',()=>checkout(browser,1440,true,true)],
  ]){await run();console.log('PASS',label)}
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
