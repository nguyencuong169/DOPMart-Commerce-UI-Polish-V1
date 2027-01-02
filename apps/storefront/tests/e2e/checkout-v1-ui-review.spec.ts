import { expect, test, type Page } from '@playwright/test';
import { expandCheckoutPanel } from './visualFixture';

const product = { id:'checkout-item', name:'Sản phẩm QA', price:25000, unit:'Lon',
  category:'drinks', active:true, inventory:{quantity:30,availableQuantity:30} };
const addresses = [
  {id:'a',recipient:'Nguyễn Minh Anh',phone:'0900000001',address:'Bàn A12 · Tầng 14'},
  {id:'b',recipient:'Trần Thu Hà',phone:'0900000002',address:'Bàn A12 · Tầng 14'},
];
async function setup(page: Page, change: 'price'|'voucher'|'gift'|'token' = 'price') {
  const calls: {key:string; code?:string; sellerVoucherCodes?:unknown}[] = [];
  const orders: {id:string; checkoutKey:string}[] = [];
  const state = { subtotal:50000, addressUnavailable:false, addressReads:0, quoteReads:0, malformedQuote:false, calls, orders };
  const quote = (body: {usePrepaid:boolean; autoVoucher?:boolean; code?:string}) => {
    const subtotal = state.subtotal;
    const code = change === 'voucher' && body.autoVoucher ? (calls.length ? 'NEW10' : 'DOP10') : body.code;
    const discount = code ? subtotal / 10 : 0;
    const total = subtotal - discount;
    const applied = body.usePrepaid ? total : 0;
    return {subtotal,total,shippingFee:0,discount,merchandiseDiscount:discount,shippingDiscount:0,
      appliedVoucherCode:code ?? null,amountDue:total-applied,
      prepaid:{balance:change==='gift'?100000:0,eligible:change==='gift'?total:0,applied,remaining:(change==='gift'?100000:0)-applied},
      reviewToken:change === 'token' && calls.length >= 2 ? 'renewed' : [subtotal,applied,code ?? 'none'].join('-')};
  };
  await page.addInitScript(() => localStorage.setItem('dop_customer_access_token','checkout-ui-fixture'));
  await page.route('**/api/**', route => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/products') return route.fulfill({json:[product]});
    if (path === '/api/commerce/profile') return route.fulfill({json:{id:'ui-checkout', name:'QA', phone:'0900000000'}});
    if (path === '/api/commerce/addresses') {
      state.addressReads++;
      return state.addressUnavailable ? route.fulfill({status:503,json:{message:'unavailable'}}) : route.fulfill({json:addresses});
    }
    if (path === '/api/commerce/orders') return route.fulfill({json:orders});
    if (path === '/api/commerce/cart') return route.fulfill({json:orders.length ? [] : [{productId:product.id,quantity:2,unitName:'Lon',unitPrice:25000,availableUnitStock:30,product}]});
    if (path === '/api/commerce/quote') {
      state.quoteReads++;
      if (route.request().postDataJSON().code === 'HETHAN')
        return route.fulfill({status:400,json:{code:'VOUCHER_EXPIRED',message:'Mã ưu đãi đã hết hạn.'}});
      const result = quote(route.request().postDataJSON());
      return route.fulfill({json:state.malformedQuote ? {...result,reviewToken:undefined} : result});
    }
    if (path === '/api/commerce/checkout') {
      const body = route.request().postDataJSON();
      calls.push(body);
      if (change === 'token' && calls.length === 1) return route.abort('failed');
      if (calls.length === (change === 'token' ? 2 : 1)) {
        if (change === 'price' || change === 'gift') state.subtotal = 60000;
        return route.fulfill({status:409,json:change !== 'price'
          ? {message:'Cart changed; retry'} : {code:'CHECKOUT_REVIEW_REQUIRED'}});
      }
      const existing = orders.find(o => o.checkoutKey === body.key);
      if (existing) return route.fulfill({status:201,json:existing});
      const current = quote(body);
      const order = {...current,id:'order-'+orders.length,checkoutKey:body.key,status:'pending',
        createdAt:'2026-12-27T03:00:00Z',items:[],prepaidAmount:current.prepaid.applied,
        payment:current.amountDue ? 'cod' : 'prepaid',promotionCode:current.appliedVoucherCode};
      orders.push(order);
      if (change === 'voucher') return route.abort('failed');
      return route.fulfill({status:201,json:order});
    }
    return route.fulfill({json:[]});
  });
  return state;
}
const addressSelect = (page: Page) => page.getByRole('button',{name:/^Địa chỉ đã lưu:/});
const confirm = (page: Page) => page.getByRole('button',{name:'Xác nhận đặt hàng',exact:true});
async function chooseFirstAddress(page: Page) {
  await addressSelect(page).click();
  await page.getByRole('option').nth(1).click();
}

test('new delivery address clears the saved recipient and blocks confirmation', async ({page}) => {
  const state = await setup(page);
  await page.goto('/checkout?ui=v1');
  await addressSelect(page).click();
  await page.getByRole('option').nth(2).click();
  await expect(page.locator('#chk-name')).toHaveValue(addresses[1].recipient);
  await expect(confirm(page)).toBeEnabled();
  await addressSelect(page).click();
  await page.getByRole('option',{name:'Nhập địa chỉ mới'}).click();
  await expect(page.locator('#chk-name')).toBeFocused();
  for (const field of ['name','phone','street']) await expect(page.locator('#chk-'+field)).toHaveValue('');
  await expect(confirm(page)).toHaveCount(0);
  expect(state.calls).toHaveLength(0);
});

test('changed total requires a separate review before another confirmation', async ({page}) => {
  const state = await setup(page);
  await page.goto('/checkout?ui=v1');
  await chooseFirstAddress(page);
  await confirm(page).click();
  const notice = page.locator('#checkout-price-review');
  await expect(notice).toHaveText(/50.000đ thành 60.000đ/);
  await expect(notice).toBeInViewport({ratio:1});
  await expect(notice).toBeFocused();
  await expect(confirm(page)).toHaveCount(0);
  expect(state.calls).toHaveLength(1);
  await page.getByRole('button',{name:'Đã xem lại tổng tiền',exact:true}).click();
  await expect(confirm(page)).toBeEnabled();
  await expect(confirm(page)).toBeFocused();
  expect(state.calls).toHaveLength(1);
  await confirm(page).click();
  await expect(page).toHaveURL(/orders.*order=order-0.*created=1/);
  expect(state.calls).toHaveLength(2);
  expect(state.calls[0]).toMatchObject({reviewToken:'50000-0-none',expectedTotal:50000,expectedAmountDue:50000});
  expect(state.calls[1]).toMatchObject({reviewToken:'60000-0-none',expectedTotal:60000,expectedAmountDue:60000,
    expectedPrepaidAmount:0,usePrepaid:false,payment:'cod'});
  expect(state.orders).toHaveLength(1);
});

for(const width of [390,1440]) test('renewed automatic voucher at unchanged total survives a lost receipt and same-key retry '+width, async ({page}) => {
  await page.setViewportSize({width,height:900});
  const state = await setup(page,'voucher');
  await page.goto('/checkout?ui=v1');
  await chooseFirstAddress(page);
  await confirm(page).click();
  if (width<768) {
    await expect(page.locator('#checkout-voucher-panel-toggle')).toContainText('NEW10 · Đã áp dụng');
    await expandCheckoutPanel(page,'checkout-voucher-panel');
  }
  await expect(page.getByText('Tự động áp dụng NEW10')).toBeVisible();
  await expect(confirm(page)).toHaveCount(0);
  await page.getByRole('button',{name:'Đã xem lại tổng tiền'}).click();
  expect(state.calls).toHaveLength(1);
  expect(state.calls[0]).toMatchObject({code:'DOP10',reviewToken:'50000-0-DOP10',expectedTotal:45000});
  await confirm(page).click();
  await expect(page.getByText(/Chưa xác nhận được đơn hàng/).first()).toBeVisible();
  expect(state.calls[1]).toMatchObject({code:'NEW10',reviewToken:'50000-0-NEW10',expectedTotal:45000,
    expectedAmountDue:45000,expectedPrepaidAmount:0,usePrepaid:false,payment:'cod'});
  expect(state.calls[1].key).toBeTruthy();
  await confirm(page).click();
  await expect(page).toHaveURL(/orders.*order=order-0.*created=1/);
  expect(state.calls).toHaveLength(3);
  expect(state.calls[2]).toEqual(state.calls[1]);
  expect(state.orders).toHaveLength(1);
});

for (const design of ['v1','v3']) test(design+' reviews a changed Gift debit even when COD stays zero', async ({page}) => {
  const state = await setup(page,'gift');
  await page.goto('/checkout?ui='+design);
  await expect(page.locator('html')).toHaveAttribute('data-storefront-design',design);
  await page.locator('#chk-name').fill(addresses[0].recipient);
  await page.locator('#chk-phone').fill(addresses[0].phone);
  await page.locator('#chk-street').fill(addresses[0].address);
  await expandCheckoutPanel(page,'checkout-payment-panel');
  const gift=page.getByRole(design==='v1'?'radio':'checkbox',{name:'Dùng số dư Thẻ DOP Mart'});
  if(design==='v1')await expect(gift).toBeChecked();
  else await gift.check();
  const review = page.getByRole('button',{name:'Kiểm tra đơn hàng',exact:true});
  if (design==='v3') await review.click();
  await confirm(page).click();
  if (design==='v1') {
    await expect(page.locator('#checkout-price-review')).toHaveText(/Tiền trừ thẻ đổi từ 50\.000đ thành 60\.000đ/);
    await expect(confirm(page)).toHaveCount(0);
    await page.getByRole('button',{name:'Đã xem lại tổng tiền'}).click();
  } else {
    await expect(review).toBeEnabled();
    await review.click();
  }
  expect(state.calls).toHaveLength(1);
  await confirm(page).click();
  await expect(page).toHaveURL(/orders.*order=order-0.*created=1/);
  expect(state.calls).toHaveLength(2);
  for (const [i,total] of [50000,60000].entries()) {
    expect(state.calls[i]).toMatchObject({reviewToken:total+'-'+total+'-none',expectedTotal:total,
      expectedPrepaidAmount:total,expectedAmountDue:0,usePrepaid:true,payment:'cod'});
    expect(state.calls[i].code).toBeUndefined();
    expect(state.calls[i].sellerVoucherCodes).toBeUndefined();
  }
  expect(state.orders).toHaveLength(1);
});

test('updated quote hides stale line prices and retains item quantities', async ({page}) => {
  const state = await setup(page);
  state.subtotal = 60000;
  await page.goto('/checkout?ui=v1');
  const summary = page.getByRole('complementary',{name:'Đơn hàng của bạn'});
  await expect(page.locator('.purchase-rail-amount')).toContainText('60.000đ');
  await expect(summary.getByRole('status').filter({hasText:'Giá sản phẩm vừa thay đổi'})).toBeVisible();
  const item = summary.locator('.checkout25-order-item');
  await expect(item).toContainText('× 2');
  await expect(item).not.toContainText(/(?:25|50)\.000đ/);
});

test('voucher rejection stays in view and returns keyboard focus to the field', async ({page}) => {
  await setup(page);
  const width = page.viewportSize()!.width;
  await page.setViewportSize({width,height:width < 768 ? 780 : 768});
  await page.goto('/checkout?ui=v1');
  await chooseFirstAddress(page);
  await expandCheckoutPanel(page,'checkout-voucher-panel');
  const voucher = page.getByRole('textbox',{name:'Mã ưu đãi'});
  await voucher.fill('HETHAN');
  await voucher.press('Enter');
  await expect(voucher).toBeFocused();
  await expect(voucher).toHaveAccessibleDescription('Mã ưu đãi đã hết hạn.');
  await expect(voucher).toHaveAttribute('aria-invalid','true');
  await expect(page.locator('#checkout-quote-error')).toBeInViewport({ratio:1});
  await expect(confirm(page)).toBeDisabled();
  await page.getByRole('button',{name:'Xóa mã',exact:true}).click();
  await expect(confirm(page)).toBeEnabled();
});

test('saved addresses at the same desk are distinguishable before selecting', async ({page}) => {
  await setup(page);
  await page.goto('/checkout?ui=v1');
  await addressSelect(page).click();
  await expect(page.getByRole('option',{name:/Bàn A12.*Nguyễn Minh Anh.*0001/})).toBeVisible();
  const second = page.getByRole('option',{name:/Bàn A12.*Trần Thu Hà.*0002/});
  await expect(second).toBeVisible();
  await second.click();
  await expect(page.locator('#chk-name')).toHaveValue(addresses[1].recipient);
  await expect(page.locator('#chk-phone')).toHaveValue(addresses[1].phone);
});

test('saved addresses can retry without overwriting the manual delivery draft', async ({page}) => {
  const state = await setup(page);
  state.addressUnavailable = true;
  await page.goto('/checkout?ui=v1');
  const retry = page.getByRole('button',{name:'Tải lại địa chỉ đã lưu',exact:true});
  await expect(retry).toBeVisible();
  await page.locator('#chk-street').fill('Phòng họp QA · Tầng 20');
  state.addressUnavailable = false;
  await retry.click();
  await expect(addressSelect(page)).toBeFocused();
  await expect(page.locator('#chk-street')).toHaveValue('Phòng họp QA · Tầng 20');
  await expect(retry).toHaveCount(0);
  expect(state.addressReads).toBe(2);
});

for (const change of ['quantity','price'] as const) test('V1 blocks same-total stale cart '+change+' until the refreshed lines are reviewed',async({page})=>{
  const other={...product,id:'other-item',name:'Món khác QA'};
  const makeRows=(changed:boolean)=>[product,other].map((p,i)=>({
    productId:p.id,unitPrice:changed&&change==='price'?(i===0?30000:20000):25000,
    quantity:change==='quantity'?(changed?(i===0?1:2):(i===0?2:1)):1,
    unitName:'Lon',unitMultiplier:1,availableUnitStock:30,product:p,
  }));
  let changed=false,posts=0;
  await page.addInitScript(()=>localStorage.setItem('dop_customer_access_token','quote-stale-fixture'));
  await page.route('**/api/**',route=>{
    const path=new URL(route.request().url()).pathname;
    if(path==='/api/products')return route.fulfill({json:[product,other]});
    if(path==='/api/commerce/profile')return route.fulfill({json:{id:'quote-stale',name:'QA',phone:'0900000000'}});
    if(path==='/api/commerce/addresses')return route.fulfill({json:addresses});
    if(path==='/api/commerce/cart')return route.fulfill({json:makeRows(changed)});
    if(path==='/api/commerce/quote'){
      changed=true;
      const rows=makeRows(true),subtotal=rows.reduce((sum,r)=>sum+r.unitPrice*r.quantity,0);
      return route.fulfill({json:{subtotal,total:subtotal,shippingFee:0,discount:0,merchandiseDiscount:0,shippingDiscount:0,
        reviewToken:'new-quote',cartLines:rows.map(r=>({id:r.productId,quantity:r.quantity,unitPrice:r.unitPrice,unitName:r.unitName,unitMultiplier:r.unitMultiplier}))}});
    }
    if(path==='/api/commerce/checkout'){posts++;return route.fulfill({status:500,json:{}});}
    return route.fulfill({json:[]});
  });
  await page.goto('/checkout?ui=v1');await chooseFirstAddress(page);
  await expect(page.locator('#checkout-quote-error')).toContainText('Giỏ hàng vừa thay đổi');
  await expect(confirm(page)).toBeDisabled();
  const a=page.locator('.checkout25-order-item').filter({hasText:product.name});
  const b=page.locator('.checkout25-order-item').filter({hasText:other.name});
  await expect(a).toContainText(change==='quantity'?'× 1':'30.000đ');
  await expect(b).toContainText(change==='quantity'?'× 2':'20.000đ');
  expect(posts).toBe(0);
  await page.getByRole('button',{name:'Kiểm tra tổng tiền'}).click();
  await expect(confirm(page)).toBeEnabled();
  expect(posts).toBe(0);
});

test('uncertain retry keeps its original key across a token-only conflict and review', async ({page}) => {
  const state = await setup(page,'token');
  await page.goto('/checkout?ui=v1');
  await chooseFirstAddress(page);
  await confirm(page).click();
  await expect(page.getByText(/Chưa xác nhận được đơn hàng/).first()).toBeVisible();
  await confirm(page).click();
  await expect(page.locator('#checkout-price-review')).toBeFocused();
  await expect(confirm(page)).toHaveCount(0);
  expect(state.orders).toHaveLength(0);
  await page.getByRole('button',{name:'Đã xem lại tổng tiền'}).click();
  expect(state.calls).toHaveLength(2);
  expect(state.calls[1]).toEqual(state.calls[0]);
  expect(state.calls[0]).toMatchObject({reviewToken:'50000-0-none',expectedTotal:50000});
  await confirm(page).click();
  await expect(page).toHaveURL(/orders.*order=order-0.*created=1/);
  expect(state.calls).toHaveLength(3);
  expect(state.calls[2]).toEqual({...state.calls[0],reviewToken:'renewed'});
  expect(state.orders).toHaveLength(1);
  expect(await page.evaluate(() => sessionStorage.getItem('dopmart.checkout.pending.v1.ui-checkout'))).toBeNull();
});

test('V1 checkout disables writes offline and revalidates after reconnection',async({page,context})=>{
  const s=await setup(page);await page.goto('/checkout?ui=v1');await chooseFirstAddress(page);
  await expect(confirm(page)).toBeEnabled();
  const count=s.quoteReads;
  await context.setOffline(true);
  await expect(page.getByText('Mất kết nối mạng.',{exact:false})).toBeVisible();
  await expect(confirm(page)).toBeDisabled();
  expect(s.calls).toHaveLength(0);
  await context.setOffline(false);
  await expect.poll(()=>s.quoteReads).toBeGreaterThan(count);
  await expect(confirm(page)).toBeEnabled();
  await expect(page.locator('#chk-name')).toHaveValue(addresses[0].recipient);
  expect(s.calls).toHaveLength(0);
});
test('V1 checkout rejects a quote missing the review token until retried',async({page})=>{
  const s=await setup(page);s.malformedQuote=true;
  await page.goto('/checkout?ui=v1');await chooseFirstAddress(page);
  await expect(page.getByText('Chưa nhận được báo giá đầy đủ.',{exact:false})).toBeVisible();
  await expect(confirm(page)).toBeDisabled();expect(s.calls).toHaveLength(0);
  s.malformedQuote=false;
  await page.getByRole('button',{name:'Kiểm tra tổng tiền',exact:true}).click();
  await expect(confirm(page)).toBeEnabled();expect(s.calls).toHaveLength(0);
});

test('V1 Gift default respects a manual voucher and an explicit COD choice across reload',async({page})=>{
  await setup(page,'gift');
  await page.addInitScript(()=>{
    const key='dopmart.checkout.vouchers.v1.ui-checkout';
    if(!sessionStorage.getItem(key))sessionStorage.setItem(key,JSON.stringify({mode:'manual',code:'DOP10',gift:false}));
  });
  await page.goto('/checkout');
  await expandCheckoutPanel(page,'checkout-payment-panel');
  const cod=page.getByRole('radio',{name:'COD và voucher',exact:true});
  const gift=page.getByRole('radio',{name:'Dùng số dư Thẻ DOP Mart'});
  await expect(cod).toBeChecked();
  await expect(gift).not.toBeChecked();
  await expandCheckoutPanel(page,'checkout-voucher-panel');
  await expect(page.locator('#checkout-voucher')).toHaveValue('DOP10');
  await page.reload();
  await expandCheckoutPanel(page,'checkout-payment-panel');
  await expect(cod).toBeChecked();await expect(gift).not.toBeChecked();
});

for(const width of [390,1440]) test('V1 checkout normalizes formatted saved address phone at '+width,async({page})=>{
  await page.setViewportSize({width,height:900});
  const state=await setup(page);
  const saved={...addresses[0],phone:'(028) 1234 5678'};
  await page.route('**/api/commerce/addresses',route=>route.fulfill({json:[saved]}));
  await page.goto('/checkout?ui=v1');
  await chooseFirstAddress(page);
  await expect(page.locator('#chk-phone')).toHaveValue(saved.phone);
  await expect(confirm(page)).toBeEnabled();
  await page.locator('#chk-phone').fill('090ABC123456');
  await expect(confirm(page)).toHaveCount(0);
  await page.getByRole('button',{name:'Bổ sung thông tin',exact:true}).click();
  await expect(page.locator('#chk-phone')).toBeFocused();
  expect(state.calls).toHaveLength(0);
  await chooseFirstAddress(page);
  await expect(page.locator('#chk-phone')).toHaveValue(saved.phone);
  await confirm(page).click();
  await expect(page.getByText('Đơn chưa được tạo. Kiểm tra lại giá và ưu đãi', {exact:false}).first()).toBeVisible();
  expect(state.calls[0]).toMatchObject({phone:'02812345678',recipient:saved.recipient,address:saved.address});
  await page.getByRole('button',{name:'Đã xem lại tổng tiền'}).click();
  await confirm(page).click();
  await expect(page).toHaveURL(/orders.*order=order-0.*created=1/);
  expect(state.calls[1]).toMatchObject({phone:'02812345678',recipient:saved.recipient,address:saved.address});
  expect(state.orders).toHaveLength(1);
});

for(const width of [320,390,768,1440]) test('V1 checkout payment radio Enter never places an order at '+width,async({page})=>{
  await page.setViewportSize({width,height:844});
  const state=await setup(page,'gift');
  await page.goto('/checkout?ui=v1');
  await chooseFirstAddress(page);
  await expandCheckoutPanel(page,'checkout-payment-panel');
  const gift=page.getByRole('radio',{name:'Dùng số dư Thẻ DOP Mart'});
  const cod=page.getByRole('radio',{name:'COD và voucher',exact:true});
  await expect(gift).toBeChecked();await expect(confirm(page)).toBeEnabled();
  await gift.press('Enter');await expect(gift).toBeChecked();expect(state.calls).toHaveLength(0);
  await gift.press('ArrowLeft');await expect(cod).toBeChecked();await expect(confirm(page)).toBeEnabled();
  await cod.press('Enter');await expect(cod).toBeChecked();expect(state.calls).toHaveLength(0);
  await cod.press('ArrowRight');await expect(gift).toBeChecked();await expect(confirm(page)).toBeEnabled();
  await gift.press('Enter');expect(state.calls).toHaveLength(0);expect(state.orders).toHaveLength(0);
  // Deliberate confirmation still works, including the existing total-review guard.
  await confirm(page).press('Enter');
  await expect(page.locator('#checkout-price-review')).toHaveText(/Tiền trừ thẻ đổi từ 50\.000đ thành 60\.000đ/);
  expect(state.calls).toHaveLength(1);
  await page.getByRole('button',{name:'Đã xem lại tổng tiền'}).click();
  await confirm(page).press('Space');
  await expect(page).toHaveURL(/orders.*order=order-0.*created=1/);
  expect(state.calls).toHaveLength(2);expect(state.orders).toHaveLength(1);
  expect(state.calls[1]).toMatchObject({expectedTotal:60000,expectedPrepaidAmount:60000,expectedAmountDue:0,usePrepaid:true});
});
