import { expect, test, type Page } from '@playwright/test';

const sku='qa-guest-recovery',unit='qa-can',other='qa-unchecked',accountOnly='qa-account-only';
const product={id:sku,name:'Red Bull QA',price:12000,unit:'Lon',category:'drinks',active:true,inventory:{quantity:40,availableQuantity:40},units:[{id:unit,name:'Lon',multiplier:1,price:12000,isDefault:true}]};
const extra={...product,id:other,name:'Món khách chưa chọn',units:[]};
const account={...product,id:accountOnly,name:'Món của tài khoản',units:[]};
const row=(p:typeof product,quantity:number,unitId='')=>({productId:p.id,unitId,unitName:'Lon',unitMultiplier:1,availableUnitStock:40,unitPrice:12000,quantity,product:p});
const guestRows=[{id:sku+':'+unit,productId:sku,unitId:unit,unitName:'Lon',unitPrice:12000,qty:2,stock:40,checked:true},{id:other,productId:other,qty:1,stock:40,checked:false}];
const getGuest=(page:Page)=>page.evaluate(()=>JSON.parse(localStorage.getItem('dop_remote_guest_cart')??'[]'));
type Mode='committed'|'not-committed'|'cancelled'|'rejected';
async function fixture(page:Page,mode:Mode,initialRows=guestRows) {
 const state={cart:[row(product,3,unit),row(account,1)],guestPosts:[] as any[],guestQuotes:[] as any[],orders:[] as string[],cartWrites:[] as any[],transferFailure:'' as 'before'|'after'|'after-all'|'',stock:40,guestStatus:'pending',statusKeys:[] as string[],claimKeys:new Map<string,number>()};
 await page.addInitScript(rows=>{
  if(!sessionStorage.getItem('guest-recovery-init')){
   sessionStorage.setItem('guest-recovery-init','yes');
   localStorage.setItem('dop_remote_guest_cart',JSON.stringify(rows));
  }
 },initialRows);
 await page.context().route('**/api/**',async route=>{
  const path=new URL(route.request().url()).pathname;let json:unknown=[];
  if(path==='/api/products')json=[{...product,inventory:{quantity:state.stock,availableQuantity:state.stock}},extra,account];
  if(path==='/api/products/'+sku)json={...product,inventory:{quantity:state.stock,availableQuantity:state.stock}};
  if(path==='/api/categories')json=[{id:'drinks',name:'Đồ uống'}];
  if(path==='/api/customer/login')json={token:'qa-signed-in'};
  if(path==='/api/commerce/profile')json={id:'qa-signed-in',name:'QA',email:'qa@example.test',phone:'0900000000'};
  if(path==='/api/commerce/cart')json=state.cart.map(r=>r.productId===sku?{...r,availableUnitStock:state.stock,product:{...r.product,inventory:{quantity:state.stock,availableQuantity:state.stock}}}:r);
  if(path==='/api/commerce/cart/claim'&&route.request().method()==='POST'){
   const b=route.request().postDataJSON(),id=b.productId;
   state.cartWrites.push({id,...b});
   if(id===sku&&state.transferFailure==='before')return route.abort('failed');
   const prior=state.claimKeys.get(b.requestId);
   if(prior!==undefined)return id===sku&&state.transferFailure==='after-all'?route.abort('failed'):route.fulfill({json:{added:prior,replayed:true}});
   const p=[product,extra,account].find(p=>p.id===id)!;
   const old=state.cart.find(x=>x.productId===id&&x.unitId===b.unitId)?.quantity??0;
   const added=Math.max(0,Math.min(b.quantity,(id===sku?state.stock:40)-old));
   state.cart=state.cart.filter(x=>x.productId!==id||x.unitId!==b.unitId);
   if(old+added)state.cart.push(row(p,old+added,b.unitId));
   state.claimKeys.set(b.requestId,added);
   if(id===sku&&state.transferFailure==='after-all')return route.abort('failed');
   if(id===sku&&state.transferFailure==='after'){state.transferFailure='';return route.abort('failed');}
   return route.fulfill({json:{added,replayed:false}});
  }
  if(path.startsWith('/api/commerce/cart/')&&route.request().method()==='PUT'){
   const b=route.request().postDataJSON(),id=path.split('/').at(-1)!;
   state.cartWrites.push({id,...b});
   if(id===sku&&state.transferFailure==='before')return route.abort('failed');
   const p=[product,extra,account].find(p=>p.id===id)!;
   state.cart=state.cart.filter(x=>x.productId!==id||x.unitId!==b.unitId);
   if(b.quantity)state.cart.push(row(p,b.quantity,b.unitId));
   if(id===sku&&state.transferFailure==='after'){state.transferFailure='';return route.abort('failed');}
   json={ok:true};
  }
  if(path==='/api/commerce/guest/quote'){
   const b=route.request().postDataJSON();state.guestQuotes.push(b);
   const subtotal=b.lines.reduce((n:number,line:{quantity:number})=>n+line.quantity*12000,0);
   json={subtotal,shippingFee:0,total:subtotal,reviewToken:'guest-review',recoveryId:'d'.repeat(64),recoveryProof:'e'.repeat(64),items:b.lines.map((line:any)=>({...line,name:product.name,unitName:'Lon',unitPrice:12000}))};
  }
  if(path==='/api/commerce/guest/checkout'){
   const b=route.request().postDataJSON();state.guestPosts.push(b);
   if(state.guestPosts.length===1){
    if(mode==='committed'||mode==='cancelled')state.orders.push('guest-order-qa');
    return route.abort('failed');
   }
   if(mode==='rejected')return route.fulfill({status:409,json:{code:'INSUFFICIENT_STOCK',message:'Có món đã hết hoặc không đủ hàng.'}});
   if(!state.orders.length)state.orders.push('guest-order-qa');
   json={id:'guest-order-qa',total:24000,status:mode==='cancelled'?'cancelled':'pending',method:'pickup'};
  }
  if(path==='/api/commerce/guest/reconcile'){
   const b=route.request().postDataJSON();expect(b.recoveryId).toBe('d'.repeat(64));
   expect(b.recoveryProof).toBe('e'.repeat(64));expect(b.key).toBeUndefined();
   json={outcome:state.orders.length?(mode==='cancelled'?'retained':'consumed'):(b.abandon?'retained':'pending')};
  }
  if(path==='/api/commerce/guest/status'){
   const b=route.request().postDataJSON();state.statusKeys.push(b.key);
   json={id:'guest-order-qa',total:24000,status:state.guestStatus,method:'pickup'};
  }
  await route.fulfill({json});
 });
 return state;
}
async function signIn(page:Page){
 await page.goto('/login?redirect=/checkout');
 await page.locator('#auth-contact').fill('qa@example.test');
 await page.locator('#auth-pass').fill('fixture-password');
 await page.getByRole('button',{name:'Đăng nhập',exact:true}).last().click();
 await expect(page).toHaveURL(/\/checkout(?:\?.*)?$/);
 await expect(page.getByRole('button',{name:'Kiểm tra lại đơn',exact:true})).toBeVisible();
}
for(const mode of ['committed','not-committed','cancelled','rejected'] as const){
 test('V1 guest uncertain '+mode+' survives login without merging prior purchase',async({page})=>{
  await page.setViewportSize({width:390,height:844});
  const s=await fixture(page,mode);
  await page.goto('/checkout?ui=v1');
  const submit=page.getByRole('button',{name:'Xác nhận đặt hàng',exact:true});
  await expect(submit).toBeEnabled();await submit.click();
  await expect(page.getByText('Chưa xác nhận được kết quả.',{exact:false})).toBeVisible();
  // Add two new units of the same SKU while the original attempt is pending.
  // The original request must remain immutable and the extra two units must survive.
  await page.evaluate(()=>{
   const rows=JSON.parse(localStorage.getItem('dop_remote_guest_cart')!);
   rows[0].qty=4;localStorage.setItem('dop_remote_guest_cart',JSON.stringify(rows));
  });
  await signIn(page);
  if (process.env.V1_LAYOUT_SHOTS) await page.screenshot({path:process.env.V1_LAYOUT_SHOTS+'/guest-pending-'+mode+'.png',animations:'disabled'});
  expect(s.cartWrites).toHaveLength(0);
  expect(s.guestPosts).toHaveLength(1);
  expect((await getGuest(page))[0].qty).toBe(4);
  await page.goto('/cart?ui=v1');
  await expect(page.getByRole('group',{name:'Số lượng '+product.name}).locator('output')).toHaveText('3');
  await page.goto('/checkout?ui=v1');
  await expect(page.getByRole('button',{name:'Kiểm tra lại đơn',exact:true})).toBeVisible();
  expect(s.guestPosts).toHaveLength(1);
  await page.reload();
  await expect(page.getByRole('button',{name:'Kiểm tra lại đơn',exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Kiểm tra lại đơn',exact:true}).click();
  const success=mode==='committed'||mode==='not-committed';
  if(success)await expect(page.getByRole('heading',{name:'Đã nhận đơn của bạn!'})).toBeVisible();
  else await expect(page.locator('.guest-checkout-success').getByRole('alert')).toContainText(mode==='cancelled'?'đã bị hủy':'đã hết');
  expect(s.guestPosts).toHaveLength(2);expect(s.guestPosts[0]).toEqual(s.guestPosts[1]);
  expect(s.orders).toHaveLength(mode==='rejected'?0:1);
  expect(s.guestQuotes).toHaveLength(1); // Never quote the signed-in basket as a guest.
  expect(s.cartWrites).toHaveLength(0);
  expect((await getGuest(page)).map((r:any)=>[r.productId,r.qty,r.checked])).toEqual([[sku,success?2:4,true],[other,1,false]]);
  await expect(page.getByRole('button',{name:'Chuyển món còn lại vào giỏ'})).toBeVisible();
  await page.getByRole('button',{name:'Chuyển món còn lại vào giỏ'}).click();
  await expect(page).toHaveURL(/\/cart/);
  await expect(page.getByRole('group',{name:'Số lượng '+product.name}).locator('output')).toHaveText(success?'5':'7');
  expect(s.cart.find(r=>r.productId===accountOnly)?.quantity).toBe(1);
  expect(s.cart.find(r=>r.productId===other)?.quantity).toBe(1);
  await expect(page.getByRole('checkbox',{name:new RegExp(extra.name)})).not.toBeChecked();
  expect(await getGuest(page)).toEqual([]);
  expect(s.guestPosts).toHaveLength(2);
 });
}

test('V1 can defer residual guest transfer and recover it from cart after reload',async({page})=>{
 const s=await fixture(page,'committed');
 await page.goto('/checkout?ui=v1');
 await page.getByRole('button',{name:'Xác nhận đặt hàng',exact:true}).click();
 await expect(page.getByText('Chưa xác nhận được kết quả.',{exact:false})).toBeVisible();
 await signIn(page);
 await page.getByRole('button',{name:'Kiểm tra lại đơn',exact:true}).click();
 await expect(page.getByRole('heading',{name:'Đã nhận đơn của bạn!'})).toBeVisible();
 await page.getByRole('button',{name:'Giữ món ở giỏ khách'}).click();
 await expect(page).toHaveURL(/\/cart/);
 expect(s.cartWrites).toHaveLength(0);
 await expect(page.getByRole('link',{name:'Kiểm tra giỏ khách'})).toBeVisible();
 await page.goto('/checkout?ui=v1');
 await expect(page.getByRole('heading',{name:'Thông tin giao hàng'})).toBeVisible(); // Ordinary account checkout not blocked.
 await expect(page.getByRole('heading',{name:'Đã nhận đơn của bạn!'})).toHaveCount(0);
 await page.goto('/cart?ui=v1');
 await page.getByRole('link',{name:'Kiểm tra giỏ khách'}).click();
 await expect(page.getByRole('heading',{name:'Đã nhận đơn của bạn!'})).toBeVisible();
 await page.getByRole('button',{name:'Chuyển món còn lại vào giỏ'}).click();
 await expect(page).toHaveURL(/\/cart/);
 expect(s.cart.find(r=>r.productId===sku)?.quantity).toBe(3);
 expect(s.cart.find(r=>r.productId===other)?.quantity).toBe(1);
 expect(await getGuest(page)).toEqual([]);
});
for(const failure of ['before','after','partial'] as const){
 test('V1 explicit guest transfer '+failure+' preserves quantities and never adds twice',async({page})=>{
  const s=await fixture(page,'committed');
  await page.goto('/checkout?ui=v1');
  await page.getByRole('button',{name:'Xác nhận đặt hàng',exact:true}).click();
  await expect(page.getByText('Chưa xác nhận được kết quả.',{exact:false})).toBeVisible();
  await page.evaluate(()=>{
   const rows=JSON.parse(localStorage.getItem('dop_remote_guest_cart')!);rows[0].qty=4;
   localStorage.setItem('dop_remote_guest_cart',JSON.stringify(rows));
  });
  await signIn(page);
  await page.getByRole('button',{name:'Kiểm tra lại đơn',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Đã nhận đơn của bạn!'})).toBeVisible();
  if(failure==='partial')s.stock=4;
  else s.transferFailure=failure;
  await page.getByRole('button',{name:'Chuyển món còn lại vào giỏ'}).click();
  if(failure==='after'){
   await expect(page).toHaveURL(/\/cart/);
   expect(s.cart.find(r=>r.productId===sku)?.quantity).toBe(5);
   expect(s.cartWrites.filter(x=>x.id===sku)).toHaveLength(2);
   expect(new Set(s.cartWrites.filter(x=>x.id===sku).map(x=>x.requestId)).size).toBe(1);
   expect(await getGuest(page)).toEqual([]);
  }else if(failure==='partial'){
   await expect(page.getByText('Một số món chưa chuyển được.',{exact:false})).toBeVisible();
   expect(s.cart.find(r=>r.productId===sku)?.quantity).toBe(4);
   expect((await getGuest(page)).map((r:any)=>[r.productId,r.qty])).toEqual([[sku,1]]);
  }else{
   await expect(page.getByText('Chưa xác nhận được lần chuyển giỏ trước.',{exact:false}).first()).toBeVisible();
   expect(s.cart.find(r=>r.productId===sku)?.quantity).toBe(3);
   expect(s.cartWrites.filter(x=>x.id===sku)).toHaveLength(2);
   expect((await getGuest(page))[0].qty).toBe(2);
   s.transferFailure='';
   await page.getByRole('button',{name:'Chuyển món còn lại vào giỏ'}).click();
   await expect(page).toHaveURL(/\/cart/);
   expect(s.cart.find(r=>r.productId===sku)?.quantity).toBe(5);
   expect(s.cartWrites.filter(x=>x.id===sku)).toHaveLength(3);
   expect(new Set(s.cartWrites.filter(x=>x.id===sku).map(x=>x.requestId)).size).toBe(1);
   expect(await getGuest(page)).toEqual([]);
  }
 });
}
test('ordinary V1 guest login still merges once and reviews existing account cart',async({page})=>{
 const s=await fixture(page,'not-committed');
 await page.goto('/login?redirect=/checkout&ui=v1');
 await page.locator('#auth-contact').fill('qa@example.test');await page.locator('#auth-pass').fill('fixture-password');
 await page.getByRole('button',{name:'Đăng nhập',exact:true}).last().click();
 await expect(page).toHaveURL(/\/cart/);
 expect(s.cart.find(x=>x.productId===sku)?.quantity).toBe(5);
 expect(s.cart.find(x=>x.productId===other)?.quantity).toBe(1);
 expect(s.cart.find(x=>x.productId===accountOnly)?.quantity).toBe(1);
 expect(await getGuest(page)).toEqual([]);
 expect(s.guestPosts).toHaveLength(0);
});

test('V1 recovered receipt retains status capability after login and reload; cancellation never shows COD',async({page})=>{
 const s=await fixture(page,'committed');
 await page.goto('/checkout?ui=v1');
 await page.getByRole('button',{name:'Xác nhận đặt hàng',exact:true}).click();
 await expect(page.getByText('Chưa xác nhận được kết quả.',{exact:false})).toBeVisible();
 await signIn(page);
 await page.getByRole('button',{name:'Kiểm tra lại đơn',exact:true}).click();
 await expect(page.getByRole('heading',{name:'Đã nhận đơn của bạn!'})).toBeVisible();
 const key=s.guestPosts[0].key;
 await expect.poll(()=>s.statusKeys.includes(key)).toBe(true);
 await page.reload();
 await expect(page.getByRole('heading',{name:'Đã nhận đơn của bạn!'})).toBeVisible();
 s.guestStatus='cancelled';
 await page.getByRole('button',{name:'Kiểm tra trạng thái',exact:true}).click();
 await expect(page.getByRole('heading',{name:'Đơn đã bị hủy'})).toBeVisible();
 await expect(page.getByText('Tổng thanh toán khi nhận:',{exact:false})).toHaveCount(0);
 expect(s.guestPosts).toHaveLength(2);expect(s.cartWrites).toHaveLength(0);
 expect(s.statusKeys.every(k=>k===key)).toBe(true);
 expect((await getGuest(page)).map((r:any)=>[r.productId,r.qty,r.checked])).toEqual([[other,1,false]]);
});

test('V1 guest oversold basket decreases one at a time in detail and cart, with explicit stock review',async({page})=>{
 await page.setViewportSize({width:390,height:844});
 const initial=guestRows.map(r=>r.productId===sku?{...r,qty:5}:r);
 const state=await fixture(page,'not-committed',initial);
 state.stock=2;
 await page.goto('/product?id='+sku+'&homeUnit='+unit+'&ui=v1');
 const detail=page.locator('.pdp25-mobile-basket');
 await expect(detail.locator('output')).toHaveText('5');
 await expect(page.locator('.pdp25-unavailable')).toContainText('vượt tồn kho');
 await expect(page.getByRole('button',{name:'Mua ngay',exact:true})).toBeDisabled();
 await expect(detail.getByRole('button',{name:'Tăng số lượng trong giỏ'})).toBeDisabled();
 await detail.getByRole('button',{name:'Giảm số lượng trong giỏ'}).click();
 await expect(detail.locator('output')).toHaveText('4');
 expect((await getGuest(page)).find((r:any)=>r.productId===sku).qty).toBe(4);
 await page.reload();
 await expect(detail.locator('output')).toHaveText('4');
 await page.goto('/cart?ui=v1');
 const cartQty=page.getByRole('group',{name:'Số lượng '+product.name,exact:true});
 await expect(cartQty.locator('output')).toHaveText('4');
 await cartQty.getByRole('button',{name:'Giảm số lượng '+product.name.toLowerCase()}).click();
 await expect(cartQty.locator('output')).toHaveText('3');
 await page.getByRole('button',{name:'Giảm còn 2',exact:true}).click();
 await expect(cartQty.locator('output')).toHaveText('2');
 await page.goto('/product?id='+sku+'&homeUnit='+unit+'&ui=v1');
 await expect(detail.locator('output')).toHaveText('2');
 await expect(page.getByRole('button',{name:'Mua ngay',exact:true})).toBeEnabled();
 await detail.getByRole('button',{name:'Giảm số lượng trong giỏ'}).click();
 await expect(detail.locator('output')).toHaveText('1');
 await detail.getByRole('button',{name:'Giảm số lượng trong giỏ'}).click();
 await expect(detail.getByRole('button',{name:'Thêm vào giỏ',exact:true})).toBeVisible();
 expect((await getGuest(page)).map((r:any)=>[r.productId,r.qty,r.checked])).toEqual([[other,1,false]]);
 expect(state.cartWrites).toEqual([]);
 expect(state.guestPosts).toEqual([]);
});


test('V1 guest checkout lost acknowledgement is reconciled from a different tab without re-adding purchased units',async({page})=>{
 const s=await fixture(page,'committed');
 await page.goto('/checkout?ui=v1');
 await page.getByRole('button',{name:'Xác nhận đặt hàng',exact:true}).click();
 await expect(page.getByText('Chưa xác nhận được kết quả.',{exact:false})).toBeVisible();
 const fence=await page.evaluate(()=>localStorage.getItem('dop_guest_checkout_fence_v1'));
 expect(fence).toBeTruthy();expect(fence).not.toContain(s.guestPosts[0].key);expect(fence).not.toContain('delivery');
 const otherTab=await page.context().newPage();
 try{
  await otherTab.goto('/login?redirect=/cart&ui=v1');
  await otherTab.locator('#auth-contact').fill('qa@example.test');
  await otherTab.locator('#auth-pass').fill('fixture-password');
  await otherTab.getByRole('button',{name:'Đăng nhập',exact:true}).last().click();
  await expect(otherTab).toHaveURL(url=>url.pathname==='/cart');
  expect(s.cartWrites).toHaveLength(0);
  await otherTab.getByRole('link',{name:'Kiểm tra đơn khách'}).click();
  await otherTab.getByRole('button',{name:'Đối soát đơn khách'}).click();
  await expect(otherTab.getByText('Đơn khách đã được ghi nhận.',{exact:false})).toBeVisible();
  expect((await getGuest(otherTab)).map((r:any)=>[r.productId,r.qty])).toEqual([[other,1]]);
  await otherTab.getByRole('button',{name:'Chuyển món còn lại vào giỏ'}).click();
  await expect(otherTab).toHaveURL(url=>url.pathname==='/cart');
  expect(s.cart.find(r=>r.productId===sku)?.quantity).toBe(3);
  expect(s.cart.find(r=>r.productId===other)?.quantity).toBe(1);
  expect(s.guestPosts).toHaveLength(1);
 }finally{await otherTab.close();}
});

test('V1 pending cart claim follows the basket to a new tab and replays only the original request',async({page})=>{
 const s=await fixture(page,'not-committed');s.transferFailure='after-all';
 await page.goto('/login?redirect=/cart&ui=v1');
 await page.locator('#auth-contact').fill('qa@example.test');await page.locator('#auth-pass').fill('fixture-password');
 await page.getByRole('button',{name:'Đăng nhập',exact:true}).last().click();
 await expect(page).toHaveURL(url=>url.pathname==='/cart');
 await expect(page.getByRole('link',{name:'Kiểm tra giỏ khách'})).toBeVisible();
 await expect.poll(()=>s.cart.find(r=>r.productId===sku)?.quantity).toBe(5);
 expect((await getGuest(page))[0].qty).toBe(2);
 const otherTab=await page.context().newPage();
 try{
   await otherTab.goto('/cart?ui=v1');
   await expect(otherTab.getByRole('link',{name:'Kiểm tra giỏ khách'})).toBeVisible();
   s.transferFailure='';
   await otherTab.getByRole('link',{name:'Kiểm tra giỏ khách'}).click();
   await otherTab.getByRole('button',{name:'Chuyển món còn lại vào giỏ'}).click();
   await expect(otherTab).toHaveURL(url=>url.pathname==='/cart');
   expect(s.cart.find(r=>r.productId===sku)?.quantity).toBe(5);
   expect(new Set(s.cartWrites.filter(x=>x.id===sku).map(x=>x.requestId)).size).toBe(1);
   expect(await getGuest(otherTab)).toEqual([]);
 }finally{await otherTab.close();}
});

test('V1 interrupted last guest consumption can finish the marker even when no guest lines remain',async({page})=>{
 const s=await fixture(page,'not-committed',[guestRows[0]]);s.transferFailure='after-all';
 await page.goto('/login?redirect=/cart&ui=v1');
 await page.locator('#auth-contact').fill('qa@example.test');await page.locator('#auth-pass').fill('fixture-password');
 await page.getByRole('button',{name:'Đăng nhập',exact:true}).last().click();
 await expect(page).toHaveURL(url=>url.pathname==='/cart');
 await expect(page.getByRole('link',{name:'Kiểm tra giỏ khách'})).toBeVisible();
 await expect.poll(()=>s.cart.find(r=>r.productId===sku)?.quantity).toBe(5);
 await page.evaluate(()=>{
   const key='dop_guest_cart_claim_v1',pending=JSON.parse(localStorage.getItem(key)!);
   pending.after='[]';localStorage.setItem(key,JSON.stringify(pending));
   localStorage.setItem('dop_remote_guest_cart','[]');
 });
 s.transferFailure='';
 const otherTab=await page.context().newPage();
 try{
   await otherTab.goto('/cart?ui=v1');await otherTab.getByRole('link',{name:'Kiểm tra giỏ khách'}).click();
   await otherTab.getByRole('button',{name:'Chuyển món còn lại vào giỏ'}).click();
   await expect(otherTab).toHaveURL(url=>url.pathname==='/cart');
   expect(s.cart.find(r=>r.productId===sku)?.quantity).toBe(5);
   expect(await otherTab.evaluate(()=>localStorage.getItem('dop_guest_cart_claim_v1'))).toBeNull();
   expect(await getGuest(otherTab)).toEqual([]);
 }finally{await otherTab.close();}
});
