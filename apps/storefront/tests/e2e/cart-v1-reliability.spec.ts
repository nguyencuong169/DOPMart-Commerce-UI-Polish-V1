import { expect, test, type Page } from '@playwright/test';
import { fileURLToPath } from 'node:url';
const owner='qa-recovery';
const marker='dopmart.checkout.pending.v1.'+owner;
const product={id:'sku-07617',name:'Red Bull Extra QA',brand:'Red Bull',price:12500,unit:'Lon',category:'drinks',
  imagePath:'uploads/products/sku-07617/packshot.webp',active:true,inventory:{quantity:45,availableQuantity:45},
  units:[{id:'single',name:'Lon',multiplier:1,price:12500,isDefault:true},{id:'pack',name:'Lốc 6 lon',multiplier:6,price:70700}]};
const line={productId:product.id,unitId:'single',unitName:'Lon',unitMultiplier:1,unitPrice:12500,quantity:4,availableUnitStock:45,product};
const orderId='qa-previous-order';
type Body={key:string;recipient:string;phone:string;address:string;expectedTotal:number};
function order(body:Body,status='pending'){return {id:orderId,checkoutKey:body.key,createdAt:'2026-12-24T08:00:00Z',status,total:body.expectedTotal,
  recipient:body.recipient,phone:body.phone,address:body.address,payment:'cod',subtotal:body.expectedTotal,items:[{productId:product.id,quantity:4,unitId:'single',unitName:'Lon',unitPrice:12500}]};}
async function setup(page:Page, failure:'before'|'after'|'none'='none', stockConflict=false){
 const state={calls:[] as Body[],orders:[] as ReturnType<typeof order>[],cart:stockConflict?[{...line,unitId:'pack',unitName:'Lốc 6 lon',unitMultiplier:6,unitPrice:70700,quantity:7,availableUnitStock:7},line]:[line],ordersUnavailable:false,cartUnavailable:false,customer:owner,failRestore:false,writes:[] as any[],cartWriteMode:'normal' as 'normal'|'commit-lost'|'drop',wishes:[] as {productId:string}[],wishWrites:[] as string[],wishWriteMode:'normal' as 'normal'|'commit-lost'|'drop',wishReadFails:false,wishFailAfterWrite:false};
 await page.addInitScript(()=>localStorage.setItem('dop_customer_access_token','fixture-recovery'));
 await page.route(url=>url.pathname==='/'+product.imagePath,route=>route.fulfill({path:fileURLToPath(new URL('../../../api/'+product.imagePath,import.meta.url))}));
 await page.route('**/api/**',async route=>{
   const path=new URL(route.request().url()).pathname;
   let json:unknown=[];
   if(path==='/api/products')json=[product];
   if(path==='/api/products/'+product.id)json=product;
   if(path==='/api/categories')json=[{id:'drinks',name:'Đồ uống'}];
   if(path==='/api/commerce/profile')json={id:state.customer,name:'QA',email:'qa@example.test',phone:'0900000000'};
   if(path.startsWith('/api/commerce/cart/')&&route.request().method()==='PUT'){
     const b=route.request().postDataJSON();state.writes.push(b);
     if(b.quantity>0&&state.failRestore)return route.fulfill({status:409,json:{code:'STOCK_SHORT',message:'Không đủ tồn kho'}});
     if(state.cartWriteMode==='drop')return route.abort('failed');
     state.cart=b.quantity?[{...line,quantity:b.quantity}]:[];
     if(state.cartWriteMode==='commit-lost')return route.abort('failed');
     json={ok:true};
   }
   if(path==='/api/commerce/cart'){
     if(state.cartUnavailable)return route.fulfill({status:503,json:{message:'QA cart unavailable'}});
     json=state.cart;
   }
   if(path==='/api/commerce/wishlist'){
     if(state.wishReadFails)return route.fulfill({status:503,json:{}});
     json=state.wishes;
   }
   if(path.startsWith('/api/commerce/wishlist/')){
     const method=route.request().method();state.wishWrites.push(method);
     if(state.wishWriteMode==='drop')return route.abort('failed');
     if(method==='PUT')state.wishes=[{productId:product.id}];else state.wishes=[];
     if(state.wishFailAfterWrite)state.wishReadFails=true;
     if(state.wishWriteMode==='commit-lost')return route.abort('failed');
     json={ok:true};
   }
   if(path==='/api/commerce/addresses')json=[];
   if(path==='/api/commerce/orders'){
     if(state.ordersUnavailable)return route.fulfill({status:503,json:{message:'QA history unavailable'}});
     json=state.orders;
   }
   if(path==='/api/commerce/quote')json={subtotal:50000,shippingFee:0,discount:0,merchandiseDiscount:0,shippingDiscount:0,total:50000,amountDue:50000,prepaid:{balance:0,eligible:50000,applied:0,remaining:0},reviewToken:'original'};
   if(path==='/api/commerce/checkout'){
     const body=route.request().postDataJSON() as Body;state.calls.push(body);
     if(state.calls.length===1&&failure==='before')return route.abort('failed');
     const existing=state.orders.find(o=>o.checkoutKey===body.key);
     if(existing)json=existing;
     else {json=order(body);state.orders.push(json as ReturnType<typeof order>);state.cart=[];}
     if(state.calls.length===1&&failure==='after')return route.abort('failed');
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
const shots=process.env.ORDER_FIX_SHOTS;
for(const width of [390,1440]){
 test('V1 personal cart quantity remove undo failure '+width,async({page})=>{
  await page.setViewportSize({width,height:width<700?844:900});
  const state=await setup(page);
  await page.goto('/cart?ui=v1');
  const qty=page.getByRole('group',{name:'Số lượng '+product.name});
  await expect(qty).toBeVisible();
  await qty.getByRole('button',{name:/Tăng/}).click();await expect(qty.locator('output')).toHaveText('5');
  await qty.getByRole('button',{name:/Giảm/}).click();await expect(qty.locator('output')).toHaveText('4');
  await page.getByRole('button',{name:'Xóa '+product.name}).click();
  await expect(page.getByRole('button',{name:'Hoàn tác'})).toBeVisible();
  await page.getByRole('button',{name:'Hoàn tác'}).click();await expect(qty.locator('output')).toHaveText('4');
  await page.getByRole('button',{name:'Xóa '+product.name}).click();
  await expect(page.getByRole('button',{name:'Hoàn tác'})).toBeVisible();
  state.failRestore=true;
  await page.getByRole('button',{name:'Hoàn tác'}).click();
  await expect(page.getByRole('heading',{name:/Giỏ hàng đang trống/})).toBeVisible();
  await expect.poll(()=>state.writes.at(-1)?.quantity).toBe(4);
  await expect(page.locator('#toast')).toBeVisible();
  await page.waitForTimeout(100);
  await expect(page.locator('#toast')).toContainText('Chưa hoàn tác đầy đủ');expect(state.cart).toHaveLength(0);
  if(shots)await page.screenshot({path:shots+'/cart-undo-fail-'+width+'.png',fullPage:false,animations:'disabled'});
 });
 test('V1 initial cart fetch failure checkout '+width,async({page})=>{
  await page.setViewportSize({width,height:width<700?844:900});
  const state=await setup(page);state.cartUnavailable=true;
  await page.goto('/checkout?ui=v1');
  await expect(page.getByRole('heading',{name:'Chưa tải được giỏ hàng'})).toBeVisible();
  await expect(page.getByRole('heading',{name:/Chưa có sản phẩm để thanh toán/})).toHaveCount(0);
  const retry=page.getByRole('button',{name:'Tải lại giỏ hàng'});await expect(retry).toBeVisible();
  if(shots)await page.screenshot({path:shots+'/checkout-cart-read-error-'+width+'.png',fullPage:false,animations:'disabled'});
  state.cartUnavailable=false;await retry.click();
  await expect(page.getByRole('heading',{name:'Thông tin giao hàng'})).toBeVisible();
  await expect(page.locator('.checkout25-order-item')).toHaveCount(1);
 });
}
test('V1 historical order rebuy check price, select, close and add',async({page})=>{
 const state=await setup(page);
 state.cart=[];
 state.orders=[{...order({key:'old',recipient:'QA',phone:'0900000000',address:'QA',expectedTotal:40000},'completed'),items:[{productId:product.id,quantity:4,unitId:'single',unitName:'Lon',unitPrice:10000}]}];
 await page.goto('/orders?ui=v1');
 const rebuy=page.getByRole('button',{name:'Mua lại',exact:true}).first();await expect(rebuy).toBeVisible();await rebuy.click();
 const panel=page.getByRole('region',{name:'Chọn món muốn mua lại'});
 await expect(panel).toBeVisible();
 await expect(panel.getByText('50.000đ',{exact:true}).first()).toBeVisible();
 const cb=panel.getByRole('checkbox').first();await cb.uncheck();
 await expect(panel.getByRole('button',{name:'Thêm món đã chọn'})).toBeDisabled();
 await panel.getByRole('button',{name:'Đóng chọn món'}).click();
 expect(state.writes).toHaveLength(0);
 await rebuy.click();await panel.getByRole('button',{name:'Thêm món đã chọn'}).click();
 await expect(page).toHaveURL(/cart/);
 expect(state.cart[0].quantity).toBe(4);
});
test('V1 cart group entry duration, invalid invite and lost response',async({page})=>{
 await setup(page);
 const created:any[]=[];
 const room=(n:number)=>({id:'created-'+n,inviteCode:'probe-'+n,name:'Đơn nhóm DOP Mart',status:'OPEN',ownerId:owner,owner:{id:owner,name:'QA'},isOwner:true,isMember:true,members:[{id:'member',customerId:owner,customer:{id:owner,name:'QA'},isMe:true,items:[]}],items:[],createdAt:new Date().toISOString(),expiresAt:new Date(Date.now()+3600000).toISOString(),revision:n,total:0,itemCount:0});
 await page.route('**/api/commerce/group-orders',async route=>{
   if(route.request().method()!=='POST')return route.fulfill({json:[]});
   const n=created.length+1;const body=route.request().postDataJSON();
   const previous=created.find(c=>c.body.key===body.key);
   created.push({body,room:previous?.room??room(n)});
   if(n===1)return route.abort('failed');
   return route.fulfill({json:created.at(-1).room});
 });
 await page.route('**/api/commerce/group-orders/invite/probe-1',route=>route.fulfill({json:room(1)}));
 await page.goto('/cart?ui=v1');
 const entry=page.getByRole('region',{name:'Gom đơn cùng đồng nghiệp'});
 await entry.getByRole('button',{name:'Nhập mã mời'}).click();
 const input=entry.getByRole('textbox',{name:'Mã mời hoặc link nhóm'});
 await expect(input).toBeFocused();await input.fill('text invalid !');
 await entry.getByRole('button',{name:'Vào nhóm'}).click();
 await expect(entry.getByRole('alert')).toBeVisible();await input.press('Escape');
 await expect(entry.getByRole('button',{name:'Nhập mã mời'})).toBeFocused();
 const selector=entry.getByRole('button',{name:/Thời gian mở nhóm:/});
 await selector.click();await page.getByRole('option',{name:'60 phút'}).click();
 const create=entry.getByRole('button',{name:'Tạo nhóm'});
 await create.click();await expect(page.locator('#toast')).toContainText('Chưa xác nhận được nhóm');
 await page.reload();await expect(entry.getByRole('status')).toContainText('Chưa xác nhận nhóm trước');await expect(selector).toBeDisabled();
 await create.click();await expect(page).toHaveURL(/group-order\/probe-1/);
 await expect(page.locator('#toast')).toContainText('Đã xác nhận nhóm. Kiểm tra món trong nhóm; món không khả dụng có thể còn ở giỏ cá nhân.');
 await expect(page.locator('#toast')).not.toContainText('Chưa xác nhận được nhóm');
 expect(created).toHaveLength(2);expect(created[0].body.durationMinutes).toBe(60);expect(created[1].body.durationMinutes).toBe(60);
 expect(created[0].body.key).toBeTruthy();expect(created[1].body.key).toBe(created[0].body.key);expect(created[0].room.id).toBe(created[1].room.id);
});

test('homepage group creation can recover lost response from the cart without copying twice',async({page})=>{
 const state=await setup(page);
 const created:{body:any,room:any}[]=[];
 const room={id:'home-created',inviteCode:'home-recovery',name:'Đơn nhóm DOP Mart',status:'OPEN',ownerId:owner,
  owner:{id:owner,name:'QA'},isOwner:true,isMember:true,members:[{id:'member',customerId:owner,customer:{id:owner,name:'QA'},isMe:true,items:[]}],
  items:[],createdAt:new Date().toISOString(),expiresAt:new Date(Date.now()+3600000).toISOString(),revision:1,total:0,itemCount:0};
 await page.route('**/api/commerce/group-orders',async route=>{
   if(route.request().method()!=='POST')return route.fulfill({json:[]});
   const body=route.request().postDataJSON();
   created.push({body,room});
   if(created.length===1)return route.abort('failed');
   return route.fulfill({json:room});
 });
 await page.route('**/api/commerce/group-orders/invite/home-recovery',route=>route.fulfill({json:room}));
 await page.goto('/?ui=v1');
 const banner=page.locator('#group-order-banner');
 const duration=banner.getByRole('button',{name:/Thời gian mở nhóm:/});
 await expect(duration).toBeVisible();
 await duration.click();await page.getByRole('option',{name:'Mở 60 phút'}).click();
 await banner.getByRole('button',{name:'Tạo nhóm',exact:true}).click();
 await expect(page.locator('#toast')).toContainText('Chưa xác nhận được nhóm');
 await page.reload();
 await expect(duration).toBeDisabled();
 await expect(duration).toContainText('60 phút');
 // The other entrypoint sees exactly the same pending operation.
 await page.goto('/cart?ui=v1');
 const entry=page.getByRole('region',{name:'Gom đơn cùng đồng nghiệp'});
 await expect(entry.getByRole('status')).toContainText('Chưa xác nhận nhóm trước');
 await entry.getByRole('button',{name:'Tạo nhóm',exact:true}).click();
 await expect(page).toHaveURL(/group-order\/home-recovery/);
 await expect(page.locator('#toast')).toContainText('món không khả dụng có thể còn ở giỏ cá nhân');
 expect(created).toHaveLength(2);
 expect(created[0].body.key).toMatch(/^[0-9a-f-]{36}$/i);
 expect(created[1].body).toEqual(created[0].body);
 expect(created[0].body.durationMinutes).toBe(60);
 expect(state.writes).toEqual([]);
 expect(state.cart).toEqual([line]);
});

test('V3 homepage links to the shared hub and restores original draft after loss',async({page})=>{
 const state=await setup(page);
 const bodies:any[]=[];
 const room={id:'stage-created',inviteCode:'stage-recovery',name:'Nhóm test 60 phút',status:'OPEN',ownerId:owner,
  owner:{id:owner,name:'QA'},isOwner:true,isMember:true,members:[{id:'member',customerId:owner,customer:{id:owner,name:'QA'},isMe:true,items:[]}],
  items:[],createdAt:new Date().toISOString(),expiresAt:new Date(Date.now()+3600000).toISOString(),revision:1,total:0,itemCount:0};
 await page.route('**/api/commerce/group-orders',async route=>{
   if(route.request().method()!=='POST')return route.fulfill({json:[]});
   bodies.push(route.request().postDataJSON());
   if(bodies.length===1)return route.abort('failed');
   return route.fulfill({json:room});
 });
 await page.route('**/api/commerce/group-orders/invite/stage-recovery',route=>route.fulfill({json:room}));
 await page.goto('/?ui=v3');
 await page.locator('.v2-group-create').click();
 await expect(page).toHaveURL(/group-orders/);
 const form=page.locator('#v2-group-create');
 const name=form.getByLabel('Tên nhóm');
 await name.fill('Nhóm test 60 phút');
 await form.getByRole('radio',{name:'60 phút'}).check();
 const create=form.getByRole('button',{name:'Tạo nhóm & lấy link mời'});
 await create.click();
 await expect(form.getByRole('alert')).toContainText('Chưa xác nhận được nhóm');
 await page.reload();
 await expect(name).toHaveValue('Nhóm test 60 phút');
 await expect(name).toBeDisabled();
 await expect(form.getByRole('radio',{name:'60 phút'})).toBeChecked();
 await create.click();
 await expect(page).toHaveURL(/group-order\/stage-recovery/);
 expect(bodies).toHaveLength(2);
 expect(bodies[0].durationMinutes).toBe(60);
 expect(bodies[1]).toEqual(bodies[0]);
 expect(state.writes).toEqual([]);
 expect(state.cart).toEqual([line]);
});


test('V1 cart committed quantity with lost response reconciles; dropped write needs explicit read',async({page})=>{
 const state=await setup(page);state.cartWriteMode='commit-lost';await page.goto('/cart?ui=v1');
 const qty=page.getByRole('group',{name:'Số lượng '+product.name}),plus=qty.getByRole('button',{name:/Tăng/});
 await plus.click();await expect(qty.locator('output')).toHaveText('5');expect(state.writes).toHaveLength(1);expect(state.cart[0].quantity).toBe(5);
 state.cartWriteMode='drop';await plus.click();await expect(page.getByRole('button',{name:'Tải lại giỏ hàng',exact:true})).toBeVisible();await expect(plus).toBeDisabled();expect(state.writes).toHaveLength(2);expect(state.cart[0].quantity).toBe(5);
 await page.getByRole('button',{name:'Tải lại giỏ hàng',exact:true}).click();await expect(plus).toBeEnabled();await expect(qty.locator('output')).toHaveText('5');expect(state.writes).toHaveLength(2);
});
test('V1 lost wishlist add and remove responses reconcile exact state without repeat writes',async({page})=>{
 const state=await setup(page);state.wishWriteMode='commit-lost';
 await Promise.all([page.waitForResponse(r=>new URL(r.url()).pathname==='/api/commerce/wishlist'&&r.ok()),page.goto('/product?ui=v1&id='+product.id)]);
 const wish=page.getByRole('button',{name:'Yêu thích '+product.name,exact:true}).first();await expect(wish).toHaveAttribute('aria-pressed','false');await wish.click();await expect(wish).toHaveAttribute('aria-pressed','true');
 await wish.click();await expect(wish).toHaveAttribute('aria-pressed','false');expect(state.wishWrites).toEqual(['PUT','DELETE']);expect(state.wishes).toHaveLength(0);
 state.wishWriteMode='drop';await wish.click();await expect(page.locator('#toast')).toContainText('Chưa xác nhận được thay đổi yêu thích');await expect(wish).toHaveAttribute('aria-pressed','false');expect(state.wishWrites).toEqual(['PUT','DELETE','PUT']);
});
test('V1 wishlist acknowledged write survives failed list read; stale view never determines another write',async({page})=>{
 const state=await setup(page);state.wishFailAfterWrite=true;
 await Promise.all([page.waitForResponse(r=>new URL(r.url()).pathname==='/api/commerce/wishlist'&&r.ok()),page.goto('/product?ui=v1&id='+product.id)]);
 const wish=page.getByRole('button',{name:'Yêu thích '+product.name,exact:true}).first();await wish.click();await expect(wish).toHaveAttribute('aria-pressed','true');expect(state.wishWrites).toEqual(['PUT']);
 await wish.click();await expect(page.locator('#toast')).toContainText('Chưa cập nhật được danh sách yêu thích');expect(state.wishWrites).toEqual(['PUT']);
 state.wishReadFails=false;state.wishFailAfterWrite=false;state.wishes=[];await wish.click();await expect(wish).toHaveAttribute('aria-pressed','false');await expect(page.locator('#toast')).toContainText('Đã đối chiếu danh sách yêu thích');expect(state.wishWrites).toEqual(['PUT']);
 await wish.click();await expect(wish).toHaveAttribute('aria-pressed','true');expect(state.wishWrites).toEqual(['PUT','PUT']);
});

test('V1 resumes during a slow cart read and gets the newer quantity from another tab',async({page})=>{
 const state=await setup(page);
 await page.goto('/cart?ui=v1');
 const qty=page.getByRole('group',{name:'Số lượng '+product.name}).locator('output');
 await expect(qty).toHaveText('4');
 const old=structuredClone(state.cart);
 let release!:()=>void;
 const gate=new Promise<void>(resolve=>{release=resolve;});
 await page.route('**/api/commerce/cart',async route=>{
  await gate;
  await route.fulfill({json:old});
 },{times:1});
 const pending=page.waitForRequest('**/api/commerce/cart');
 await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
 await pending;
 state.cart[0].quantity=7;
 await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
 release();
 await expect(qty).toHaveText('7');
 expect(state.writes).toHaveLength(0);
});
