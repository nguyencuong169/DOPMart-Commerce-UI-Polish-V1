import { expect,test } from '@playwright/test';
import type { Product } from '../../src/types';
const sku=(id='c02-a',name='Snack kiểm tra',price=9000,stock=10):Product=>({id,name,price,oldPrice:null,category:'snacks',badge:'',isNew:true,isFeatured:false,desc:'',unit:'Gói',brand:'DOP',origin:'',shelfLife:'',calories:'',sugar:'',sodium:'',protein:'',inventory:{quantity:stock,availableQuantity:stock},imagePath:null});
const basket=(page:import('@playwright/test').Page)=>page.evaluate(()=>JSON.parse(localStorage.getItem('dop_remote_guest_cart')||'[]'));
for(const width of [320,390,1440]){
 test('C02 guest refresh blocks stale stock and reads new price '+width,async({page})=>{
  let row=sku(),fail=false,reads=0;
  await page.setViewportSize({width,height:900});await page.emulateMedia({reducedMotion:'reduce'});
  await page.route('**/api/**',r=>{const path=new URL(r.request().url()).pathname;if(path==='/api/products'){reads++;return fail?r.fulfill({status:503,json:{message:'unavailable'}}):r.fulfill({json:[row]});}return r.fulfill({json:path==='/api/categories'?[{id:'snacks',name:'Snack'}]:[]});});
  await page.goto('/products?ui=v1');
  const card=page.locator('#catalog-view .commerce-product-card'), add=card.locator('.cart-add-btn');
  await expect(add).toBeEnabled();await expect(card.locator('.price-now')).toHaveText('9.000đ');
  const prior=reads;row=sku(undefined,undefined,19000);
  await page.evaluate(()=>{window.dispatchEvent(new Event('focus'));window.dispatchEvent(new Event('online'));document.dispatchEvent(new Event('visibilitychange'));});
  await expect(card.locator('.price-now')).toHaveText('19.000đ');expect(reads).toBe(prior+1);
  fail=true;await page.evaluate(()=>window.dispatchEvent(new Event('online')));
  await expect(page.locator('#catalog-view .commerce214-stale')).toContainText('Chưa cập nhật được dữ liệu mới');
  await expect(add).toBeDisabled();expect(await basket(page)).toEqual([]);
  fail=false;row=sku(undefined,undefined,19000,0);
  await page.locator('#catalog-view').getByRole('button',{name:'Thử lại',exact:true}).click();
  await expect(card).toContainText('Hết hàng');expect(await basket(page)).toEqual([]);
  row=sku(undefined,undefined,19000,10);await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
  await expect(add).toBeEnabled();await add.click();await expect.poll(()=>basket(page)).toMatchObject([{qty:1,unitPrice:19000}]);
  // No stale guest price or stock can be persisted on the next increment.
  row=sku(undefined,undefined,25000,10);
  await card.locator('.card-qty-btn--plus').click();
  await expect(card.locator('.price-now')).toHaveText('25.000đ');
  expect((await basket(page))[0].qty).toBe(1);
 });
 test('C02 default large pack never changes smallest offer filter and sort '+width,async({page})=>{
  const a={...sku('c02-milk','Sữa hộp',33000),units:[
   {id:'pack',productId:'c02-milk',name:'Lốc 4',multiplier:4,price:33000,oldPrice:null,isDefault:true,sortOrder:0},
   {id:'box',productId:'c02-milk',name:'Hộp',multiplier:1,price:9000,oldPrice:12000,isDefault:false,sortOrder:1}]};
  await page.setViewportSize({width,height:900});
  await page.route('**/api/**',r=>{const path=new URL(r.request().url()).pathname;return r.fulfill({json:path==='/api/products'?[a,sku('c02-b','Snack 12k',12000)]:path==='/api/categories'?[{id:'snacks',name:'Snack'}]:[]});});
  await page.goto('/products?ui=v1&maxPrice=15000&sort=price-asc');
  const cards=page.locator('#catalog-view .commerce-product-card');await expect(cards).toHaveCount(2);
  await expect(cards.first().locator('.price-now')).toHaveText('9.000đ');
  await expect(cards.first().locator('.commerce-units-tag')).toHaveText('Hộp');
  await page.goto('/products?ui=v1&quick=sale');await expect(cards).toHaveCount(1);await expect(cards.first().locator('.price-now')).toHaveText('9.000đ');
 });
}
for(const width of [390,1440])for(const scenario of ['race','post-change','lost-response'] as const)
test('C02 personal reviewed combo '+scenario+' '+width,async({page})=>{
 const a=sku('c02-a','Snack A'),b=sku('c02-b','Snack B'),c=sku('c02-c','Snack C');
 const unit=(p:Product)=>({id:p.id+'-unit',productId:p.id,multiplier:1,name:'Gói',price:p.price,oldPrice:null,imagePath:null,isDefault:true,sortOrder:0});
 for(const p of [a,b,c])p.units=[unit(p)];
 const combo=(first:Product,sig:string):Product=>({...sku('combo:c02-offer','Combo kiểm tra',15000),category:'combo',unit:'gói',comboItems:[{productId:first.id,qty:1,lineNet:7500},{productId:b.id,qty:1,lineNet:7500}],comboPurchase:{signature:sig.repeat(64),components:[first,b].map(p=>({productId:p.id,qty:1,unitId:p.units![0].id,multiplier:1,name:p.name,unitName:'Gói',unitPrice:p.price,lineNet:7500,availableBase:10}))}});
 const old=combo(a,'a'),next=combo(c,'b');let changed=false,qty=0,writes=0;
 const current=()=>changed?next:old;
 await page.addInitScript(()=>localStorage.setItem('dop_customer_access_token','c02-user'));
 await page.setViewportSize({width,height:900});await page.emulateMedia({reducedMotion:'reduce'});
 await page.route('**/api/**',r=>{
  const path=new URL(r.request().url()).pathname,p=current();
  if(path==='/api/products')return r.fulfill({json:[a,b,c,p]});
  if(path==='/api/combos')return r.fulfill({json:[{id:'c02-offer',name:p.name,comboPrice:p.price,isActive:true,status:'active',items:p.comboItems,offerSignature:p.comboPurchase!.signature}]});
  if(path.endsWith('/profile'))return r.fulfill({json:{id:'qa',name:'QA',email:'qa@example.test'}});
  if(path==='/api/commerce/cart')return r.fulfill({json:qty?[{productId:p.id,unitId:'',quantity:qty,unitPrice:p.price,availableUnitStock:10,product:{...p,active:true}}]:[]});
  if(path.startsWith('/api/commerce/cart/')&&r.request().method()==='PUT'){
   writes++;const payload=r.request().postDataJSON();expect(payload.expectedOfferSignature).toBe(p.comboPurchase!.signature);
   if(scenario==='race'&&writes===1){changed=true;return r.fulfill({status:409,json:{code:'COMBO_OFFER_CHANGED',message:'Combo vừa thay đổi'}});}
   qty=payload.quantity;if(scenario==='post-change')changed=true;
   if(scenario==='lost-response')return r.abort('connectionreset');
   return r.fulfill({json:{ok:true}});
  }
  return r.fulfill({json:path==='/api/categories'?[{id:'combo',name:'Combo'}]:[]});
 });
 await page.goto('/products?ui=v1&category=combo');
 const card=page.locator('#catalog-view .commerce-product-card'),add=card.locator('.cart-add-btn');
 await expect(add).toBeEnabled();await expect(card.locator('.product-title')).toHaveAttribute('aria-label',/Snack A/);
 await add.click();
 await expect.poll(()=>writes).toBe(1);
 if(scenario==='race'){
  await expect(card.locator('.product-title')).toHaveAttribute('aria-label',/Snack C/);
  expect(qty).toBe(0);await expect(add).toBeEnabled();await add.click();
  await expect(card.locator('.card-qty-value')).toHaveText('1');expect(writes).toBe(2);
 }else{
  await expect(card.locator('.card-qty-value')).toHaveText('1');expect(qty).toBe(1);
  if(scenario==='post-change'){
   await expect(card.locator('.product-title')).toHaveAttribute('aria-label',/Snack C/);
   await expect(page.locator('#toast')).toContainText('Chưa xác nhận được điều khoản');
  }
  expect(writes).toBe(1);
 }
});

test('C02 stock filter uses the smallest sellable unit, not raw physical stock',async({page})=>{
 const pack={...sku('c02-pack','Chỉ bán theo lốc',33000,3),units:[{id:'pack',productId:'c02-pack',name:'Lốc 4',multiplier:4,price:33000,oldPrice:null,imagePath:null,isDefault:true,sortOrder:0}]};
 await page.route('**/api/**',r=>r.fulfill({json:new URL(r.request().url()).pathname==='/api/products'?[pack,sku('c02-loose','Món lẻ',9000,1)]:new URL(r.request().url()).pathname==='/api/categories'?[{id:'snacks',name:'Snack'}]:[]}));
 await page.goto('/products?ui=v1&inStock=1');
 const cards=page.locator('#catalog-view .commerce-product-card');await expect(cards).toHaveCount(1);await expect(cards.first().locator('.product-title')).toContainText('Món lẻ');
 await page.goto('/products?ui=v1&inStock=0');
 await expect(cards).toHaveCount(1);await expect(cards.first()).toContainText('Hết hàng');
});
test('C02 foreground poll coalesces and cleans up when leaving the list',async({page})=>{
 let reads=0;await page.setViewportSize({width:1440,height:900});await page.clock.install();
 await page.route('**/api/**',r=>{const path=new URL(r.request().url()).pathname;if(path==='/api/products'){reads++;return r.fulfill({json:[sku()]});}return r.fulfill({json:path==='/api/categories'?[{id:'snacks',name:'Snack'}]:[]});});
 await page.goto('/products?ui=v1');await expect(page.locator('#catalog-view .cart-add-btn')).toBeEnabled();
 const prior=reads;await page.clock.fastForward(26_000);
 await expect.poll(()=>reads).toBeGreaterThan(prior);await expect(page.locator('#catalog-view .cart-add-btn')).toBeEnabled();
 const before=reads;await page.evaluate(()=>{window.dispatchEvent(new Event('focus'));window.dispatchEvent(new Event('online'));document.dispatchEvent(new Event('visibilitychange'));});
 await expect.poll(()=>reads).toBe(before+1);await expect(page.locator('#catalog-view .cart-add-btn')).toBeEnabled();
 await page.locator('#hdr-account-btn').click();
 await page.waitForURL(/\/login/);const after=reads;await page.clock.fastForward(52_000);expect(reads).toBe(after);
});

test('C02 paused linked store is read only despite reported physical stock',async({page})=>{
 let open=true;
 const base=sku('c02-linked','Món quầy',9000,10);
 const store=()=>({id:'qa-stall',name:'Quầy thử',status:open?'ACTIVE':'PAUSED',themeTone:'green',availability:open?'open':'paused',isOpenNow:open,previewProducts:[base],activeProductCount:1,inStockProductCount:1,availableProductCount:open?1:0});
 const product=()=>({...base,partnerStoreId:'qa-stall',partnerStore:{id:'qa-stall',name:'Quầy thử',status:open?'ACTIVE':'PAUSED',isOpenNow:open,availability:open?'open':'paused'}});
 await page.route('**/api/**',r=>{const path=new URL(r.request().url()).pathname;return r.fulfill({json:path==='/api/products'?[product()]:path==='/api/partner-stores'?[store()]:path==='/api/categories'?[{id:'snacks',name:'Snack'}]:[]});});
 await page.goto('/products?ui=v1&store=qa-stall');
 const card=page.locator('#catalog-view .commerce-product-card');const add=card.locator('.cart-add-btn');
 await expect(add).toBeEnabled();
 open=false;await page.evaluate(()=>window.dispatchEvent(new Event('online')));
 await expect(page.locator('.v1-store-banner')).toContainText('Đang tạm nghỉ');
 await expect(add).toBeDisabled();await expect(add).toHaveAccessibleName(/Gian hàng chưa nhận đơn/);
 expect(await basket(page)).toEqual([]);
 open=true;await page.evaluate(()=>window.dispatchEvent(new Event('focus')));await expect(add).toBeEnabled();
});

for(const width of [320,390,1440])for(const scenario of ['request-race','post-commit','lost-response','missing-proof'] as const)
test('C03 personal exact retail offer '+scenario+' '+width,async({page})=>{
 const old=sku('c03-retail','Snack kiểm tra',9000,10),unit={id:'c03-unit',productId:old.id,multiplier:1,name:'Gói',price:9000,oldPrice:null,imagePath:null,isDefault:true,sortOrder:0};old.units=[unit];
 const fresh={...old,price:19000,units:[{...unit,price:19000,name:'Gói mới'}]};
 let changed=false,qty=0,writes=0;
 await page.addInitScript(()=>localStorage.setItem('dop_customer_access_token','c03-user'));
 await page.setViewportSize({width,height:900});await page.emulateMedia({reducedMotion:'reduce'});
 await page.route('**/api/**',r=>{
  const path=new URL(r.request().url()).pathname,p=changed?fresh:old,u=p.units![0];
  if(path==='/api/products')return r.fulfill({json:[p]});
  if(path==='/api/categories')return r.fulfill({json:[{id:'snacks',name:'Snack'}]});
  if(path.endsWith('/profile'))return r.fulfill({json:{id:'qa',name:'QA',email:'qa@example.test'}});
  if(path==='/api/commerce/cart')return r.fulfill({json:qty?[{productId:p.id,unitId:u.id,quantity:qty,unitPrice:u.price,unitMultiplier:u.multiplier,unitName:u.name,availableUnitStock:10,...(scenario==='missing-proof'?{}:{product:{...p,active:true}})}]:[]});
  if(path.startsWith('/api/commerce/cart/')&&r.request().method()==='PUT'){
   writes++;const payload=r.request().postDataJSON();const terms=JSON.parse(payload.expectedSaleTerms);
   expect(terms).toEqual([p.id,p.name,null,u.id,u.name,1,u.price,null]);
   if(scenario==='request-race'&&writes===1){changed=true;return r.fulfill({status:409,json:{code:'SALE_OFFER_CHANGED',message:'Giá hoặc quy cách vừa thay đổi'}});}
   qty=payload.quantity;if(scenario==='post-commit')changed=true;
   if(scenario==='lost-response')return r.abort('connectionreset');
   return r.fulfill({json:{ok:true}});
  }
  return r.fulfill({json:[]});
 });
 await page.goto('/products?ui=v1');const card=page.locator('#catalog-view .commerce-product-card'),add=card.locator('.cart-add-btn');
 await expect(add).toBeEnabled();await expect(card.locator('.price-now')).toHaveText('9.000đ');await add.click();
 await expect.poll(()=>writes).toBe(1);
 if(scenario==='request-race'){
  await expect(card.locator('.price-now')).toHaveText('19.000đ');expect(qty).toBe(0);await expect(add).toBeEnabled();await add.click();
  await expect(card.locator('.card-qty-value')).toHaveText('1');expect(writes).toBe(2);
 }else{
  await expect(card.locator('.card-qty-value')).toHaveText('1');expect(qty).toBe(1);expect(writes).toBe(1);
  if(scenario==='post-commit')await expect(card.locator('.price-now')).toHaveText('19.000đ');
  if(scenario==='post-commit'||scenario==='missing-proof')await expect(page.locator('#toast')).toContainText('Chưa xác nhận được điều khoản');
 }
});

for(const width of [320,390,1440])test('C03 guest overlapping combo and retail uses same physical stock '+width,async({page})=>{
 const a=sku('c03-a','Món A',9000,2),b=sku('c03-b','Món B',9000,10);
 const combo={...sku('combo:c03','Combo kiểm tra',24000,1),category:'combo',unit:'gói',
  comboItems:[{productId:a.id,qty:2},{productId:b.id,qty:1}],
  comboPurchase:{signature:'a'.repeat(64),components:[{productId:a.id,qty:2,unitId:'',multiplier:1,name:a.name,unitName:'Gói',unitPrice:a.price,lineNet:16000,availableBase:2},{productId:b.id,qty:1,unitId:'',multiplier:1,name:b.name,unitName:'Gói',unitPrice:b.price,lineNet:8000,availableBase:10}]}};
 await page.addInitScript(()=>{if(localStorage.getItem('dop_remote_guest_cart')===null)localStorage.setItem('dop_remote_guest_cart',JSON.stringify([{id:'combo:c03',productId:'combo:c03',qty:1,stock:1,checked:true}]));});
 await page.setViewportSize({width,height:900});await page.emulateMedia({reducedMotion:'reduce'});
 await page.route('**/api/**',r=>{const path=new URL(r.request().url()).pathname;
  return r.fulfill({json:path==='/api/products'?[a,b,combo]:path==='/api/combos'?[{id:'c03',name:combo.name,comboPrice:combo.price,isActive:true,status:'active',items:combo.comboItems,offerSignature:combo.comboPurchase.signature}]:path==='/api/categories'?[{id:'snacks',name:'Snack'},{id:'combo',name:'Combo'}]:[]});});
 await page.goto('/products?ui=v1');
 const card=page.locator('#catalog-view .commerce-product-card').filter({has:page.locator('a[href*="id=c03-a"]')});
 await expect(card.locator('.price-now')).toHaveText('9.000đ');
 await expect(card.locator('.cart-add-btn')).toBeDisabled();
 if(width<768)await page.getByRole('button',{name:'Mở tìm kiếm sản phẩm'}).click();
 await page.getByRole('searchbox',{name:'Tìm sản phẩm'}).fill('Món A');
 const hit=page.locator('#commerce28-search-suggestions .v1-search-result-row').filter({hasText:'Món A'});
 await expect(hit.locator('.v1-search-quick-add')).toBeDisabled();
 await page.getByRole('searchbox',{name:'Tìm sản phẩm'}).press('Escape');
 const other=page.locator('#catalog-view .commerce-product-card').filter({has:page.locator('a[href*="id=c03-b"]')});
 await expect(other.locator('.cart-add-btn')).toBeEnabled();
 expect((await basket(page)).length).toBe(1);
 await page.goto('/products?ui=v1&category=combo');
 const bundle=page.locator('#catalog-view .commerce-product-card');
 await expect(bundle.locator('.card-qty-value')).toHaveText('1');
 await bundle.locator('.card-qty-btn:not(.card-qty-btn--plus)').click();
 await expect.poll(()=>basket(page)).toEqual([]);
 await page.goto('/products?ui=v1');await expect(card.locator('.cart-add-btn')).toBeEnabled();await card.locator('.cart-add-btn').click();
 await expect.poll(()=>basket(page)).toMatchObject([{productId:a.id,qty:1}]);
 await page.goto('/products?ui=v1&category=combo');await expect(bundle.locator('.cart-add-btn')).toBeDisabled();
});

for(const width of [390,1440])for(const scenario of ['request-race','post-commit','lost-response'] as const)
test('C03 group exact retail offer '+scenario+' '+width,async({page})=>{
 const old=sku('c03-group-a','Snack nhóm kiểm tra',9000,10),u={id:'c03-group-unit',productId:old.id,multiplier:1,name:'Gói',price:9000,oldPrice:null,imagePath:null,isDefault:true,sortOrder:0};old.units=[u];
 const newer={...old,price:19000,units:[{...u,price:19000,name:'Gói mới'}]};
 let changed=false,qty=0,writes=0,revision=0;
 await page.addInitScript(()=>{
  localStorage.setItem('dop_customer_access_token','c03-group-user');
  localStorage.setItem('dop_group_shopping_v1',JSON.stringify({code:'c03',mode:'group',target:'c03'}));
  const fetcher=window.fetch.bind(window);window.fetch=(input,init)=>{
   if(!new URL(input instanceof Request?input.url:String(input),location.href).pathname.endsWith('/group-orders/c03-group/events'))return fetcher(input,init);
   return Promise.resolve(new Response(new ReadableStream<Uint8Array>(),{headers:{'Content-Type':'text/event-stream'}}));
  };
 });
 await page.setViewportSize({width,height:900});await page.emulateMedia({reducedMotion:'reduce'});
 await page.route('**/api/**',r=>{
  const path=new URL(r.request().url()).pathname,p=changed?newer:old,unit=p.units![0];
  if(path==='/api/products')return r.fulfill({json:[p]});
  if(path==='/api/categories')return r.fulfill({json:[{id:'snacks',name:'Snack'}]});
  if(path.endsWith('/profile'))return r.fulfill({json:{id:'me',name:'QA',email:'qa@example.test'}});
  if(path.endsWith('/invite/c03'))return r.fulfill({json:{id:'c03-group',inviteCode:'c03',name:'QA',status:'OPEN',revision,expiresAt:new Date(Date.now()+180000).toISOString(),isOwner:true,isMember:true,
    members:[{id:'me',isMe:true,customer:{id:'me',name:'QA'},items:qty?[{productId:p.id,unitId:unit.id,resolvedUnitId:unit.id,unitMultiplier:1,quantity:qty,product:{...p,active:true,unit:unit.name,price:unit.price,oldPrice:unit.oldPrice}}]:[],readyAt:null}]}});
  if(r.request().method()==='PUT'&&path.includes('/group-orders/c03-group/items/')){
   writes++;const payload=r.request().postDataJSON();expect(JSON.parse(payload.expectedSaleTerms)).toEqual([p.id,p.name,null,unit.id,unit.name,1,unit.price,null]);
   if(scenario==='request-race'&&writes===1){changed=true;return r.fulfill({status:409,json:{code:'SALE_OFFER_CHANGED',message:'Giá hoặc quy cách vừa thay đổi'}});}
   qty=payload.quantity;revision++;if(scenario==='post-commit')changed=true;
   if(scenario==='lost-response')return r.abort('connectionreset');return r.fulfill({json:{ok:true}});
  }
  return r.fulfill({json:[]});
 });
 await page.goto('/products?ui=v1');const card=page.locator('#catalog-view .commerce-product-card'),add=card.locator('.cart-add-btn');
 await expect(page.locator(':is(.group-browse-wrap,.bnav-group-accessory)[data-shopping-group]')).toBeVisible();
 await expect(add).toBeEnabled();await expect(card.locator('.price-now')).toHaveText('9.000đ');await add.click();await expect.poll(()=>writes).toBe(1);
 if(scenario==='request-race'){await expect(card.locator('.price-now')).toHaveText('19.000đ');expect(qty).toBe(0);await expect(add).toBeEnabled();await add.click();await expect(card.locator('.card-qty-value')).toHaveText('1');expect(writes).toBe(2);}
 else{await expect(card.locator('.card-qty-value')).toHaveText('1');expect(qty).toBe(1);expect(writes).toBe(1);
  if(scenario==='post-commit'){await expect(card.locator('.price-now')).toHaveText('19.000đ');await expect(page.locator('#toast')).toContainText('Chưa xác nhận được lần cập nhật giỏ nhóm');}
 }
});

for(const useIdb of [false,true])test('C03 guest concurrent tabs serialize shared physical SKU '+(useIdb?'LAN IndexedDB':'Web Locks'),async({page,context})=>{
 const a=sku('c03-shared-a','Món A',9000,2),b=sku('c03-shared-b','Món B',9000,10);
 const combo={...sku('combo:c03-shared','Combo QA',24000,1),category:'combo',unit:'gói',comboItems:[{productId:a.id,qty:2},{productId:b.id,qty:1}],
  comboPurchase:{signature:'a'.repeat(64),components:[{productId:a.id,qty:2,unitId:'',multiplier:1,name:a.name,unitName:a.unit,unitPrice:a.price,lineNet:16000,availableBase:2},{productId:b.id,qty:1,unitId:'',multiplier:1,name:b.name,unitName:b.unit,unitPrice:b.price,lineNet:8000,availableBase:10}]}};
 if(useIdb)await context.addInitScript(()=>Object.defineProperty(navigator,'locks',{value:undefined}));
 await context.route('**/api/**',r=>{const path=new URL(r.request().url()).pathname;return r.fulfill({json:path==='/api/products'?[a,b,combo]:path==='/api/combos'?[{id:'c03-shared',name:combo.name,comboPrice:combo.price,isActive:true,status:'active',items:combo.comboItems,offerSignature:combo.comboPurchase.signature}]:path==='/api/categories'?[{id:'snacks',name:'Snack'},{id:'combo',name:'Combo'}]:[]});});
 const second=await context.newPage();
 try{
  for(const tab of [page,second])await tab.setViewportSize({width:390,height:900});
  await Promise.all([page.goto('/products?ui=v1&q=Món%20A'),second.goto('/products?ui=v1&category=combo')]);
  const x=page.locator('#catalog-view .commerce-product-card').filter({has:page.locator('a[href*="id=c03-shared-a"]')}).locator('.cart-add-btn');
  const y=second.locator('#catalog-view .commerce-product-card .cart-add-btn');
  await expect(x).toBeEnabled();await expect(y).toBeEnabled();
  // Force both clicks from the old DOM before the other tab's storage event.
  await Promise.all([x.evaluate((el:HTMLButtonElement)=>el.click()),y.evaluate((el:HTMLButtonElement)=>el.click())]);
  await expect.poll(async()=> (await basket(page)).length).toBe(1);
  await expect.poll(async()=> (await basket(second)).length).toBe(1);
  await expect(page.locator('#catalog-view .commerce-product-card').filter({has:page.locator('a[href*="id=c03-shared-a"]')}).locator('.card-qty-value,.cart-add-btn:disabled')).toBeVisible();
  const saved=await basket(page);expect(saved).toHaveLength(1);expect(saved[0].qty).toBe(1);
 }finally{await second.close();}
});

test('C03 guest explicit fresh increment stores the reviewed new unit price',async({page})=>{
 const unit={id:'c03-reprice-unit',productId:'c03-reprice',multiplier:1,name:'Gói',price:9000,oldPrice:null,imagePath:null,isDefault:true,sortOrder:0};
 let p={...sku('c03-reprice','Món đổi giá',9000,10),units:[unit]};
 await page.route('**/api/**',r=>{const path=new URL(r.request().url()).pathname;return r.fulfill({json:path==='/api/products'?[p]:path==='/api/categories'?[{id:'snacks',name:'Snack'}]:[]});});
 await page.goto('/products?ui=v1');const card=page.locator('#catalog-view .commerce-product-card');await expect(card.locator('.cart-add-btn')).toBeEnabled();await card.locator('.cart-add-btn').click();
 await expect.poll(()=>basket(page)).toMatchObject([{qty:1,unitPrice:9000}]);
 p={...p,price:19000,units:[{...unit,price:19000,name:'Gói mới'}]};
 await page.evaluate(()=>window.dispatchEvent(new Event('focus')));await expect(card.locator('.price-now')).toHaveText('19.000đ');
 await expect(card.locator('.card-qty-btn--plus')).toBeEnabled();await card.locator('.card-qty-btn--plus').click();
 await expect.poll(()=>basket(page)).toMatchObject([{qty:2,unitPrice:19000,unitName:'Gói mới'}]);
});

// C04: the search row is an exact displayed offer, not the PDP default.
for(const width of [390,1440])for(const input of ['pointer','keyboard'] as const)
test('C04 quick search opens reviewed smallest unit '+input+' '+width,async({page})=>{
 const item=sku('c04-pack','Snack quy cách C04',33000,input==='keyboard'?1:20);
 // The keyboard case also covers restock between the search and detail read.
 item.units=[
  {id:'c04-large',productId:item.id,name:'Lốc 4',multiplier:4,price:33000,oldPrice:null,imagePath:null,isDefault:true,sortOrder:0},
  {id:'c04-small',productId:item.id,name:'Gói',multiplier:1,price:9000,oldPrice:null,imagePath:null,isDefault:false,sortOrder:1}];
 let writes=0;
 await page.setViewportSize({width,height:900});await page.emulateMedia({reducedMotion:'reduce'});
 await page.route('**/api/**',r=>{
  const path=new URL(r.request().url()).pathname;
  if(r.request().method()==='PUT')writes++;
  return r.fulfill({json:path==='/api/products'?[item]:path==='/api/products/'+item.id?{...item,inventory:{quantity:20,availableQuantity:20}}:path==='/api/categories'?[{id:'snacks',name:'Snack'}]:[]});
 });
 await page.goto('/products?ui=v1');
 await expect(page.locator('#catalog-view .price-now')).toHaveText('9.000đ');
 if(width<768)await page.getByRole('button',{name:'Mở tìm kiếm sản phẩm'}).click();
 await page.getByRole('searchbox',{name:'Tìm sản phẩm'}).fill(item.name);
 const row=page.locator('.v1-search-result-row').filter({hasText:item.name});
 await expect(row.locator('.v1-search-price')).toHaveText('9.000đ');
 await expect(row.locator('.v1-search-unit')).toHaveText('Gói');
 const open=row.locator('.v1-search-result-main');
 if(input==='keyboard'){await open.focus();await open.press('Enter');}else await open.click();
 await expect(page).toHaveURL(/homeUnit=c04-small/);
 await expect(page.locator('#pdp-view .pdp25-prices strong').first()).toHaveText('9.000đ');
 await expect(page.locator('.pdp25-selector-selected').first()).toContainText('Gói');
 expect(writes).toBe(0);expect(await basket(page)).toEqual([]);
});

for(const width of [390,1440])for(const side of ['products-old','store-old','missing-store'] as const)
test('C04 selected booth rejects conflicting observations '+side+' '+width,async({page})=>{
 const id='c04-stall',base=sku('c04-linked','Snack tại quầy C04',9000,10);
 const productsOpen=()=>side!=='store-old'||recovered;
 const storeOpen=()=>side==='store-old'||recovered;
 const summary=(open:boolean)=>({id,name:'Gian hàng C04',status:open?'ACTIVE':'PAUSED',themeTone:'green',availability:open?'open':'paused',isOpenNow:open});
 const rows=()=>Array.from({length:7},(_,i)=>({...base,id:base.id+'-'+i,name:base.name+' '+i,partnerStoreId:id,partnerStore:summary(productsOpen())}));
 let recovered=false,productReads=0,storeReads=0,writes=0;
 await page.setViewportSize({width,height:900});await page.emulateMedia({reducedMotion:'reduce'});
 await page.route('**/api/**',r=>{
  const path=new URL(r.request().url()).pathname;
  if(r.request().method()==='PUT')writes++;
  if(path==='/api/products'){productReads++;return r.fulfill({json:[...rows(),sku('c04-dop','DOP riêng C04')]});}
  if(path==='/api/partner-stores'){storeReads++;return r.fulfill({json:side==='missing-store'&&!recovered?[]:[{...summary(storeOpen()),previewProducts:rows().slice(0,6),activeProductCount:7,inStockProductCount:7,availableProductCount:storeOpen()?7:0}]});}
  return r.fulfill({json:path==='/api/categories'?[{id:'snacks',name:'Snack'}]:[]});
 });
 await page.goto('/products?ui=v1&store='+id);
 const cards=page.locator('#catalog-view .commerce-product-card');
 await expect(cards).toHaveCount(7);
 await expect.poll(()=>productReads).toBeGreaterThanOrEqual(2);
 await expect.poll(()=>storeReads).toBeGreaterThanOrEqual(2);
 await expect(page.locator('#catalog-view')).toContainText('Đang đối chiếu trạng thái gian hàng');
 if(side!=='missing-store')await expect(page.locator('.v1-store-banner .store-banner-status')).toHaveText('Đang đối chiếu trạng thái');
 await expect(cards.locator('.cart-add-btn:enabled')).toHaveCount(0);
 const before=productReads;await page.waitForTimeout(400);expect(productReads).toBe(before);
 if(width<768)await page.getByRole('button',{name:'Mở tìm kiếm sản phẩm'}).click();
 const search=page.getByRole('searchbox',{name:'Tìm sản phẩm'});
 await search.fill(base.name+' 6');
 const row=page.locator('.v1-search-result-row').filter({hasText:base.name+' 6'});
 await expect(row.locator('.v1-search-quick-add')).toBeDisabled();
 // An unrelated DOP offer is not disabled by this booth's mismatched identity.
 await search.fill('DOP riêng C04');await expect(page.locator('.v1-search-result-row').filter({hasText:'DOP riêng C04'}).locator('.v1-search-quick-add')).toBeEnabled();
 await search.press('Escape');
 expect(writes).toBe(0);
 recovered=true;await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
 await expect(page.locator('.v1-store-banner .store-banner-status')).toHaveText('Đang nhận đơn');
 // The seventh SKU is not a booth preview; it remains eligible.
 await expect(cards.locator('.cart-add-btn:enabled')).toHaveCount(7);
});

for(const width of [320,390,1440])for(const finalSize of [24,26,50] as const)
test('C04 cached history page preserves URL intent '+finalSize+' '+width,async({page,context})=>{
 const all=Array.from({length:50},(_,i)=>sku('c04-p-'+i,'Snack C04 '+i));
 let rows=all,reads=0;
 await page.setViewportSize({width,height:900});await page.emulateMedia({reducedMotion:'reduce'});
 await page.route('**/api/**',r=>{
  const path=new URL(r.request().url()).pathname;
  if(path==='/api/products'){reads++;return r.fulfill({json:rows});}
  return r.fulfill({json:path==='/api/categories'?[{id:'snacks',name:'Snack'}]:[]});
 });
 await page.goto('/products?ui=v1&page=3');
 const root=page.locator('#catalog-view'),cards=root.locator('.commerce-product-card'),summary=root.locator('.catalog-page-summary');
 await expect(summary).toHaveText('49–50 / 50');
 await root.getByRole('button',{name:'Trang 1',exact:true}).click();
 await expect(cards).toHaveCount(24);
 rows=all.slice(0,finalSize===24?24:26);const old=reads;
 await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
 await expect.poll(()=>reads).toBeGreaterThan(old);
 await expect(root.locator('.catalog-result-meta')).toContainText(String(rows.length));
 await context.setOffline(true);await expect(root).toContainText('Mất kết nối');
 await page.goBack();await expect(page).toHaveURL(/page=3/);
 await expect(cards).toHaveCount(finalSize===24?24:2);
 await expect(summary).toHaveText(finalSize===24?'1–24 / 24':'25–26 / 26');
 await expect(root.getByRole('button',{name:'Trang sau'})).toBeDisabled();
 await expect(root.locator('.cart-add-btn:enabled')).toHaveCount(0);
 rows=all.slice(0,finalSize);
 await context.setOffline(false);
 if(finalSize===50){await expect(page).toHaveURL(/page=3/);await expect(summary).toHaveText('49–50 / 50');}
 else if(finalSize===26){await expect(page).toHaveURL(/page=2/);await expect(summary).toHaveText('25–26 / 26');}
 else{await expect(page).not.toHaveURL(/page=/);await expect(cards).toHaveCount(24);}
 await expect(cards.locator('.cart-add-btn').first()).toBeEnabled();
});

test('C04 explicit offline navigation supersedes cached Back intent after 503 and recovery',async({page,context})=>{
 const all=Array.from({length:50},(_,i)=>sku('c04-n-'+i,'Snack '+i));
 let rows=all,fail=false,reads=0;
 await page.route('**/api/**',r=>{
  const path=new URL(r.request().url()).pathname;
  if(path==='/api/products'){reads++;return fail?r.fulfill({status:503,json:{message:'unavailable'}}):r.fulfill({json:rows});}
  return r.fulfill({json:path==='/api/categories'?[{id:'snacks',name:'Snack'}]:[]});
 });
 await page.goto('/products?page=3&ui=v1');
 const root=page.locator('#catalog-view'),summary=root.locator('.catalog-page-summary');
 await expect(summary).toHaveText('49–50 / 50');
 await root.getByRole('button',{name:'Trang 1',exact:true}).click();
 rows=all.slice(0,26);await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
 await expect(summary).toHaveText('1–24 / 26');
 await context.setOffline(true);await expect(root).toContainText('Mất kết nối');
 await page.goBack();await expect(summary).toHaveText('25–26 / 26');await expect(page).toHaveURL(/page=3/);
 fail=true;await context.setOffline(false);
 await expect(root).toContainText('Chưa cập nhật được dữ liệu mới');
 await expect(page).toHaveURL(/page=3/);await expect(summary).toHaveText('25–26 / 26');
 await root.getByRole('button',{name:'Trang 1',exact:true}).click();await expect(page).not.toHaveURL(/page=/);
 rows=all;fail=false;const previous=reads;
 await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
 await expect.poll(()=>reads).toBeGreaterThan(previous);await expect(summary).toHaveText('1–24 / 50');await expect(page).not.toHaveURL(/page=/);
});

test('C04 empty cached history retains requested page until successful empty read',async({page,context})=>{
 const all=Array.from({length:50},(_,i)=>sku('c04-z-'+i,'Snack '+i));let rows=all;
 await page.route('**/api/**',r=>r.fulfill({json:new URL(r.request().url()).pathname==='/api/products'?rows:[]}));
 await page.goto('/products?page=3&ui=v1');
 const root=page.locator('#catalog-view');
 await expect(root.locator('.catalog-page-summary')).toHaveText('49–50 / 50');
 await root.getByRole('button',{name:'Trang 1',exact:true}).click();
 rows=[];await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
 await expect(root).toContainText('Chưa tìm thấy sản phẩm');
 await context.setOffline(true);await expect(root).toContainText('Mất kết nối');
 await page.goBack();await expect(page).toHaveURL(/page=3/);
 await expect(root.locator('.commerce-product-card')).toHaveCount(0);
 await expect(root.locator('.catalog-page-summary')).toHaveCount(0);
 await context.setOffline(false);await expect(page).not.toHaveURL(/page=/);
 await expect(root).toContainText('Chưa tìm thấy sản phẩm');
});

for(const target of ['personal','group'] as const)for(const width of [390,1440])
test('C04 closed booth blocks increases but preserves existing basket reductions '+target+' '+width,async({page})=>{
 const id='c04-reduce-store',p=sku('c04-reduce-item','Món giảm giỏ C04',9000,12);
 const store={id,name:'Quầy C04',status:'ACTIVE',themeTone:'green',availability:'open',isOpenNow:true} as const;
 p.partnerStoreId=id;p.partnerStore=store as NonNullable<Product['partnerStore']>;
 const unit={id:'c04-reduce-unit',productId:p.id,multiplier:1,name:'Gói',price:9000,oldPrice:null,imagePath:null,isDefault:true,sortOrder:0};p.units=[unit];
 let closed=false,qty=2,writes=0,revision=0;
 await page.addInitScript(mode=>{
  localStorage.setItem('dop_customer_access_token','c04-customer');
  if(mode==='group'){
   localStorage.setItem('dop_group_shopping_v1',JSON.stringify({code:'c04',mode:'group',target:'c04'}));
   const fetcher=window.fetch.bind(window);window.fetch=(input,init)=>{
    if(!new URL(input instanceof Request?input.url:String(input),location.href).pathname.endsWith('/group-orders/c04-group/events'))return fetcher(input,init);
    return Promise.resolve(new Response(new ReadableStream<Uint8Array>(),{headers:{'Content-Type':'text/event-stream'}}));
   };
  }
 },target);
 await page.setViewportSize({width,height:900});await page.emulateMedia({reducedMotion:'reduce'});
 await page.route('**/api/**',r=>{
  const path=new URL(r.request().url()).pathname;
  const line={productId:p.id,unitId:unit.id,resolvedUnitId:unit.id,quantity:qty,unitPrice:9000,unitMultiplier:1,availableUnitStock:12,product:{...p,active:true}};
  if(path==='/api/products')return r.fulfill({json:[p]});
  if(path==='/api/partner-stores')return r.fulfill({json:[{...store,...(closed?{status:'PAUSED',availability:'paused',isOpenNow:false}:{}),previewProducts:[p],activeProductCount:1,inStockProductCount:1,availableProductCount:closed?0:1}]});
  if(path==='/api/categories')return r.fulfill({json:[{id:'snacks',name:'Snack'}]});
  if(path.endsWith('/profile'))return r.fulfill({json:{id:'me',name:'QA',email:'qa@example.test'}});
  if(path==='/api/commerce/cart')return r.fulfill({json:target==='personal'&&qty?[line]:[]});
  if(path.endsWith('/invite/c04'))return r.fulfill({json:{id:'c04-group',inviteCode:'c04',name:'QA',status:'OPEN',revision,expiresAt:new Date(Date.now()+180000).toISOString(),isOwner:true,isMember:true,members:[{id:'me',isMe:true,customer:{id:'me',name:'QA'},items:qty?[line]:[],readyAt:null}]}});
  if(r.request().method()==='PUT'&&(path.includes('/commerce/cart/')||path.includes('/group-orders/c04-group/items/'))){
   writes++;const request=r.request().postDataJSON();expect(request.quantity).toBe(qty-1);qty=request.quantity;revision++;return r.fulfill({json:{ok:true}});
  }
  return r.fulfill({json:[]});
 });
 await page.goto('/products?ui=v1&store='+id);
 const card=page.locator('#catalog-view .commerce-product-card');
 const plus=card.locator('.card-qty-btn--plus'),minus=card.locator('.card-qty-btn:not(.card-qty-btn--plus)');
 await expect(card.locator('.card-qty-value')).toHaveText('2');await expect(plus).toBeEnabled();
 closed=true;await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
 await expect(page.locator('.v1-store-banner .store-banner-status')).toHaveText('Đang đối chiếu trạng thái');
 await expect(plus).toBeDisabled();await expect(minus).toBeEnabled();
 await minus.click();await expect(card.locator('.card-qty-value')).toHaveText('1');await expect.poll(()=>writes).toBe(1);expect(qty).toBe(1);
});

// C05: the promotion alias must describe the exact smallest unit on the card.
for(const width of [390,1440])
test('C05 promotion aliases agree with catalog filter and quick search '+width,async({page})=>{
 const a=sku('c05-promo-a','Snack A',33000,20),b=sku('c05-promo-b','Snack B',33000,20);
 const units=(p:Product,small:number|null,large:number|null)=>[
   {id:p.id+'-g',productId:p.id,name:'Gói',multiplier:1,price:9000,oldPrice:small,imagePath:null,isDefault:false,sortOrder:1},
   {id:p.id+'-l',productId:p.id,name:'Lốc 4',multiplier:4,price:33000,oldPrice:large,imagePath:null,isDefault:true,sortOrder:0}];
 a.units=units(a,12000,null);a.oldPrice=null;b.units=units(b,null,40000);b.oldPrice=40000;
 await page.setViewportSize({width,height:900});await page.emulateMedia({reducedMotion:'reduce'});
 await page.route('**/api/**',r=>{const path=new URL(r.request().url()).pathname;return r.fulfill({json:path==='/api/products'?[a,b]:path==='/api/categories'?[{id:'snacks',name:'Snack'}]:[]});});
 await page.goto('/products?ui=v1&quick=sale');
 const root=page.locator('#catalog-view'),cards=root.locator('.commerce-product-card');
 await expect(cards).toHaveCount(1);await expect(cards.locator('.product-title')).toContainText('Snack A');
 await page.goto('/products?ui=v1&q='+encodeURIComponent('khuyến mãi'));
 await expect(cards).toHaveCount(1);await expect(cards.locator('.product-title')).toContainText('Snack A');await expect(cards.locator('.price-now')).toHaveText('9.000đ');
 if(width<768)await page.getByRole('button',{name:'Mở tìm kiếm sản phẩm'}).click();
 await page.getByRole('searchbox',{name:'Tìm sản phẩm'}).fill('khuyến mãi');
 const hits=page.locator('.v1-search-result-row');await expect(hits).toHaveCount(1);await expect(hits).toContainText('Snack A');await expect(hits.locator('.v1-search-price')).toHaveText('9.000đ');
});

for(const width of [390,1440])for(const kind of ['closed-seller','renamed'] as const)
test('C05 newer private observation reconciles catalog terms '+kind+' '+width,async({page})=>{
 const p=sku('c05-observed','Snack trước đổi',9000,12),q=sku('c05-sibling','Món cùng quầy',9000,12),other=sku('c05-other','DOP riêng',9000,10);
 const seller={id:'c05-stall',name:'Quầy C05',status:'ACTIVE',availability:'open',isOpenNow:true} as NonNullable<Product['partnerStore']>;
 if(kind==='closed-seller'){p.partnerStoreId=seller.id;p.partnerStore=seller;q.partnerStoreId=seller.id;q.partnerStore=seller;}
 const unit={id:'c05-unit',productId:p.id,multiplier:1,name:'Gói',price:9000,oldPrice:null,imagePath:null,isDefault:true,sortOrder:0};p.units=[unit];
 const closed={...seller,status:'PAUSED',availability:'paused' as const,isOpenNow:false};
 const newP=()=>kind==='closed-seller'?{...p,partnerStore:closed,inventory:{quantity:12,availableQuantity:0}}:{...p,name:'Snack sau đổi',price:19000,units:[{...unit,price:19000}]};
 let changed=false,held=false,qty=1,writes=0,reads=0,releaseOld=()=>{};
 const oldWait=new Promise<void>(r=>releaseOld=r);
 await page.addInitScript(()=>localStorage.setItem('dop_customer_access_token','c05-shopper'));
 await page.setViewportSize({width,height:900});await page.emulateMedia({reducedMotion:'reduce'});
 await page.route('**/api/**',async r=>{
  const path=new URL(r.request().url()).pathname;
  if(path==='/api/products'){
   reads++;
   if(changed&&!held){held=true;await oldWait;return r.fulfill({json:[p,q,other]});}
   return r.fulfill({json:changed?[newP(),kind==='closed-seller'?{...q,partnerStore:closed,inventory:{quantity:12,availableQuantity:0}}:q,other]:[p,q,other]});
  }
  if(path.endsWith('/profile'))return r.fulfill({json:{id:'me',name:'QA',email:'qa@example.test'}});
  if(path==='/api/commerce/cart'){
   const x=changed?newP():p,price=x.units![0].price;
   await r.fulfill({json:qty?[{productId:p.id,unitId:unit.id,quantity:qty,unitPrice:price,unitName:unit.name,unitMultiplier:1,availableUnitStock:changed&&kind==='closed-seller'?0:12,product:{...x,active:true,price,oldPrice:null}}]:[]});
   if(changed&&held){await new Promise(r=>setTimeout(r,100));releaseOld();}
   return;
  }
  if(path.startsWith('/api/commerce/cart/')&&r.request().method()==='PUT'){
   writes++;expect(kind).toBe('renamed');const body=r.request().postDataJSON();expect(JSON.parse(body.expectedSaleTerms)[1]).toBe('Snack sau đổi');qty=body.quantity;return r.fulfill({json:{ok:true}});
  }
  return r.fulfill({json:path==='/api/categories'?[{id:'snacks',name:'Snack'}]:[]});
 });
 await page.goto('/products?ui=v1');const root=page.locator('#catalog-view');
 const selected=root.locator('.commerce-product-card').filter({has:page.locator('a.product-title[href*="id='+p.id+'"]')});
 await expect(selected.locator('.card-qty-value')).toHaveText('1');await expect(selected.locator('.card-qty-btn--plus')).toBeEnabled();
 changed=true;await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
 await expect.poll(()=>held).toBe(true);
 if(kind==='closed-seller'){
  await expect(root.getByText('Quầy tạm nghỉ',{exact:true})).toHaveCount(2);
  await expect(root.locator('.commerce-sold-out .add-caption').filter({hasText:'Hết hàng'})).toHaveCount(0);
  await expect(root.locator('.commerce-product-card').filter({hasText:'DOP riêng'}).locator('.cart-add-btn')).toBeEnabled();
  expect(writes).toBe(0);expect(qty).toBe(1);expect(reads).toBeGreaterThanOrEqual(2);
 }else{
  await expect(selected.locator('.product-title')).toContainText('Snack sau đổi');await expect(selected.locator('.price-now')).toHaveText('19.000đ');
  await expect(selected.locator('.card-qty-btn--plus')).toBeEnabled();await selected.locator('.card-qty-btn--plus').click();
  await expect(selected.locator('.card-qty-value')).toHaveText('2');expect(writes).toBe(1);
 }
});

for(const width of [960,1440])for(const initiallySaved of [true,false])
test('C05 unavailable first wishlist read recovers without any automatic write '+initiallySaved+' '+width,async({page})=>{
 const p=sku('c05-wish','Snack yêu thích C05',9000,10);
 let reads=0,writes=0,saved=initiallySaved,release=()=>{};
 const gate=new Promise<void>(r=>release=r);
 await page.addInitScript(()=>localStorage.setItem('dop_customer_access_token','c05-wisher'));
 await page.setViewportSize({width,height:900});await page.emulateMedia({reducedMotion:'reduce'});
 await page.route('**/api/**',async r=>{
  const path=new URL(r.request().url()).pathname;
  if(path==='/api/products')return r.fulfill({json:[p]});
  if(path.endsWith('/profile'))return r.fulfill({json:{id:'me',name:'QA',email:'qa@example.test'}});
  if(path==='/api/commerce/wishlist'){
   reads++;if(reads===1)return initiallySaved?r.fulfill({status:503,json:{message:'unavailable'}}):r.fulfill({json:{malformed:true}});
   await gate;return r.fulfill({json:saved?[{productId:p.id}]:[]});
  }
  if(path==='/api/commerce/wishlist/'+p.id){writes++;saved=r.request().method()==='PUT';return r.fulfill({json:{ok:true}});}
  return r.fulfill({json:path==='/api/categories'?[{id:'snacks',name:'Snack'}]:[]});
 });
 await page.goto('/products?ui=v1');const wish=page.locator('#catalog-view .wish-btn');
 await expect.poll(()=>reads).toBeGreaterThanOrEqual(1);await expect(wish).toHaveAccessibleName(/chưa xác nhận/);
 expect(await wish.getAttribute('aria-pressed')).toBeNull();
 await page.evaluate(()=>{window.dispatchEvent(new Event('focus'));window.dispatchEvent(new Event('online'));document.dispatchEvent(new Event('visibilitychange'));});release();
 await expect(wish).toHaveAttribute('aria-pressed',String(initiallySaved));expect(writes).toBe(0);
 await wish.click();await expect(wish).toHaveAttribute('aria-pressed',String(!initiallySaved));expect(writes).toBe(1);
});

for (const width of [320,390,768,1366]) test('C06 combo snapshot mismatch has one explicit recovery action '+width, async ({page,context}) => {
  const a=sku('qa-a','Snack A'),b=sku('qa-b','Snack B');
  const combo:Product={...sku('combo:qa-audit','Combo QA',22000),category:'combo',comboItems:[{productId:a.id,qty:1},{productId:b.id,qty:1}]};
  const def={id:'qa-audit',name:combo.name,comboPrice:combo.price,isActive:true,status:'active',items:combo.comboItems};
  let mode:'ready'|'mismatch'|'failed'|'price'='ready',productsRead=0,combosRead=0,writes=0;
  let gate:Promise<void>|undefined,release=()=>{};
  const contract=()=>mode==='price'?{...def,comboPrice:23000}:mode==='mismatch'?{...def,items:[{productId:a.id,qty:2},{productId:b.id,qty:1}]}:def;
  await page.setViewportSize({width,height:width===390?844:768});await page.emulateMedia({reducedMotion:'reduce'});
  await page.route('**/api/**',async r=>{
    const path=new URL(r.request().url()).pathname;
    if(r.request().method()!=='GET'){writes++;return r.fulfill({json:{ok:true}});}
    if(path==='/api/products'){productsRead++;return r.fulfill({json:[a,b,combo]});}
    if(path==='/api/combos'){combosRead++;if(gate)await gate;return mode==='failed'?r.fulfill({status:503,json:{}}):r.fulfill({json:[contract()]});}
    return r.fulfill({json:path==='/api/categories'?[{id:'snacks',name:'Snack'},{id:'combo',name:'Combo'}]:[]});
  });
  await page.goto('/products?category=combo&ui=v1');
  const card=page.locator('#catalog-view .smart-combo-card').first(),add=card.locator('.cart-add-btn');
  const notice=page.locator('#catalog-view .commerce214-stale').filter({hasText:/combo/i});
  const retry=notice.getByRole('button',{name:'Kiểm tra lại combo',exact:true});
  await expect(add).toBeEnabled();await expect(card).toHaveAttribute('data-combo-state','ready');
  const prior=combosRead;mode='mismatch';
  await page.evaluate(()=>{window.dispatchEvent(new Event('focus'));window.dispatchEvent(new Event('online'));document.dispatchEvent(new Event('visibilitychange'));});
  await expect.poll(()=>combosRead).toBe(prior+1);
  await expect(add).toBeDisabled();await expect(card).toHaveAttribute('data-combo-state','content-error');
  await expect(notice).toContainText('Thành phần combo vừa thay đổi');await expect(retry).toBeEnabled();await expect(retry).toHaveCount(1);
  await expect(card.getByRole('button',{name:'Thử lại ảnh combo',exact:true})).toHaveCount(0);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
  const [toolbarBox,noticeBox]=await Promise.all([page.locator('#catalog-view .v1-catalog-toolbar').boundingBox(),notice.boundingBox()]);
  expect(noticeBox!.y).toBeGreaterThanOrEqual(toolbarBox!.y+toolbarBox!.height-1);
  if(process.env.CAPTURE_COMBO_RECOVERY)await page.screenshot({path:process.env.CAPTURE_COMBO_RECOVERY+'/catalog-audit-fixed-'+width+'.png',animations:'disabled'});
  await context.setOffline(true);await expect(retry).toBeDisabled();await expect(add).toBeDisabled();
  await context.setOffline(false);await expect(retry).toBeEnabled();
  await expect(card).toHaveAttribute('data-combo-state','content-error');
  const before=[productsRead,combosRead];gate=new Promise<void>(resolve=>release=resolve);
  try {
    await retry.click();
    const waiting=notice.getByRole('button',{name:'Đang kiểm tra…',exact:true});
    await expect(waiting).toBeDisabled();await expect(waiting).toHaveAttribute('aria-busy','true');
    await expect(add).toBeDisabled();await expect(card).toHaveAttribute('data-combo-state','loading-art');
    await expect.poll(()=>[productsRead,combosRead]).toEqual([before[0]+1,before[1]+1]);
    await waiting.evaluate(el=>{(el as HTMLButtonElement).click();(el as HTMLButtonElement).click();});
    expect([productsRead,combosRead]).toEqual([before[0]+1,before[1]+1]);
    mode='failed';
  } finally {release();gate=undefined;}
  const error=notice.getByRole('button',{name:'Thử lại combo',exact:true});
  await expect(error).toBeEnabled();await expect(add).toBeDisabled();
  mode='price';await error.click();await expect(notice).toContainText('Giá combo vừa thay đổi');await expect(retry).toBeEnabled();await expect(add).toBeDisabled();
  mode='ready';await retry.click();await expect(add).toBeEnabled();await expect(card).toHaveAttribute('data-combo-state','ready');await expect(notice).toHaveCount(0);
  expect(writes).toBe(0);expect(await basket(page)).toEqual([]);
});
