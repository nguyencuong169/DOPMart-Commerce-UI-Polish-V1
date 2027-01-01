import { test, expect } from '@playwright/test';
import {mockVisualApi} from './visualFixture'
import fs from 'node:fs';
import path from 'node:path';
const wait=(ms:number)=>new Promise(r=>setTimeout(r,ms))
const profile={id:'jitter-user',name:'QA',email:'qa@example.test'}
const sku=(id:string,name:string,category='drinks',multi=false)=>({id,name,category,brand:'DOP',unit:'Lon 250ml',price:12000,oldPrice:15000,active:true,isNew:true,homeShelf:'new',inventory:{quantity:50,availableQuantity:50},units:[{id:id+'-one',productId:id,name:'Lon 250ml',multiplier:1,price:12000,oldPrice:15000,isDefault:true},...(multi?[{id:id+'-pack',productId:id,name:'Lốc 6 lon',multiplier:6,price:60000,isDefault:false}]:[])]})
const cases: {route:'home'|'list',width:number,kind:'guest'|'silent'|'sse'|'focus'|'multi'}[]=[]
for(const route of ['home','list'] as const) {
 for(const width of [390,768,1440])for(const kind of ['guest','silent','sse'] as const) cases.push({route,width,kind})
 for(const kind of ['focus','multi'] as const)cases.push({route,width:390,kind})
 cases.push({route,width:320,kind:'multi'})
}
for(const {route,width,kind} of cases)test(route+' '+width+' '+kind,async({page},testInfo)=>{
 test.setTimeout(90000);
 const target=sku('jitter-a','Nước QA', 'drinks',kind==='multi'), products=[target,sku('jitter-b','Snack QA','snacks'),sku('jitter-c','Trà QA'),sku('jitter-d','Bánh QA','snacks'),sku('jitter-e','Sữa QA')]
 const eventLog:any[]=[];let qty=0,active=false, writes=0;
 if(kind!=='guest')await page.addInitScript(()=>localStorage.setItem('dop_customer_access_token','jitter-fixture'))
 await page.addInitScript(()=>{
  const real=window.fetch.bind(window);let ctl:ReadableStreamDefaultController<Uint8Array>|undefined;
  window.fetch=(input,init)=>{
   if(String(input).includes('/commerce/notifications/events')){
    return Promise.resolve(new Response(new ReadableStream<Uint8Array>({start(c){ctl=c;init?.signal?.addEventListener('abort',()=>{try{c.close()}catch{}},{once:true})}}),{headers:{'Content-Type':'text/event-stream'}}))
   }
   return real(input,init)
  }
  ;(window as any).__emitCart=()=>{try{ctl?.enqueue(new TextEncoder().encode('data: {"kind":"customer-cart"}\n\n'))}catch{}}
 })
 await mockVisualApi(page)
 await page.route('**/api/**',async r=>{
  const p=new URL(r.request().url()).pathname, method=r.request().method();
  if(active)eventLog.push({t:Date.now(),type:'request',p,method})
  let json:any=[]
  if(p==='/api/products'){if(active)await wait(300);json=products}
  if(p==='/api/categories')json=[{id:'drinks',name:'Đồ uống'},{id:'snacks',name:'Snack'}]
  if(p==='/api/commerce/profile')json=profile;
  if(p==='/api/commerce/cart'){
    if(active)await wait(250)
    json=qty?[{productId:target.id,unitId:target.units[0].id,quantity:qty,unitName:target.units[0].name,unitMultiplier:1,unitPrice:12000,availableUnitStock:50,product:target}]:[]
  }
  if(p==='/api/commerce/cart/'+target.id&&method==='PUT'){
   await wait(350);
   writes++;const body=r.request().postDataJSON();expect(body.unitId).toBe(target.units[0].id);expect(body.expectedQuantity).toBe(qty);qty=body.quantity
   if(kind==='sse'){eventLog.push({t:Date.now(),type:'sse'});await page.evaluate(()=> (window as any).__emitCart())}
   json={ok:true}
  }
  if(p.endsWith('/notifications'))json={items:[],unreadCount:0}
  if(active)eventLog.push({t:Date.now(),type:'response',p,method})
  await r.fulfill({json})
 })
 await page.setViewportSize({width,height:900});
 await page.goto(route==='home'?'/?ui=v1':'/products?ui=v1')
 const card=page.locator((route==='home'?'#new-shelf':'#catalog-results')+' .commerce-product-card').filter({hasText:target.name})
 let button=card.locator('.smart-cart-control .cart-add-btn');
 await expect(button).toBeEnabled({timeout:15000})
 await button.scrollIntoViewIfNeeded()
 await page.evaluate(()=>document.fonts.ready);
 await page.mouse.move(0,0)
 await wait(1100)
 if(kind==='multi'){
  await button.click();button=page.locator('.card-unit-option').filter({hasText:'Lon 250ml'}).first().locator('.cart-add-btn')
  await expect(button).toBeEnabled()
  await wait(350)
 }
 let handle=await button.boundingBox();if(!handle)throw Error('no button rect');
 await page.mouse.move(handle.x+handle.width/2,handle.y+handle.height/2);
 await wait(300); // keep the approved 2px hover motion out of the structural baseline
 handle=await button.boundingBox();if(!handle)throw Error('no button rect');
 // Collect viewport coordinates and structural positions separately; never redefine the baseline relative to the shelf.
 await page.evaluate(({route})=>{
   const W=window as any;W.__frames=[];W.__layoutShifts=[];W.__stopTrace=false;
   try{new PerformanceObserver(list=>{for(const e of list.getEntries() as any)W.__layoutShifts.push({t:Date.now(),value:e.value,recent:e.hadRecentInput,sources:e.sources?.map((x:any)=>({node:x.node?.id||x.node?.className||x.node?.tagName,prev:x.previousRect?.y,now:x.currentRect?.y}))})}).observe({type:'layout-shift',buffered:false})}catch{}
   const selectors=['.site-header','.storefront-content','#storefront-view','#catalog-view','#categories-bar','#home-mood','#new-shelf','#new-shelf .commerce-grid-rail','#catalog-results','.catalog213-results','.catalog-heading-group','.commerce214-stale','.product-grid','.site-footer','footer'];
   const shelf=route==='home'?'#new-shelf':'#catalog-results';
   selectors.push(shelf+' .commerce-product-card',shelf+' .commerce-product-card .product-bottom',shelf+' .commerce-product-card .price-col',shelf+' .commerce-product-card .smart-cart-control:not(.card-unit-popover .smart-cart-control)',shelf+' .card-unit-popover .smart-cart-control');
   const rect=(el:Element)=>{
    const r=el.getBoundingClientRect();
    // Only the acted-on card has an intentional hover lift of up to 2px.
    // Remove that pure paint translation from its layout metric, never
    // from neighbouring cards, section positions or scroll.
    const card=el.closest('.commerce-product-card');
    const transform=card?.querySelector('.product-title')?.textContent?.includes('Nước QA')
      ? getComputedStyle(card).transform : 'none';
    let hoverY=0;
    if(transform && transform!=='none'){
      const m=new DOMMatrixReadOnly(transform);
      if(m.is2D && m.a===1 && m.d===1 && m.b===0 && m.c===0 && m.e===0 && m.f>=-2.01 && m.f<=0)hoverY=m.f;
    }
    return [Math.round((r.y+scrollY-hoverY)*100)/100,Math.round(r.height*100)/100,Math.round(r.x*100)/100,Math.round(r.width*100)/100,Math.round((r.y-hoverY)*100)/100];
   };
   function sample(){const dims:Record<string,number[]>={};for(const selector of selectors){const els=document.querySelectorAll(selector);for(let i=0;i<Math.min(els.length,5);i++){dims[selector+'@'+i]=rect(els[i])}};const f={t:Date.now(),scrollY,docH:document.documentElement.scrollHeight,dims,refresh:!!document.querySelector('.catalog-result-meta[data-tone=info]'), siblingLocked:Array.from(document.querySelectorAll(shelf+' .commerce-product-card')).filter(card=>!card.querySelector('.product-title')?.textContent?.includes('Nước QA')).every(card=>(card.querySelector('.smart-cart-control .cart-add-btn') as HTMLButtonElement)?.disabled),status:Array.from(document.querySelectorAll('.commerce214-stale')).map(e=>e.textContent?.trim().slice(0,70))};W.__frames.push(f);if(!W.__stopTrace && W.__frames.length<5400)requestAnimationFrame(sample)}
   requestAnimationFrame(sample)
 },{route})
 await wait(120);active=true
 eventLog.push({t:Date.now(),type:'click'})
 await page.mouse.click(handle.x+handle.width/2,handle.y+handle.height/2)
 if(kind==='focus'){await page.evaluate(()=>window.dispatchEvent(new Event('focus')));eventLog.push({t:Date.now(),type:'focus'})}
 await expect(card.locator('.smart-cart-control:not(.card-unit-popover .smart-cart-control) output')).toHaveText('1',{timeout:20000});
 if(kind==='multi')await expect(page.locator('.card-unit-popover .card-unit-option').filter({hasText:'Lon 250ml'}).locator('output')).toHaveText('1');
 // Acknowledge the own write, allow queued SSE/refresh read-back, and keep
 // recording until the controlled API requests have all completed.
 await wait(800);
 await expect.poll(()=>eventLog.filter(e=>e.type==='request').length-eventLog.filter(e=>e.type==='response').length,{timeout:15000}).toBe(0);
 await wait(160);
 if(kind==='multi'){const close=page.getByRole('button',{name:'Đóng chọn quy cách'});if(await close.isVisible()){await page.mouse.move(0,0);eventLog.push({t:Date.now(),type:'close'});await page.keyboard.press('Escape');await expect(close).not.toBeVisible();await wait(350)}}
 const data=await page.evaluate(()=>{const w=window as any;w.__stopTrace=true;return {frames:w.__frames,shifts:w.__layoutShifts}})
 const key=route+'-'+width+'-'+kind;
 const trace=JSON.stringify({events:eventLog,...data});
 if(process.env.DOP_CART_JITTER_TRACE_DIR){
  fs.mkdirSync(process.env.DOP_CART_JITTER_TRACE_DIR,{recursive:true});
  fs.writeFileSync(path.join(process.env.DOP_CART_JITTER_TRACE_DIR,key+'.json'),trace);
 }
 await testInfo.attach('full-page-cart-trace',{body:trace,contentType:'application/json'});
 const first=data.frames[0];const changed:Record<string,any>={}
 for(const f of data.frames){if(f.t<eventLog[0].t)continue;for(const [tag,v] of Object.entries(f.dims) as any){if(!first.dims[tag])continue;const b=first.dims[tag];if(Math.abs(v[0]-b[0])>1||Math.abs(v[1]-b[1])>1){const d=changed[tag]??={y:0,h:0,t:f.t-eventLog[0].t};d.y=Math.max(d.y,Math.abs(v[0]-b[0]));d.h=Math.max(d.h,Math.abs(v[1]-b[1]))}}}
 const scrollDelta=Math.max(...data.frames.map((f:any)=>Math.abs(f.scrollY-first.scrollY)));
 const revisionRead=eventLog.some(e=>e.type==='request' && e.method==='GET' && e.p==='/api/products');
 await expect(card.locator('.smart-cart-control:not(.card-unit-popover .smart-cart-control) output')).toHaveText('1');
 expect(writes).toBe(kind==='guest'?0:1);
 if(kind==='guest'&&route==='list'){
  expect(revisionRead,'Guest increase must still re-read the catalogue').toBe(true);
  expect(data.frames.some((f:any)=>f.refresh&&f.siblingLocked),'Verification must retain the purchase lock').toBe(true);
 }
 if(kind==='sse')expect(eventLog.some(e=>e.type==='sse')).toBe(true);
 if(kind==='focus')expect(revisionRead).toBe(true);
 // The previous regression compared card-internal positions only. Absolute
 // document movement, the surrounding sections and scroll are contractual.
 expect(scrollDelta,'Scroll jumped during cart mutation').toBeLessThanOrEqual(1);
 expect(changed,'Structural boxes moved during a routine cart mutation').toEqual({});

})
