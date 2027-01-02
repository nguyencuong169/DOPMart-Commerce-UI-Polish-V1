import { expect, test, type BrowserContext, type Page } from '@playwright/test';

const single = { id: 'single', name: 'Lon 250 ml', multiplier: 1, price: 12500, isDefault: true };
const pack = { id: 'pack', name: 'Lốc 6 lon', multiplier: 6, price: 70000 };
const product = {
  id: 'cart-review-drink', name: 'Nước tăng lực QA', price: single.price,
  unit: single.name, category: 'drinks', active: true, units: [single, pack],
};
const basketKey = 'dop_remote_guest_cart';
const guestLine = (unit: typeof pack, qty: number, stock: number) => ({
  id: `${product.id}:${unit.id}`, productId: product.id, unitId: unit.id,
  unitName: unit.name, unitMultiplier: unit.multiplier, unitPrice: unit.price,
  qty, stock, checked: true,
});
const pay = (page: Page) => page.locator('#cart-view').getByRole('button', { name: /^Thanh toán/ });

async function seedGuest(page: Page, lines: ReturnType<typeof guestLine>[]) {
  await page.addInitScript(({ key, lines }) => {
    if (!sessionStorage.getItem('cart-review-seeded')) {
      localStorage.setItem(key, JSON.stringify(lines));
      sessionStorage.setItem('cart-review-seeded', '1');
    }
  }, { key: basketKey, lines });
}

async function mockCart(context: BrowserContext, stock: number, account?: { quantity: number; writes: number[] }) {
  const quotes: { lines: { productId: string; unitId: string; quantity: number }[] }[] = [];
  const listed = { ...product, inventory: { quantity: stock, availableQuantity: stock } };
  await context.route('**/api/**', async route => {
    const path = new URL(route.request().url()).pathname;
    if (account && path === '/api/commerce/profile')
      return route.fulfill({ json: { id: 'cart-review', name: 'QA', phone: '0900000000' } });
    if (account && path === '/api/commerce/cart')
      return route.fulfill({ json: [{ productId: product.id, unitId: single.id, unitName: single.name,
        unitPrice: single.price, unitMultiplier: 1, quantity: account.quantity, availableUnitStock: stock, product: listed }] });
    if (account && path === '/api/commerce/cart/' + product.id && route.request().method() === 'PUT') {
      const { quantity } = route.request().postDataJSON();
      account.writes.push(quantity);
      await new Promise(resolve => setTimeout(resolve, 150));
      account.quantity = quantity;
      return route.fulfill({ json: { ok: true } });
    }
    if (path === '/api/commerce/guest/quote') {
      const request=route.request().postDataJSON() as typeof quotes[number];
      quotes.push(request);
      const items=request.lines.map(line=>{
        const unit=product.units.find(unit=>unit.id===line.unitId)!;
        return {...line,name:product.name,unitName:unit.name,unitPrice:unit.price};
      });
      const subtotal=items.reduce((n,item)=>n+item.unitPrice*item.quantity,0);
      return route.fulfill({ json: { subtotal, shippingFee:0, total:subtotal, reviewToken:'mock', items } });
    }
    return route.fulfill({ json: path === '/api/products' ? [listed] : [] });
  });
  return quotes;
}

test('removing a guest item in one tab clears it before checkout in another', async ({ page, context }) => {
  const quotes = await mockCart(context, 12);
  await seedGuest(page, [guestLine(single, 2, 12)]);
  await page.goto('/cart?ui=v1');
  await expect(pay(page)).toBeEnabled();
  const otherTab = await context.newPage();
  await otherTab.goto('/cart?ui=v1');
  await expect(pay(otherTab)).toBeEnabled();
  await page.getByRole('button', { name: 'Xóa ' + product.name, exact: true }).click();
  await expect(otherTab.getByRole('heading', { name: /Giỏ hàng đang trống/ })).toBeVisible();
  await expect(pay(otherTab)).toHaveCount(0);
  await otherTab.goto('/checkout?ui=v1');
  await expect(otherTab.getByRole('button', { name: 'Xác nhận đặt hàng' })).toHaveCount(0);
  expect(quotes).toHaveLength(0);
});

test('guest confirmation rechecks saved quantities before sending a new order', async ({ page, context }) => {
  const quotes = await mockCart(context, 12);
  let ordersSent = 0;
  page.on('request', request => {
    if (new URL(request.url()).pathname === '/api/commerce/guest/checkout') ordersSent++;
  });
  await seedGuest(page, [guestLine(single, 2, 12)]);
  await page.goto('/cart?ui=v1');
  await pay(page).click();
  const confirm = page.getByRole('button', { name: 'Xác nhận đặt hàng', exact: true });
  await expect(confirm).toBeEnabled();
  // Model a storage update immediately before confirm, before a storage event can run.
  await confirm.evaluate((button: HTMLButtonElement, key) => {
    localStorage.removeItem(key);
    button.click();
  }, basketKey);
  await expect(confirm).toHaveCount(0);
  expect(quotes).toHaveLength(1);
  expect(ordersSent).toBe(0);
});

test('guest quantity can increase after restock and survives reload', async ({ page, context }) => {
  await page.setViewportSize({width:390,height:844});
  const quotes = await mockCart(context, 12);
  await seedGuest(page, [guestLine(single, 2, 2)]);
  await page.goto('/cart?ui=v1');
  const row = page.locator('.cart25-row');
  await row.getByRole('button', { name: /^Tăng/ }).click();
  await expect(row.locator('output')).toHaveText('3');
  await expect(row.locator('.cart25-mobile-price small')).toHaveText('12.500đ × 3 =');
  await expect(row.locator('.cart25-mobile-price strong')).toHaveText('37.500đ');
  await page.reload();
  await expect(row.locator('output')).toHaveText('3');
  await pay(page).click();
  await expect.poll(() => quotes.at(-1)?.lines).toEqual([{ productId: product.id, unitId: single.id, quantity: 3 }]);
});

test('oversold quantities stay visible with a correction next to the blocked checkout', async ({ page, context }) => {
  await page.setViewportSize({width:320,height:700});
  await mockCart(context, 3);
  await seedGuest(page, [guestLine(single, 5, 10)]);
  await page.goto('/cart?ui=v1');
  const row = page.locator('.cart25-row');
  await expect(row.locator('output')).toHaveText('5');
  await expect(row.getByText('Đã chọn 5 · Còn 3 Lon 250 ml')).toBeVisible();
  await expect(row.locator('.cart25-mobile-price strong')).toHaveCount(0);
  const rail = page.locator('#cart-view .purchase-action-bar');
  await expect(rail.getByRole('alert')).toBeInViewport({ ratio: 1 });
  await expect(rail.locator('.purchase-rail-amount')).toContainText('Chờ cập nhật');
  await expect(pay(page)).toBeDisabled();
  await row.getByRole('button', { name: 'Giảm còn 3', exact: true }).click();
  await expect(row.locator('output')).toHaveText('3');
  await expect(rail.locator('.purchase-rail-amount')).toContainText('37.500đ');
  await expect(row.locator('.cart25-mobile-price strong')).toHaveText('37.500đ');
  await expect(pay(page)).toBeEnabled();
});

test('packs and singles share the cart limit while selected-only checkout stays independent', async ({ page, context }) => {
  const quotes = await mockCart(context, 7);
  await seedGuest(page, [guestLine(single, 1, 7), guestLine(pack, 1, 1)]);
  await page.goto('/cart?ui=v1');
  const singles = page.locator('.cart25-row').filter({ hasText: single.name });
  const packs = page.locator('.cart25-row').filter({ hasText: pack.name });
  const increase = singles.getByRole('button', { name: /^Tăng/ });
  await expect(increase).toBeDisabled();
  await expect(singles.getByText('Dùng chung tồn kho với quy cách trong giỏ.')).toBeVisible();
  await expect(pay(page)).toBeEnabled();
  await packs.getByRole('checkbox').uncheck();
  await expect(pay(page)).toBeEnabled();
  await expect(increase).toBeDisabled(); // unchecking affects the quote, not the physical draft limit
  await packs.getByRole('button',{name:'Xóa '+product.name+' · '+pack.name,exact:true}).click();
  await expect(increase).toBeEnabled();
  await increase.click();
  await expect(singles.locator('output')).toHaveText('2');
  await pay(page).click();
  await expect.poll(() => quotes.at(-1)?.lines).toEqual([{ productId: product.id, unitId: single.id, quantity: 2 }]);
});

test('keyboard focus stays on the quantity control after server acknowledgement', async ({ page, context }) => {
  const account = { quantity: 2, writes: [] as number[] };
  await mockCart(context, 4, account);
  await page.addInitScript(() => localStorage.setItem('dop_customer_access_token', 'cart-review-fixture'));
  await page.goto('/cart?ui=v1');
  const group = page.getByRole('group', { name: 'Số lượng ' + product.name });
  const increase = group.getByRole('button', { name: /^Tăng/ });
  await expect(increase).toBeEnabled();
  await increase.focus();
  await page.keyboard.press('Enter');
  await expect(group.locator('output')).toHaveText('3');
  await expect(increase).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(group.locator('output')).toHaveText('4');
  await expect(increase).toBeDisabled();
  await expect(group).toBeFocused();
  expect(account.writes).toEqual([3, 4]);
});

test('guest cart uses the current price, and reconnect reviews a removed sale unit', async ({ page, context }) => {
  let listed = { ...product, units: [single, {...pack,price:72000}], inventory: {quantity:12,availableQuantity:12} };
  await context.route('**/api/**', route => route.fulfill({json:new URL(route.request().url()).pathname==='/api/products'?[listed]:[]}));
  await seedGuest(page,[guestLine(pack,1,2)]);
  await page.goto('/cart?ui=v1');
  await expect(page.locator('.purchase-rail-amount')).toContainText('72.000đ');
  listed={...listed,units:[single,{...pack,price:72000,name:'Lốc 10 lon',multiplier:10}]};
  await page.evaluate(()=>window.dispatchEvent(new Event('online')));
  const updated=page.locator('.cart25-row').filter({hasText:'Lốc 10 lon'});
  await expect(updated).toBeVisible();
  await expect(updated.getByRole('button',{name:/^Tăng/})).toBeDisabled();
  listed={...listed,units:[single]};
  await page.evaluate(()=>window.dispatchEvent(new Event('online')));
  await expect(page.getByRole('region',{name:'Sản phẩm không khả dụng'})).toContainText(product.name);
  await expect(pay(page)).toHaveCount(0);
  expect(await page.evaluate(key=>JSON.parse(localStorage.getItem(key)||'[]')[0].qty,basketKey)).toBe(1);
});

test('undo restores the original unchecked guest selection', async ({page,context}) => {
  await mockCart(context,12);
  await seedGuest(page,[{...guestLine(single,2,12),checked:false},guestLine(pack,1,2)]);
  await page.goto('/cart?ui=v1');
  const row=page.locator('.cart25-row').filter({hasText:single.name});
  await expect(row.getByRole('checkbox')).not.toBeChecked();
  await row.getByRole('button',{name:/^Xóa/}).click();
  await expect(row).toHaveCount(0);
  await page.getByRole('button',{name:'Hoàn tác'}).click();
  await expect(row).toHaveCount(1);
  await expect(row.getByRole('checkbox')).not.toBeChecked();
  await expect(page.locator('.purchase-rail-amount')).toContainText('70.000đ');
});

test('V1 guest cart keeps visible draft but locks increases and checkout when catalog cannot be verified',async({page,context})=>{
 let phase:'ready'|'failed'|'updated'='ready',reads=0;
 const extra={...product,id:'other-product',name:'Snack kiểm thử',category:'snacks',inventory:{quantity:12,availableQuantity:12}};
 await context.route('**/api/**',route=>{
  const path=new URL(route.request().url()).pathname;
  if(path==='/api/products'){
   reads++;
   if(phase==='failed')return route.fulfill({status:503,json:{message:'Unavailable'}});
   return route.fulfill({json:[{...product,inventory:{quantity:12,availableQuantity:12},units:product.units.map(u=>u.id===single.id&&phase==='updated'?{...u,price:15000}:u)},extra]});
  }
  return route.fulfill({json:[]});
 });
 await seedGuest(page,[guestLine(single,2,12)]);
 await page.goto('/cart?ui=v1');
 const row=page.locator('.cart25-row'),plus=row.getByRole('button',{name:'Tăng số lượng '+product.name.toLowerCase()}),minus=row.getByRole('button',{name:'Giảm số lượng '+product.name.toLowerCase()});
 await expect(pay(page)).toBeEnabled();
 await expect(plus).toBeEnabled();
 const prior=reads;phase='failed';
 await page.evaluate(()=>window.dispatchEvent(new Event('online')));
 await expect.poll(()=>reads).toBeGreaterThan(prior);
 await expect(pay(page)).toBeDisabled();
 await expect(plus).toBeDisabled();
 await expect(minus).toBeEnabled();
 const search=page.getByRole('searchbox',{name:'Tìm sản phẩm'});
 await search.click();await search.fill('Snack kiểm thử');
 await expect(page.locator('.v1-search-result-row').filter({hasText:'Snack kiểm thử'}).locator('.v1-search-quick-add')).toBeDisabled();
 await page.keyboard.press('Escape');
 const shelfCard=page.locator('.commerce224-cross-sell .commerce-product-card').first();
 await shelfCard.locator('.cart-add-btn').first().click();
 const picker=shelfCard.getByRole('dialog',{name:/Chọn quy cách/});
 await expect(picker).toBeVisible();
 await expect(picker.locator('.card-unit-option .cart-add-btn')).toHaveCount(2);
 for(const control of await picker.locator('.card-unit-option .cart-add-btn').all())await expect(control).toBeDisabled();
 await page.keyboard.press('Escape');
 await expect(picker).toHaveCount(0);
 await minus.click();
 await expect(row.locator('output')).toHaveText('1');
 phase='updated';
 await page.evaluate(()=>window.dispatchEvent(new Event('online')));
 await expect(pay(page)).toBeEnabled();
 await expect(row.locator('.cart25-line-total')).toHaveText('15.000đ');
});

test('V1 guest select all applies only to available rows without reselecting the unavailable line',async({page,context})=>{
 const missing={...guestLine(single,1,12),id:'archived:single',productId:'archived',checked:false};
 await mockCart(context,12);
 await seedGuest(page,[guestLine(single,2,12),missing]);
 await page.goto('/cart?ui=v1');
 const all=page.getByRole('checkbox',{name:'Chọn tất cả (1)'});
 const item=page.locator('.cart25-row').getByRole('checkbox');
 const unavailable=page.locator('.cart-unavailable').getByRole('checkbox');
 await expect(all).toBeChecked();await expect(unavailable).not.toBeChecked();
 // Controlled Reka state commits after the guest lock; assert the acknowledged UI state.
 await all.click(); await expect(all).not.toBeChecked();
 await expect(item).not.toBeChecked();await expect(unavailable).not.toBeChecked();
 await all.click(); await expect(all).toBeChecked();
 await expect(item).toBeChecked();await expect(unavailable).not.toBeChecked();
 await expect(pay(page)).toBeEnabled();
});

test('V1 guest cart real offline disables checkout and increments, but permits removing draft',async({page,context})=>{
 await mockCart(context,12);
 await seedGuest(page,[guestLine(single,2,12)]);
 await page.goto('/cart?ui=v1');await expect(pay(page)).toBeEnabled();
 const row=page.locator('.cart25-row'),plus=row.getByRole('button',{name:'Tăng số lượng '+product.name.toLowerCase()});
 await context.setOffline(true);
 await expect(page.locator('.cart-offer-freshness')).toContainText('Mất kết nối');
 await expect(plus).toBeDisabled();await expect(pay(page)).toBeDisabled();
 await expect(row.getByRole('button',{name:'Xóa '+product.name})).toBeEnabled();
 await context.setOffline(false);
 await expect(pay(page)).toBeEnabled();await expect(plus).toBeEnabled();
});

for (const width of [320,390,768,1440]) test('V1 cart stock hint and last decrement undo '+width, async ({page,context},testInfo)=>{
  await page.setViewportSize({width,height:900});
  await mockCart(context,2);
  await seedGuest(page,[{...guestLine(single,1,2),checked:false}]);
  await page.goto('/cart?ui=v1');
  const row=page.locator('.cart25-row');
  const group=row.getByRole('group',{name:'Số lượng '+product.name});
  const plus=group.getByRole('button',{name:/^Tăng/});
  const minus=group.getByRole('button',{name:/^Giảm/});
  const hint=row.locator('.cart25-quantity-hint');
  await expect(plus).toBeEnabled();
  await expect(hint).toHaveText('Còn 2 trong kho');
  await page.evaluate(()=>document.fonts.ready);
  const before=await group.boundingBox();
  await plus.click();
  await expect(group.locator('output')).toHaveText('2');
  await expect(plus).toBeDisabled();
  await expect(hint).toBeVisible();
  await expect(group).toHaveAccessibleDescription('Kho chỉ còn 2');
  await expect(plus).toHaveCSS('opacity','1');
  await expect(plus).toHaveAttribute('title','Kho chỉ còn 2');
  const after=await group.boundingBox();
  expect(Math.abs(after!.y-before!.y)).toBeLessThanOrEqual(1);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
  if(process.env.SMART_SHOTS)await row.screenshot({path:testInfo.outputPath('limit-'+width+'.png'),animations:'disabled'});
  await minus.click();
  await expect(plus).toBeEnabled();
  await expect(hint).toHaveText('Còn 2 trong kho');
  await expect(minus).toHaveAccessibleName(/Giảm về 0 và xóa/);
  await minus.press('Enter');
  await expect(row).toHaveCount(0);
  await page.getByRole('button',{name:'Hoàn tác',exact:true}).click();
  await expect(group.locator('output')).toHaveText('1');
  await expect(row.getByRole('checkbox')).not.toBeChecked();
  expect(await page.evaluate(k=>JSON.parse(localStorage.getItem(k) || '[]'),basketKey))
    .toMatchObject([{unitId:single.id,qty:1,checked:false}]);
});

test('V1 cart distinguishes the 99 per-line cap from physical stock',async({page,context})=>{
  await mockCart(context,150);
  await seedGuest(page,[guestLine(single,99,150)]);
  await page.goto('/cart?ui=v1');
  const row=page.locator('.cart25-row');
  await expect(row.getByRole('button',{name:/^Tăng/})).toBeDisabled();
  await expect(row.locator('.cart25-quantity-hint')).toHaveText('Tối đa 99');
});

test('V1 cart Form UI checkboxes expose mixed selection and preserve unavailable-line intent', async ({page,context})=>{
 const missing={...guestLine(single,1,12),id:'archived:single',productId:'archived',checked:false};
 await mockCart(context,12);
 await seedGuest(page,[guestLine(single,2,12),{...guestLine(pack,1,12),checked:false},missing]);
 await page.goto('/cart?ui=v1');
 const all=page.getByRole('checkbox',{name:'Chọn tất cả (2)'});
 const unavailable=page.locator('.cart-unavailable').getByRole('checkbox');
 await expect(all).toBeVisible(); await expect(all).toHaveAttribute('data-state','indeterminate');
 await expect(all).toHaveAttribute('aria-checked','mixed');
 await expect(unavailable).toHaveAttribute('data-state','unchecked');
 await all.focus(); await page.keyboard.press('Space');
 await expect(all).toBeChecked();
 await expect(page.locator('.cart25-row').getByRole('checkbox').nth(1)).toBeChecked();
 await expect(unavailable).not.toBeChecked();
 await unavailable.focus(); await page.keyboard.press('Space');
 await expect(unavailable).toBeChecked();
 await all.focus(); await page.keyboard.press('Space');
 await expect(all).not.toBeChecked(); await expect(unavailable).toBeChecked();
 await expect(pay(page)).toBeDisabled();
 await page.reload(); await expect(unavailable).toBeChecked();
 await expect(all).not.toBeChecked();
});

test('V1 checkout CTA keeps readable foreground and background throughout selection change', async ({page,context})=>{
 await mockCart(context,12);
 await seedGuest(page,[{...guestLine(single,2,12),checked:false}]);
 await page.setViewportSize({width:390,height:900});
 await page.goto('/cart?ui=v1');
 await expect(pay(page)).toBeDisabled();
 const row=page.locator('.cart25-row').getByRole('checkbox');
 await expect(row).not.toBeChecked();
 const samples=await page.evaluate(async()=>{
  const btn=document.querySelector<HTMLButtonElement>('#cart-view .purchase-action-bar .purchase-btn-primary')!;
  const checkbox=document.querySelector<HTMLInputElement>('#cart-view .cart25-row input[type="checkbox"]')!;
  const canvas=document.createElement('canvas');canvas.width=canvas.height=1;const ctx=canvas.getContext('2d',{willReadFrequently:true})!;
  const lum=(color:string)=>{ctx.clearRect(0,0,1,1);ctx.fillStyle=color;ctx.fillRect(0,0,1,1);return [...ctx.getImageData(0,0,1,1).data].slice(0,3).map(v=>v/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((sum,v,i)=>sum+v*[.2126,.7152,.0722][i]!,0);};
  const ratios:number[]=[];checkbox.click();
  const until=performance.now()+350;
  do {
    await new Promise<void>(resolve=>requestAnimationFrame(()=>resolve()));
    if(!btn.disabled){const style=getComputedStyle(btn),x=lum(style.color),y=lum(style.backgroundColor);ratios.push((Math.max(x,y)+.05)/(Math.min(x,y)+.05));}
  }while(performance.now()<until);
  return ratios;
 });
 await expect(pay(page)).toBeEnabled();
 expect(samples.length).toBeGreaterThan(0);
 expect(Math.min(...samples)).toBeGreaterThanOrEqual(4.5);
});

// CART-01. Reuse the exact sale-unit and stock fixtures above, with distinct
// authenticated account IDs and a server cart that never receives checkbox writes.
const cart01Stocked = {...product,inventory:{quantity:50,availableQuantity:50}};
const cart01Product=(id:string,name:string,price:number,oldPrice?:number,category='snacks')=>({
  ...cart01Stocked,id,name,category,price,oldPrice,unit:'Gói',
  units:[{...single,name:'Gói',price,oldPrice}],
});
const cart01Line=(p:typeof cart01Stocked,unit:typeof single|typeof pack=p.units[0],quantity=1)=>({
  productId:p.id,unitId:unit.id,unitName:unit.name,unitMultiplier:unit.multiplier,
  unitPrice:unit.price,quantity,availableUnitStock:Math.floor(50/unit.multiplier),product:p,
});
async function cart01Account(context:BrowserContext,listed:typeof cart01Stocked[],initial:ReturnType<typeof cart01Line>[],options:{voucher?:boolean;profileDown?:()=>boolean}={}){
  const writes:string[]=[];
  let rows=initial;
  const offer={code:'CARTQA10',kind:'percent',value:10,minimum:10000,status:'available',endsAt:null,saved:true};
  await context.route('**/api/**',async route=>{
    const path=new URL(route.request().url()).pathname,method=route.request().method();
    if(path==='/api/commerce/profile'){
      if(options.profileDown?.())return route.fulfill({status:503,json:{}});
      return route.fulfill({json:{id:route.request().headers().authorization==='Bearer cart-01-b'?'cart-01-b':'cart-01-a',name:'QA'}});
    }
    if(path==='/api/commerce/cart')return route.fulfill({json:rows});
    if(path.startsWith('/api/commerce/cart/')&&method==='PUT'){
      const {quantity,unitId}=route.request().postDataJSON();
      const id=decodeURIComponent(path.slice('/api/commerce/cart/'.length));
      writes.push(id+':'+unitId+':'+quantity);
      rows=rows.flatMap(row=>row.productId===id&&row.unitId===unitId
        ? quantity?[{...row,quantity}]:[]:[row]);
      return route.fulfill({json:{ok:true}});
    }
    return route.fulfill({json:path==='/api/products'?listed:
      path==='/api/commerce/saved-vouchers'&&options.voucher?[{promotionCode:offer.code}]:
      path==='/api/commerce/voucher-catalog'?{offers:options.voucher?[offer]:[]}:
      path==='/api/promotions'&&options.voucher?[offer]:[]});
  });
  return {writes,replaceRows:(next:typeof rows)=>{rows=next}};
}
async function cart01Login(page:Page){
  await page.addInitScript(()=>{if(!localStorage.getItem('dop_customer_access_token'))localStorage.setItem('dop_customer_access_token','cart-01-a')});
  await page.goto('/cart?ui=v1');
  // Wait for the verified basket before checking voucher or selection behavior.
  await expect(pay(page)).toBeEnabled({timeout:20000});
}

for(const width of [390,1440]) test('CART-01A exact selection survives reload and all deselection '+width,async({page,context})=>{
  await page.setViewportSize({width,height:900});
  const state=await cart01Account(context,[cart01Stocked],[cart01Line(cart01Stocked,single,2),cart01Line(cart01Stocked,pack)]);
  await cart01Login(page);
  const singleRow=page.locator('.cart25-row').filter({hasText:single.name}),packRow=page.locator('.cart25-row').filter({hasText:pack.name});
  await expect(pay(page)).toBeEnabled();
  await packRow.getByRole('checkbox').uncheck();
  await expect(page.locator('.purchase-rail-amount')).toContainText('25.000đ');
  await page.reload();
  await expect(singleRow.getByRole('checkbox')).toBeChecked();await expect(packRow.getByRole('checkbox')).not.toBeChecked();
  await expect(page.locator('.purchase-rail-amount')).toContainText('25.000đ');
  await singleRow.getByRole('button',{name:/^Tăng/}).click();
  await expect(page.locator('.purchase-rail-amount')).toContainText('37.500đ');
  await page.reload();
  await expect(packRow.getByRole('checkbox')).not.toBeChecked();
  await expect(singleRow.locator('output')).toHaveText('3');
  await singleRow.getByRole('checkbox').uncheck();
  await page.reload();
  await expect(singleRow.getByRole('checkbox')).not.toBeChecked();await expect(packRow.getByRole('checkbox')).not.toBeChecked();
  await expect(pay(page)).toBeDisabled();
  expect(state.writes).toEqual([product.id+':'+single.id+':3']);
});

test('CART-01A scope exact selection to one verified account and tab, recover delayed profile',async({page,context})=>{
  let profileDown=false;
  const state=await cart01Account(context,[cart01Stocked],[cart01Line(cart01Stocked,single),cart01Line(cart01Stocked,pack)],{profileDown:()=>profileDown});
  await cart01Login(page);
  const packRow=page.locator('.cart25-row').filter({hasText:pack.name});
  await expect(pay(page)).toBeEnabled();await packRow.getByRole('checkbox').uncheck();
  const tab=await context.newPage();await tab.goto('/cart?ui=v1');
  await expect(tab.locator('.cart25-row').filter({hasText:pack.name}).getByRole('checkbox')).toBeChecked();
  await tab.close();
  profileDown=true;
  await page.reload();
  await expect(page.getByText('Chưa xác nhận được tài khoản để khôi phục lựa chọn giỏ hàng.')).toBeVisible();
  await expect(pay(page)).toBeDisabled();
  profileDown=false;
  await page.getByRole('button',{name:'Thử lại',exact:true}).click();
  await expect(packRow.getByRole('checkbox')).not.toBeChecked();await expect(pay(page)).toBeEnabled();
  // New account gets its own default choice even with identical SKUs.
  const switcher=await context.newPage();await switcher.goto('/robots.txt');
  async function switchAccount(token:string){
    // The real storage listener owns the reload; a second manual reload races it.
    const profile=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/commerce/profile'&&r.request().headers().authorization==='Bearer '+token);
    await switcher.evaluate(value=>localStorage.setItem('dop_customer_access_token',value),token);
    await profile;
  }
  await switchAccount('cart-01-b');await expect(packRow.getByRole('checkbox')).toBeChecked();
  await switchAccount('cart-01-a');await expect(packRow.getByRole('checkbox')).not.toBeChecked();
  await switcher.close();
  // A confirmed removed row must not leave a stale exclusion on a later addition.
  state.replaceRows([cart01Line(cart01Stocked,single)]);
  await page.evaluate(()=>window.dispatchEvent(new Event('focus')));await expect(packRow).toHaveCount(0);
  state.replaceRows([cart01Line(cart01Stocked,single),cart01Line(cart01Stocked,pack)]);
  await page.evaluate(()=>window.dispatchEvent(new Event('focus')));await expect(packRow.getByRole('checkbox')).toBeChecked();
  expect(state.writes).toEqual([]);
});

for(const width of [390,1440]) test('CART-01B saved DOP voucher requires selected full-price item '+width,async({page,context})=>{
  await page.setViewportSize({width,height:900});
  const sale=cart01Product('sale','Snack đang giảm QA',8000,10000),regular=cart01Product('regular','Snack nguyên giá QA',20000),combo=cart01Product('combo:qa','Combo QA',18000,24000,'combo');
  const state=await cart01Account(context,[sale,regular,combo],[cart01Line(sale),cart01Line(regular),cart01Line(combo)],{voucher:true});
  await cart01Login(page);
  const regularRow=page.locator('.cart25-row').filter({hasText:regular.name}),code=page.locator('.cart215-code-list').getByRole('button',{name:'CARTQA10'});
  await expect(code).toBeEnabled();
  await regularRow.getByRole('checkbox').uncheck();await expect(code).toBeDisabled();
  await expect(page.locator('#cart-dop-voucher-eligibility')).toBeVisible();
  await expect(page.locator('.dop-voucher-meter')).toHaveAttribute('data-state','excluded');
  await regularRow.getByRole('checkbox').check();await expect(code).toBeEnabled();await code.click();
  await expect(code).toHaveAttribute('aria-pressed','true');
  await regularRow.getByRole('checkbox').uncheck();
  // Do not erase a deliberate choice silently; explain and give a remove action.
  await expect(page.locator('.cart215-voucher-note')).toContainText('Chưa có món đủ điều kiện');
  await page.locator('.cart215-voucher-note').getByRole('button',{name:'Bỏ chọn'}).click();
  await expect(code).toBeDisabled();await expect(code).toHaveAttribute('aria-pressed','false');
  await expect(pay(page)).toBeEnabled();expect(state.writes).toEqual([]);
});

for(const width of [320,390,1440]) test('CART-01C zero budget matches keep filter and reset '+width,async({page,context})=>{
  await page.setViewportSize({width,height:900});
  const recommendation=cart01Product('recommended','Snack đề xuất QA',26000);
  await context.route('**/api/**',route=>route.fulfill({json:new URL(route.request().url()).pathname==='/api/products'?[cart01Stocked,recommendation]:[]}));
  await seedGuest(page,[guestLine(single,1,50)]);
  await page.goto('/cart?ui=v1');
  const shelf=page.getByRole('region',{name:'Chọn món mua kèm'}),filter=shelf.getByRole('button',{name:/Ngân sách mỗi món/});
  await expect(shelf.locator('.commerce-product-card')).toHaveCount(1);
  await filter.click();await page.getByRole('option',{name:'Đến 15.000đ'}).click();
  await expect(filter).toHaveAccessibleName(/Đến 15.000đ/);await expect(filter).toBeFocused();
  await expect(shelf.getByText('Không có món phù hợp mức giá này.')).toBeVisible();
  await shelf.getByRole('button',{name:'Đặt lại ngân sách'}).click();
  await expect(filter).toHaveAccessibleName(/Mọi mức giá/);await expect(filter).toBeFocused();
  await expect(shelf.locator('.commerce-product-card')).toHaveCount(1);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
});

for(const width of [320,390,768,1440]) test('CART-01D exact unit names and keyboard focus after remove '+width,async({page,context})=>{
  await page.setViewportSize({width,height:900});
  await mockCart(context,50);await seedGuest(page,[guestLine(single,1,50),guestLine(pack,1,8)]);
  await page.goto('/cart?ui=v1');
  const singleRow=page.locator('.cart25-row').filter({hasText:single.name}),packRow=page.locator('.cart25-row').filter({hasText:pack.name});
  await expect(singleRow.getByRole('checkbox',{name:'Chọn '+product.name+' · '+single.name})).toBeChecked();
  await expect(packRow.getByRole('group',{name:'Số lượng '+product.name+' · '+pack.name})).toBeVisible();
  const minus=singleRow.getByRole('button',{name:'Giảm về 0 và xóa '+product.name+' · '+single.name+' khỏi giỏ',exact:true});
  await minus.focus();await page.keyboard.press('Enter');
  await expect(singleRow).toHaveCount(0);
  await expect(page.getByRole('checkbox',{name:'Chọn tất cả (1)'})).toBeFocused();
  const remove=packRow.getByRole('button',{name:'Xóa '+product.name,exact:true});
  await remove.focus();await page.keyboard.press('Enter');
  await expect(page.getByRole('heading',{name:'Giỏ hàng đang trống'})).toBeVisible();
  await expect(page.getByRole('link',{name:'Khám phá cửa hàng'})).toBeFocused();
});

test('CART-01B partner-only selection cannot promote DOP voucher and keeps explicit removal',async({page,context})=>{
  const regular=cart01Product('regular','Món DOP QA',20000);
  const partner={...cart01Product('partner','Món quầy QA',20000),partnerStoreId:'booth',
    partnerStore:{id:'booth',name:'Quầy QA',isOpenNow:true,selfFulfilled:true,voucherEligible:true}};
  await cart01Account(context,[regular,partner],[cart01Line(regular),cart01Line(partner)],{voucher:true});
  await cart01Login(page);
  const code=page.locator('.cart215-code-list').getByRole('button',{name:'CARTQA10'});
  await expect(code).toBeEnabled();await code.click();
  await page.locator('.cart25-row').filter({hasText:regular.name}).getByRole('checkbox').uncheck();
  await expect(code).toHaveCount(0);
  await expect(page.locator('#cart-dop-voucher-eligibility')).toBeVisible();
  await expect(page.locator('.cart215-voucher-note')).toContainText('Chưa có món đủ điều kiện');
  await page.locator('.cart215-voucher-note').getByRole('button',{name:'Bỏ chọn'}).click();
  await expect(page.locator('.cart215-voucher-note')).toHaveCount(0);await expect(pay(page)).toBeEnabled();
});

test('CART-01D unavailable unit removal has exact name and keeps focus on remaining selection',async({page,context})=>{
  const missing={...guestLine(pack,1,1),id:product.id+':retired',unitId:'retired',unitName:'Lốc cũ'};
  await mockCart(context,50);await seedGuest(page,[guestLine(single,1,50),missing]);
  await page.goto('/cart?ui=v1');
  const remove=page.getByRole('button',{name:'Xóa '+product.name+' · Lốc cũ',exact:true});
  await expect(remove).toBeEnabled();await remove.focus();await page.keyboard.press('Enter');
  await expect(page.locator('.cart-unavailable')).toHaveCount(0);
  await expect(page.getByRole('checkbox',{name:'Chọn tất cả (1)'})).toBeFocused();
});
