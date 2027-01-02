import { expect, test, type Browser, type Page, type Locator } from '@playwright/test';
import { mockVisualApi } from './visualFixture';
import { createServer } from 'vite';
import { fileURLToPath } from 'node:url';
import { writeFileSync } from 'node:fs';

const sku = { id:'smart-phase2', name:'Nước QA', category:'drinks', brand:'DOP', unit:'Lon', price:12000, oldPrice:15000, active:true, isNew:true, homeShelf:'new',
  inventory:{quantity:20,availableQuantity:20}, units:[{id:'smart-can',productId:'smart-phase2',name:'Lon',multiplier:1,price:12000,oldPrice:15000,isDefault:true}] };
const profile = {id:'smart-qa',name:'QA',email:'qa@example.test'};
const code='SMART5';
const outstanding=new Set<()=>void>();
function deferred(){let finish!:()=>void;const promise=new Promise<void>(r=>finish=r);const resolve=()=>{outstanding.delete(resolve);finish();};outstanding.add(resolve);return {promise,resolve};}

async function setup(page:Page, signedIn=true, partner=false,initialQty=0,neighbours=false){
  await mockVisualApi(page);
  const store={id:'smart-store',name:'Gian QA',status:'ACTIVE',themeTone:'orange',isOpenNow:true,availability:'open',activeProductCount:1,availableProductCount:1,inStockProductCount:1,voucherEligible:true};
  const product=partner?{...sku,partnerStoreId:store.id,partnerStore:store}:sku;
  const extras=neighbours ? ['sibling','idle'].map(id=>({...sku,id,name:id,units:sku.units.map(unit=>({...unit,id,productId:id}))})) : [];
  let qty=initialQty,saved=false;
  const state={writes:[] as number[], dropNext:false, cartGate:null as ReturnType<typeof deferred>|null, saveGate:null as ReturnType<typeof deferred>|null, readGate:null as ReturnType<typeof deferred>|null, loginGate:null as ReturnType<typeof deferred>|null};
  if(signedIn)await page.addInitScript(()=>localStorage.setItem('dop_customer_access_token','smart-phase2-fixture'));
  await page.route('**/api/**',async r=>{
    const p=new URL(r.request().url()).pathname, method=r.request().method();
    let json:unknown=[];
    if(p==='/api/products')json=[product,...extras];
    if(p==='/api/products/'+sku.id)json=product;
    if(p==='/api/categories')json=[{id:'drinks',name:'Đồ uống'}];
    if(p==='/api/partner-stores')json=partner?[{...store,previewProducts:[product]}]:[];
    if(p==='/api/commerce/profile')json=profile;
    if(p==='/api/commerce/cart')json=qty?[{productId:sku.id,unitId:'smart-can',quantity:qty,unitName:'Lon',unitPrice:12000,availableUnitStock:20,product}]:[];
    if(p==='/api/commerce/cart' && extras.length && Array.isArray(json))json.push({productId:'sibling',unitId:'sibling',quantity:3,unitName:'Lon',unitPrice:12000,availableUnitStock:20,product:extras[0]});
    if(p==='/api/commerce/cart/'+sku.id&&method==='PUT'){
      const body=r.request().postDataJSON() as {quantity:number;unitId:string;expectedQuantity?:number};
      state.writes.push(body.quantity);expect(body.unitId).toBe('smart-can');expect(body.expectedQuantity).toBe(qty);
      const gate=state.cartGate;if(gate)await gate.promise;qty=body.quantity;if(state.dropNext){state.dropNext=false;return r.abort('failed');}json={ok:true};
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
async function collectMotion(el:Locator, attribute:string) {
 await el.evaluate((root,attr)=>{
  const state=window as any;state.cartMotionStarts=[];
  new MutationObserver(records=>{
   for(const record of records){
    const target=record.target as Element;
    const value=target.getAttribute(attr);
    if(value && record.oldValue===null) state.cartMotionStarts.push(value);
   }
  }).observe(root,{subtree:true,attributes:true,attributeOldValue:true,attributeFilter:[attr]});
 },attribute);
}
async function widthOf(el:Locator){const b=await el.boundingBox();expect(b).not.toBeNull();return b!.width;}
async function stablePrice(el:Locator,b:{x:number;y:number;width:number}){const now=await el.boundingBox();expect(now).not.toBeNull();for(const key of ['x','y','width'] as const)expect(Math.abs(now![key]-b[key]),'price '+key).toBeLessThanOrEqual(1);}
async function withPage(browser:Browser,baseURL:string|undefined,width:number,motion:'reduce'|'no-preference',task:(page:Page)=>Promise<void>){
  const ctx=await browser.newContext({baseURL,viewport:{width,height:900},reducedMotion:motion});
  try{await task(await ctx.newPage());}finally{outstanding.forEach(resolve=>resolve());await ctx.close();}
}
// Motion tests explicitly warm using real keyboard intent. Cold input never
// waits for optional chunks (covered separately below).
async function warmCartControl(page:Page,button:Locator,flip=true){
 await button.focus();
 if(await page.evaluate(()=>matchMedia('(prefers-reduced-motion: reduce)').matches))return;
 await page.waitForFunction((flip)=>performance.getEntriesByType('resource').some(e=>
  flip ? /\/(?:gsap_Flip|Flip(?:-[^/]+)?)\.js(?:\?|$)/i.test(e.name) : /\/gsap(?:-[^/]+)?\.js(?:\?|$)/i.test(e.name)),flip);
 await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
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
   await collectMotion(control,'data-cart-morphing');
   await warmCartControl(p,add);f.cartGate=deferred();await add.press('Enter');await expect.poll(()=>f.writes.length).toBe(1);await expect(add).toHaveAttribute('aria-busy','true');await stablePrice(price,box);f.cartGate.resolve();
   await expect(plus).toBeFocused();await stablePrice(price,box);
   await expect.poll(()=>p.evaluate(()=>(window as any).cartMotionStarts)).toEqual(motion==='reduce'?[]:['stepper']);
   f.cartGate=deferred();await plus.press('Enter');await expect.poll(()=>f.writes.length).toBe(2);await expect(plus).toHaveAttribute('aria-busy','true');await expect(minus).not.toHaveAttribute('aria-busy','true');await expect(plus.locator('.dop-qty-spinner')).toHaveCount(1);await expect(control.locator('output')).toHaveText('2');await stablePrice(price,box);f.cartGate.resolve();
   await expect(plus).toBeEnabled();await minus.focus();
   f.cartGate=deferred();await minus.press('Enter');await expect.poll(()=>f.writes.length).toBe(3);await expect(minus).toHaveAttribute('aria-busy','true');await expect(plus).not.toHaveAttribute('aria-busy','true');await expect(minus.locator('.dop-qty-spinner')).toHaveCount(1);f.cartGate.resolve();
   await expect(minus).toBeFocused();f.cartGate=deferred();await minus.press('Enter');await expect.poll(()=>f.writes.length).toBe(4);f.cartGate.resolve();await expect(add).toBeFocused();await stablePrice(price,box);
   await expect.poll(()=>p.evaluate(()=>(window as any).cartMotionStarts)).toEqual(motion==='reduce'?[]:['stepper','add']);
   expect(f.writes).toEqual([1,2,1,0]);expect(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
  });
 });
 test('Phase 2 cart button rolls digits without disturbing nearby controls '+motion,async({browser,page,baseURL})=>{
  for(const width of viewportWidths(page))await withPage(browser,baseURL,width,motion,async p=>{
   const f=await setup(p,true,false,9,true);
   await p.goto('/products?ui=v1');
   const cards=p.locator('#catalog-results .commerce-product-card');
   const target=cards.filter({hasText:sku.name}).locator('.smart-cart-control');
   const sibling=cards.filter({hasText:'sibling'}).locator('.card-qty-btn--plus');
   const idle=cards.filter({hasText:'idle'}).locator('.cart-add-btn');
   const plus=target.locator('.card-qty-btn--plus'),minus=target.locator('button').first();
   await expect(plus).toBeEnabled({timeout:20000});
   await expect(sibling).toBeEnabled();
   await expect(idle).toBeEnabled();
   await p.evaluate(()=>document.fonts.ready);
   await warmCartControl(p,plus);
   await p.mouse.move(0,0);
   const snapshot=()=>cards.evaluateAll(list=>list.flatMap(card=>
    Array.from(card.querySelectorAll('.smart-cart-control button,.price-col'),el=>{
     const {x,y,width,height}=el.getBoundingClientRect(),css=getComputedStyle(el);
     return [x+scrollX,y+scrollY,width,height,css.opacity,css.backgroundColor,el.textContent];
    })));
   let initial=await snapshot(), unchanged=0;
   await expect.poll(async()=>{const next=await snapshot();unchanged=JSON.stringify(next)===JSON.stringify(initial)?unchanged+1:0;initial=next;return unchanged;},{intervals:[150],timeout:10000}).toBeGreaterThanOrEqual(3);
   await collectMotion(target,'data-quantity-motion');
   await expect(target.locator('output')).toHaveCSS('font-variant-numeric','tabular-nums');
   await target.locator('.qty-current').evaluate(node=>{(window as any).originalQuantityNode=node;});
   for(const [button,value,direction] of [[plus,10,'up'],[minus,9,'down']] as const){
    f.cartGate=deferred();
    await button.press('Enter');
    await expect(target.locator('output')).toHaveText(String(value));
    expect(await target.locator('.qty-current').evaluate(node=>node===(window as any).originalQuantityNode)).toBe(true);
    await expect(target.locator('.qty-roll')).toHaveAttribute('data-direction',direction);
    await expect(sibling).toBeDisabled();
    await expect(idle).toBeDisabled();
    await expect.poll(()=>p.evaluate(()=>(window as any).cartMotionStarts)).toEqual(motion==='reduce'?[]:direction==='up'?['up']:['up','down']);
    expect(await snapshot()).toEqual(initial);
    f.cartGate.resolve();
    await expect(button).toBeEnabled();
    await expect(sibling).toBeEnabled();
    await expect(idle).toBeEnabled();
    expect(await snapshot()).toEqual(initial);
   }
   expect(f.writes).toEqual([10,9]);
  });
 });
 test('Phase 2 cart button does not flash neighbours on Home or Catalog after lost add response '+motion,async({browser,page,baseURL})=>{
  test.setTimeout(120000);
  for(const width of viewportWidths(page))for(const home of [true,false])await withPage(browser,baseURL,width,motion,async p=>{
   const f=await setup(p,true,false,0,true);
   await p.goto(home?'/?ui=v1':'/products?ui=v1');
   const cards=p.locator((home?'#new-shelf':'#catalog-results')+' .commerce-product-card');
   const own=cards.filter({hasText:sku.name}), other=cards.filter({hasText:/sibling|idle/});
   const add=own.locator('.cart-add-btn'), plus=own.locator('.card-qty-btn--plus');
   await expect(add).toBeEnabled({timeout:20000});
   await expect(other).toHaveCount(2);
   await expect(other.locator('button.card-qty-btn--plus')).toBeEnabled();
   await expect(other.locator('.cart-add-btn')).toBeEnabled();
   await add.scrollIntoViewIfNeeded();
   await p.evaluate(()=>document.fonts.ready);
   const snapshot=()=>other.evaluateAll(list=>list.flatMap(card=>Array.from(card.querySelectorAll('.smart-cart-control button,.price-col'),el=>{
     const {x,y,width,height}=el.getBoundingClientRect(),css=getComputedStyle(el);
     const shelf=card.closest('.product-grid') ?? card.parentElement!;
     const origin=shelf.getBoundingClientRect();
     return [Math.round((x-origin.x+shelf.scrollLeft)*100)/100,Math.round((y-origin.y+shelf.scrollTop)*100)/100,width,height,css.opacity,css.backgroundColor,el.textContent];
   })));
   // Scroll can reveal the Home shelf with its own entrance transition.
   // Wait for an unchanged baseline before measuring cart-induced movement.
   let stable=await snapshot(), unchanged=0;
   await expect.poll(async()=>{const next=await snapshot();unchanged=JSON.stringify(next)===JSON.stringify(stable)?unchanged+1:0;stable=next;return unchanged;},{intervals:[150],timeout:10000}).toBeGreaterThanOrEqual(3);
   f.cartGate=deferred();f.dropNext=true;
   await add.click();
   await expect.poll(()=>f.writes.length).toBe(1);
   await expect(other.locator('button.card-qty-btn--plus')).toBeDisabled();
   await expect(other.locator('.cart-add-btn')).toBeDisabled();
   expect(await snapshot()).toEqual(stable);
   f.cartGate.resolve();
   await expect(plus).toBeEnabled();
   await expect(own.locator('output')).toHaveText('1');
   await expect(other.locator('button.card-qty-btn--plus')).toBeEnabled();
   await expect(other.locator('.cart-add-btn')).toBeEnabled();
   expect(await snapshot()).toEqual(stable);
   expect(f.writes).toEqual([1]);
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

for(const motion of ['reduce','no-preference'] as const) test('Phase 3 CartPage SmartCartItemCard optimistic preview, 409 rollback and VoucherProgressMeter '+motion,async({browser,page,baseURL})=>{
 test.setTimeout(120000);
 for(const width of viewportWidths(page)) await withPage(browser,baseURL,width,motion,async p=>{
  const errors:string[]=[];p.on('pageerror',e=>errors.push(e.message));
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
  await expect(plus).toHaveAttribute('aria-busy','true');
  await expect(row.locator('.purchase-quantity button:first-child')).not.toHaveAttribute('aria-busy','true');
  gate.resolve();gate=null;
  await expect(row).toHaveAttribute('data-state','ready');
  await expect(meter).toHaveAttribute('data-state','unlocked');
  const pick=meter.getByRole('button',{name:'Chọn mã'});await expect(pick).toBeEnabled();await pick.click();await expect(pick).toHaveCount(0);
  await collectMotion(row,'data-quantity-motion');
  await row.evaluate(root=>{
   const w=window as any;w.rollbackFrames=[];w.rollbackStop=false;
   const take=()=>{
    const stepper=root.querySelector<HTMLElement>('.purchase-quantity'), number=root.querySelector<HTMLElement>('.qty-current');
    if(stepper&&number&&stepper.dataset.quantityMotion==='rollback'){
     const transform=getComputedStyle(number).transform;
     w.rollbackFrames.push({x:transform==='none'?0:new DOMMatrixReadOnly(transform).m41,alpha:Number(getComputedStyle(stepper,'::after').opacity)});
    }
    if(!w.rollbackStop)requestAnimationFrame(take);
   };requestAnimationFrame(take);
  });
  rejectNext=true;gate=deferred();await plus.click();
  await expect(row.locator('output')).toHaveText('3');gate.resolve();gate=null;
  await expect(row).toHaveAttribute('data-state','error');
  await expect(row.locator('.purchase-quantity output')).toHaveText('2');
  await expect(row.getByRole('alert')).toBeVisible();
  await expect.poll(()=>p.evaluate(()=>(window as any).cartMotionStarts)).toEqual(motion==='reduce'?[]:['up','rollback']);
  await expect(row.locator('.purchase-quantity')).not.toHaveAttribute('data-quantity-motion','rollback');
  const rollback=await p.evaluate(()=>{const w=window as any;w.rollbackStop=true;return w.rollbackFrames as {x:number;alpha:number}[];});
  if(motion==='reduce')expect(rollback).toEqual([]);
  else if(process.env.DOP_STRICT_MOTION_FRAMES){
   expect(rollback.some(f=>f.x< -2)).toBe(true);
   expect(rollback.some(f=>f.x>2)).toBe(true);
   expect(rollback.some(f=>f.alpha>.4)).toBe(true);
  }
  expect(await row.locator('.qty-current').evaluate(e=>e.getAttribute('style')??'')).not.toMatch(/transform|opacity/);

  await expect(meter).toHaveAttribute('data-state','unlocked');
  expect(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);expect(errors).toEqual([]);
 });
});

test('Phase 3 remove line undo toast stays available eight seconds and restores exact unit',async({page})=>{
 const f=await setup(page,true,false,1);
 await page.clock.install();await page.goto('/cart?ui=v1');
 const remove=page.locator('.cart25-row').getByRole('button',{name:'Xóa Nước QA',exact:true});
 await expect(remove).toBeEnabled();
 // Freeze virtual time so real CPU delay does not shorten the eight-second boundary.
 await page.clock.pauseAt(new Date(await page.evaluate(()=>Date.now())+1000));await remove.click();
 const undo=page.locator('#toast').getByRole('button',{name:'Hoàn tác',exact:true});
 await expect(undo).toBeVisible();await page.mouse.move(0,0);
 await page.clock.fastForward(7600);await expect(undo).toBeVisible();
 await page.clock.fastForward(600);await expect(undo).toHaveCount(0);await page.clock.resume();
 expect(f.writes).toEqual([0]);
 // Seed the same row using its real add path then remove and undo once.
 await page.goto('/products?ui=v1');
 const add=page.locator('#catalog-results .smart-cart-control .cart-add-btn').first();await expect(add).toBeEnabled();await add.click();
 await expect(page.locator('#catalog-results .card-qty-value').first()).toHaveText('1');
 await page.goto('/cart?ui=v1');await remove.click();await expect(undo).toBeVisible();await undo.click();
 await expect(page.locator('.cart25-row output')).toHaveText('1');expect(f.writes).toEqual([0,1,0,1]);
});
test('Phase 2 cart button explains exhausted stock in catalog and quick search', async ({page}) => {
 const f = await setup(page, true, false, 19);
 await page.goto('/products?ui=v1');
 const card = page.locator('#catalog-results .commerce-product-card').filter({hasText:sku.name});
 const plus = card.locator('.card-qty-btn--plus');
 await expect(plus).toBeEnabled();
 await plus.click();
 await expect(plus).toBeDisabled();
 await expect(card.locator('.card-limit')).toHaveText('Đã đủ tồn kho');
 await expect(card.locator('.card-limit')).toBeVisible();
 await expect(plus).toHaveAttribute('title', 'Đã đủ tồn kho');
 if (page.viewportSize()!.width < 768) await page.getByRole('button',{name:'Mở tìm kiếm sản phẩm',exact:true}).first().click();
 await page.getByRole('searchbox',{name:'Tìm sản phẩm'}).fill(sku.name);
 const result = page.locator('.v1-search-result-row').filter({hasText:sku.name}).first();
 await expect(result.locator('.v1-search-badge')).toHaveText('Đã đủ tồn kho');
 await expect(result.locator('.card-qty-btn--plus')).toBeDisabled();
 await result.locator('.card-qty-btn').first().click();
 await expect(result.locator('.card-qty-btn--plus')).toBeEnabled();
 await expect(result.locator('.v1-search-badge')).not.toHaveText('Đã đủ tồn kho');
 expect(f.writes).toEqual([20,19]);
});

test('Phase 3 compact CartListContent has 44px targets and one write on double-click',async({browser,page})=>{
 test.setTimeout(120000);
 const root=fileURLToPath(new URL('../../',import.meta.url));
 const port=4300+(page.viewportSize()?.width??390);
 // CartListContent is used by the legacy dialog rather than the current /cart
 // navigation. Exercise the actual component in a dedicated Vite fixture.
 const server=await createServer({root,mode:'storefront-v1',server:{host:'127.0.0.1',port,strictPort:true,hmr:false},configFile:root+'vite.config.ts'});
 await server.listen();
 try{
  for(const width of viewportWidths(page))await withPage(browser,'http://127.0.0.1:'+port,width,'reduce',async p=>{
   const errors:string[]=[];p.on('pageerror',e=>errors.push(e.message));
   await mockVisualApi(p);
   let writes=0;const gate=deferred();
   await p.route('**/api/commerce/cart/fixture-mini',async r=>{writes++;await gate.promise;await r.fulfill({json:{ok:true}});});
   await p.goto('/tests/e2e/fixtures/smart-cart-list.html');
   const row=p.locator('.smart-cart-row--compact'),plus=row.getByRole('button',{name:'Tăng Nước kiểm thử'}),minus=row.getByRole('button',{name:'Xóa Nước kiểm thử khỏi giỏ'});
   await expect(plus).toBeEnabled();
   for(const control of [plus,minus]){const b=await control.boundingBox();expect(b!.width).toBeGreaterThanOrEqual(44);expect(b!.height).toBeGreaterThanOrEqual(44);}
   await plus.evaluate(el=>{(el as HTMLButtonElement).click();(el as HTMLButtonElement).click();});await expect.poll(()=>writes).toBe(1);
   await expect(row.locator('output')).toHaveText('2');await expect(plus).toHaveAttribute('aria-busy','true');await expect(minus).not.toHaveAttribute('aria-busy','true');
   gate.resolve();await expect(plus).toBeEnabled();await expect(row.locator('output')).toHaveText('2');expect(writes).toBe(1);
   await p.goto('/tests/e2e/fixtures/smart-cart-list.html?packs');
   const pack=row.filter({hasText:'Lốc 6'});
   await expect(pack.getByRole('button',{name:'Tăng Nước kiểm thử'})).toBeDisabled();
   await expect(pack.locator('.row-limit')).toHaveText('Kho đủ cho 1');
   await expect(row.filter({hasText:'Lon'}).getByRole('button',{name:'Tăng Nước kiểm thử'})).toBeEnabled();
   expect(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);expect(errors).toEqual([]);
  });
 }finally{await server.close();}
});
test('Phase 3 combo V1 V3 artwork has no visible child list and stays in viewport',async({browser,page,baseURL})=>{
 test.setTimeout(120000);
 for(const width of viewportWidths(page))for(const design of ['v1','v3'])await withPage(browser,baseURL,width,'reduce',async p=>{
  const errors:string[]=[];p.on('pageerror',e=>errors.push(e.message));await mockVisualApi(p);
  const children=[{...sku,id:'qa-child-a',name:'QA Món con độc nhất A',units:[]},{...sku,id:'qa-child-b',name:'QA Món con độc nhất B',units:[]}];
  const combo={...sku,id:'combo:smart-qa',name:'Combo QA',category:'combo',price:20000,units:[],comboItems:children.map(c=>({productId:c.id,qty:1}))};
  await p.route('**/api/**',r=>{const path=new URL(r.request().url()).pathname;return r.fulfill({json:path==='/api/products'?[...children,combo]:path==='/api/categories'?[{id:'drinks',name:'Đồ uống'},{id:'combo',name:'Combo'}]:path==='/api/combos'?[{id:'smart-qa',name:combo.name,comboPrice:combo.price,items:combo.comboItems}]:[]});});
  await p.goto('/products?category=combo&ui='+design);
  const card=p.locator('.smart-combo-card').first();await expect(card).toHaveAttribute('data-combo-state','ready');await expect(card.locator('.product-title')).toBeVisible();
  await expect(card).toHaveClass(/commerce-product-card/);
  const visible=await card.innerText();for(const child of children)expect(visible).not.toContain(child.name);
  await expect(card.locator('.commerce-units-tag--contents')).toHaveCount(0);
  expect(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);expect(errors).toEqual([]);
 });
});

test('Phase 2 cart button defers GSAP and Flip until intent, never blocks cold writes',async({page})=>{
 await page.emulateMedia({reducedMotion:'no-preference'});
 const f=await setup(page,true,false,0,true);
 let coreRequests=0,flipRequests=0;
 const coreGate=deferred();
 await page.route(/\/(?:gsap(?:-[^/]+)?|gsap_Flip|Flip(?:-[^/]+)?)\.js(?:\?|$)/i,async route=>{
  const url=route.request().url();
  if(/gsap_Flip|\/Flip[-.]/i.test(url))flipRequests++;
  else{coreRequests++;await coreGate.promise;}
  await route.continue();
 });
 try{
  await page.goto('/products?ui=v1');
  const cards=page.locator('#catalog-results .smart-cart-control'),control=page.locator('#catalog-results .commerce-product-card').filter({hasText:sku.name}).locator('.smart-cart-control');
  const add=control.locator('.cart-add-btn');
  await expect(add).toBeEnabled();await expect(cards).toHaveCount(3);
  await page.waitForTimeout(300);
  expect(coreRequests).toBe(0);expect(flipRequests).toBe(0);
  await expect(page.locator('.smart-cart-motion-face')).toHaveCount(0);
  await add.press('Enter');
  await expect.poll(()=>f.writes).toEqual([1]);
  await expect(control.locator('output')).toHaveText('1');
  await expect(control.locator('.card-qty-btn--plus')).toBeEnabled();
  await expect.poll(()=>coreRequests).toBe(1);
  expect(flipRequests).toBe(0);
  coreGate.resolve();
  await warmCartControl(page,control.locator('.card-qty-btn').first());
  await expect.poll(()=>flipRequests).toBe(1);
  await expect(page.locator('.smart-cart-motion-face')).toHaveCount(1);
  await collectMotion(control,'data-cart-morphing');
  await control.locator('.card-qty-btn').first().press('Enter');
  await expect.poll(()=>f.writes).toEqual([1,0]);
  await expect(add).toBeEnabled();
  await expect.poll(()=>page.evaluate(()=>(window as any).cartMotionStarts)).toEqual(['add']);
  await expect(control).not.toHaveAttribute('data-cart-morphing','add');
  expect(coreRequests).toBe(1);expect(flipRequests).toBe(1);
 } finally {coreGate.resolve();}
});

test('Phase 2 cart button FLIP morph keeps ProductCard and SmartComboCard hit targets fixed',async({browser,page,baseURL},testInfo)=>{
 test.setTimeout(120000);
 for(const width of viewportWidths(page))for(const motion of ['no-preference','reduce'] as const)await withPage(browser,baseURL,width,motion,async p=>{
  const errors:string[]=[];p.on('pageerror',e=>errors.push(e.message));
  await mockVisualApi(p);
  const product={...sku,imagePath:'uploads/products/sku-04990/can.webp',units:sku.units.map(u=>({...u,imagePath:'uploads/products/sku-04990/can.webp'}))};
  const children=[{...sku,id:'qa-child-a',name:'QA Món A',imagePath:'uploads/products/sku-07617/can.webp',units:[]},{...sku,id:'qa-child-b',name:'QA Món B',imagePath:'uploads/products/sku-12255/packshot.webp',units:[]}];
  const combo={...sku,id:'combo:smart-qa',name:'Combo QA',category:'combo',price:20000,units:[],comboItems:children.map(c=>({productId:c.id,qty:1,lineNet:10000})),comboPurchase:{signature:'a'.repeat(64),components:children.map(c=>({productId:c.id,qty:1,unitId:'',multiplier:1,name:c.name,unitName:c.unit,unitPrice:c.price,lineNet:10000,availableBase:20}))}};
  await p.route('**/api/**',r=>{
   const path=new URL(r.request().url()).pathname;
   return r.fulfill({json:path==='/api/products'?[product,...children,combo]:path==='/api/categories'?[{id:'drinks',name:'Đồ uống'},{id:'combo',name:'Combo'}]:path==='/api/combos'?[{id:'smart-qa',name:combo.name,comboPrice:combo.price,isActive:true,status:'active',items:combo.comboItems,offerSignature:combo.comboPurchase.signature}]:[]});
  });
  await p.route('**/uploads/products/**',r=>r.fulfill({path:fileURLToPath(new URL('../../../api/'+new URL(r.request().url()).pathname.slice(1),import.meta.url))}));
  for(const [route,selector] of [['/products?ui=v1','.commerce-product-card:has(.product-title:text-is("Nước QA"))'],['/products?category=combo&ui=v1','.smart-combo-card']] as const){
   await p.goto(route);
   const card=p.locator(selector).first(),control=card.locator('.smart-cart-control'),add=control.locator('.cart-add-btn'),plus=control.locator('.card-qty-btn--plus'),minus=control.locator('.card-qty-btn').first();
   await expect(add).toBeEnabled({timeout:20000});
   await p.evaluate(()=>document.fonts.ready);
   await card.scrollIntoViewIfNeeded();
   await warmCartControl(p,add);
   const preview=process.env.DOP_CART_MOTION_PREVIEW && motion==='no-preference';
   if(preview)await card.screenshot({path:testInfo.outputPath('card-'+width+'-'+(route.includes('combo')?'combo':'product')+'-empty.png')});
   await collectMotion(control,'data-cart-morphing');
   for(const [button,result,phase] of [[add,plus,'stepper'],[minus,add,'add']] as const){
    await button.focus();await p.mouse.move(0,0);await p.waitForTimeout(250);
    await card.evaluate(root=>{
     const w=window as any;w.flipFrames=[];w.flipStop=false;
     const box=(el:Element)=>{const r=el.getBoundingClientRect();return [r.x+scrollX,r.y+scrollY,r.width,r.height].map(v=>Math.round(v));};
     const takeSample=()=>{
      const face=root.querySelector<HTMLElement>('.smart-cart-motion-face'),anchor=root.querySelector('.cart-add-btn,.card-qty-btn--plus'),price=root.querySelector('.price-col');
      if(anchor&&price){
       w.flipFrames.push({mode:face?.parentElement?.getAttribute('data-cart-morphing'),width:face?.getBoundingClientRect().width??0,transform:face?getComputedStyle(face).transform:'none',anchor:box(anchor),price:box(price),card:box(root)});
      }
     };
     const observer=new MutationObserver(takeSample);observer.observe(root,{subtree:true,attributes:true,attributeFilter:['data-cart-morphing']});
     const take=()=>{takeSample();if(!w.flipStop)requestAnimationFrame(take);else observer.disconnect();};take();
    });
    await button.press('Enter');await expect(result).toBeEnabled();
    await expect.poll(()=>p.evaluate(()=>(window as any).cartMotionStarts)).toEqual(motion==='reduce'?[]:phase==='stepper'?['stepper']:['stepper','add']);
    await expect(control).not.toHaveAttribute('data-cart-morphing',phase);
    const frames=await p.evaluate(()=>{const w=window as any;w.flipStop=true;return w.flipFrames as {mode:string|null;width:number;transform:string;anchor:number[];price:number[];card:number[]}[];});
    const active=frames.filter(f=>f.mode===phase);
    const trace=testInfo.outputPath('flip-'+width+'-'+motion+'-'+phase+'-'+(route.includes('combo')?'combo':'product')+'.json');
    writeFileSync(trace,JSON.stringify(frames));
    await testInfo.attach('flip-'+width+'-'+motion+'-'+phase+'-'+route,{path:trace,contentType:'application/json'});
    const drift=Math.max(...frames.flatMap(f=>['anchor','price','card'].flatMap(key=>f[key as 'anchor'|'price'|'card'].map((v,i)=>Math.abs(v-frames[0]![key as 'anchor'|'price'|'card'][i]!)))));
    expect(drift,'maximum rail/card/anchor drift '+route+' '+phase).toBeLessThanOrEqual(1);
    if(motion==='reduce')expect(active).toEqual([]);
    else if(process.env.DOP_STRICT_MOTION_FRAMES){
     expect(active.length).toBeGreaterThan(2);
     expect(active.some(f=>f.transform!=='none')).toBe(true);
     expect(Math.max(...active.map(f=>f.width))-Math.min(...active.map(f=>f.width))).toBeGreaterThan(12);
     expect(phase==='stepper'?active.at(-1)!.width>active[0]!.width:active.at(-1)!.width<active[0]!.width).toBe(true);
    }
    if(motion==='reduce')await expect(control.locator('.smart-cart-motion-face')).toHaveCount(0);
    else expect(await control.locator('.smart-cart-motion-face').evaluate(e=>e.getAttribute('style')??'')).toBe('');
    if(preview && phase==='stepper')await card.screenshot({path:testInfo.outputPath('card-'+width+'-'+(route.includes('combo')?'combo':'product')+'-selected.png')});
   }
  }
  expect(errors).toEqual([]);
 });
});

test('Cart GSAP cancels live paint on reduced-motion preference and preserves API state',async({page})=>{
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.emulateMedia({reducedMotion:'no-preference'});
 const f=await setup(page);await page.goto('/products?ui=v1');
 const control=page.locator('#catalog-results .smart-cart-control').first();
 const add=control.locator('.cart-add-btn'),plus=control.locator('.card-qty-btn--plus');
 await expect(add).toBeEnabled();await warmCartControl(page,add);
 await collectMotion(control,'data-cart-morphing');
 f.cartGate=deferred();await add.press('Enter');await expect.poll(()=>f.writes).toEqual([1]);f.cartGate.resolve();
 await expect.poll(()=>page.evaluate(()=>(window as any).cartMotionStarts)).toEqual(['stepper']);
 await page.emulateMedia({reducedMotion:'reduce'});
 await expect(plus).toBeEnabled();
 await expect(control).not.toHaveAttribute('data-cart-morphing','stepper');
 await expect(control.locator('.smart-cart-motion-face')).toHaveCount(0);
 await collectMotion(control,'data-quantity-motion');
 f.cartGate=deferred();await plus.press('Enter');await expect(control.locator('output')).toHaveText('2');f.cartGate.resolve();
 await expect(plus).toBeEnabled();
 expect(await page.evaluate(()=>(window as any).cartMotionStarts)).toEqual([]);
 await page.emulateMedia({reducedMotion:'no-preference'});
 f.cartGate=deferred();await plus.press('Enter');await expect(control.locator('output')).toHaveText('3');
 await expect.poll(()=>page.evaluate(()=>(window as any).cartMotionStarts)).toEqual(['up']);
 await page.emulateMedia({reducedMotion:'reduce'});
 await expect.poll(()=>control.locator('.qty-current').evaluate(e=>e.getAttribute('style')??'')).not.toMatch(/transform|opacity/);
 f.cartGate.resolve();await expect(plus).toBeEnabled();await expect(control.locator('output')).toHaveText('3');
 expect(f.writes).toEqual([1,2,3]);expect(errors).toEqual([]);
});

test('Cart GSAP rapid reverse completes without stale styles or duplicate mutation',async({page})=>{
 await page.emulateMedia({reducedMotion:'no-preference'});
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 const f=await setup(page);await page.goto('/products?ui=v1');
 const control=page.locator('#catalog-results .smart-cart-control').first(),add=control.locator('.cart-add-btn');
 await expect(add).toBeEnabled();await warmCartControl(page,add);
 await collectMotion(control,'data-cart-morphing');
 // Reverse as soon as the real stepper becomes actionable, even if its
 // first FLIP has not completed. Native controls, not a fake timeline, drive it.
 await control.evaluate(root=>{
  const reverse=()=>{
   const minus=root.querySelector<HTMLButtonElement>('.card-qty-btn:first-child');
   if(minus && !minus.disabled){minus.click();return;}
   if(root.isConnected)requestAnimationFrame(reverse);
  };
  requestAnimationFrame(reverse);
 });
 await add.press('Enter');
 await expect.poll(()=>f.writes).toEqual([1,0]);
 await expect(add).toBeEnabled();
 await expect.poll(()=>page.evaluate(()=>(window as any).cartMotionStarts)).toEqual(['stepper','add']);
 await expect(control).not.toHaveAttribute('data-cart-morphing','add');
 expect(await control.locator('.smart-cart-motion-face').evaluate(e=>e.getAttribute('style')??'')).toBe('');
 expect(errors).toEqual([]);
});

test('Phase 3 V1 combo shows one global recovery action and retries verified artwork',async({page})=>{
 await mockVisualApi(page);await page.setViewportSize({width:390,height:900});
 const children=[{...sku,id:'qa-child-a',name:'QA Món con độc nhất A',units:[]},{...sku,id:'qa-child-b',name:'QA Món con độc nhất B',units:[]}];
 const combo={...sku,id:'combo:smart-qa',name:'Combo QA',category:'combo',price:20000,units:[],comboItems:children.map(c=>({productId:c.id,qty:1}))};
 let failed=true, writes=0;
 await page.route('**/api/**',r=>{
  const path=new URL(r.request().url()).pathname;
  if(path==='/api/combos')return failed?r.fulfill({status:503,json:{message:'Thử lại'}}):r.fulfill({json:[{id:'smart-qa',name:combo.name,comboPrice:combo.price,items:combo.comboItems}]});
  if(path.startsWith('/api/commerce/cart/')&&r.request().method()==='PUT'){writes++;return r.fulfill({json:{ok:true}});}
  return r.fulfill({json:path==='/api/products'?[...children,combo]:path==='/api/categories'?[{id:'drinks',name:'Đồ uống'},{id:'combo',name:'Combo'}]:[]});
 });
 await page.goto('/products?category=combo&ui=v1');
 const card=page.locator('.smart-combo-card').first();await expect(card).toHaveAttribute('data-combo-state','content-error');
 await expect(page.getByRole('button',{name:'Thử lại combo',exact:true})).toHaveCount(1);
 await expect(card.getByRole('button',{name:'Thử lại ảnh combo',exact:true})).toHaveCount(0);
 await expect(card.locator('.cart-add-btn')).toBeDisabled();
 failed=false;await page.getByRole('button',{name:'Thử lại combo',exact:true}).click();
 await expect(card).toHaveAttribute('data-combo-state','ready');await expect(card.locator('.cart-add-btn')).toBeEnabled();expect(writes).toBe(0);
});

// Exercise the actual common component for all ten phases, not merely
// whichever subset a particular screen happens to reach.
test('Common async button phase matrix keeps peer interactive at every state',async({browser,page})=>{
 test.setTimeout(120000);
 const root=fileURLToPath(new URL('../../',import.meta.url));
 const port=5800+(page.viewportSize()?.width??390);
 const server=await createServer({root,mode:'storefront-v1',server:{host:'127.0.0.1',port,strictPort:true,hmr:false},configFile:root+'vite.config.ts'});
 await server.listen();
 try{
  for(const width of viewportWidths(page))for(const motion of ['no-preference','reduce'] as const)await withPage(browser,'http://127.0.0.1:'+port,width,motion,async p=>{
   await p.goto('/tests/e2e/fixtures/smart-button-states.html');
   const buttons=p.locator('button.dop-async-button'),target=buttons.first(),peer=buttons.last();
   await expect(target).toBeEnabled();await p.evaluate(()=>document.fonts.ready);
   const get=async(el:Locator)=>el.evaluate(e=>{const b=e.getBoundingClientRect(),c=getComputedStyle(e);return {x:b.x,y:b.y,w:b.width,h:b.height,bg:c.backgroundColor,opacity:c.opacity,text:e.textContent}});
   const before=await get(target),other=await get(peer);
   let hits=0,peerHits=0;
   for(const phase of ['idle','pending','waiting','checking','success','redirecting','next','retry','recovery','error']){
    await p.evaluate(phase=>{(window as any).fixture.phase.value=phase},phase);
    await expect(target).toHaveAttribute('data-phase',phase);
    const busy=['pending','waiting','checking','redirecting'].includes(phase),locked=busy||phase==='success';
    if(locked)await expect(target).toBeDisabled();else await expect(target).toBeEnabled();
    if(busy)await expect(target).toHaveAttribute('aria-busy','true');else await expect(target).not.toHaveAttribute('aria-busy','true');
    expect(await target.getByRole('img').count()).toBe(0);
    for(const k of ['x','y','w','h'] as const)expect(Math.abs((await get(target))[k]-before[k]),phase+' '+k).toBeLessThanOrEqual(1);
    await expect(peer).toBeEnabled();expect(await get(peer)).toEqual(other);
    // DOM click intentionally verifies the native disabled guard without
    // waiting for a disabled element to become enabled.
    await target.evaluate(e=>(e as HTMLButtonElement).click());
    if(!locked)hits++;
    await peer.evaluate(e=>(e as HTMLButtonElement).click());peerHits++;
    expect(await p.evaluate(()=>[(window as any).fixture.hits.value,(window as any).fixture.peerHits.value])).toEqual([hits,peerHits]);
    if(busy||phase==='success'||phase==='error')await expect(target.locator('..').getByRole('status')).not.toBeEmpty();
    if(motion==='reduce')expect(await target.locator('.dop-action-icon').evaluate(e=>getComputedStyle(e).animationName)).toBe('none');
   }
   await p.evaluate(()=>{const f=(window as any).fixture;f.phase.value='idle';f.disabled.value=true});
   await expect(target).toBeDisabled();await expect(peer).toBeEnabled();
   await target.evaluate(e=>(e as HTMLButtonElement).click());
   expect(await p.evaluate(()=>(window as any).fixture.hits.value)).toBe(hits);
  });
 }finally{await server.close();}
});

// Sample the actual animation and peer pixels on every rendered frame during
// a deliberately slow write; acknowledgement must not replay a digit roll.
test('Phase 2 cart button real frame motion and isolation',async({browser,page,baseURL},testInfo)=>{
 test.setTimeout(120000);
 for(const width of viewportWidths(page))await withPage(browser,baseURL,width,'no-preference',async p=>{
  const f=await setup(p,true,false,9,true);
  await p.goto('/products?ui=v1');
  const cards=p.locator('#catalog-results .commerce-product-card'), own=cards.filter({hasText:sku.name});
  const other=cards.filter({hasText:/sibling|idle/});
  const plus=own.locator('.card-qty-btn--plus'),minus=own.locator('.card-qty-btn').first();
  await expect(plus).toBeEnabled({timeout:20000});await expect(other.locator('.cart-add-btn')).toBeEnabled();
  await p.evaluate(()=>document.fonts.ready);await plus.scrollIntoViewIfNeeded();await warmCartControl(p,plus);await p.mouse.move(0,0);await p.waitForTimeout(700);
  for(const [button,value,direction] of [[plus,10,'up'],[minus,9,'down']] as const){
   f.cartGate=deferred();
   await p.evaluate(({name})=>{
    const w=window as any;w.motionFrames=[];w.motionStarts=[];w.motionStop=false;
    const cards=[...document.querySelectorAll('#catalog-results .commerce-product-card')];
    const own=cards.find(e=>e.querySelector('.product-title')?.textContent?.includes(name))!;
    const peers=cards.filter(e=>e!==own);
    const observer=new MutationObserver(records=>{
      for(const record of records){
       const direction=(record.target as Element).getAttribute('data-quantity-motion');
       if(direction && record.oldValue===null){
        const cur=(record.target as Element).querySelector('.qty-current')!;
        const transform=getComputedStyle(cur).transform;
        w.motionStarts.push({name:'gsap-tick',direction,y:transform==='none'?0:new DOMMatrixReadOnly(transform).m42});
       }
      }
    });
    observer.observe(own,{subtree:true,attributes:true,attributeOldValue:true,attributeFilter:['data-quantity-motion']});
    w.motionCleanup=()=>observer.disconnect();
    const take=()=>{
     const cur=own.querySelector('.qty-current'), c=cur?getComputedStyle(cur):null;
     const matrix=c?.transform&&c.transform!=='none'?new DOMMatrixReadOnly(c.transform):null;
     const peersPaint=peers.flatMap(el=>[...el.querySelectorAll('.smart-cart-control button,.price-col,.card-qty-value')].map(e=>{
       const r=e.getBoundingClientRect(),s=getComputedStyle(e),pseudo=getComputedStyle(e,'::before');
       return [r.x+scrollX,r.y+scrollY,r.width,r.height,s.opacity,s.backgroundColor,s.color,pseudo.backgroundColor,e.textContent,e.querySelector('.dop-qty-spinner,.commerce214-spinner')!==null];
     }));
     w.motionFrames.push({t:performance.now(),y:matrix?.m42??0,opacity:Number(c?.opacity??1),direction:own.querySelector('.qty-roll')?.getAttribute('data-direction'),peers:peersPaint});
     if(!w.motionStop)requestAnimationFrame(take);
    };requestAnimationFrame(take);
   },{name:sku.name});
   await p.waitForTimeout(100);
   await button.press('Enter');
   await expect(own.locator('output')).toHaveText(String(value));
   await expect.poll(()=>f.writes.at(-1)).toBe(value);
   await button.evaluate(e=>{(e as HTMLButtonElement).click();(e as HTMLButtonElement).click()});
   await expect(other.locator('.cart-add-btn')).toBeDisabled();
   await other.locator('.cart-add-btn').evaluate(e=>(e as HTMLButtonElement).click());
   await p.waitForTimeout(450);f.cartGate.resolve();
   await expect(button).toBeEnabled();await expect(other.locator('.cart-add-btn')).toBeEnabled();
   await p.waitForTimeout(350);
   const {frames,starts}=await p.evaluate(()=>{const w=window as any;w.motionStop=true;w.motionCleanup();return {frames:w.motionFrames as {t:number;y:number;opacity:number;direction:string;peers:unknown}[],starts:w.motionStarts as {name:string;direction:string;y:number}[]}});
   const tracePath=testInfo.outputPath('motion-'+width+'-'+direction+'.json');
   writeFileSync(tracePath,JSON.stringify({frames,starts}));
   await testInfo.attach('motion-'+width+'-'+direction,{path:tracePath,contentType:'application/json'});
   const active=frames.filter(f=>f.direction===direction && f.opacity>0 && f.opacity<.99);
   // Every CI run proves that the scoped GSAP tick started exactly once.
   // Frame-count checks run separately with a dedicated browser to avoid
   // conflating a saturated shared CI worker with an application regression.
   expect(starts).toEqual([{name:'gsap-tick',direction,y:direction==='up'?-6:6}]);
   if(process.env.DOP_STRICT_MOTION_FRAMES){
     expect(active.length,'intermediate rendered digit frames').toBeGreaterThanOrEqual(2);
     expect(active.some(f=>direction==='up'?f.y<0:f.y>0)).toBe(true);
   }
   expect(frames.at(-1)?.opacity).toBe(1);
   expect(frames.at(-1)?.y).toBe(0);
   // Ignore only the native disabled attribute on peers; the complete
   // neighbour painted state, number, spinner visibility and rect must hold.
   expect(frames.every(f=>JSON.stringify(f.peers)===JSON.stringify(frames[0]!.peers))).toBe(true);
  }
  expect(f.writes).toEqual([10,9]);
 });
});

test('Phase 2 cart button exact-unit picker pending state is scoped to the acted unit',async({browser,page,baseURL})=>{
 test.setTimeout(120000);
 for(const width of viewportWidths(page))await withPage(browser,baseURL,width,'no-preference',async p=>{
  const item={...sku,units:[...sku.units,{...sku.units[0],id:'smart-pack',name:'Lốc 4',price:40000,multiplier:4,isDefault:false}]};
  const f={qty:new Map([['smart-can',1]]),writes:[] as {unitId:string;quantity:number}[],gate:deferred(),reject:false};
  await mockVisualApi(p);await p.addInitScript(()=>localStorage.setItem('dop_customer_access_token','unit-picker-fixture'));
  await p.route('**/api/**',async r=>{
   const path=new URL(r.request().url()).pathname,method=r.request().method();let json:unknown=[];
   if(path==='/api/products')json=[item];
   if(path==='/api/categories')json=[{id:'drinks',name:'Đồ uống'}];
   if(path==='/api/commerce/profile')json=profile;
   if(path==='/api/commerce/cart')json=[...f.qty].filter(([,qty])=>qty>0).map(([unitId,quantity])=>{
     const u=item.units.find(x=>x.id===unitId)!;return {productId:sku.id,unitId,quantity,unitName:u.name,unitMultiplier:u.multiplier,unitPrice:u.price,availableUnitStock:Math.floor(20/u.multiplier),product:item};
   });
   if(path==='/api/commerce/cart/'+sku.id&&method==='PUT'){
     const body=r.request().postDataJSON();f.writes.push({unitId:body.unitId,quantity:body.quantity});
     expect(body.expectedQuantity).toBe(f.qty.get(body.unitId)||0);
     await f.gate.promise;if(f.reject){f.reject=false;return r.fulfill({status:409,json:{message:'Không đủ hàng'}})}f.qty.set(body.unitId,body.quantity);json={ok:true};
   }
   if(path.endsWith('/notifications'))json={items:[],unreadCount:0};
   await r.fulfill({json});
  });
  await p.goto('/products?ui=v1');
  const card=p.locator('#catalog-results .commerce-product-card').first();
  await expect(card.locator('.card-unit-trigger')).toBeEnabled({timeout:20000});
  await card.locator('.card-unit-trigger').click();
  const picker=card.getByRole('dialog',{name:/Chọn quy cách/});
  const one=picker.locator('.smart-unit-option').filter({hasText:'Lon'}),pack=picker.locator('.smart-unit-option').filter({hasText:'Lốc 4'});
  await expect(one.locator('output')).toHaveText('1');
  await expect(pack.locator('.cart-add-btn')).toBeEnabled();
  await p.evaluate(()=>document.fonts.ready);await p.mouse.move(0,0);await p.waitForTimeout(400);
  const paint=async(row:Locator)=>row.evaluate(e=>{
    const b=e.getBoundingClientRect();return [b.x,b.y,b.width,b.height,...[...e.querySelectorAll('button, output, .card-unit-info')].map(x=>{
     const r=x.getBoundingClientRect(),s=getComputedStyle(x);return [r.x,r.y,r.width,r.height,s.opacity,s.backgroundColor,getComputedStyle(x,'::before').backgroundColor,x.textContent];
    })];
  });
  const packBefore=await paint(pack);
  await one.locator('.card-qty-btn--plus').press('Enter');await expect.poll(()=>f.writes.length).toBe(1);
  await expect(one.locator('.card-qty-btn--plus')).toHaveAttribute('aria-busy','true');
  await expect(one.locator('output')).toHaveText('2');
  await expect(pack.locator('.cart-add-btn')).toBeDisabled();expect(await paint(pack)).toEqual(packBefore);
  await pack.locator('.cart-add-btn').evaluate(e=>(e as HTMLButtonElement).click());
  f.gate.resolve();await expect(pack.locator('.cart-add-btn')).toBeEnabled();await expect(one.locator('.card-qty-btn--plus')).toBeFocused();expect(await paint(pack)).toEqual(packBefore);
  await p.mouse.move(0,0);await p.waitForTimeout(350);const oneBefore=await paint(one);
  f.gate=deferred();await pack.locator('.cart-add-btn').press('Enter');await expect.poll(()=>f.writes.length).toBe(2);
  await expect(pack.locator('.cart-add-btn')).toHaveAttribute('aria-busy','true');
  await expect(pack.locator('.commerce214-spinner')).toHaveCount(1);
  await expect(one.locator('.card-qty-btn--plus')).toBeDisabled();expect(await paint(one)).toEqual(oneBefore);
  f.gate.resolve();await expect(pack.locator('output')).toHaveText('1');
  await expect(one.locator('.card-qty-btn--plus')).toBeEnabled();expect(await paint(one)).toEqual(oneBefore);
  // A rejected increment rolls back only the acted unit, leaving the
  // other selected variant and exact confirmed server quantities intact.
  await collectMotion(one,'data-quantity-motion');
  f.reject=true;f.gate=deferred();
  await one.locator('.card-qty-btn--plus').press('Enter');
  await expect(one.locator('output')).toHaveText('3');
  await expect.poll(()=>f.writes.length).toBe(3);
  f.gate.resolve();await expect(one.locator('output')).toHaveText('2');await expect(pack.locator('output')).toHaveText('1');
  await expect(one.locator('.card-qty-btn--plus')).toBeEnabled();
  await expect.poll(()=>p.evaluate(()=>(window as any).cartMotionStarts)).toEqual(['up','rollback']);
  expect(f.qty.get('smart-can')).toBe(2);expect(f.qty.get('smart-pack')).toBe(1);
  expect(f.writes).toEqual([{unitId:'smart-can',quantity:2},{unitId:'smart-pack',quantity:1},{unitId:'smart-can',quantity:3}]);
 });
});

for (const [route, shelf] of [['/', '#new-shelf'], ['/products', '#catalog-results']] as const) {
 test('Phase 2 cart button stays visible through pointer add and remove '+route,async({browser,page,baseURL},testInfo)=>{
  const width=page.viewportSize()!.width;
  const mobile=width<768;
  const context=await browser.newContext({baseURL,viewport:{width,height:900},hasTouch:mobile,isMobile:mobile,reducedMotion:'no-preference'});
  try {
   const p=await context.newPage(), f=await setup(p,true,false,0,true);
   await p.goto(route+'?ui=v1');
   const cards=p.locator(shelf+' .commerce-product-card');
   const card=cards.filter({hasText:sku.name});
   const add=card.locator('.smart-cart-control .cart-add-btn'), minus=card.locator('.card-qty-btn').first();
   await expect(add).toBeEnabled({timeout:20000});
   if(route==='/')await expect(p.locator('#home-mood .mood-summary')).toBeVisible();
   await expect(cards.filter({hasText:'sibling'}).locator('.card-qty-btn--plus')).toBeEnabled();
   const idle=cards.filter({hasText:'idle'}).locator('.cart-add-btn');
   await expect(idle).toBeEnabled();
   await p.evaluate(()=>document.fonts.ready);
   await card.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
   // Scrolling into view starts the shelf entrance on its parent rail.
   // Finish that one-time animation before sampling the first pointer event.
   await card.evaluate(async el=>{
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    await Promise.allSettled((el.closest('.commerce-grid-rail') ?? el).getAnimations()
      .filter(a=>a.effect?.getTiming().iterations!==Infinity).map(a=>a.finished));
   });
   const settle=()=>card.evaluate(async el=>{
    await Promise.allSettled(el.getAnimations({subtree:true})
      .filter(a=>a.effect?.getTiming().iterations!==Infinity).map(a=>a.finished));
   });
   for(const [button,next] of [[add,1],[minus,0]] as const){
    if(!mobile)await button.hover();
    await settle();
    // Measure the actual button, not just the slot or the shelf containing it.
    const stop=await card.evaluateHandle((el,shelf)=>{
     const root=el.closest(shelf)!;
     const neighbours=Array.from(root.querySelectorAll('.commerce-product-card')).filter(c=>c!==el)
       .flatMap(c=>Array.from(c.querySelectorAll('.smart-cart-control button,.price-col')));
     const box=(node:Element)=>{
      const rect=node.getBoundingClientRect();
      return [rect.x+scrollX,rect.y+scrollY,rect.width,rect.height].map(Math.round).join('/');
     };
     const anchor=new Set<string>(), tiles=new Set<string>();
     let minOpacity=1, minInk=1, frame=0, count=0, staleSuccess=false;
     function sample(){
      count++;
      const disk=el.querySelector('.smart-cart-control .cart-add-btn,.smart-cart-control .card-qty-btn--plus');
      anchor.add(disk?.isConnected?box(disk):'missing');
      if(disk){
       staleSuccess ||= disk.classList.contains('added');
       minOpacity=Math.min(minOpacity,Number(getComputedStyle(disk).opacity));
       const ink=Array.from(disk.querySelectorAll('svg')).reduce((sum,svg)=>sum+Number(getComputedStyle(svg).opacity),0);
       minInk=Math.min(minInk,ink);
      }
      tiles.add(JSON.stringify(neighbours.map(n=>[box(n),getComputedStyle(n).opacity,getComputedStyle(n).backgroundColor,n.textContent])));
      frame=requestAnimationFrame(sample);
     }
     sample();
     return ()=>{cancelAnimationFrame(frame);return {count,anchor:[...anchor],variants:tiles.size,minOpacity,minInk,staleSuccess};};
    },shelf);
    f.cartGate=deferred();
    if(mobile)await button.tap();else await button.click({delay:90});
    await expect(button).toHaveAttribute('aria-busy','true');
    await expect(idle).toBeDisabled();
    if(route==='/')await expect(p.locator('#home-mood .mood-notice')).toHaveCount(0);
    if(next)await expect.poll(()=>button.locator('.commerce214-spinner').evaluate(s=>Number(getComputedStyle(s).opacity))).toBe(1);
    f.cartGate.resolve();
    await expect(next?minus:add).toBeEnabled();
    await settle();
    const stats=await stop.evaluate(finish=>finish());
    await testInfo.attach(next?'add':'remove',{body:JSON.stringify(stats),contentType:'application/json'});
    expect(stats.count).toBeGreaterThan(1);
    expect(stats.anchor).toHaveLength(1);
    expect(stats.variants).toBe(1);
    expect(stats.staleSuccess).toBe(false);
    expect(stats.minOpacity).toBe(1);
    expect(stats.minInk).toBeGreaterThan(.85);
   }
   expect(f.writes).toEqual([1,0]);
  } finally {outstanding.forEach(resolve=>resolve());await context.close();}
 });
}

test('Phase 3 last decrement removes the signed-in line once and supports undo',async({page})=>{
 const f=await setup(page,true,false,1);
 await page.goto('/cart?ui=v1');
 const row=page.locator('.cart25-row');
 const minus=row.getByRole('button',{name:/^Giảm về 0/});
 await expect(minus).toBeEnabled();
 f.cartGate=deferred();
 try {
  await minus.dblclick();
  await expect(row).toHaveAttribute('data-state','removing');
  await expect(row.locator('.cart25-trash')).toBeDisabled();
  expect(f.writes).toEqual([0]);
 } finally { f.cartGate.resolve(); }
 await expect(row).toHaveCount(0);
 await page.getByRole('button',{name:'Hoàn tác',exact:true}).click();
 await expect(row.locator('output')).toHaveText('1');
 expect(f.writes).toEqual([0,1]);
});
