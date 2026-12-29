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

test('selected packs and singles share the same limit for quantity increases', async ({ page, context }) => {
  const quotes = await mockCart(context, 7);
  await seedGuest(page, [guestLine(single, 1, 7), guestLine(pack, 1, 1)]);
  await page.goto('/cart?ui=v1');
  const singles = page.locator('.cart25-row').filter({ hasText: single.name });
  const packs = page.locator('.cart25-row').filter({ hasText: pack.name });
  const increase = singles.getByRole('button', { name: /^Tăng/ });
  await expect(increase).toBeDisabled();
  await expect(singles.getByText('Dùng chung tồn kho với quy cách đã chọn.')).toBeVisible();
  await expect(pay(page)).toBeEnabled();
  await packs.getByRole('checkbox').uncheck();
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
