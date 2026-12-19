// Real V43, API and disposable PostgreSQL. No live fulfilment or payments.
const assert=require('node:assert/strict')
const fs=require('node:fs')
const {randomUUID}=require('node:crypto')
const {chromium}=require('playwright')
const db=new URL(process.env.DATABASE_URL)
assert.equal(db.hostname,'127.0.0.1')
assert.match(db.pathname,/^\/dopmart_qa_/)
const site='http://127.0.0.1:5175/',before=process.env.V43_BEFORE_URL,out=process.env.V43_PREVIEW_DIR
const sku='sku-04990',can='unit-04990-can',pack='unit-04990-pack',other='sku-03188'
const detail=sku=>{
 let hash=2166136261
 for(const c of sku)hash=Math.imul(hash^c.charCodeAt(0),16777619)
 return '#mon-db-'+((hash>>>0)+1000)
}
async function request(path,token,method='GET',body){
 const r=await fetch('http://127.0.0.1:3000/api'+path,{method,headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:body===undefined?undefined:JSON.stringify(body)})
 assert.ok(r.ok,method+' '+path+': '+r.status)
 return r.json()
}
async function customer(){
 const user={name:'Khách QA V43',email:randomUUID()+'@example.test',password:'qa-'+randomUUID()}
 await request('/customer/register',null,'POST',user)
 const {token}=await request('/customer/login',null,'POST',user)
 await request('/commerce/addresses',token,'POST',{recipient:user.name,phone:'0900000000',address:'Tầng QA · Bàn A12'})
 return {user,token}
}
const cart=token=>request('/commerce/cart',token)
const openCart=(token,id,unitId)=>request('/commerce/cart/'+id,token,'PUT',{quantity:1,unitId})
const snap=async(page,name)=>{
 if(out){fs.mkdirSync(out,{recursive:true});await page.evaluate(()=>document.fonts.ready);await page.screenshot({path:out+'/'+name+'.png',animations:'disabled'})}
}
;(async()=>{
 const {token}=await customer()
 const browser=await chromium.launch({executablePath:process.env.DOP_BROWSER,args:['--no-sandbox','--disable-dev-shm-usage']})
 try{
 async function session(width,height,addr,sessionToken=token,group){
  const page=await browser.newPage({viewport:{width,height},isMobile:width<800,hasTouch:width<800,reducedMotion:'reduce'})
  page.setDefaultTimeout(10000)
  await page.addInitScript(({sessionToken,group})=>{
   if(sessionToken)localStorage.setItem('dop_customer_access_token',sessionToken)
   if(group)localStorage.setItem('dop-v43-group-shopping',JSON.stringify({code:group,mode:'group'}))
  },{sessionToken,group})
  await page.goto(addr+detail(sku))
  await page.getByRole('heading',{name:'Red Bull',exact:true}).waitFor()
  return page
 }
 for(const [w,h] of [[320,568],[390,844],[1440,900]]){
  if(before&&w!==320){
   const original=await session(w,h,before)
   await snap(original,w+'-detail-before')
   await original.close()
  }
  const p=await session(w,h,site)
  const quick=p.getByRole('button',{name:'Mua ngay',exact:true}),pair=p.getByRole('button',{name:'Mua kèm',exact:true})
  const errors=[];p.on('pageerror',e=>errors.push(e.message))
  await quick.waitFor();await pair.waitFor()
  for(const el of [quick,pair]){
   const rect=await el.boundingBox()
   assert.ok(rect.height>=44&&rect.y+rect.height<=h+1,w+'px action must fit the viewport')
  }
  if(w!==320)await snap(p,w+'-detail-after')
  if(w===390){
   await openCart(token,sku,can)
   await openCart(token,sku,pack)
   await openCart(token,other)
   await quick.click()
   await p.getByRole('heading',{name:'Thông tin nhận hàng',exact:true}).waitFor()
   await snap(p,w+'-buy-now')
   await p.getByRole('button',{name:'Đến thanh toán',exact:true}).click()
   const toggle=p.locator('.order-toggle')
   if(await toggle.count())await toggle.click()
   const lines=p.locator('.purchase-summary-item')
   assert.equal(await lines.count(),1)
   assert.match(await lines.first().innerText(),/2 × Red Bull/)
   await p.getByRole('button',{name:'Xác nhận đặt hàng',exact:true}).click()
   await p.getByRole('heading',{name:'Đã tạo đơn hàng',exact:true}).waitFor()
   const [order]=await request('/commerce/orders',token)
   assert.deepEqual(order.items.map(line=>[line.productId,line.unitId,line.quantity]),[[sku,can,2]])
   assert.deepEqual(new Set((await cart(token)).map(line=>line.productId+':'+(line.unitId??''))),new Set([sku+':'+pack,other+':']))
   await p.getByRole('button',{name:'Đóng',exact:true}).click()
   await pair.waitFor()
  }
  await pair.click()
  const radios=p.getByRole('radio')
  await radios.first().waitFor()
  assert.ok((await radios.count())>0&&(await radios.count())<=3)
  assert.ok(await p.getByRole('button',{name:'Thêm cả hai',exact:true}).isEnabled())
  if(w!==320)await snap(p,w+'-pair')
  if(w===1440){
   const selected=p.getByRole('radio',{checked:true})
   assert.equal(await selected.count(),1)
   const old=new Map((await cart(token)).map(row=>[row.productId+':'+(row.unitId??''),row.quantity]))
   await p.getByRole('button',{name:'Thêm cả hai',exact:true}).click()
   await p.getByRole('button',{name:'Xem giỏ hàng',exact:true}).waitFor()
   const updated=await cart(token)
   assert.equal(updated.filter(row=>row.quantity===(old.get(row.productId+':'+(row.unitId??''))??0)+1).length,2)
   assert.equal(updated.find(row=>row.unitId===pack).quantity,1)
   await p.getByRole('button',{name:'Đóng',exact:true}).click()
   await pair.click()
   let requests=0
   await p.route(/\/api\/commerce\/cart\/[^/]+$/,r=>{
    if(r.request().method()==='PUT'&&++requests===2)return r.fulfill({status:409,json:{message:'Món vừa hết hàng'}})
    return r.continue()
   })
   await p.getByRole('button',{name:'Thêm cả hai',exact:true}).click()
   await p.getByText('món mua cùng chưa được thêm',{exact:false}).waitFor()
   assert.equal(requests,2)
   assert.equal((await cart(token)).find(row=>row.unitId===can).quantity,updated.find(row=>row.unitId===can).quantity+1)
  }
  assert.deepEqual(errors,[])
  await p.close()
 }
 const {token:groupOwner}=await customer()
 const room=await request('/commerce/group-orders',groupOwner,'POST',{name:'Nhóm QA',durationMinutes:30})
 await openCart(groupOwner,other)
 const group=await session(390,844,site,groupOwner,room.inviteCode)
 await group.getByTestId('group-shopping-mode').getByText('Đang mua cho nhóm').waitFor()
 assert.equal(await group.getByRole('button',{name:'Mua ngay',exact:true}).count(),0)
 const personal=await cart(groupOwner)
 await group.getByRole('button',{name:'Mua kèm',exact:true}).click()
 await group.getByRole('button',{name:'Thêm cả hai vào giỏ nhóm',exact:true}).click()
 await group.getByRole('button',{name:'Xem giỏ nhóm',exact:true}).waitFor()
 const joined=await request('/commerce/group-orders/'+room.id,groupOwner)
 assert.equal(joined.members.find(member=>member.isMe).items.length,2)
 assert.deepEqual(await cart(groupOwner),personal)
 await group.close()
 const guestUser=await customer()
 const guest=await session(390,844,site,null)
 await guest.getByRole('button',{name:'Mua ngay',exact:true}).click()
 await guest.getByRole('heading',{name:'Đăng nhập',exact:true}).waitFor()
 await guest.locator('#login-email').fill(guestUser.user.email)
 await guest.locator('#login-password').fill(guestUser.user.password)
 await guest.getByRole('button',{name:'Đăng nhập',exact:true}).click()
 await guest.getByRole('heading',{name:'Thông tin nhận hàng',exact:true}).waitFor()
 assert.equal((await cart(guestUser.token)).length,1)
 assert.equal((await request('/commerce/orders',guestUser.token)).length,0)
 console.log('PASS 320/390/1440 detail; exact-unit Buy Now and guest login; pair personal and group, no cross-cart writes')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
