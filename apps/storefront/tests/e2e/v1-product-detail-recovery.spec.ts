import { expect, test, type Page } from '@playwright/test';

const product = {
  id: 'audit-a', name: 'Snack phô mai', category: 'snacks', brand: 'DOP',
  price: 12500, unit: 'Gói 50 g', baseUnit: 'gói', active: true,
  inventory: { quantity: 40 },
  units: [
    { id: 'single', name: 'Gói 50 g', multiplier: 1, price: 12500, isDefault: true },
    { id: 'pack', name: 'Lốc 6 gói', multiplier: 6, price: 70000 },
  ],
};
const nextProduct = { ...product, id: 'audit-b', name: 'Snack bắp' };

function mockCatalog(page: Page) {
  return page.route('**/api/**', route => {
    const path = new URL(route.request().url()).pathname;
    const result = path === '/api/products' ? [product]
      : path === '/api/products/audit-a' ? product
      : [];
    return route.fulfill({ json: result });
  });
}

test('V1 pending and failed navigation cannot add the previous SKU', async ({ page }) => {
  await mockCatalog(page);
  let fail = true;
  let releaseResponse = () => {};
  const delayedResponse = new Promise<void>(resolve => { releaseResponse = resolve; });
  await page.route('**/api/products/audit-b', async route => {
    await delayedResponse;
    await route.fulfill(fail
      ? { status: 503, json: { message: 'offline' } }
      : { json: nextProduct });
  });
  await page.goto('/product?id=audit-b&ui=v1', { waitUntil: 'commit' });
  // Create real same-document history, then return to the uncached SKU with browser Back.
  await page.waitForRequest('**/api/products/audit-b');
  await page.evaluate(() => {
    const app = document.querySelector('#app') as HTMLElement & {
      __vue_app__: { config: { globalProperties: { $router: { push(path: string): Promise<unknown> } } } };
    };
    return app.__vue_app__.config.globalProperties.$router.push('/product?id=audit-a&ui=v1');
  });
  await expect(page.getByRole('heading', { name: product.name, exact: true })).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(/id=audit-b/);
  const actions = page.locator('.pdp25-actions');
  await expect(actions).toHaveCount(0);
  await expect(page.getByRole('heading', { name: product.name, exact: true })).toHaveCount(0);
  releaseResponse();
  await expect(page.getByRole('heading', { name: 'Chưa tải được sản phẩm', exact: true })).toBeVisible();
  await expect(actions).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem('dop_remote_guest_cart'))).toBeNull();
  fail = false;
  await page.getByRole('button', { name: 'Thử lại', exact: true }).click();
  await expect(page.getByRole('heading', { name: nextProduct.name, exact: true })).toBeVisible();
  await actions.getByRole('button', { name: 'Thêm vào giỏ', exact: true }).click();
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('dop_remote_guest_cart') ?? '[]')
    .map(({ productId, qty }: { productId: string; qty: number }) => ({ productId, qty }))))
    .toEqual([{ productId: nextProduct.id, qty: 1 }]);
});

test('V1 rejects malformed detail and a different SKU, then retries the requested product', async ({ page }) => {
  await mockCatalog(page);
  let response = 0;
  const payloads = [{ message: 'invalid payload' }, product, { ...nextProduct, units: [null] }, nextProduct];
  await page.route('**/api/products/audit-b', route => route.fulfill({ json: payloads[response++] }));
  await page.goto('/product?id=audit-b&ui=v1');
  const error = page.getByRole('heading', { name: 'Chưa tải được sản phẩm', exact: true });
  const retry = page.getByRole('button', { name: 'Thử lại', exact: true });
  for (let attempt = 1; attempt <= 3; attempt++) {
    await expect(error).toBeVisible();
    await expect(page.locator('.pdp25-actions')).toHaveCount(0);
    expect(response).toBe(attempt);
    await retry.click();
  }
  await expect(page.getByRole('heading', { name: nextProduct.name, exact: true })).toBeVisible();
  await expect(error).toHaveCount(0);
  await page.goto('/products?ui=v1');
  await expect(page).toHaveURL(/\/products/);
  await expect(page.locator('#catalog-view .product-title').getByText(product.name, { exact: true })).toBeVisible();
});

test('V1 detail uses the selected packaging throughout a direct product link', async ({ page }) => {
  await mockCatalog(page);
  await page.goto('/product?id=audit-a&ui=v1');
  const disclosure = page.getByRole('button', { name: 'Thông tin sản phẩm', exact: true });
  await expect(page.getByRole('heading', { name: product.name, exact: true })).toBeVisible();
  if (await disclosure.isVisible()) await disclosure.click();
  const detailPackaging = page.locator('#pdp25-detail-content dt').getByText('Quy cách', { exact: true }).locator('+ dd');
  const galleryPackaging = page.locator('.pdp211-quick-facts');
  const purchase = page.locator('.pdp25-info .pdp25-prices strong');
  for (const [name, price] of [['Lốc 6 gói', '70.000đ'], ['Gói 50 g', '12.500đ']]) {
    await page.getByRole('radio', { name: new RegExp(name) }).click();
    await expect(detailPackaging).toHaveText(name);
    await expect(galleryPackaging).toContainText(name);
    await expect(purchase).toContainText(price);
  }
});

test('V1 unit keyboard navigation skips unavailable options and focuses the selected unit', async ({ page }) => {
  const unavailable = { id: 'carton', name: 'Thùng 48 gói', multiplier: 48, price: 500000 };
  const detail = { ...product, units: [product.units[0], unavailable, product.units[1]] };
  await page.route('**/api/**', route => {
    const path = new URL(route.request().url()).pathname;
    return route.fulfill({ json: path === '/api/products' ? [detail] : path === '/api/products/audit-a' ? detail : [] });
  });
  await page.goto('/product?id=audit-a&ui=v1');
  const single = page.getByRole('radio', { name: /Gói 50 g/ });
  const carton = page.getByRole('radio', { name: /Thùng 48 gói/ });
  const pack = page.getByRole('radio', { name: /Lốc 6 gói/ });
  await expect(carton).toBeDisabled();
  await single.focus();
  await single.press('ArrowRight');
  await expect(pack).toHaveAttribute('aria-checked', 'true');
  await expect(pack).toBeFocused();
  await pack.press('Home');
  await expect(single).toBeFocused();
  await expect(single).toHaveAttribute('aria-checked', 'true');
  await single.press('End');
  await expect(pack).toBeFocused();
});
