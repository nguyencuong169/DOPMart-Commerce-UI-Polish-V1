import { test, expect, type Page } from '@playwright/test';
import type { Product } from '../../src/types';
const deal: Product = {id:'sale-1',name:'QA Món giảm giá',category:'snacks',price:10000,oldPrice:15000,badge:'',isNew:false,isFeatured:false,desc:'',unit:'Gói',brand:'DOP',origin:'',shelfLife:'',calories:'',sugar:'',sodium:'',protein:'',inventory:{quantity:20},imagePath:null};
const coupon=(code:string,endsAt:string|null=null)=>({code,kind:'fixed',value:3000,minimum:10000,endsAt});
async function fixture(page:Page, options:{signedIn?:boolean; expiry?:string; failedSave?:boolean; dropFirstRequest?:boolean}={}) {
  let products=[deal], coupons=[coupon('GOOD'),coupon('SOON',options.expiry??null)], saved:string[]=[];
  let productError=false,couponError=false,voucherWrites=0;
  if(options.signedIn) await page.addInitScript(()=>localStorage.setItem('dop_customer_access_token','fixture-customer'));
  await page.route('**/api/**',async route=>{
    const req=route.request(),path=new URL(req.url()).pathname;
    if(path==='/api/commerce/profile')return route.fulfill({json:{id:'fixture',name:'QA',email:'qa@example.test'}});
    if(path==='/api/products')return productError?route.fulfill({status:503,json:{}}):route.fulfill({json:products});
    if(path==='/api/categories')return route.fulfill({json:[{id:'snacks',name:'Snack'}]});
    if(path==='/api/promotions')return couponError?route.fulfill({status:503,json:{}}):route.fulfill({json:coupons.filter(p=>!p.endsAt||Date.parse(p.endsAt)>Date.now())});
    if(path==='/api/commerce/saved-vouchers')return route.fulfill({json:saved.map(promotionCode=>({promotionCode}))});
    if(path==='/api/commerce/voucher-catalog')return route.fulfill({json:{offers:coupons.map(p=>({...p,status:'available',saved:saved.includes(p.code)}))}});
    if(path==='/api/commerce/saved-vouchers/GOOD'&&req.method()==='PUT'){
      voucherWrites++; if(options.dropFirstRequest && voucherWrites===1)return route.abort('failed'); saved=['GOOD']; if(options.failedSave)return route.abort('failed');return route.fulfill({json:{ok:true}});
    }
    return route.fulfill({json:[]});
  });
  return {setProducts:(v:Product[])=>products=v,setCoupons:(v:ReturnType<typeof coupon>[])=>coupons=v,failProducts:(v:boolean)=>productError=v,failCoupons:(v:boolean)=>couponError=v,writes:()=>voucherWrites};
}
const save=(page:Page,code:string)=>page.getByRole('button',{name:'Lưu mã '+code,exact:true});
test('V1 expired voucher disappears while the user stays on deals',async({page})=>{
  const now=Date.now(),end=new Date(now+60000).toISOString();
  await page.clock.install({time:new Date(now)});
  const f=await fixture(page,{expiry:end});await page.goto('/deals?ui=v1');
  await expect(save(page,'SOON')).toBeVisible();
  f.setCoupons([coupon('GOOD')]);
  await page.clock.fastForward(61000);
  await expect(save(page,'SOON')).toHaveCount(0,{timeout:9000});
  await expect(save(page,'GOOD')).toBeEnabled();
});
test('V1 resume refreshes sale prices and available coupons',async({page})=>{
  const f=await fixture(page);await page.goto('/deals?ui=v1');
  await expect(page.locator('#deals-hot-grid .commerce-product-card')).toHaveCount(1);
  await expect(save(page,'GOOD')).toBeVisible();
  f.setProducts([{...deal,oldPrice:null}]);f.setCoupons([coupon('NEW')]);
  await page.evaluate(()=>window.dispatchEvent(new Event('online')));
  await expect(page.locator('#deals-hot-grid .commerce-product-card')).toHaveCount(0);
  await expect(save(page,'GOOD')).toHaveCount(0);
  await expect(save(page,'NEW')).toBeEnabled();
});
test('V1 failed refresh preserves snapshot but labels stale products and vouchers',async({page})=>{
  const f=await fixture(page);await page.goto('/deals?ui=v1');
  await expect(save(page,'GOOD')).toBeVisible();
  await expect(page.locator('#deals-hot-grid .commerce-product-card')).toHaveCount(1);
  f.failProducts(true);f.failCoupons(true);
  await page.evaluate(()=>window.dispatchEvent(new Event('online')));
  await expect(page.getByText('Chưa cập nhật được sản phẩm mới.')).toBeVisible();
  await expect(page.getByText('Chưa cập nhật được mã ưu đãi.')).toBeVisible();
  await expect(save(page,'GOOD')).toBeVisible();
  await expect(page.locator('#deals-hot-grid .commerce-product-card')).toHaveCount(1);
  f.failProducts(false);f.failCoupons(false);
  await page.locator('#deals-hot-shelf').getByRole('button',{name:'Thử lại'}).click();
  await page.locator('#deals-vouchers').getByRole('button',{name:'Thử lại'}).click();
  await expect(page.getByText('Chưa cập nhật được mã ưu đãi.')).toHaveCount(0);
  await expect(page.getByText('Chưa cập nhật được sản phẩm mới.')).toHaveCount(0);
});
test('V1 committed voucher save with lost response reconciles without another write',async({page})=>{
  const f=await fixture(page,{signedIn:true,failedSave:true});await page.goto('/deals?ui=v1');
  await expect(save(page,'GOOD')).toBeEnabled();await save(page,'GOOD').click();
  await expect(page.getByRole('button',{name:'Đã lưu GOOD',exact:true})).toBeDisabled();
  expect(f.writes()).toBe(1);
});

test('V1 lost voucher request never claims success and only explicit retry writes',async({page})=>{
  const f=await fixture(page,{signedIn:true,dropFirstRequest:true});await page.goto('/deals?ui=v1');
  await expect(save(page,'GOOD')).toBeEnabled();await save(page,'GOOD').click();
  await expect(page.getByRole('alert').getByText('Chưa xác nhận được mã đã lưu.',{exact:false})).toBeVisible();
  const check=page.getByRole('button',{name:'Kiểm tra lại GOOD',exact:true});
  await expect(check).toBeEnabled();
  await expect(save(page,'GOOD')).toHaveCount(0);
  expect(f.writes()).toBe(1);
  await check.click();
  await expect(save(page,'GOOD')).toBeEnabled();
  expect(f.writes()).toBe(1); // A read must never replay the uncertain write.
  await save(page,'GOOD').click();
  await expect(page.getByRole('button',{name:'Đã lưu GOOD',exact:true})).toBeDisabled();
  expect(f.writes()).toBe(2);
});
for(const width of [390,1366])test('V1 voucher error occupies its own row without displacing action controls '+width,async({page})=>{
  await page.setViewportSize({width,height:844});await page.emulateMedia({reducedMotion:'no-preference'});
  await fixture(page,{signedIn:true,dropFirstRequest:true});await page.goto('/deals?ui=v1');
  const button=save(page,'GOOD'),peer=save(page,'SOON');
  await expect(button).toBeEnabled();await expect(peer).toBeEnabled();await page.evaluate(()=>document.fonts.ready);
  const before=await button.boundingBox(),peerBefore=await peer.boundingBox();
  await button.click();
  const check=page.getByRole('button',{name:'Kiểm tra lại GOOD',exact:true});
  // The card locator uses a phase-independent selector after the label changes.
  const affected=page.locator('.voucher-ticket').filter({has:check});
  const alert=affected.locator('.voucher-action-error');
  await expect(alert).toBeVisible();await expect(check).toBeEnabled();await expect(peer).toBeEnabled();
  const after=await check.boundingBox(),peerAfter=await peer.boundingBox(),error=await alert.boundingBox();
  expect(before&&after&&peerBefore&&peerAfter&&error).toBeTruthy();
  expect(Math.abs(before!.width-after!.width)).toBeLessThanOrEqual(1);
  expect(Math.abs(peerBefore!.width-peerAfter!.width)).toBeLessThanOrEqual(1);
  expect(error!.y).toBeGreaterThanOrEqual(after!.y+after!.height-1);
  await expect(peer).toHaveAttribute('data-phase','idle');
});
test('V1 local expiry removes stale voucher even when server refresh fails',async({page})=>{
  const now=Date.now(),end=new Date(now+60000).toISOString();
  await page.clock.install({time:new Date(now)});
  const f=await fixture(page,{expiry:end});
  await page.goto('/deals?ui=v1');await expect(save(page,'SOON')).toBeVisible();
  f.failCoupons(true);
  await page.clock.fastForward(61000);
  await expect(save(page,'SOON')).toHaveCount(0,{timeout:9000});
  await expect(page.getByText('Chưa cập nhật được mã ưu đãi.')).toBeVisible();
  await expect(save(page,'GOOD')).toBeVisible();
});

for(const width of [390,1366])test('V1 Deals stale purchase guard '+width,async({page})=>{
 const f=await fixture(page);
 await page.setViewportSize({width,height:width===390?844:768});await page.emulateMedia({reducedMotion:'reduce'});
 await page.goto('/deals?ui=v1');
 const card=page.locator('#deals-hot-grid .commerce-product-card').first(),add=card.locator('.cart-add-btn');
 await expect(add).toBeEnabled();
 f.failProducts(true);await page.evaluate(()=>window.dispatchEvent(new Event('online')));
 await expect(page.getByText('Chưa cập nhật được sản phẩm mới.')).toBeVisible();
 const enabled=await add.isEnabled();
 await page.locator('#deals-hot-shelf').evaluate(el=>el.scrollIntoView({block:'start',behavior:'instant'}));
 if(process.env.CAPTURE_DEALS_RECOVERY)await page.screenshot({path:process.env.CAPTURE_DEALS_RECOVERY+'/deals-fixed-stale-'+width+'.png',animations:'disabled'});
 await add.evaluate(el=>(el as HTMLButtonElement).click());
 await page.waitForTimeout(300);
 const cart=await page.evaluate(()=>JSON.parse(localStorage.getItem('dop_remote_guest_cart')||'[]'));

 expect(enabled).toBe(false);expect(cart).toEqual([]);
 f.failProducts(false);
 let release!:()=>void;
 const hold=new Promise<void>(resolve=>release=resolve);
 const retryHandler=async(route:import('@playwright/test').Route)=>{await hold;await route.fulfill({json:[deal]});};
 await page.route('**/api/products',retryHandler);
 try{
   await page.locator('#deals-hot-shelf').getByRole('button',{name:'Thử lại',exact:true}).click();
   await expect(page.locator('#deals-hot-shelf .commerce214-stale')).toContainText('Đang cập nhật giá và tồn kho');
   await expect(page.locator('#deals-hot-shelf .commerce214-stale').getByRole('button')).toBeDisabled();
   await expect(add).toBeDisabled();
 }finally{release();await page.unroute('**/api/products',retryHandler);}
 await expect(add).toBeEnabled();
 // A price change between rendering and clicking must not add the stale offer.
 f.setProducts([{...deal,price:12000}]);await add.click();
 await expect(card.locator('.price-now')).toHaveText('12.000đ');
 expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('dop_remote_guest_cart')||'[]'))).toEqual([]);
 await expect(add).toBeEnabled();await add.click();
 await expect.poll(()=>page.evaluate(()=>JSON.parse(localStorage.getItem('dop_remote_guest_cart')||'[]'))).toMatchObject([{productId:deal.id,qty:1,unitPrice:12000}]);
});
for(const width of [390,1366])test('V1 Deals manual retry coalesces repeated clicks '+width,async({page})=>{
 const f=await fixture(page);
 let reads=0,release=()=>{};const gate=new Promise<void>(r=>release=r);
 await page.setViewportSize({width,height:width===390?844:768});await page.emulateMedia({reducedMotion:'reduce'});
 await page.goto('/deals?ui=v1');await expect(save(page,'GOOD')).toBeVisible();
 f.failCoupons(true);await page.evaluate(()=>window.dispatchEvent(new Event('online')));
 await expect(page.getByText('Chưa cập nhật được mã ưu đãi.')).toBeVisible();
 await page.route('**/api/promotions',async route=>{reads++;await gate;return route.fulfill({json:[coupon('GOOD')]});});
 const retry=page.locator('#deals-vouchers').getByRole('button',{name:'Thử lại',exact:true});
 try{
  await retry.evaluate(el=>{(el as HTMLButtonElement).click();(el as HTMLButtonElement).click();(el as HTMLButtonElement).click();});
  await expect.poll(()=>reads).toBeGreaterThan(0);await page.waitForTimeout(250);

  expect(reads).toBe(1);const waiting=page.locator('#deals-vouchers').getByRole('button',{name:'Đang tải…',exact:true});await expect(waiting).toBeDisabled();await expect(waiting).toHaveAttribute('aria-busy','true');
 }finally{release();}
 await expect(save(page,'GOOD')).toBeEnabled();
});
