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
