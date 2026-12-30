import { expect, test, type Page } from '@playwright/test';
import { fileURLToPath } from 'node:url';
const owner='qa-recovery';
const marker='dopmart.checkout.pending.v1.'+owner;
const product={id:'sku-07617',name:'Red Bull Extra QA',price:12500,unit:'Lon',category:'drinks',
  imagePath:'uploads/products/sku-07617/packshot.webp',active:true,inventory:{quantity:45,availableQuantity:45},
  units:[{id:'single',name:'Lon',multiplier:1,price:12500,isDefault:true},{id:'pack',name:'Lốc 6 lon',multiplier:6,price:70700}]};
const line={productId:product.id,unitId:'single',unitName:'Lon',unitMultiplier:1,unitPrice:12500,quantity:4,availableUnitStock:45,product};
const orderId='qa-previous-order';
type Body={key:string;recipient:string;phone:string;address:string;expectedTotal:number};
function order(body:Body,status='pending'){return {id:orderId,checkoutKey:body.key,createdAt:'2026-12-24T08:00:00Z',status,total:body.expectedTotal,
  recipient:body.recipient,phone:body.phone,address:body.address,payment:'cod',subtotal:body.expectedTotal,items:[{productId:product.id,quantity:4,unitId:'single',unitName:'Lon',unitPrice:12500}]};}
async function setup(page:Page, failure:'before'|'after'|'malformed'|'none'='none', stockConflict=false){
 const state={calls:[] as Body[],orders:[] as ReturnType<typeof order>[],cart:stockConflict?[{...line,unitId:'pack',unitName:'Lốc 6 lon',unitMultiplier:6,unitPrice:70700,quantity:7,availableUnitStock:7},line]:[line],ordersUnavailable:false,cartUnavailable:false,customer:owner,historyKeys:[] as string[]};
 await page.addInitScript(()=>localStorage.setItem('dop_customer_access_token','fixture-recovery'));
 await page.route('**/'+product.imagePath,route=>route.fulfill({path:fileURLToPath(new URL('../../../api/'+product.imagePath,import.meta.url))}));
 await page.route('**/api/**',async route=>{
   const path=new URL(route.request().url()).pathname;
   let json:unknown=[];
   if(path==='/api/products')json=[product];
   if(path==='/api/categories')json=[{id:'drinks',name:'Đồ uống'}];
   if(path==='/api/commerce/profile')json={id:state.customer,name:'QA',email:'qa@example.test',phone:'0900000000'};
   if(path==='/api/commerce/cart'){
     if(state.cartUnavailable)return route.fulfill({status:503,json:{message:'QA cart unavailable'}});
     json=state.cart;
   }
   if(path==='/api/commerce/addresses')json=[];
   if(path==='/api/commerce/orders'){
     if(state.ordersUnavailable)return route.fulfill({status:503,json:{message:'QA history unavailable'}});
     const params=new URL(route.request().url()).searchParams;
     const key=params.get('checkoutKey');
     if(key)state.historyKeys.push(key);
     const id=params.get('id');
     const matches=state.orders.filter(o=>!key||o.checkoutKey===key).filter(o=>!id||o.id===id);
     json=key||id?matches:matches.slice(-20);
   }
   if(path==='/api/commerce/quote')json={subtotal:50000,shippingFee:0,discount:0,merchandiseDiscount:0,shippingDiscount:0,total:50000,amountDue:50000,prepaid:{balance:0,eligible:50000,applied:0,remaining:0},reviewToken:'original'};
   if(path==='/api/commerce/checkout'){
     const body=route.request().postDataJSON() as Body;state.calls.push(body);
     if(state.calls.length===1&&failure==='before')return route.abort('failed');
     const existing=state.orders.find(o=>o.checkoutKey===body.key);
     if(existing)json=existing;
     else {json=order(body);state.orders.push(json as ReturnType<typeof order>);state.cart=[];}
     if(state.calls.length===1&&failure==='after')return route.abort('failed');
     if(state.calls.length===1&&failure==='malformed')return route.fulfill({json:{}});
   }
   await route.fulfill({json});
 });
 return state;
}
async function delivery(page:Page){
 await page.locator('#chk-name').fill('Người kiểm thử');
 await page.locator('#chk-phone').fill('0900000000');
 await page.locator('#chk-street').fill('Bàn 1');
 await page.locator('#chk-street').blur();
}
const confirm=(page:Page)=>page.getByRole('button',{name:'Xác nhận đặt hàng',exact:true});
async function shot(page:Page,name:string){if(process.env.RECOVERY_SHOTS)await page.screenshot({path:process.env.RECOVERY_SHOTS+'/'+name+'.png',fullPage:true,animations:'disabled'});}
for(const width of [375,1440]){
 test('V1 restores a failed-before-save checkout with identical key '+width,async({page})=>{
   await page.setViewportSize({width,height:900});const state=await setup(page,'before');
   await page.goto('/checkout?ui=v1');await delivery(page);
   await expect(confirm(page)).toBeEnabled();await confirm(page).click();
   await expect(page.getByText('Chưa xác nhận được đơn hàng.',{exact:false})).toBeVisible();
   expect(state.orders).toHaveLength(0);
   const key=state.calls[0].key;
   expect(await page.evaluate(k=>sessionStorage.getItem(k),marker)).toBe(key);
   await page.reload();
   await expect(page.locator('.checkout-v1-retry-note')).toBeVisible();
   expect(state.calls).toHaveLength(1);
   await delivery(page);await expect(confirm(page)).toBeEnabled();await shot(page,'retry-'+width);
   expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
   await confirm(page).click();
   await expect(page).toHaveURL(/\/orders\?order=qa-previous-order/);
   expect(state.calls.map(x=>x.key)).toEqual([key,key]);expect(state.orders).toHaveLength(1);
   expect(await page.evaluate(k=>sessionStorage.getItem(k),marker)).toBeNull();
 });
}
test('V1 finds already-committed order after lost response and reload without another POST',async({page})=>{
 const state=await setup(page,'after');await page.goto('/checkout?ui=v1');await delivery(page);
 await confirm(page).click();await expect(page.getByText('Chưa xác nhận được đơn hàng.',{exact:false})).toBeVisible();
 expect(state.orders).toHaveLength(1);await page.reload();
 await expect(page).toHaveURL(/\/orders\?order=qa-previous-order/);
 expect(state.calls).toHaveLength(1);expect(await page.evaluate(k=>sessionStorage.getItem(k),marker)).toBeNull();
});
test('V1 exact-key recovery finds an older committed order outside the first history page',async({page})=>{
 const state=await setup(page,'after');await page.goto('/checkout?ui=v1');await delivery(page);
 await confirm(page).click();await expect(page.getByText('Chưa xác nhận được đơn hàng.',{exact:false})).toBeVisible();
 const key=state.calls[0].key;
 for(let i=0;i<125;i++)state.orders.push({...order({key:'newer-'+i,recipient:'QA',phone:'0900000000',address:'Bàn 1',expectedTotal:50000}),id:'newer-order-'+i});
 await page.reload();
 await expect(page).toHaveURL(/\/orders\?order=qa-previous-order/);
 expect(state.historyKeys).toContain(key);expect(state.calls).toHaveLength(1);
 expect(await page.evaluate(k=>sessionStorage.getItem(k),marker)).toBeNull();
});
test('V1 blocks new submission on history failure, then recovers with same key',async({page})=>{
 const state=await setup(page,'before');await page.setViewportSize({width:375,height:812});
 await page.goto('/checkout?ui=v1');await delivery(page);await confirm(page).click();
 await expect(page.getByText('Chưa xác nhận được đơn hàng.',{exact:false})).toBeVisible();
 state.ordersUnavailable=true;await page.reload();
 await expect(page.getByRole('button',{name:'Kiểm tra lại',exact:true})).toBeVisible();
 await expect(confirm(page)).toHaveCount(0);expect(state.calls).toHaveLength(1);await shot(page,'history-unavailable-375');
 state.ordersUnavailable=false;await page.getByRole('button',{name:'Kiểm tra lại',exact:true}).click();
 await expect(page.locator('.checkout-v1-retry-note')).toBeVisible();
 await delivery(page);await confirm(page).click();await expect(page).toHaveURL(/\/orders\?order=qa-previous-order/);
 expect(state.calls[0].key).toBe(state.calls[1].key);
});
test('V1 can resolve a pending order directly from order history after reload',async({page})=>{
 const state=await setup(page,'after');await page.goto('/checkout?ui=v1');await delivery(page);await confirm(page).click();
 await expect(page.getByText('Chưa xác nhận được đơn hàng.',{exact:false})).toBeVisible();
 await page.goto('/orders?ui=v1');await expect(page).toHaveURL(/\/orders\?order=qa-previous-order/);
 expect(state.calls).toHaveLength(1);expect(await page.evaluate(k=>sessionStorage.getItem(k),marker)).toBeNull();
});
test('V1 never reuses pending key belonging to a different customer',async({page})=>{
 const state=await setup(page,'before');await page.goto('/checkout?ui=v1');await delivery(page);await confirm(page).click();
 await expect(page.getByText('Chưa xác nhận được đơn hàng.',{exact:false})).toBeVisible();
 state.customer='other-customer';await page.reload();
 await delivery(page);await expect(confirm(page)).toBeEnabled();await expect(page.locator('.checkout-v1-retry-note')).toHaveCount(0);
 await confirm(page).click();await expect(page).toHaveURL(/\/orders\?order=qa-previous-order/);
 expect(state.calls[0].key).not.toBe(state.calls[1].key);
 expect(await page.evaluate(k=>sessionStorage.getItem(k),marker)).toBe(state.calls[0].key);
});
test('Phase 3.1 responsive account menu and order status remain usable',async({page})=>{
 const state=await setup(page);state.orders.push(order({key:'qa-existing',recipient:'QA',phone:'0900000000',address:'Bàn 1',expectedTotal:50000}));await page.setViewportSize({width:375,height:812});await page.goto('/orders?ui=v1');
 const menu=page.getByRole('button',{name:'Menu tài khoản'});await expect(menu).toBeVisible();
 await menu.click();await expect(page.getByRole('navigation',{name:'Điều hướng tài khoản'})).toBeVisible();
 await page.getByRole('button',{name:'Đóng menu tài khoản'}).click();await expect(page.getByRole('navigation',{name:'Điều hướng tài khoản'})).toBeHidden();
 const select=page.getByRole('button',{name:/^Lọc trạng thái đơn:/});
 await select.click(); await page.getByRole('option',{name:/^Đã hủy/}).click();
 await expect(select).toHaveAccessibleName(/Đã hủy/);
 await page.setViewportSize({width:1440,height:900});await expect(select).toBeHidden();
 await expect(page.locator('.customer26-filters button').filter({hasText:'Đã hủy'})).toHaveAttribute('aria-pressed','true');
});
test('Phase 3.2 shared inventory blocks checkout for combined pack and single demand',async({page})=>{
 await setup(page,'none',true);await page.goto('/cart?ui=v1');
 await expect(page.getByText('Tổng số lượng Red Bull Extra QA vượt tồn kho.',{exact:false})).toBeVisible();
 await expect(page.getByRole('button',{name:/Thanh toán/})).toBeDisabled();
 await page.goto('/checkout?ui=v1');
 await expect(page.getByText('Tổng số lượng Red Bull Extra QA vượt tồn kho.',{exact:false})).toBeVisible();
 await expect(page.getByRole('link',{name:'Sửa giỏ hàng',exact:true})).toBeVisible();
});

for(const recoveryPath of ['reload','history','retry'] as const){
 test('V1 cancelled checkout recovery never celebrates or charges '+recoveryPath,async({page})=>{
  const state=await setup(page,'after');
  await page.setViewportSize({width:recoveryPath==='history'?1440:390,height:900});
  await page.goto('/checkout?ui=v1');await delivery(page);await confirm(page).click();
  await expect(page.getByText('Chưa xác nhận được đơn hàng.',{exact:false})).toBeVisible();
  Object.assign(state.orders[0],{status:'cancelled',prepaidAmount:20000,prepaidRefunded:20000,amountDue:30000,remainingAmountDue:0});
  if(recoveryPath==='reload')await page.reload();
  else if(recoveryPath==='history')await page.goto('/orders?ui=v1');
  else await confirm(page).click();
  await expect(page).toHaveURL(/\/orders\?order=qa-previous-order/);
  await expect(page.getByText('Cảm ơn bạn đã mua sắm!',{exact:true})).toHaveCount(0);
  await expect(page.getByText('Đã đặt hàng thành công',{exact:true})).toHaveCount(0);
  const result=page.getByRole('status',{name:'Kết quả đặt hàng'});
  await expect(result.getByText('Đơn hàng đã hủy',{exact:true})).toBeVisible();
  await expect(result.getByText('0đ',{exact:true})).toBeVisible();
  await expect(page.getByText('Không cần thanh toán.',{exact:true}).first()).toBeVisible();
  await expect(page.getByText('Đã hoàn về số dư thẻ',{exact:true})).toBeVisible();
  expect(state.orders).toHaveLength(1);
  expect(state.calls).toHaveLength(recoveryPath==='retry'?2:1);
  expect(await page.evaluate(k=>sessionStorage.getItem(k),marker)).toBeNull();
  await shot(page,'cancelled-'+recoveryPath);
 });
}

test('V1 throttled checkout never silently resubmits and retries the same pending key',async({page})=>{
 const state=await setup(page);
 let attempts=0;
 await page.route('**/api/commerce/checkout',async route=>{
  attempts++;
  if(attempts===1){
   state.calls.push(route.request().postDataJSON() as Body);
   return route.fulfill({status:429,headers:{'Retry-After':'60'},json:{message:'Rate limited'}});
  }
  await route.fallback();
 });
 await page.goto('/checkout?ui=v1');await delivery(page);
 await expect(confirm(page)).toBeEnabled();await confirm(page).click();
 await expect(page.getByText('Chưa xác nhận được đơn hàng.',{exact:false})).toBeVisible();
 expect(state.orders).toHaveLength(0);expect(attempts).toBe(1);
 const key=state.calls[0]!.key;
 expect(await page.evaluate(k=>sessionStorage.getItem(k),marker)).toBe(key);
 await page.goto('/cart?ui=v1');
 expect(attempts).toBe(1);
 await page.goto('/checkout?ui=v1');
 await expect(page.locator('.checkout-v1-retry-note')).toBeVisible();
 expect(attempts).toBe(1);
 await delivery(page);await expect(confirm(page)).toBeEnabled();await confirm(page).click();
 await expect(page).toHaveURL(/\/orders\?order=qa-previous-order/);
 expect(state.calls.map(c=>c.key)).toEqual([key,key]);expect(state.orders).toHaveLength(1);
});

test('V1 malformed committed receipt keeps exact recovery key and reads history without another POST',async({page})=>{
 const s=await setup(page,'malformed');await page.goto('/checkout?ui=v1');await delivery(page);
 await confirm(page).click();await expect(page.getByText('Chưa xác nhận được đơn hàng.',{exact:false})).toBeVisible();
 expect(s.calls).toHaveLength(1);expect(s.orders).toHaveLength(1);
 const key=s.calls[0].key;
 expect(await page.evaluate(k=>sessionStorage.getItem(k),marker)).toBe(key);
 await page.reload();await expect(page).toHaveURL(/\/orders\?order=qa-previous-order/);
 expect(s.historyKeys).toContain(key);expect(s.calls).toHaveLength(1);
 expect(await page.evaluate(k=>sessionStorage.getItem(k),marker)).toBeNull();
});
