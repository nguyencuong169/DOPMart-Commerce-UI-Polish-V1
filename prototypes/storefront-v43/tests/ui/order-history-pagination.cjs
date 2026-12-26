// Local browser fixture: no real order writes or customer data.
const assert=require('node:assert/strict')
const {chromium}=require('playwright')
const {mkdirSync}=require('node:fs')
const site=process.env.V43_URL??'http://127.0.0.1:5175/'
assert.equal(new URL(site).hostname,'127.0.0.1')
const orders=Array.from({length:125},(_,i)=>({id:`order-fixture-${i}`,checkoutKey:`attempt-fixture-${i}`,status:i===124?'pending':'delivered',createdAt:new Date(Date.UTC(2026,11,24,0,-i)).toISOString(),total:10000,subtotal:10000,items:[{productId:'sku-04990',quantity:1,unitPrice:10000,productNameAtSale:i===124?'Đơn xa nhất':'Red Bull'}],combos:[],sellerOrders:[],address:'Văn phòng',recipient:'Demo',phone:'0900000000'}))
;(async()=>{
 const browser=await chromium.launch({executablePath:process.env.DOP_BROWSER,args:['--no-sandbox','--disable-dev-shm-usage']})
 try{for(const width of [390,1440]){
  const page=await browser.newPage({viewport:{width,height:width===390?844:900},reducedMotion:'reduce'})
  page.setDefaultTimeout(15000)
  const requests=[],errors=[]; let failNext=false,restrictPage=false
  page.on('pageerror',e=>errors.push(e.message))
  await page.addInitScript(()=>localStorage.setItem('dop_customer_access_token','qa-token'))
  await page.route('**/uploads/**',r=>r.fulfill({status:204}))
  await page.route('**/api/**',r=>{
   const u=new URL(r.request().url()),path=u.pathname,params=u.searchParams
   if(path.endsWith('/events'))return r.fulfill({status:200,contentType:'text/event-stream',body:''})
   if(path.endsWith('/profile'))return r.fulfill({json:{name:'Demo',email:'qa@example.test'}})
   if(path.endsWith('/notifications'))return r.fulfill({json:{items:[],unreadCount:0}})
   if(path.endsWith('/orders')){
    requests.push(Object.fromEntries(params))
    if(failNext){failNext=false;return r.fulfill({status:503,json:{}})}
    if(!u.search)return r.fulfill({json:orders})
    if(params.has('id'))return r.fulfill({json:orders.filter(o=>o.id===params.get('id'))})
    if(params.has('checkoutKey'))return r.fulfill({json:orders.filter(o=>o.checkoutKey===params.get('checkoutKey'))})
    const limit=Number(params.get('limit')),start=(Number(params.get('page'))-1)*limit
    assert.ok(limit<=5)
    const status=params.get('status');let selected=orders.filter(o=>status==='all'||status==='active'&&o.status==='pending'||status===o.status)
    const q=params.get('q')?.toLowerCase();if(q)selected=selected.filter(o=>(o.id+' '+o.items[0].productNameAtSale).toLowerCase().includes(q))
    if(params.get('sort')==='old')selected.reverse()
    if(restrictPage)selected=selected.slice(0,3)
    const items=selected.slice(start,start+limit)
    return r.fulfill({json:params.get('meta')==='1'?{items,total:selected.length,counts:{all:orders.length},activeCount:1}:items})
   }
   return r.fulfill({json:[]})
  })
  await page.goto(site+'#don-hang')
  const card=id=>page.locator(`[data-order-id="${id}"]`)
  await card('order-fixture-0').waitFor()
  assert.equal(await page.locator('.customer-order-card').count(),5)
  if(process.env.V43_PAGINATION_SHOTS){mkdirSync(process.env.V43_PAGINATION_SHOTS,{recursive:true});await page.evaluate(()=>document.fonts.ready);await page.screenshot({path:process.env.V43_PAGINATION_SHOTS+`/v43-${width}-after.png`,animations:'disabled'})}
  if(process.env.V43_PAGINATION_BEFORE && process.env.V43_PAGINATION_SHOTS){
   const start=requests.length;await page.goto(process.env.V43_PAGINATION_BEFORE+'#don-hang');await card('order-fixture-0').waitFor();assert.ok(requests.slice(start).some(q=>Object.keys(q).length===0),'baseline requests full history');await page.evaluate(()=>document.fonts.ready);await page.screenshot({path:process.env.V43_PAGINATION_SHOTS+`/v43-${width}-before.png`,animations:'disabled'});await page.goto(site+'#don-hang');await card('order-fixture-0').waitFor()
  }
  await page.getByRole('button',{name:'Sau',exact:true}).click()
  await card('order-fixture-5').waitFor()
  assert.equal(await page.getByRole('status').filter({hasText:'2 / 25'}).count(),1)
  if(width===1440){
   const seen=new Set(orders.slice(0,5).map(o=>o.id))
   for(let p=2;p<=25;p++){
    for(const id of await page.locator('.customer-order-card').evaluateAll(rows=>rows.map(el=>el.dataset.orderId)))seen.add(id)
    if(p<25){await page.getByRole('button',{name:'Sau',exact:true}).click();await card(`order-fixture-${p*5}`).waitFor()}
   }
   assert.equal(seen.size,125);assert.equal(await page.getByRole('button',{name:'Sau',exact:true}).isDisabled(),true)
  }
  const sort=page.getByRole('combobox',{name:'Sắp xếp'}),filter=page.getByRole('combobox',{name:'Trạng thái'}),search=page.getByRole('searchbox',{name:'Tìm đơn hàng'})
  await sort.selectOption('old');await card('order-fixture-124').waitFor()
  await sort.selectOption('new');await card('order-fixture-0').waitFor()
  await filter.selectOption('active');await card('order-fixture-124').waitFor()
  assert.equal(await page.locator('.customer-order-card').count(),1)
  await filter.selectOption('all');await card('order-fixture-0').waitFor()
  await search.fill('Đơn xa nhất');await card('order-fixture-124').waitFor()
  assert.equal(await page.locator('.customer-order-card').count(),1)
  await search.fill('không có');await page.getByText('Không tìm thấy đơn',{exact:true}).waitFor()
  await page.getByRole('button',{name:'Xóa bộ lọc'}).click();await card('order-fixture-0').waitFor()
  failNext=true;await search.fill('Red Bull');await page.getByText('Chưa tải được đơn hàng',{exact:true}).waitFor();await page.getByRole('button',{name:'Thử lại'}).click();await card('order-fixture-0').waitFor()
  await search.fill('');await card('order-fixture-0').waitFor();restrictPage=true;await page.getByRole('button',{name:'Sau',exact:true}).click();await card('order-fixture-0').waitFor();assert.equal(await page.getByRole('button',{name:'Sau',exact:true}).count(),0);restrictPage=false
  await page.goto(site+'#don-hang/order-fixture-124');await page.getByText('1 × Đơn xa nhất',{exact:true}).waitFor()
  assert.ok(requests.some(q=>q.id==='order-fixture-124'))
  await page.goto(site+'#don-hang/absent');await page.getByText('Đơn không có trong tài khoản này',{exact:true}).waitFor()
  await page.goto(site+'#tai-khoan');await page.getByRole('heading',{name:'Đơn đang xử lý',exact:true}).waitFor()
  await page.getByRole('button',{name:'Theo dõi đơn',exact:true}).click();await page.getByText('1 × Đơn xa nhất',{exact:true}).waitFor()
  await page.evaluate(()=>sessionStorage.setItem('dop-v43-personal-receipt-key','attempt-fixture-124'))
  await page.goto(site+'#don-hang');await page.getByRole('heading',{name:'Đã tạo đơn hàng'}).waitFor()
  assert.ok(requests.some(q=>q.checkoutKey==='attempt-fixture-124'))
  assert.equal(await page.evaluate(()=>sessionStorage.getItem('dop-v43-personal-receipt-key')),null)
  assert.deepEqual(errors,[])
  await page.close()
  console.log(`V43 ${width}: server pagination, filters, older link, overview and exact receipt recovery passed`)
 }}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
