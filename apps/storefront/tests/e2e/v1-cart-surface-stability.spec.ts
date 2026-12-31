import {test,expect} from '@playwright/test'
import {mockVisualApi} from './visualFixture'
const delay=(ms:number)=>new Promise(r=>setTimeout(r,ms))
const product=(id:string,name:string)=>({id,name,category:'drinks',brand:'DOP',unit:'Lon 250ml',price:12000,oldPrice:15000,active:true,isNew:true,homeShelf:'new',inventory:{quantity:50,availableQuantity:50},units:[{id:id+'-unit',productId:id,name:'Lon 250ml',multiplier:1,price:12000,oldPrice:15000,isDefault:true}]})
for (const width of [320,390,1440]) for (const surface of ['search','deals','pdp','cart','auth-cart','wishlist','market','home-market'] as const) test('V1 stable cart surface '+surface+' '+width,async({page},testInfo)=>{
 test.setTimeout(60000)
 const p=product('qa-a','Nước uống QA vị cam chanh thơm ngon hương tự nhiên'), b=product('qa-b','Nước uống QA thơm mát trái cây'), c=product('qa-c','Nước uống QA bạc hà')
 const store={id:'qa-store',name:'Gian hàng QA',status:'ACTIVE',themeTone:'green',availability:'open',isOpenNow:true,activeProductCount:3,inStockProductCount:3,availableProductCount:3}
 const items=(surface==='market'||surface==='home-market')?[p,b,c].map(i=>({...i,partnerStoreId:store.id,partnerStore:{...store}})):[p,b,c]
 const signed=surface==='market'||surface==='home-market'||surface==='wishlist'||surface==='auth-cart';let qty=surface==='auth-cart'?1:0, active=false
 if(signed)await page.addInitScript(()=>localStorage.setItem('dop_customer_access_token','qa-fixture'))
 if(surface==='cart')await page.addInitScript(p=>localStorage.setItem('dop_remote_guest_cart',JSON.stringify([{id:p.id+':'+p.units[0].id,productId:p.id,unitId:p.units[0].id,unitName:p.unit,unitMultiplier:1,unitPrice:p.price,qty:1,stock:50,checked:true}])),p)
 await mockVisualApi(page)
 await page.route('**/api/**',async r=>{
  const path=new URL(r.request().url()).pathname;let json:any=[]
  if(path==='/api/products'||path==='/api/products/'+p.id){if(active)await delay(400);json=path==='/api/products'?items:items[0]}
  if(path==='/api/categories')json=[{id:'drinks',name:'Đồ uống'}]
  if(path==='/api/partner-stores'){if(active) await delay(300);json=[{...store,previewProducts:items,voucherEligible:false}]}
  if(path==='/api/commerce/profile')json={id:'qa',name:'QA',email:'qa@example.test'}
  if(path==='/api/commerce/wishlist')json=items.map(i=>({productId:i.id}))
  if(path==='/api/commerce/cart'){if(active)await delay(300);json=qty?[{productId:p.id,unitId:p.units[0].id,unitName:p.unit,unitMultiplier:1,unitPrice:p.price,quantity:qty,availableUnitStock:50,product:items[0]}]:[]}
  if(path==='/api/commerce/cart/'+p.id&&r.request().method()==='PUT'){await delay(300);qty=r.request().postDataJSON().quantity;json={ok:true}}
  if(path.endsWith('/notifications'))json={items:[],unreadCount:0}
  await r.fulfill({json})
 })
 await page.setViewportSize({width,height:900})
 await page.goto(({search:'/products',deals:'/deals',pdp:'/product?id=qa-a',cart:'/cart','auth-cart':'/cart',wishlist:'/account?tab=wishlist',market:'/partner-stores','home-market':'/'})[surface]+(['pdp','wishlist'].includes(surface)?'&':'?')+'ui=v1')
 const scope=({search:'.v1-search-result-row',deals:'#deals-hot-grid .commerce-product-card',pdp:'.pdp25-actions',cart:'#cart-view .cart25-row','auth-cart':'#cart-view .cart25-row',wishlist:'#account-view .commerce-product-card',market:'.pm1-cards .commerce-product-card','home-market':'#home-market-community .commerce-product-card'})[surface]
 if(surface==='home-market')await page.locator('#home-market-community').scrollIntoViewIfNeeded();
 if(surface==='search'){
  if(width<768)await page.getByRole('button',{name:'Mở tìm kiếm sản phẩm'}).click()
  await page.getByRole('searchbox',{name:'Tìm sản phẩm'}).fill('Nước uống QA')
 }
 const rows=page.locator(scope);let target=surface==='pdp'||surface==='cart'||surface==='auth-cart'||surface==='home-market'?rows.first():rows.filter({hasText:p.name}).first()
 let button=surface==='pdp'?target.getByRole('button',{name:'Thêm vào giỏ',exact:true}):(surface==='cart'||surface==='auth-cart')?target.locator('.card-qty-btn--plus, .purchase-quantity button:last-child'):target.locator(surface==='search'?'.v1-search-quick-add':'.cart-add-btn')
 await expect(button).toBeEnabled({timeout:15000});
 const liveSelector=surface==='deals'?'#deals-offer-quiet-status':surface==='pdp'?'#pdp-quiet-status':surface==='cart'||surface==='auth-cart'?'#cart-offer-quiet-status':null;
 if(liveSelector){
  const live=page.locator(liveSelector);await expect(live).toHaveAttribute('role','status');
  await live.evaluate(el=>{(window as any).__quietLive=el});
 }
 await button.scrollIntoViewIfNeeded();await page.evaluate(()=>document.fonts.ready);await delay(900)
 let box=(await button.boundingBox())!;await page.mouse.move(box.x+box.width/2,box.y+box.height/2);await delay(300)
 await page.evaluate(({scope,surface})=>{
  const w=window as any;w.__auditFrames=[];w.__stop=false
  const selectors=[scope,scope+' .v1-search-result-main',scope+' .v1-search-name','.commerce224-cross-sell','.cart-cross-sell-carousel','.storefront-content','footer','.pdp25-info','.pdp211-price-panel','.pdp25-actions','#cart-view .purchase-panel','#cart-view .cart25-row','.pm1-shelf','.pm1-cards','#home-market-community','.community-offers','#deals-hot-grid','.customer212-wish-card','#commerce28-search-suggestions']
  function take(){const dims:Record<string,number[]>={};for(const sel of selectors)Array.from(document.querySelectorAll(sel)).slice(0,6).forEach((e,i)=>{const r=e.getBoundingClientRect();dims[sel+'@'+i]=[r.x,r.y+scrollY,r.width,r.height]});w.__auditFrames.push({dims,scroll:scrollY,h:document.documentElement.scrollHeight,peerLabels:surface==='home-market'?[...document.querySelectorAll('#home-market-community .commerce-product-card')].slice(1).map(e=>e.querySelector('.card-action-state')?.textContent?.trim()||''):[]});if(!w.__stop)requestAnimationFrame(take)}
  requestAnimationFrame(take)
 },{scope,surface})
 await delay(100);active=true
 await button.click()
 // A normal visibility/focus refresh can coincide with a buy action, especially PDP/cart.
 if(surface==='pdp'||surface==='cart')await page.evaluate(()=>window.dispatchEvent(new Event('focus')))
 await delay(3000)
 const d=await page.evaluate(()=>{const w=window as any;w.__stop=true;return w.__auditFrames})
 expect(d.length).toBeGreaterThan(10);
 if(liveSelector)expect(await page.locator(liveSelector).evaluate(el=>el===(window as any).__quietLive)).toBe(true);
 const first=d[0],changes:Record<string,number[]>={}
 for(const frame of d){for(const key of Object.keys(first.dims))expect(frame.dims[key],key+' must remain mounted').toBeDefined();for(const [key,g] of Object.entries(frame.dims) as any){if(!first.dims[key])continue;const v=g.map((n:number,i:number)=>Math.abs(n-first.dims[key][i]));if(Math.max(...v)>2.1){let prev=changes[key]||[0,0,0,0];changes[key]=v.map((n:number,i:number)=>Math.max(n,prev[i]))}}}
 await testInfo.attach('cart-surface-geometry',{body:JSON.stringify(d),contentType:'application/json'});
 // Ignore at most the approved 2px card hover lift; no structural change
 // or disappearance of the rows/shelves during a routine write/recheck.
 expect(changes).toEqual({});
 if(surface==='home-market')expect(d.every((f:any)=>f.peerLabels.every((label:string)=>!label))).toBe(true);
 expect(Math.max(...d.map((x:any)=>Math.abs(x.scroll-first.scroll)))).toBeLessThanOrEqual(1);
 expect(Math.max(...d.map((x:any)=>Math.abs(x.h-first.h)))).toBeLessThanOrEqual(1);
 if(surface==='cart')await expect.poll(()=>page.evaluate(()=>JSON.parse(localStorage.getItem('dop_remote_guest_cart')||'[]')[0]?.qty)).toBe(2)
 else if(signed)expect(qty).toBe(surface==='auth-cart'?2:1)
 else await expect.poll(()=>page.evaluate(()=>JSON.parse(localStorage.getItem('dop_remote_guest_cart')||'[]')[0]?.qty)).toBe(1)
})
