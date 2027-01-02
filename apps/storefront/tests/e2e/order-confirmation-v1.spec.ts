import { expect, test, type Page } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import { mockSnackArtwork, semanticColor } from './visualFixture';

const id = 'c0ef5f3d-9e4e-4663-8497-4cc8ea24a51a';
const product = { id:'receipt-p',name:'Trà chanh DOP',category:'drinks',unit:'Lon',price:50000,brand:'DOP',
  active:true, imagePath:'uploads/products/sku-04990/can.webp', inventory:{quantity:10,availableQuantity:10} };
const order = { id,createdAt:'2026-12-24T08:00:00Z',status:'pending',subtotal:100000,total:100000,
  amountDue:100000,remainingAmountDue:100000,prepaidAmount:0,payment:'cod',recipient:'QA',
  phone:'0900000000',address:'Bàn A12 · Tầng 14',
  items:[{productId:product.id,quantity:2,unitName:'Lon',unitPrice:50000,productNameAtSale:product.name}] };
const url = '/orders?order='+id+'&created=1&ui=v1';
const receipt = (page: Page) => page.getByRole('region',{name:'Xác nhận đơn hàng',exact:true});
const detailUrl = '/orders?order=' + id + '&ui=v1';
const details = (page: Page) => page.getByRole('region', { name: 'Chi tiết đơn ' + id, exact: true });
async function signed(page: Page, data: Record<string, unknown> = {}) {
  const state = { order:{...order,...data},readFailed:false,catalogFailed:false,catalogPrice:product.price,catalogImagePath:product.imagePath as string | null,cartQuantity:0,cartFailed:false,writes:[] as number[],rebuyKeys:[] as string[],rebuyResults:new Map<string,{added:number;groupId:null;replayed:boolean}>(),dropRebuy:false };
  await page.addInitScript(()=>localStorage.setItem('dop_customer_access_token','receipt-ui-fixture'));
  await page.route('**/uploads/products/sku-04990/can.webp*',route=>route.fulfill({path:fileURLToPath(new URL('../../../api/uploads/products/sku-04990/can.webp',import.meta.url))}));
  await page.route('**/api/**',route=>{
    const path=new URL(route.request().url()).pathname;
    if(path==='/api/products')return state.catalogFailed
      ? route.fulfill({status:503,json:{message:'unavailable'}}) : route.fulfill({json:[{...product,price:state.catalogPrice,imagePath:state.catalogImagePath}]});
    if(path==='/api/commerce/profile')return route.fulfill({json:{id:'receipt-qa',name:'QA',phone:'0900000000'}});
    if(path==='/api/commerce/cart')return state.cartFailed
      ? route.fulfill({status:503,json:{message:'unavailable'}})
      : route.fulfill({json:state.cartQuantity?[{productId:product.id,quantity:state.cartQuantity,unitPrice:state.catalogPrice,unitName:product.unit,unitMultiplier:1,availableUnitStock:10,product:{...product,price:state.catalogPrice}}]:[]});
    if(path==='/api/commerce/cart/rebuy'&&route.request().method()==='POST'){
      const body=route.request().postDataJSON();
      state.rebuyKeys.push(body.requestId);
      const saved=state.rebuyResults.get(body.requestId);
      if(saved)return route.fulfill({json:{...saved,replayed:true}});
      const added=body.lines.reduce((n:number,l:{quantity:number})=>n+l.quantity,0);
      state.cartQuantity+=added;state.writes.push(state.cartQuantity);
      const result={added,groupId:null,replayed:false};state.rebuyResults.set(body.requestId,result);
      if(state.dropRebuy){state.dropRebuy=false;return route.abort('failed');}
      return route.fulfill({json:result});
    }
    if(path==='/api/commerce/cart/'+product.id&&route.request().method()==='PUT'){
      const {quantity}=route.request().postDataJSON();state.writes.push(quantity);state.cartQuantity=quantity;return route.fulfill({json:{ok:true}});
    }
    if(path==='/api/commerce/orders')return state.readFailed
      ? route.fulfill({status:503,json:{message:'unavailable'}}) : route.fulfill({json:[state.order]});
    return route.fulfill({json:[]});
  });
  return state;
}
async function guest(page: Page) {
  const state = {status:'pending'};
  await page.addInitScript(orderId=>sessionStorage.setItem('dop_guest_checkout_receipt_v1',JSON.stringify({
    id:orderId,total:100000,status:'pending',method:'pickup',statusKey:'a'.repeat(64),
  })),id);
  await page.route('**/api/**',route=>route.fulfill({json:route.request().url().endsWith('/commerce/guest/status')
    ? {id,total:100000,status:state.status,method:'pickup'} : []}));
  await page.goto('/checkout?ui=v1');
  return state;
}

test('delivered account receipt labels the historical order value instead of COD due', async ({page})=>{
  await signed(page,{status:'completed',prepaidAmount:40000,amountDue:60000,remainingAmountDue:60000});
  await page.goto(url);
  const amount=receipt(page).locator('.commerce226-confirm-total');
  await expect(amount).toContainText('Giá trị đơn hàng');
  await expect(amount).toContainText('100.000đ');
  await expect(amount).not.toContainText('COD khi nhận hàng');
});

test('order details show stale data near the costs and relabel COD when delivery completes', async ({ page }) => {
  const state = await signed(page, { status: 'shipping', prepaidAmount: 40000, remainingAmountDue: 60000 });
  await page.goto(detailUrl);
  const panel = details(page);
  await expect(panel.getByText('COD khi nhận hàng', { exact: true })).toBeVisible();
  await panel.getByRole('heading', { name: 'Chi phí đơn hàng' }).scrollIntoViewIfNeeded();

  state.readFailed = true;
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  const warning = panel.getByRole('status').filter({ hasText: 'Đang hiển thị dữ liệu gần nhất' });
  await expect(warning).toBeInViewport();

  state.readFailed = false;
  state.order.status = 'completed';
  await warning.getByRole('button', { name: 'Thử lại' }).click();
  await expect(panel.locator('[aria-current="step"]')).toHaveText('Đã giao');
  await expect(panel.getByText('Tiền ngoài thẻ', { exact: true }).locator('..')).toContainText('60.000đ');
  await expect(panel.getByText(/COD|khi nhận hàng/i)).toHaveCount(0);
  await expect(warning).toHaveCount(0);
});

test('order details keep combo pricing and identify a missing delivery address', async ({ page }) => {
  await signed(page, {
    address: null,
    combos: [{ comboId: 'tea-combo', name: 'Combo trà', quantity: 1, unitPrice: 100000 }],
    items: [{ ...order.items[0], sourceComboId: 'tea-combo' }],
  });
  await page.goto(detailUrl);
  const panel = details(page);
  await expect(panel.getByText('Combo trà × 1 · 100.000đ', { exact: true })).toBeVisible();
  await expect(panel.getByText('Thành phần combo · không tính thêm', { exact: true })).toBeVisible();
  const delivery = panel.getByRole('region', { name: 'Thông tin giao hàng' });
  await expect(delivery).toContainText(order.phone);
  await expect(delivery).toContainText('Chưa có địa chỉ trong dữ liệu đơn.');
});

test('buy again provides a catalog retry and restores keyboard focus on close', async ({ page }) => {
  const state = await signed(page);
  state.catalogFailed = true;
  await page.goto(detailUrl);
  const button = page.getByRole('button', { name: 'Mua lại', exact: true });
  await button.focus();
  await page.keyboard.press('Enter');
  const chooser = page.getByRole('region', { name: 'Chọn món muốn mua lại' });
  await expect(chooser.getByRole('heading')).toBeFocused();
  await expect(chooser.getByText('Chưa xác nhận được tồn kho.', { exact: false })).toBeVisible();
  await expect(chooser.getByRole('button', { name: 'Thêm món đã chọn' })).toHaveCount(0);

  state.catalogFailed = false;
  await chooser.getByRole('button', { name: 'Thử lại' }).click();
  await expect(chooser.getByRole('button', { name: 'Thêm món đã chọn' })).toBeEnabled();
  await chooser.getByRole('button', { name: 'Đóng chọn món' }).focus();
  await page.keyboard.press('Enter');
  await expect(chooser).toHaveCount(0);
  await expect(button).toBeFocused();
});

test('completed guest receipt replaces the pay-on-receipt label', async ({page})=>{
  const state=await guest(page);
  const confirmation=page.locator('.guest-checkout-success');
  await expect(confirmation).toContainText('Tổng thanh toán khi nhận:');
  state.status='completed';
  await page.getByRole('button',{name:'Kiểm tra trạng thái',exact:true}).click();
  await expect(confirmation).toContainText('Giá trị đơn hàng: 100.000đ');
  await expect(confirmation).not.toContainText('Tổng thanh toán khi nhận:');
});

test('confirmation opens and focuses the exact order details', async ({page})=>{
  await signed(page);
  await page.goto(url);
  const reference=receipt(page).locator('.commerce226-confirm-code strong');
  await expect(reference).toHaveAttribute('title',id);
  await expect(reference.locator('[aria-hidden="true"]')).toHaveText('#…'+id.slice(-8));
  await expect(reference.locator('.commerce27-sr-only')).toHaveText('#'+id);
  await page.evaluate(()=>Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:(code:string)=>{sessionStorage.setItem('qa_order_copy',code);return Promise.resolve();}}}));
  await receipt(page).getByRole('button',{name:'Sao chép mã đơn vừa tạo '+id,exact:true}).click();
  expect(await page.evaluate(()=>sessionStorage.getItem('qa_order_copy'))).toBe(id);
  await page.evaluate(()=>Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:()=>Promise.reject(new Error('clipboard denied'))}}));
  await receipt(page).getByRole('button',{name:'Sao chép mã đơn vừa tạo '+id,exact:true}).click();
  await expect(reference).toHaveText('#'+id);
  const toggle=page.getByRole('button',{name:'Thu gọn chi tiết',exact:true});
  const detail=page.getByRole('region',{name:'Chi tiết đơn '+id,exact:true});
  await expect(toggle).toHaveAttribute('aria-controls','order-detail-'+id);
  await toggle.click();
  await expect(detail).toHaveCount(0);
  await receipt(page).getByRole('button',{name:'Xem chi tiết đơn',exact:true}).click();
  await expect(detail).toBeFocused();
  await expect(detail).toBeInViewport();
  await expect(page).toHaveURL(/created=1/);
});

test('partially cancelled receipt distinguishes the remaining amount from the original order', async ({page})=>{
  await signed(page,{status:'confirmed',remainingAmountDue:60000,
    sellerOrders:[{id:'a',partnerStoreId:null,sellerName:'DOP Mart',status:'cancelled',total:40000},
      {id:'b',partnerStoreId:'store-b',sellerName:'Quầy B',status:'confirmed',total:60000}]});
  await page.goto(url);
  const summary=receipt(page);
  await expect(summary.getByText('Đã hủy một phần đơn hàng',{exact:true})).toBeVisible();
  await expect(summary.locator('.commerce226-confirm-total')).toContainText('2 sản phẩm lúc đặt · Cần trả cho phần còn lại');
  await expect(summary.locator('.commerce226-confirm-total strong')).toHaveText('60.000đ');
  await summary.getByRole('button',{name:'Xem chi tiết đơn',exact:true}).click();
  await expect(page.getByRole('region',{name:'Chi tiết đơn '+id,exact:true}).getByText('Tổng lúc đặt',{exact:true})).toBeVisible();
  await expect(page.getByTestId('order-non-cancelled-total')).toContainText('60.000đ');
  const footer=page.locator('.customer26-order-footer');
  await expect(footer.locator('strong')).toHaveText('60.000đ');
  await expect(footer).toContainText('Tổng phần đơn không hủy');

});

test('stale amounts are labelled in the receipt and can be refreshed there', async ({page})=>{
  const state=await signed(page);
  await page.goto(url);
  const summary=receipt(page);
  await expect(summary.locator('.commerce226-confirm-total strong')).toHaveText('100.000đ');
  await expect(summary.getByText(/Tổng thanh toán/)).toBeVisible();
  state.readFailed=true;
  await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
  await expect(summary.getByText(/Số tiền lần cập nhật gần nhất/)).toBeVisible();
  await expect(summary.getByText('Chưa xác nhận được trạng thái hoặc số tiền mới nhất.')).toBeVisible();
  const retry=summary.getByRole('button',{name:'Thử lại trạng thái đơn',exact:true});
  await expect(retry).toBeVisible();
  state.readFailed=false;
  state.order={...state.order,status:'cancelled',remainingAmountDue:0};
  await retry.click();
  const cancelled=page.getByRole('status').filter({has:page.getByRole('heading',{name:'Đơn hàng đã hủy',exact:true})});
  await expect(cancelled).toContainText('0đ');
  await expect(summary).toHaveCount(0);
});

test('guest receipt reports clipboard rejection and keeps the full code', async ({page})=>{
  await guest(page);
  const confirmation=page.locator('.guest-checkout-success');
  await page.evaluate(()=>{
    Object.defineProperty(navigator,'clipboard',{configurable:true,value:{
      writeText:()=>Promise.reject(new DOMException('clipboard access denied','NotAllowedError')),
    }});
    // Both browser clipboard routes must fail to exercise the manual fallback.
    Object.defineProperty(document,'execCommand',{configurable:true,value:()=>false});
  });
  await confirmation.getByRole('button',{name:'Sao chép',exact:true}).click();
  await expect(confirmation.getByRole('alert')).toContainText('sao chép thủ công');
  await expect(confirmation.getByText(id,{exact:true})).toBeVisible();
  await page.evaluate(expected=>{
    Object.defineProperty(navigator,'clipboard',{configurable:true,value:{
      writeText:(code: string)=>code===expected ? Promise.resolve() : Promise.reject(new Error('wrong code')),
    }});
  },id);
  await confirmation.getByRole('button',{name:'Sao chép',exact:true}).click();
  await expect(confirmation.getByRole('button',{name:'Đã sao chép',exact:true})).toBeVisible();
  await expect(confirmation.getByRole('alert')).toHaveCount(0);
});


test('V1 rebuy rechecks prices on open and before any cart write',async({page})=>{
  const state=await signed(page);
  await page.goto(detailUrl);
  await expect(page.locator('.customer26-order')).toBeVisible();
  state.catalogPrice=52000;
  await page.getByRole('button',{name:'Mua lại',exact:true}).click();
  const chooser=page.getByRole('region',{name:'Chọn món muốn mua lại'});
  await expect(chooser).toContainText('104.000đ');
  state.catalogPrice=53000;
  await chooser.getByRole('button',{name:'Thêm món đã chọn'}).click();
  await expect(chooser.getByRole('alert')).toContainText('Kiểm tra lại');
  await expect(chooser).toContainText('106.000đ');
  expect(state.writes).toEqual([]);
  await chooser.getByRole('button',{name:'Thêm món đã chọn'}).click();
  await expect(page).toHaveURL(/cart/);
  expect(state.writes).toEqual([2]);
});

test('V1 rebuy preserves a newer account basket and blocks on failed fresh read',async({page})=>{
  const state=await signed(page);
  state.cartQuantity=1;
  await page.goto(detailUrl);
  await page.getByRole('button',{name:'Mua lại',exact:true}).click();
  const chooser=page.getByRole('region',{name:'Chọn món muốn mua lại'});
  await expect(chooser.getByRole('button',{name:'Thêm món đã chọn'})).toBeEnabled();
  state.cartQuantity=4;state.cartFailed=true;
  await chooser.getByRole('button',{name:'Thêm món đã chọn'}).click();
  await expect(chooser.getByText('Chưa xác nhận được giỏ hàng.',{exact:false})).toBeVisible();
  expect(state.writes).toEqual([]);
  state.cartFailed=false;
  await chooser.getByRole('button',{name:'Thử lại'}).click();
  await expect(chooser.getByRole('button',{name:'Thêm món đã chọn'})).toBeEnabled();
  await chooser.getByRole('button',{name:'Thêm món đã chọn'}).click();
  await expect(page).toHaveURL(/cart/);
  expect(state.writes).toEqual([6]);
});


test('V1 account single-item rebuy deep link selects only the requested historical line',async({page})=>{
  const other={...product,id:'receipt-other',name:'Món khác'};
  await signed(page,{items:[order.items[0],{...order.items[0],productId:other.id,productNameAtSale:other.name}]});
  await page.route('**/api/products',route=>route.fulfill({json:[product,other]}));
  await page.goto(detailUrl+'&rebuy=1&rebuyItem='+product.id);
  const chooser=page.getByRole('region',{name:'Chọn món muốn mua lại'});
  await expect(chooser.getByRole('checkbox',{name:/Mua lại Trà chanh DOP/})).toBeChecked();
  await expect(chooser.getByRole('checkbox',{name:/Mua lại Món khác/})).not.toBeChecked();
  await expect(chooser.locator('.customer216-rebuy-total')).toContainText('2 sản phẩm đã chọn');
});


test('V1 missing product artwork retains a compact history row on desktop and mobile',async({page})=>{
  const state=await signed(page);
  state.catalogImagePath=null;
  await page.goto(detailUrl);
  const row=page.locator('.customer26-order-product').first();
  const fallback=row.locator('.artwork-empty');
  await expect(fallback).toBeVisible();
  for(const width of [1440,390,320]){
    await page.setViewportSize({width,height:900});
    const box=await fallback.boundingBox(),rowBox=await row.boundingBox();
    expect(box!.width).toBeLessThanOrEqual(64);
    expect(box!.height).toBeLessThanOrEqual(64);
    expect(rowBox!.height).toBeLessThanOrEqual(100);
  }
});

test('V1 compact order, account, cart and search product photos share one soft shadow', async ({page})=>{
  const state=await signed(page);
  await mockSnackArtwork(page);
  state.cartQuantity=2;
  await page.emulateMedia({reducedMotion:'reduce'});
  for(const width of [390,1440]){
    await page.setViewportSize({width,height:900});
    for(const [path,selector] of [
      [detailUrl,'.customer26-order-product img[data-photo-calibrated][data-loaded]'],
      ['/account?tab=overview&ui=v1','.acct-active img[data-photo-calibrated][data-loaded]'],
      ['/cart?ui=v1','.cart25-image img[data-photo-calibrated][data-loaded]'],
    ] as const){
      await page.goto(path);
      const photo=page.locator(selector).first();
      await expect(photo).toBeVisible();
      await expect(photo).toHaveCSS('filter',/drop-shadow/);
      expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    }
    await page.goto('/products?ui=v1');
    await expect(page.locator('#catalog-view .commerce-product-card').first()).toBeVisible();
    if(width<768)await page.getByRole('button',{name:'Mở tìm kiếm sản phẩm'}).click();
    await page.getByRole('searchbox').click();
    await page.getByRole('searchbox').fill('Trà chanh');
    const result=page.locator('.v1-search-thumb img[data-photo-calibrated][data-loaded]').first();
    await expect(result).toBeVisible();
    await expect(result).toHaveCSS('filter',/drop-shadow/);
  }
});

test('V1 order detail retains the receipt offline and refreshes on reconnect', async ({page})=>{
  const state=await signed(page,{status:'shipping'});
  await page.goto(detailUrl);
  const panel=details(page);
  await expect(panel.locator('[aria-current="step"]')).toHaveText('Đang giao');
  await page.evaluate(()=>window.dispatchEvent(new Event('offline')));
  await expect(panel.getByRole('status').filter({hasText:'Đang hiển thị dữ liệu gần nhất'})).toBeVisible();
  state.order.status='completed';
  await page.evaluate(()=>window.dispatchEvent(new Event('online')));
  await expect(panel.locator('[aria-current="step"]')).toHaveText('Đã giao',{timeout:5000});
  await expect(panel.getByRole('status').filter({hasText:'Đang hiển thị dữ liệu gần nhất'})).toHaveCount(0);
});

test('V1 mixed receipt distinguishes aggregate and each issuer voucher', async ({page})=>{
  const part=(id:string,sellerName:string,partnerStoreId:string|null,discount:number,voucherCode:string,status:string)=>({
    id,sellerName,partnerStoreId,discount,voucherCode,status,subtotal:50000,shippingFee:0,total:50000-discount
  });
  await signed(page,{
    status:'completed',promotionCode:'DOP1',merchandiseDiscount:3000,discount:3000,total:97000,
    sellerOrders:[part('dop','DOP Mart',null,1000,'DOP1','completed'),part('partner','Gian hàng QA','qa',2000,'PARTNER2','cancelled')],
    items:[{...order.items[0],quantity:1,sellerOrderId:'dop'},{...order.items[0],quantity:1,sellerOrderId:'partner'}]
  });
  await page.goto(detailUrl);
  const panel=details(page);
  await expect(panel.getByText('Tổng ưu đãi sản phẩm lúc đặt',{exact:true})).toBeVisible();
  await expect(panel.getByText(/Đã giảm.*1\.000đ.*DOP1/)).toBeVisible();
  await expect(panel.getByText(/Giảm lúc đặt.*2\.000đ.*PARTNER2/)).toBeVisible();
  await expect(panel.getByText('Ưu đãi sản phẩm · DOP1',{exact:true})).toHaveCount(0);
});


test('V1 pending rebuy replays one key after a lost acknowledgement and reload',async({page})=>{
  const state=await signed(page);state.dropRebuy=true;
  await page.goto(detailUrl+'&rebuy=1');
  const chooser=page.getByRole('region',{name:'Chọn món muốn mua lại'});
  await chooser.getByRole('button',{name:'Thêm món đã chọn'}).click();
  await expect(chooser.getByRole('button',{name:'Thử lại yêu cầu'})).toBeVisible();
  expect(state.cartQuantity).toBe(2);
  state.cartFailed=true;
  await page.reload();
  const retry=chooser.getByRole('button',{name:'Thử lại yêu cầu'});
  await expect(retry).toBeVisible();
  await page.evaluate(()=>window.dispatchEvent(new Event('offline')));
  await expect(retry).toBeDisabled();
  expect(state.rebuyKeys).toHaveLength(1);
  await page.evaluate(()=>window.dispatchEvent(new Event('online')));
  await expect(retry).toBeEnabled();
  expect(state.rebuyKeys).toHaveLength(1);
  await retry.click();
  await expect(page).toHaveURL(/cart/);
  expect(state.writes).toEqual([2]);
  expect(state.rebuyKeys.length).toBe(2);
  expect(new Set(state.rebuyKeys).size).toBe(1);
});

test('V1 order list uses secondary row actions and exact monetary totals',async({page})=>{
 await signed(page,{status:'shipping',merchandiseDiscount:10000,total:90000,amountDue:90000,remainingAmountDue:90000});
 await page.goto(detailUrl);
 const footer=page.locator('.customer26-order-footer');
 await expect(footer.getByRole('button',{name:'Mua lại',exact:true})).toHaveClass(/purchase-btn-outline/);
 await expect(footer.locator('.purchase-btn-primary')).toHaveCount(0);
 const total=details(page).locator('.customer212-total strong');
 await expect(total).toHaveText('90.000đ');
});


for(const status of ['shipping','completed']) test('V1 retail order timeline separates current from completed '+status,async({page})=>{
  await signed(page,{status});
  await page.goto(detailUrl);
  const timeline=details(page).locator('.customer26-timeline');
  await expect(timeline).toBeVisible();
  const complete=timeline.locator('[data-step-state="complete"]');
  await expect(complete).toHaveCount(status==='shipping'?2:4);
  if(status==='shipping'){
    const current=timeline.locator('[data-step-state="current"]');
    await expect(current).toHaveCount(1);
    await expect(timeline.locator('[data-step-state="future"]')).toHaveCount(1);
  } else await expect(timeline.locator('[data-step-state="current"]')).toHaveCount(0);
});

test('V1 mobile order review is a bottom dialog with reachable primary action and restored focus',async({page})=>{
  await page.setViewportSize({width:390,height:844});
  const state=await signed(page,{status:'completed'});
  await page.goto(detailUrl);
  const heading=page.getByRole('heading',{name:'Đơn hàng của tôi',exact:true});
  await expect(heading.locator('.dop-task-heading-icon')).toBeVisible();
  await expect(details(page).getByRole('heading',{name:'Thông tin giao hàng'}).locator('.dop-task-heading-icon')).toBeVisible();
  const opener=page.getByRole('button',{name:'Mua lại',exact:true});
  await opener.click();
  const dialog=page.getByRole('dialog',{name:'Chọn món muốn mua lại'});
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('heading',{name:'Chọn món muốn mua lại'})).toBeFocused();
  const submit=dialog.getByRole('button',{name:'Thêm món đã chọn'});
  await expect(submit).toBeEnabled();
  const thumb=dialog.locator('.customer216-rebuy-line .transaction-product-thumb').first();
  expect((await thumb.boundingBox())!.width).toBeGreaterThanOrEqual(76);
  expect((await thumb.boundingBox())!.height).toBeGreaterThanOrEqual(76);
  await semanticColor(submit,'background-color','--cta-primary-bg');
  await semanticColor(dialog.locator('.customer216-rebuy-price'),'color','--text-primary');
  expect(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
  if(process.env.CAPTURE_ACCOUNT_PATTERN)await page.screenshot({path:process.env.CAPTURE_ACCOUNT_PATTERN+'/orders-rebuy-sheet-390.png',animations:'disabled'});
  const amount=dialog.locator('.customer216-rebuy-total > div');
  const [a,b]=await Promise.all([amount.boundingBox(),submit.boundingBox()]);
  expect(b!.x).toBeGreaterThanOrEqual(a!.x+a!.width-1);
  await expect.poll(async()=>{const r=await submit.boundingBox();return r?r.y+r.height:Infinity;}).toBeLessThanOrEqual(844);
  expect(b!.height).toBeGreaterThanOrEqual(44);
  await dialog.getByRole('checkbox').uncheck();
  await expect(submit).toBeDisabled();
  // Same chooser state survives moving from mobile sheet to desktop inline.
  await page.setViewportSize({width:1366,height:768});
  await expect(dialog).toHaveCount(0);
  const region=page.getByRole('region',{name:'Chọn món muốn mua lại'});
  await expect(region.getByRole('checkbox')).not.toBeChecked();
  await expect(region.getByRole('button',{name:'Thêm món đã chọn'})).toBeDisabled();
  const desktopThumb=region.locator('.customer216-rebuy-line .transaction-product-thumb').first();
  expect((await desktopThumb.boundingBox())!.width).toBeGreaterThanOrEqual(90);
  if(process.env.CAPTURE_ACCOUNT_PATTERN){
    await region.getByRole('checkbox').check();
    await page.screenshot({path:process.env.CAPTURE_ACCOUNT_PATTERN+'/orders-rebuy-resize-desktop-1366.png',animations:'disabled'});
    await region.getByRole('checkbox').uncheck();
  }
  await page.setViewportSize({width:390,height:844});
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('checkbox')).not.toBeChecked();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(opener).toBeFocused();
  expect(state.writes).toHaveLength(0);
  // Independent shopping shortcut is in the mobile account menu, not a second
  // visible CTA competing with the current order.
  await expect(page.locator('.order-shop-desktop')).toBeHidden();
  await page.getByRole('button',{name:'Menu tài khoản',exact:true}).click();
  const context=page.getByRole('region',{name:'Tác vụ màn hình'});
  const shop=context.getByRole('link',{name:'Mua sắm',exact:true});
  await expect(shop).toBeVisible();
  await shop.click();
  await expect(page).toHaveURL(/products/);
});

test('V1 short mobile receipt puts one main action after the secondary action',async({page})=>{
  await page.setViewportSize({width:320,height:568});
  await signed(page);
  await page.goto(url);
  const actions=receipt(page).locator('.order-confirm-actions');
  const secondary=actions.getByRole('link',{name:'Tiếp tục mua sắm'});
  const primary=actions.getByRole('button',{name:'Xem chi tiết đơn'});
  await expect(actions.locator('.purchase-btn-primary')).toHaveCount(1);
  const [left,right]=await Promise.all([secondary.boundingBox(),primary.boundingBox()]);
  expect(right!.x).toBeGreaterThanOrEqual(left!.x+left!.width-1);
  expect(right!.height).toBeGreaterThanOrEqual(44);
  await primary.click();
  await expect(details(page)).toBeFocused();
});

for (const width of [1366,1920]) {
  test('V1 desktop rebuy heading is unobscured and decision stays aligned '+width,async({page})=>{
    await page.setViewportSize({width,height:width===1366?768:1080});
    await signed(page,{status:'completed'});
    await page.goto(detailUrl);
    await page.getByRole('button',{name:'Mua lại',exact:true}).click();
    const region=page.getByRole('region',{name:'Chọn món muốn mua lại'});
    const heading=region.getByRole('heading',{name:'Chọn món muốn mua lại'});
    await expect(heading).toBeFocused();
    const sheet=page.locator('.dop-responsive-form-host').filter({has:region});
    await expect(sheet).not.toHaveAttribute('data-sheet-preparing','true');
    await expect(sheet).not.toHaveAttribute('data-sheet-motion','enter');
    const [header,title,thumb,price,link,submit] = await Promise.all([
      page.locator('header.site-header').boundingBox(),heading.boundingBox(),
      region.locator('.transaction-product-thumb').boundingBox(),region.locator('.customer216-rebuy-price').boundingBox(),
      region.getByRole('link',{name:/Xem chi tiết/}).boundingBox(),region.getByRole('button',{name:'Thêm món đã chọn'}).boundingBox()
    ]);
    expect(title!.y).toBeGreaterThanOrEqual(header!.y+header!.height-1);
    const kicker=await region.locator('.purchase-kicker').boundingBox();
    expect(kicker!.y).toBeGreaterThanOrEqual(header!.y+header!.height-1);
    expect(thumb!.width).toBeGreaterThanOrEqual(90);
    expect(price!.x).toBeGreaterThan(thumb!.x+thumb!.width);
    expect(link!.x).toBeGreaterThanOrEqual(price!.x+price!.width-1);
    expect(submit!.height).toBeGreaterThanOrEqual(44);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
    if(process.env.CAPTURE_ACCOUNT_PATTERN)await page.screenshot({path:process.env.CAPTURE_ACCOUNT_PATTERN+'/orders-rebuy-desktop-'+width+'.png',animations:'disabled'});
  });
}

test('V1 narrow rebuy keeps large artwork, separate link and reachable submit at 320px',async({page})=>{
  await page.setViewportSize({width:320,height:740});
  await signed(page,{status:'completed'});
  await page.goto(detailUrl);
  await page.getByRole('button',{name:'Mua lại',exact:true}).click();
  const dialog=page.getByRole('dialog',{name:'Chọn món muốn mua lại'});
  await expect(dialog).toBeVisible();
  const thumb=dialog.locator('.transaction-product-thumb');
  expect((await thumb.boundingBox())!.width).toBeGreaterThanOrEqual(76);
  const [price,link,submit]=await Promise.all([
    dialog.locator('.customer216-rebuy-price').boundingBox(),
    dialog.getByRole('link',{name:/Xem chi tiết/}).boundingBox(),
    dialog.getByRole('button',{name:'Thêm món đã chọn'}).boundingBox()
  ]);
  expect(price!.width).toBeGreaterThan(0);
  expect(link!.height).toBeGreaterThanOrEqual(44);
  await expect.poll(async()=>{const r=await dialog.getByRole('button',{name:'Thêm món đã chọn'}).boundingBox();return r?r.y+r.height:Infinity;}).toBeLessThanOrEqual(740);
  expect(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
  if(process.env.CAPTURE_ACCOUNT_PATTERN)await page.screenshot({path:process.env.CAPTURE_ACCOUNT_PATTERN+'/orders-rebuy-sheet-320.png',animations:'disabled'});
});

test('V1 offline order refresh and rebuy are locked until an authoritative reconnect', async ({page}) => {
  const state=await signed(page,{status:'shipping'});
  await page.goto(detailUrl);
  const panel=details(page);
  await expect(panel.locator('[aria-current="step"]')).toHaveText('Đang giao');
  const refresh=page.getByRole('button',{name:'Làm mới trạng thái',exact:true});
  await page.evaluate(()=>window.dispatchEvent(new Event('offline')));
  await expect(refresh).toBeDisabled();
  const retry=panel.getByRole('button',{name:'Thử lại',exact:true});
  await expect(retry).toBeDisabled();
  state.order.status='completed';
  await page.evaluate(()=>window.dispatchEvent(new Event('online')));
  await expect(panel.locator('[aria-current="step"]')).toHaveText('Đã giao');
  await page.getByRole('button',{name:'Mua lại',exact:true}).click();
  const chooser=page.getByRole('region',{name:'Chọn món muốn mua lại'});
  const submit=chooser.getByRole('button',{name:'Thêm món đã chọn'});
  await expect(submit).toBeEnabled();
  await page.evaluate(()=>window.dispatchEvent(new Event('offline')));
  await expect(submit).toBeDisabled();
  await expect(chooser.getByRole('status').filter({hasText:'Mất kết nối mạng'})).toBeVisible();
  if(process.env.CAPTURE_ACCOUNT_PATTERN)await page.screenshot({path:process.env.CAPTURE_ACCOUNT_PATTERN+'/orders-rebuy-offline-390.png',animations:'disabled'});
  expect(state.rebuyKeys).toHaveLength(0);
  state.catalogPrice=60000;
  await page.evaluate(()=>window.dispatchEvent(new Event('online')));
  await expect(chooser.getByRole('button',{name:'Thêm món đã chọn'})).toBeEnabled();
  await expect(chooser.locator('.customer216-rebuy-total strong')).toHaveText('120.000đ');
  expect(state.rebuyKeys).toHaveLength(0);
});

test('V1 receipt responsive detail preview preserves exact totals and one primary',async({page})=>{
  await signed(page,{status:'shipping',prepaidAmount:40000,amountDue:60000,remainingAmountDue:60000});
  for(const width of [320,375,390,768,1366,1920]){
    await page.setViewportSize({width,height:width>=1366?900:844});
    await page.goto(url);
    const summary=receipt(page);
    await expect(summary.locator('.commerce226-confirm-total strong')).toHaveText('60.000đ');
    await expect(summary.locator('.purchase-btn-primary')).toHaveCount(1);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
    if(process.env.CAPTURE_ACCOUNT_PATTERN&&[390,1366].includes(width))await page.screenshot({path:process.env.CAPTURE_ACCOUNT_PATTERN+'/orders-receipt-'+width+'.png',animations:'disabled'});
    await summary.getByRole('button',{name:'Xem chi tiết đơn'}).click();
    await expect(details(page)).toBeFocused();
    const thumb=details(page).locator('.v1-order-item-row .transaction-product-thumb');
    await expect(thumb).toHaveCSS('background-color','rgba(0, 0, 0, 0)');
    expect((await thumb.boundingBox())!.width).toBeGreaterThanOrEqual(width<768?64:72);
    const cost=details(page).getByRole('heading',{name:'Chi phí đơn hàng'});
    const receive=details(page).getByRole('heading',{name:'Thông tin giao hàng'});
    const [c,r]=await Promise.all([cost.boundingBox(),receive.boundingBox()]);
    if(width>=1024){expect(Math.abs(c!.y-r!.y)).toBeLessThanOrEqual(2);expect(r!.x).toBeGreaterThan(c!.x+c!.width);}
    else expect(r!.y).toBeGreaterThan(c!.y);
    if(process.env.CAPTURE_ACCOUNT_PATTERN&&[390,1366].includes(width))await page.screenshot({path:process.env.CAPTURE_ACCOUNT_PATTERN+'/orders-detail-'+width+'.png',animations:'disabled'});
  }
});

test('V1 opening order history offline does not claim there are no orders',async({page})=>{
  await signed(page);
  await page.addInitScript(()=>Object.defineProperty(navigator,'onLine',{configurable:true,get:()=>false}));
  await page.goto('/orders?ui=v1');
  await expect(page.getByRole('heading',{name:'Chưa tải được đơn hàng'})).toBeVisible();
  await expect(page.getByText('Mất kết nối mạng. Chưa có dữ liệu đơn hàng trên thiết bị.')).toBeVisible();
  await expect(page.getByRole('heading',{name:'Bạn chưa có đơn hàng'})).toHaveCount(0);
  await page.evaluate(()=>{Object.defineProperty(navigator,'onLine',{configurable:true,get:()=>true});window.dispatchEvent(new Event('online'));});
  await expect(page.locator('.customer26-order')).toHaveCount(1);
});

for(const status of ['pending','confirmed','cancelled']) test('V1 exact receipt distinguishes '+status,async({page})=>{
  await signed(page,{status});
  await page.goto(url);
  if(status==='cancelled'){
    const cancelled=page.getByRole('heading',{name:'Đơn hàng đã hủy',exact:true});
    await expect(cancelled).toBeVisible();
    await expect(receipt(page)).toHaveCount(0);
    await expect(page.getByText('Không cần thanh toán.',{exact:true}).first()).toBeVisible();
  }else{
    const panel=details(page);
    await expect(receipt(page)).toBeVisible();
    await expect(panel.locator('[aria-current="step"]')).toHaveText(status==='pending'?'Chờ xác nhận':'Đã xác nhận');
  }
});

// The shared markup is extracted, but V2 and V3 keep their own isolated CSS.
for (const design of ['v2','v3'] as const) for (const width of [390,1440]) {
  test(`${design} confirmation retains its own success artwork and action layout at ${width}px`, async ({page}) => {
    await page.setViewportSize({width,height:900});
    await signed(page);
    await page.goto(url.replace('ui=v1', 'ui='+design));
    const banner=receipt(page);
    await expect(banner).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('data-storefront-design',design);
    await expect(banner.locator('.commerce226-confirm-icon')).toHaveCSS('width',width===390?'60px':'86px');
    await expect(banner.locator('.commerce226-confirm-icon')).toHaveCSS('border-radius','50%');
    await expect(banner.locator('h2')).toHaveCSS('font-style','italic');
    await expect(banner.getByRole('button',{name:'Theo dõi đơn'})).toHaveCSS('min-height','52px');
    await expect(banner.getByRole('link',{name:'Tiếp tục mua sắm'})).toBeVisible();
    await banner.getByRole('button',{name:'Theo dõi đơn'}).click();
    await expect(page.locator('#order-detail-'+id)).toBeVisible();
  });
}

for(const width of [390,1366]) test('V1 ORDER-01 explicit rebuy selection survives shared stock allocation '+width,async({page})=>{
  await page.setViewportSize({width,height:900});
  const drink={...product,id:'drink',name:'Red Bull',unit:'Lon',price:12500,inventory:{quantity:6,availableQuantity:6},
    units:[{id:'can',name:'Lon',price:12500,multiplier:1,isDefault:true},{id:'pack',name:'Lốc 6',price:70700,multiplier:6,isDefault:false}]};
  const snack={...product,id:'snack',name:'Snack',unit:'Gói',price:5000,units:[]};
  const state=await signed(page,{status:'completed',total:88200,subtotal:88200,items:[
    {productId:drink.id,productNameAtSale:drink.name,unitId:'pack',unitName:'Lốc 6',unitMultiplier:6,quantity:1,unitPrice:70700},
    {productId:snack.id,productNameAtSale:snack.name,unitName:'Gói',unitMultiplier:1,quantity:1,unitPrice:5000},
    {productId:drink.id,productNameAtSale:drink.name,unitId:'can',unitName:'Lon',unitMultiplier:1,quantity:1,unitPrice:12500},
  ]});
  let stock=6,reads=0;
  await page.route('**/api/products',route=>{reads++;return route.fulfill({json:[{...drink,inventory:{quantity:stock,availableQuantity:stock}},snack]});});
  const writes:unknown[]=[];
  page.on('request',r=>{if(r.url().endsWith('/commerce/cart/rebuy')&&r.method()==='POST')writes.push(r.postDataJSON());});
  await page.goto('/orders?ui=v1');
  await page.getByRole('button',{name:'Mua lại',exact:true}).click();
  const panel=page.locator('#order-rebuy-panel'),pack=panel.getByRole('checkbox',{name:'Mua lại Red Bull · Lốc 6',exact:true}),
    can=panel.getByRole('checkbox',{name:'Mua lại Red Bull · Lon',exact:true}),chip=panel.getByRole('checkbox',{name:'Mua lại Snack · Gói',exact:true});
  const add=panel.getByRole('button',{name:'Thêm món đã chọn',exact:true});
  await expect(pack).toBeChecked();await expect(chip).toBeChecked();await expect(can).toBeDisabled();
  await panel.getByRole('button',{name:/Bỏ chọn tất cả/}).click();
  await expect(pack).not.toBeChecked();await expect(chip).not.toBeChecked();await expect(can).not.toBeChecked();await expect(add).toBeDisabled();
  await expect(panel.locator('.customer216-rebuy-total')).toContainText('0đ');
  expect(writes).toHaveLength(0);
  await expect(panel.getByRole('button',{name:'Chọn tất cả (2)',exact:true})).toBeVisible();
  await panel.getByRole('button',{name:/Chọn tất cả/}).click();
  await expect(pack).toBeChecked();await expect(chip).toBeChecked();await expect(can).toBeDisabled();
  await pack.uncheck();await expect(can).toBeEnabled();await expect(can).not.toBeChecked();await expect(chip).toBeChecked();
  await panel.getByRole('button',{name:/Chọn tất cả/}).click();
  await panel.getByRole('button',{name:/Bỏ chọn tất cả/}).click();
  await expect(add).toBeDisabled();
  // Changing physical availability after an explicit deselection does not change intent.
  stock=12;const before=reads;
  await page.evaluate(()=>{window.dispatchEvent(new Event('offline'));window.dispatchEvent(new Event('online'));});
  await expect.poll(()=>reads).toBeGreaterThan(before);
  await expect(can).toBeEnabled();await expect(add).toBeDisabled();
  await expect(pack).not.toBeChecked();await expect(chip).not.toBeChecked();await expect(can).not.toBeChecked();
  await can.check();await chip.check();await expect(panel.locator('.customer216-rebuy-total')).toContainText('17.500đ');
  await add.click();await expect(page).toHaveURL(/cart/);
  expect(writes).toHaveLength(1);
  expect(writes[0]).toMatchObject({groupId:null,lines:[{productId:'snack',quantity:1},{productId:'drink',unitId:'can',quantity:1}]});
  expect(state.rebuyKeys).toHaveLength(1);
});
