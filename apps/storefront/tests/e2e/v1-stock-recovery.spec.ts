import { expect, test, type Page } from '@playwright/test';
import { fileURLToPath } from 'node:url';

const owner='qa-stock-recovery', marker='dopmart.checkout.pending.v1.'+owner;
const a={id:'sku-07617',name:'Red Bull QA',price:12500,unit:'Lon',category:'drinks',imagePath:'uploads/products/sku-07617/packshot.webp',active:true,inventory:{quantity:10,availableQuantity:10},units:[{id:'single',name:'Lon',multiplier:1,price:12500,isDefault:true}]};
const b={...a,id:'sku-04990',name:'Nước uống QA',price:15000,imagePath:'uploads/products/sku-04990/packshot.webp',units:[{id:'single',name:'Lon',multiplier:1,price:15000,isDefault:true}]};
type Row=typeof a;
const shortage={code:'INSUFFICIENT_STOCK',message:'Có món đã hết hoặc không đủ hàng. Kiểm tra lại đơn trước khi xác nhận.'};
function row(product:Row,quantity=1){return {productId:product.id,unitId:'single',unitName:'Lon',unitMultiplier:1,unitPrice:product.price,quantity,availableUnitStock:10,product};}
type CartRow=ReturnType<typeof row>;
type Body={key:string;productIds:string[];expectedTotal:number;recipient:string;phone:string;address:string;reviewToken:string};
type Mode='normal'|'cart-write'|'retry-stock'|'quote-stock';
async function setup(page:Page,mode:Mode='normal',mixed=false){
 const state={calls:[] as Body[],writes:[] as number[],cartReads:0,historyReads:0,quoteReads:0,stock:10,cart:[row(a),...(mixed?[row(b)]:[])],historyUnavailable:false,cartUnavailable:false,orders:[] as any[]};
 await page.addInitScript(()=>localStorage.setItem('dop_customer_access_token','fixture-stock-recovery'));
 for(const product of [a,b]) await page.route('**/'+product.imagePath,route=>route.fulfill({path:fileURLToPath(new URL('../../../api/'+product.imagePath,import.meta.url))}).catch(()=>route.fulfill({status:404})));
 const productStock=(product:Row)=>({...product,inventory:{...product.inventory,availableQuantity:product.id===a.id?state.stock:10}});
 const rows=()=>state.cart.map(r=>({...r,availableUnitStock:r.productId===a.id?state.stock:10,product:productStock(r.product)}));
 await page.route('**/api/**',async route=>{
  const path=new URL(route.request().url()).pathname, method=route.request().method();let json:unknown=[];
  if(path==='/api/products')json=[productStock(a),productStock(b)];
  if(path==='/api/categories')json=[{id:'drinks',name:'Đồ uống'}];
  if(path==='/api/commerce/profile')json={id:owner,name:'QA',phone:'0900000000',email:'qa@example.test'};
  if(path==='/api/commerce/cart'){state.cartReads++;if(state.cartUnavailable)return route.fulfill({status:503,json:{message:'Cart unavailable'}});json=rows();}
  if(path.startsWith('/api/commerce/cart/')&&method==='PUT'){
   const quantity=route.request().postDataJSON().quantity;state.writes.push(quantity);
   state.cart=state.cart.filter(r=>r.productId!==a.id);
   if(quantity)state.cart.push(row(a,quantity));
   if(mode==='cart-write'&&state.writes.length===1)return route.abort('failed');
   json={ok:true};
  }
  if(path==='/api/commerce/orders'){state.historyReads++;if(state.historyUnavailable)return route.fulfill({status:503,json:{message:'History unavailable'}});json=state.orders;}
  if(path==='/api/commerce/quote'){
   state.quoteReads++;
   const ids=route.request().postDataJSON().productIds as string[];
   if(mode==='quote-stock'&&state.quoteReads===1){state.stock=0;return route.fulfill({status:409,json:shortage});}
   if(rows().some(r=>ids.includes(r.productId+':single')&&r.quantity>r.availableUnitStock))return route.fulfill({status:409,json:shortage});
   const total=rows().filter(r=>ids.includes(r.productId+':single')).reduce((n,r)=>n+r.unitPrice*r.quantity,0);
   json={subtotal:total,shippingFee:0,discount:0,merchandiseDiscount:0,shippingDiscount:0,total,amountDue:total,prepaid:{balance:0,eligible:total,applied:0,remaining:0},reviewToken:'review-'+ids.join(',')+':'+total};
  }
  if(path==='/api/commerce/checkout'){
   const body=route.request().postDataJSON() as Body;state.calls.push(body);
   if(mode==='retry-stock'&&state.calls.length===1)return route.abort('failed');
   if(mode==='retry-stock'&&state.calls.length===2){state.stock=0;return route.fulfill({status:409,json:shortage});}
   json={id:'qa-stock-order',checkoutKey:body.key,createdAt:'2026-12-24T08:00:00Z',status:'pending',total:body.expectedTotal,recipient:body.recipient,phone:body.phone,address:body.address,payment:'cod',subtotal:body.expectedTotal,items:rows().filter(r=>body.productIds.includes(r.productId+':single')).map(r=>({...r,quantity:r.quantity}))};
   state.orders.push(json);state.cart=state.cart.filter(r=>!body.productIds.includes(r.productId+':single'));
  }
  await route.fulfill({json});
 });
 return state;
}
const pay=(p:Page)=>p.getByRole('button',{name:/^Thanh toán/});
const confirm=(p:Page)=>p.getByRole('button',{name:'Xác nhận đặt hàng',exact:true});
async function delivery(p:Page){await p.locator('#chk-name').fill('Người kiểm thử');await p.locator('#chk-phone').fill('0900000000');await p.locator('#chk-street').fill('Bàn QA');await p.locator('#chk-street').blur();}
async function shot(p:Page,name:string){if(process.env.STOCK_SHOTS){await p.screenshot({path:process.env.STOCK_SHOTS+'/'+name+'.png',animations:'disabled',fullPage:false});}}
const qty=(p:Page)=>p.getByRole('group',{name:'Số lượng '+a.name});
test('V1 lost cart PUT committed: reconcile server quantity before another operation',async({page})=>{
 await page.setViewportSize({width:390,height:844});const s=await setup(page,'cart-write');
 await page.goto('/cart?ui=v1');await expect(qty(page).locator('output')).toHaveText('1');
 await qty(page).getByRole('button',{name:/Tăng/}).click();
 await expect.poll(()=>s.writes.length).toBe(1);await page.waitForTimeout(350);await shot(page,'lost-put');
 expect(s.cart[0].quantity).toBe(2);await expect(qty(page).locator('output')).toHaveText('2',{timeout:3000});
 expect(s.cartReads).toBeGreaterThan(1);await expect(pay(page)).toBeEnabled();
});
test('V1 lost cart PUT and failed read: lock checkout until exact basket reread',async({page})=>{
 const s=await setup(page,'cart-write');await page.goto('/cart?ui=v1');await expect(qty(page).locator('output')).toHaveText('1');
 s.cartUnavailable=true;await qty(page).getByRole('button',{name:/Tăng/}).click();
 await expect.poll(()=>s.writes.length).toBe(1);await page.waitForTimeout(350);await shot(page,'cart-read-failure');
 await expect(pay(page)).toBeDisabled({timeout:3000});
 s.cartUnavailable=false;await page.getByRole('button',{name:'Tải lại giỏ hàng'}).click();await expect(qty(page).locator('output')).toHaveText('2');await expect(pay(page)).toBeEnabled();
});
for(const width of [390,1440]) test('V1 quote stock conflict retains selected unavailable line and blocks shortened checkout '+width,async({page})=>{
 await page.setViewportSize({width,height:900});const s=await setup(page,'quote-stock',true);await page.goto('/checkout?ui=v1');await expect.poll(()=>s.quoteReads).toBeGreaterThan(0);await page.waitForTimeout(350);
 await shot(page,'quote-stock-'+width);
 expect(s.cartReads).toBeGreaterThan(1);await expect(page.getByText(/bỏ chọn|không khả dụng|hết hàng/i).first()).toBeVisible();
 await expect(confirm(page)).toHaveCount(0);expect(s.calls).toHaveLength(0);
 await page.getByRole('link',{name:'Quay lại giỏ hàng'}).click();await expect(page).toHaveURL(/\/cart/);await expect(pay(page)).toBeDisabled();
 await expect(page.getByRole('region',{name:'Sản phẩm không khả dụng'})).toContainText(a.name);
 await page.getByRole('checkbox',{name:'Chọn '+a.name}).uncheck();
 await expect(pay(page)).toBeEnabled();await pay(page).click();await delivery(page);await expect(confirm(page)).toBeEnabled();
 expect(s.calls).toHaveLength(0);
});
test('V1 reload cart on entry/restock preserves checked state and exact quantity',async({page})=>{
 const s=await setup(page,'normal',true);s.stock=0;await page.goto('/cart?ui=v1');
 await expect(page.getByRole('region',{name:'Sản phẩm không khả dụng'})).toContainText(a.name);await shot(page,'unavailable-cart');
 await page.getByRole('checkbox',{name:'Chọn '+b.name}).uncheck();
 await page.getByRole('link',{name:'Tiếp tục mua sắm'}).first().click();await page.waitForURL(u=>!u.pathname.endsWith('/cart'));
 const old=s.cartReads;s.stock=10;await page.goBack();await expect(qty(page).locator('output')).toHaveText('1',{timeout:3000});
 expect(s.cartReads).toBeGreaterThan(old);await expect(page.getByRole('checkbox',{name:'Chọn '+a.name})).toBeChecked();
 await expect(page.getByRole('checkbox',{name:'Chọn '+b.name})).not.toBeChecked();
 await shot(page,'restocked-cart');
});
test('V1 retry rejection retains pending key, checks history, reloads stock, requires explicit review',async({page})=>{
 const s=await setup(page,'retry-stock',true);await page.goto('/checkout?ui=v1');await delivery(page);
 await expect(confirm(page)).toBeEnabled();await confirm(page).click();await expect(page.getByText('Chưa xác nhận được đơn hàng.',{exact:false})).toBeVisible();
 const key=s.calls[0].key, reads=s.cartReads, history=s.historyReads;
 await confirm(page).click();await expect.poll(()=>s.calls.length).toBe(2);await page.waitForTimeout(350);await shot(page,'retry-stock');
 expect(s.calls[1].key).toBe(key);expect(s.historyReads).toBeGreaterThan(history);expect(s.cartReads).toBeGreaterThan(reads);
 expect(await page.evaluate(k=>sessionStorage.getItem(k),marker)).toBe(key);await expect(confirm(page)).toHaveCount(0);
 await page.getByRole('link',{name:'Quay lại giỏ hàng'}).click();await page.getByRole('checkbox',{name:'Chọn '+a.name}).uncheck();
 await pay(page).click();await delivery(page);await expect(confirm(page)).toBeEnabled();expect(s.calls).toHaveLength(2);
 await confirm(page).click();await expect(page).toHaveURL(/\/orders\?order=qa-stock-order/);
 expect(s.calls[2].key).toBe(key);expect(s.calls[2].productIds).toEqual([b.id+':single']);expect(s.orders).toHaveLength(1);
});
test('V1 rejected retry with unavailable order history cannot place new checkout',async({page})=>{
 const s=await setup(page,'retry-stock',true);await page.goto('/checkout?ui=v1');await delivery(page);
 await expect(confirm(page)).toBeEnabled();await confirm(page).click();await expect(page.getByText('Chưa xác nhận được đơn hàng.',{exact:false})).toBeVisible();
 const key=s.calls[0].key;s.historyUnavailable=true;await confirm(page).click();await expect.poll(()=>s.calls.length).toBe(2);
 await expect(page.getByRole('button',{name:'Kiểm tra lại',exact:true})).toBeVisible({timeout:3000});await expect(confirm(page)).toHaveCount(0);expect(await page.evaluate(k=>sessionStorage.getItem(k),marker)).toBe(key);
 // Navigating away and back must not accidentally unlock an unverified old attempt.
 await page.getByRole('link',{name:'Quay lại giỏ hàng'}).click();
 await page.getByRole('checkbox',{name:'Chọn '+a.name}).uncheck();await pay(page).click();
 await expect(page.getByRole('button',{name:'Kiểm tra lại',exact:true})).toBeVisible();expect(s.calls).toHaveLength(2);
 s.historyUnavailable=false;await page.getByRole('button',{name:'Kiểm tra lại',exact:true}).click();
 await delivery(page);await expect(confirm(page)).toBeEnabled();await confirm(page).click();
 await expect(page).toHaveURL(/\/orders\?order=qa-stock-order/);expect(s.calls[2].key).toBe(key);expect(s.orders).toHaveLength(1);
});
