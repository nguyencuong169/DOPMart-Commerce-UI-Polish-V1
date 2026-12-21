// Mock fixture only: run against the built V43 site on 5175, not a production database.
const assert=require('node:assert/strict')
const {chromium}=require('playwright')
const {expect}=require('@playwright/test')
const site='http://127.0.0.1:5175/'
const sku='drink',can={id:'can',name:'Lon 250ml',multiplier:1,price:12500,isDefault:false,imagePath:'uploads/products/fixture/can.webp'}
const pack={id:'pack',name:'Lốc 6 lon',multiplier:6,price:70700,isDefault:true,imagePath:'uploads/products/fixture/pack.webp'}
const product={id:sku,name:'Red Bull fixture',category:'drinks',unit:can.name,price:can.price,imagePath:can.imagePath,active:true,inventory:{quantity:25,availableQuantity:25},units:[can,pack]}
async function fixture(page,groupMode){
 const personal=[],group=[],personalWrites=[],groupWrites=[],personalQuotes=[],groupQuotes=[]
 let status='OPEN',revision=0
 await page.addInitScript(groupMode=>{
  localStorage.setItem('dop_customer_access_token','fixture')
  if(groupMode)localStorage.setItem('dop-v43-group-shopping',JSON.stringify({code:'lunch',mode:'group'}))
  const fetchApi=window.fetch.bind(window)
  window.fetch=(input,init)=>{
   const url=input instanceof Request?input.url:String(input)
   if(!new URL(url,location.href).pathname.endsWith('/events'))return fetchApi(input,init)
   return Promise.resolve(new Response(new ReadableStream({start(controller){
    if(init?.signal?.aborted){controller.close();return}
    controller.enqueue(new TextEncoder().encode('data: {"kind":"sync"}\n\n'))
    init?.signal?.addEventListener('abort',()=>{try{controller.close()}catch{}},{once:true})
   }}),{headers:{'Content-Type':'text/event-stream'}}))
  }
 },groupMode)
 function put(rows,body){
  const unit=product.units.find(u=>u.id===body.unitId)
  assert.ok(unit,'Expected exact sale unit')
  const i=rows.findIndex(row=>row.unitId===unit.id)
  if(i>=0)rows.splice(i,1)
  if(body.quantity)rows.push({id:sku+':'+unit.id,productId:sku,unitId:unit.id,quantity:body.quantity,
   unitPrice:unit.price,unitMultiplier:unit.multiplier,unitName:unit.name,availableUnitStock:Math.floor(25/unit.multiplier),
   product:{...product,unit:unit.name,price:unit.price,imagePath:unit.imagePath}})
 }
 const total=rows=>rows.reduce((sum,row)=>sum+row.quantity*row.unitPrice,0)
 const snapshot=()=>({id:'group-1',inviteCode:'lunch',name:'Nhóm DOP',status,revision,expiresAt:new Date(Date.now()+300000).toISOString(),
  ownerId:'customer',owner:{id:'customer',name:'Người mua'},isMember:true,isOwner:true,
  members:[{id:'member',customerId:'customer',isMe:true,customer:{id:'customer',name:'Người mua'},items:group,readyAt:status==='LOCKED'?new Date().toISOString():null}],
  items:group,total:total(group),itemCount:group.reduce((sum,row)=>sum+row.quantity,0)})
 const quote=rows=>({subtotal:total(rows),shippingFee:0,merchandiseDiscount:0,shippingDiscount:0,discount:0,total:total(rows),reviewToken:'fixture-review'})
 await page.route('**/api/**',async route=>{
  const req=route.request(),path=new URL(req.url()).pathname.replace(/^\/api/,'')
  let json=[]
  if(path==='/products')json=[product]
  else if(path==='/products/drink')json=product
  else if(path==='/categories')json=[{id:'drinks',name:'Đồ uống'}]
  else if(path==='/commerce/profile')json={id:'customer',name:'Người mua',email:'fixture@example.test',phone:'0901234567'}
  else if(path==='/commerce/addresses')json=[{id:'addr',recipient:'Người mua',phone:'0901234567',address:'Tầng 3, bàn A12'}]
  else if(path==='/commerce/wishlist')json=[{productId:sku}]
  else if(path==='/commerce/cart')json=personal
  else if(path==='/commerce/cart/drink'&&req.method()==='PUT'){const body=req.postDataJSON();personalWrites.push(body);put(personal,body);json={ok:true}}
  else if(['/commerce/group-orders/invite/lunch','/commerce/group-orders/group-1'].includes(path))json=snapshot()
  else if(path==='/commerce/group-orders/group-1/items/drink'&&req.method()==='PUT'){const body=req.postDataJSON();groupWrites.push(body);put(group,body);revision++;json=snapshot()}
  else if(path==='/commerce/quote'){const keys=req.postDataJSON().productIds??[];personalQuotes.push(keys);json=quote(personal.filter(row=>keys.includes(row.id)))}
  else if(path==='/commerce/group-orders/group-1/quote'){groupQuotes.push(group.map(row=>row.id));json=quote(group)}
  await route.fulfill({json})
 })
 await page.route('**/uploads/products/fixture/**',route=>route.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20"><rect width="20" height="20"/></svg>'}))
 return {personalWrites,groupWrites,personalQuotes,groupQuotes,lock(){status='LOCKED';revision++}}
}
;(async()=>{
 const browser=await chromium.launch({executablePath:process.env.DOP_BROWSER,args:['--no-sandbox','--disable-dev-shm-usage']})
 try{
  for(const [width,height] of [[320,568],[390,844],[1440,900]]){
   for(const groupMode of [false,true]){
    const page=await browser.newPage({viewport:{width,height},reducedMotion:'reduce'})
    const api=await fixture(page,groupMode)
    await page.goto(site+'#yeu-thich')
    const row=page.locator('.v43-wish-row')
    await expect(row).toHaveCount(1)
    await expect(row).toContainText(pack.name)
    await expect(row).toContainText('70.700đ')
    await expect(row).not.toContainText('12.500đ')
    if(groupMode)await expect(page.getByTestId('group-shopping-mode')).toContainText('Đang mua cho nhóm')
    if(!groupMode){
     const detail=row.getByRole('button',{name:'Xem Red Bull fixture'})
     const selected=await detail.getAttribute('data-unit')
     assert.ok(selected,'saved pack must carry its detail variant')
     await detail.click()
     await page.waitForURL(url=>url.hash.endsWith('?unit='+selected))
     await expect(page.locator('.sale-unit-select select')).toHaveValue(selected)
     await page.reload()
     await expect(page.locator('.sale-unit-select select')).toHaveValue(selected)
     await page.goto(site+'#yeu-thich')
    }
    await row.getByRole('checkbox').check()
    await page.getByRole('button',{name:groupMode?'Thêm 1 món vào giỏ nhóm':'Thêm 1 món vào giỏ cá nhân',exact:true}).click()
    if(groupMode){
     await expect.poll(()=>api.groupWrites).toEqual([{unitId:'pack',quantity:1,expectedQuantity:0}])
     await page.goto(site+'#tham-gia/lunch')
     await expect(page.locator('#group-checkout-host')).toContainText('70.700đ')
     api.lock()
     await page.goto(site+'#dat-nhom/lunch/nhan-hang')
     await page.getByLabel('Người nhận').fill('Người mua')
     await page.getByLabel('Số điện thoại').fill('0901234567')
     await page.getByLabel('Địa chỉ giao hàng').fill('Tầng 3, bàn A12')
     await page.getByRole('button',{name:'Kiểm tra tổng tiền'}).click()
     await expect.poll(()=>api.groupQuotes).toContainEqual(['drink:pack'])
     assert.deepEqual(api.personalWrites,[])
    }else{
     await expect.poll(()=>api.personalWrites).toEqual([{unitId:'pack',quantity:1}])
     await page.goto(site+'#gio-hang')
     await expect(page.locator('#drawer')).toContainText(pack.name)
     await expect(page.locator('#drawer')).toContainText('70.700đ')
     await page.goto(site+'#nhan-hang')
     await expect(page.getByRole('heading',{name:'Thông tin nhận hàng',exact:true})).toBeVisible()
     await expect.poll(()=>api.personalQuotes.some(keys=>keys.length===1&&keys[0]==='drink:pack')).toBe(true)
     assert.deepEqual(api.groupWrites,[])
    }
    console.log('PASS',width,height,groupMode?'group':'personal','wishlist unit, detail and checkout quote')
    await page.close()
   }
  }
 }finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1})
