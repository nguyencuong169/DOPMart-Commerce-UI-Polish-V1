import { expect, test, type Page } from '@playwright/test';

const product = { id:'checkout-item', name:'Sản phẩm QA', price:25000, unit:'Lon',
  category:'drinks', active:true, inventory:{quantity:30,availableQuantity:30} };
const addresses = [
  {id:'a',recipient:'Nguyễn Minh Anh',phone:'0900000001',address:'Bàn A12 · Tầng 14'},
  {id:'b',recipient:'Trần Thu Hà',phone:'0900000002',address:'Bàn A12 · Tầng 14'},
];
async function setup(page: Page) {
  const state = { subtotal:50000, changingPrice:false, addressUnavailable:false, addressReads:0, posts:0 };
  await page.addInitScript(() => localStorage.setItem('dop_customer_access_token','checkout-ui-fixture'));
  await page.route('**/api/**', route => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/products') return route.fulfill({json:[product]});
    if (path === '/api/commerce/profile') return route.fulfill({json:{id:'ui-checkout', name:'QA', phone:'0900000000'}});
    if (path === '/api/commerce/addresses') {
      state.addressReads++;
      return state.addressUnavailable ? route.fulfill({status:503,json:{message:'unavailable'}}) : route.fulfill({json:addresses});
    }
    if (path === '/api/commerce/cart') return route.fulfill({json:[{productId:product.id,quantity:2,unitName:'Lon',unitPrice:25000,availableUnitStock:30,product}]});
    if (path === '/api/commerce/quote') {
      if (route.request().postDataJSON().code === 'HETHAN')
        return route.fulfill({status:400,json:{code:'VOUCHER_EXPIRED',message:'Mã ưu đãi đã hết hạn.'}});
      return route.fulfill({json:{subtotal:state.subtotal,total:state.subtotal,shippingFee:0,
        merchandiseDiscount:0,shippingDiscount:0,reviewToken:'qa-'+state.subtotal}});
    }
    if (path === '/api/commerce/checkout') {
      state.posts++;
      if (state.changingPrice) state.subtotal = 60000;
      return route.fulfill({status:409,json:{code:'CHECKOUT_REVIEW_REQUIRED'}});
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
  expect(state.posts).toBe(0);
});

test('changed total requires a separate review before another confirmation', async ({page}) => {
  const state = await setup(page);
  state.changingPrice = true;
  await page.goto('/checkout?ui=v1');
  await chooseFirstAddress(page);
  await confirm(page).click();
  const notice = page.locator('#checkout-price-review');
  await expect(notice).toHaveText(/50.000đ thành 60.000đ/);
  await expect(notice).toBeInViewport({ratio:1});
  await expect(notice).toBeFocused();
  await expect(confirm(page)).toHaveCount(0);
  expect(state.posts).toBe(1);
  await page.getByRole('button',{name:'Đã xem lại tổng tiền',exact:true}).click();
  await expect(confirm(page)).toBeEnabled();
  await expect(confirm(page)).toBeFocused();
  expect(state.posts).toBe(1);
});

test('updated quote hides stale line prices and retains item quantities', async ({page}) => {
  const state = await setup(page);
  state.subtotal = 60000;
  await page.goto('/checkout?ui=v1');
  const summary = page.getByRole('complementary',{name:'Đơn hàng của bạn'});
  await expect(summary.locator('.purchase-rail-amount')).toContainText('60.000đ');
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
