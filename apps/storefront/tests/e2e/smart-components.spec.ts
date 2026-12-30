import { expect, test, type Browser, type Page, type Locator } from '@playwright/test';
import { mockVisualApi } from './visualFixture';

const sku = { id:'smart-phase2', name:'Nước QA', category:'drinks', brand:'DOP', unit:'Lon', price:12000, oldPrice:15000, active:true,
  inventory:{quantity:20,availableQuantity:20}, units:[{id:'smart-can',productId:'smart-phase2',name:'Lon',multiplier:1,price:12000,oldPrice:15000,isDefault:true}] };
const profile = {id:'smart-qa',name:'QA',email:'qa@example.test'};
const code='SMART5';
const outstanding=new Set<()=>void>();
function deferred(){let finish!:()=>void;const promise=new Promise<void>(r=>finish=r);const resolve=()=>{outstanding.delete(resolve);finish();};outstanding.add(resolve);return {promise,resolve};}

async function setup(page:Page, signedIn=true, partner=false){
  await mockVisualApi(page);
  const store={id:'smart-store',name:'Gian QA',status:'ACTIVE',themeTone:'orange',isOpenNow:true,availability:'open',activeProductCount:1,availableProductCount:1,inStockProductCount:1,voucherEligible:true};
  const product=partner?{...sku,partnerStoreId:store.id,partnerStore:store}:sku;
  let qty=0,saved=false;
  const state={writes:[] as number[], cartGate:null as ReturnType<typeof deferred>|null, saveGate:null as ReturnType<typeof deferred>|null, readGate:null as ReturnType<typeof deferred>|null, loginGate:null as ReturnType<typeof deferred>|null};
  if(signedIn)await page.addInitScript(()=>localStorage.setItem('dop_customer_access_token','smart-phase2-fixture'));
  await page.route('**/api/**',async r=>{
    const p=new URL(r.request().url()).pathname, method=r.request().method();
    let json:unknown=[];
    if(p==='/api/products')json=[product];
    if(p==='/api/products/'+sku.id)json=product;
    if(p==='/api/categories')json=[{id:'drinks',name:'Đồ uống'}];
    if(p==='/api/partner-stores')json=partner?[{...store,previewProducts:[product]}]:[];
    if(p==='/api/commerce/profile')json=profile;
    if(p==='/api/commerce/cart')json=qty?[{productId:sku.id,unitId:'smart-can',quantity:qty,unitName:'Lon',unitPrice:12000,availableUnitStock:20,product}]:[];
    if(p==='/api/commerce/cart/'+sku.id&&method==='PUT'){
      const body=r.request().postDataJSON() as {quantity:number;unitId:string;expectedQuantity?:number};
      state.writes.push(body.quantity);expect(body.unitId).toBe('smart-can');expect(body.expectedQuantity).toBe(qty);
      const gate=state.cartGate;if(gate)await gate.promise;qty=body.quantity;json={ok:true};
    }
    if(p==='/api/promotions')json=[{code,kind:'fixed',value:5000,minimum:10000}];
    if(p==='/api/commerce/saved-vouchers'){const gate=state.readGate;if(gate)await gate.promise;json=saved?[{promotionCode:code}]:[];}
    if(p==='/api/commerce/voucher-catalog')json={signedIn:true,offers:[{code,kind:'fixed',value:5000,minimum:10000,status:'available',saved}]};
    if(p==='/api/commerce/saved-vouchers/'+code && method==='PUT'){const gate=state.saveGate;if(gate)await gate.promise;saved=true;json={ok:true};}
    if(p==='/api/customer/login'){const gate=state.loginGate;if(gate)await gate.promise;json={token:'smart-phase2-fixture'};}
    if(p==='/api/customer/auth-methods')json={passkey:false};
    if(p.endsWith('/notifications'))json={items:[],unreadCount:0};
    await r.fulfill({json});
  });
  return state;
}
async function widthOf(el:Locator){const b=await el.boundingBox();expect(b).not.toBeNull();return b!.width;}
async function stablePrice(el:Locator,b:{x:number;y:number;width:number}){const now=await el.boundingBox();expect(now).not.toBeNull();for(const key of ['x','y','width'] as const)expect(Math.abs(now![key]-b[key]),'price '+key).toBeLessThanOrEqual(1);}
async function withPage(browser:Browser,baseURL:string|undefined,width:number,motion:'reduce'|'no-preference',task:(page:Page)=>Promise<void>){
  const ctx=await browser.newContext({baseURL,viewport:{width,height:900},reducedMotion:motion});
  try{await task(await ctx.newPage());}finally{outstanding.forEach(resolve=>resolve());await ctx.close();}
}
const viewportWidths=(page:Page)=>page.viewportSize()?.width===390?[320,390]:[page.viewportSize()?.width??1440];

for(const motion of ['reduce','no-preference'] as const){
 test('Phase 2 cart button locks price geometry, focus and pending side '+motion,async({browser,page,baseURL})=>{
  test.setTimeout(120000);
  for(const width of viewportWidths(page))await withPage(browser,baseURL,width,motion,async p=>{
   const f=await setup(p);await p.goto('/products?ui=v1');
   const card=p.locator('#catalog-results .commerce-product-card').first(),rail=card.locator('.product-bottom'),price=rail.locator('.price-col'),control=rail.locator('.smart-cart-control');
   await expect(control).toBeVisible();await expect(price).toBeVisible();await p.evaluate(()=>document.fonts.ready);
   const box=(await price.boundingBox())!;
   const add=control.locator('.cart-add-btn'),plus=control.locator('.card-qty-btn--plus'),minus=control.locator('.card-qty-btn').first();
   f.cartGate=deferred();await add.focus();await add.press('Enter');await expect.poll(()=>f.writes.length).toBe(1);await expect(add).toHaveAttribute('aria-busy','true');await stablePrice(price,box);f.cartGate.resolve();
   await expect(plus).toBeFocused();await stablePrice(price,box);
   f.cartGate=deferred();await plus.press('Enter');await expect.poll(()=>f.writes.length).toBe(2);await expect(plus).toHaveAttribute('aria-busy','true');await expect(minus).not.toHaveAttribute('aria-busy','true');await expect(plus.locator('.dop-qty-spinner')).toHaveCount(1);await expect(control.locator('output')).toHaveText('2');await stablePrice(price,box);f.cartGate.resolve();
   await expect(plus).toBeEnabled();await minus.focus();
   f.cartGate=deferred();await minus.press('Enter');await expect.poll(()=>f.writes.length).toBe(3);await expect(minus).toHaveAttribute('aria-busy','true');await expect(plus).not.toHaveAttribute('aria-busy','true');await expect(minus.locator('.dop-qty-spinner')).toHaveCount(1);f.cartGate.resolve();
   await expect(minus).toBeFocused();f.cartGate=deferred();await minus.press('Enter');await expect.poll(()=>f.writes.length).toBe(4);f.cartGate.resolve();await expect(add).toBeFocused();await stablePrice(price,box);
   expect(f.writes).toEqual([1,2,1,0]);expect(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
  });
 });
 test('Phase 2 voucher button reserves width through save, success, next and check '+motion,async({browser,page,baseURL})=>{
  test.setTimeout(120000);
  for(const width of viewportWidths(page))await withPage(browser,baseURL,width,motion,async p=>{
   const f=await setup(p);await p.goto('/deals?ui=v1');
   const button=p.locator('.voucher-ticket[data-voucher-issuer="dop"]').getByRole('button',{name:new RegExp(code)});
   await expect(button).toBeEnabled();await p.evaluate(()=>document.fonts.ready);
   const size=await widthOf(button);f.saveGate=deferred();await button.click();await expect(button).toHaveAttribute('data-phase','pending');expect(Math.abs(await widthOf(button)-size)).toBeLessThanOrEqual(1);f.saveGate.resolve();
   await expect(button).toHaveAttribute('data-phase','success');expect(Math.abs(await widthOf(button)-size)).toBeLessThanOrEqual(1);
   await expect(button).toHaveAttribute('data-phase','next');expect(Math.abs(await widthOf(button)-size)).toBeLessThanOrEqual(1);
   f.readGate=deferred();await button.click();await expect(button).toHaveAttribute('data-phase','checking');expect(Math.abs(await widthOf(button)-size)).toBeLessThanOrEqual(1);f.readGate.resolve();await expect(p).toHaveURL(/\/products/);
  });
 });
 test('Phase 2 auth button reserves width during authentication and routing '+motion,async({browser,page,baseURL})=>{
  test.setTimeout(120000);
  for(const width of viewportWidths(page))await withPage(browser,baseURL,width,motion,async p=>{
   const f=await setup(p,false);await p.goto('/login?ui=v1');
   await p.locator('#auth-contact').fill('qa@example.test');await p.locator('#auth-pass').fill('fixture-password');
   const button=p.locator('.commerce-auth-submit');await expect(button).toBeEnabled();await p.evaluate(()=>document.fonts.ready);
   const size=await widthOf(button);
   await button.evaluate(el=>{const samples:{phase:string|null;width:number}[]=[];const capture=()=>{samples.push({phase:el.getAttribute('data-phase'),width:el.getBoundingClientRect().width});sessionStorage.setItem('phase2-auth-widths',JSON.stringify(samples));};capture();new MutationObserver(capture).observe(el,{attributes:true,attributeFilter:['data-phase']});});
   f.loginGate=deferred();await button.click();await expect(button).toHaveAttribute('data-phase','pending');expect(Math.abs(await widthOf(button)-size)).toBeLessThanOrEqual(1);f.loginGate.resolve();
   await expect(p).toHaveURL(/\/account/);
   const samples=await p.evaluate(()=>JSON.parse(sessionStorage.getItem('phase2-auth-widths')||'[]') as {phase:string;width:number}[]);
   expect(samples.map(s=>s.phase)).toContain('redirecting');for(const s of samples)expect(Math.abs(s.width-size)).toBeLessThanOrEqual(1);
  });
 });
}

test('Phase 2 linked-market and mobile detail retain fresh exact-unit purchase guards',async({browser,baseURL})=>{
 test.setTimeout(120000);
 await withPage(browser,baseURL,390,'reduce',async p=>{
  const f=await setup(p,true,true);await p.goto('/partner-stores?ui=v1');
  const card=p.locator('[data-market-dish]').first(),add=card.locator('.smart-cart-control .cart-add-btn');
  await expect(add).toBeEnabled();await add.click();await expect(card.locator('.card-qty-value')).toHaveText('1');expect(f.writes).toEqual([1]);
  await p.goto('/product?id='+sku.id+'&unit=smart-can&ui=v1');
  const basket=p.locator('.pdp25-mobile-basket .smart-cart-control'),plus=basket.locator('.purchase-quantity button:last-child'),minus=basket.locator('.purchase-quantity button:first-child');
  await expect(plus).toBeEnabled();f.cartGate=deferred();await plus.click();await expect.poll(()=>f.writes.length).toBe(2);await expect(plus).toHaveAttribute('aria-busy','true');await expect(minus).not.toHaveAttribute('aria-busy','true');f.cartGate.resolve();await expect(basket.locator('output')).toHaveText('2');
 });
});

test('Phase 3 CartPage SmartCartItemCard optimistic preview, 409 rollback and VoucherProgressMeter',async({browser,baseURL})=>{
 test.setTimeout(120000);
 await withPage(browser,baseURL,390,'reduce',async p=>{
  await mockVisualApi(p);
  let qty=1,rejectNext=false;
  // Only full-price lines count toward DOP voucher thresholds.
  const fullPriceSku={...sku,oldPrice:null,units:sku.units.map(unit=>({...unit,oldPrice:null}))};
  let gate:ReturnType<typeof deferred>|null=null;
  await p.addInitScript(()=>localStorage.setItem('dop_customer_access_token','smart-phase3-fixture'));
  await p.route('**/api/**',async r=>{
   const path=new URL(r.request().url()).pathname,method=r.request().method();
   if(path==='/api/commerce/cart/'+sku.id&&method==='PUT'){
    const body=r.request().postDataJSON() as {quantity:number};
    if(gate)await gate.promise;
    if(rejectNext){rejectNext=false;await r.fulfill({status:409,json:{message:'Không đủ hàng'}});return;}
    qty=body.quantity;await r.fulfill({json:{ok:true}});return;
   }
   let json:unknown=[];
   if(path==='/api/products')json=[fullPriceSku];
   if(path==='/api/categories')json=[{id:'drinks',name:'Đồ uống'}];
   if(path==='/api/commerce/profile')json=profile;
   if(path==='/api/commerce/cart')json=qty?[{productId:sku.id,unitId:'smart-can',quantity:qty,unitName:'Lon',unitPrice:12000,availableUnitStock:20,product:fullPriceSku}]:[];
   if(path==='/api/promotions')json=[{code,kind:'fixed',value:5000,minimum:20000}];
   if(path==='/api/commerce/saved-vouchers')json=[];
   if(path==='/api/commerce/voucher-catalog')json={signedIn:true,offers:[{code,kind:'fixed',value:5000,minimum:20000,status:'available',saved:false}]};
   if(path.endsWith('/notifications'))json={items:[],unreadCount:0};
   await r.fulfill({json});
  });
  await p.goto('/cart?ui=v1');
  const row=p.locator('.cart25-row').first();
  const plus=row.locator('.purchase-quantity button:last-child');
  const meter=p.locator('.dop-voucher-meter');
  await expect(row).toBeVisible();
  await expect(meter).toHaveAttribute('data-state','tracking');
  gate=deferred();await plus.click();
  await expect(row).toHaveAttribute('data-state','updating');
  await expect(row.locator('.purchase-quantity output')).toHaveText('2');
  gate.resolve();gate=null;
  await expect(row).toHaveAttribute('data-state','ready');
  await expect(meter).toHaveAttribute('data-state','unlocked');
  rejectNext=true;await plus.click();
  await expect(row).toHaveAttribute('data-state','error');
  await expect(row.locator('.purchase-quantity output')).toHaveText('2');
  expect(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
 });
});
