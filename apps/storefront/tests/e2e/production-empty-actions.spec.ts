import { expect, test, type Page } from '@playwright/test';

const store = {
  id: 'fixture-store', name: 'Quầy thử nghiệm', tagline: 'Bánh nhà làm', description: '',
  ownerName: '', contactInfo: '', themeTone: 'green', status: 'ACTIVE', dailyHours: null,
  sortOrder: 0, availability: 'open', isOpenNow: true, activeProductCount: 0,
  inStockProductCount: 0, availableProductCount: 0, previewProducts: [],
};
const profile = { id: 'customer', name: 'Người mua', email: 'fixture@example.test', phone: '' };

async function setupMarket(page: Page, result: 'empty' | 'populated' | 'error', signedIn = false) {
  if (signedIn) await page.addInitScript(() => localStorage.setItem('dop_customer_access_token', 'fixture-customer'));
  await page.route('**/api/**', async route => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/partner-stores') {
      if (result === 'error') return route.fulfill({ status: 503, json: { message: 'Unavailable' } });
      return route.fulfill({ json: result === 'populated' ? [store] : [] });
    }
    await route.fulfill({ json: path === '/api/seller' ? { store: null, products: [], vouchers: [] }
      : path === '/api/commerce/profile' ? profile : [] });
  });
}

for (const design of ['v1', 'v3']) {
  test(`${design} confirmed empty directory opens the enrollment login directly`, async ({ page }) => {
    await setupMarket(page, 'empty');
    await page.goto('/partner-stores?ui=' + design);
    await expect(page.locator('html')).toHaveAttribute('data-storefront-design', design);
    const empty = page.locator('.partner-market .v2-office-shop-empty');
    await expect(empty).toContainText('Hiện chưa có gian hàng liên kết nào mở kệ.');
    const register = empty.getByRole('link', { name: 'Đăng ký gian hàng' });
    await expect(register).toHaveAttribute('href', /\/my-store$/);
    await expect(register).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await register.click();
    await expect(page).toHaveURL(/\/login\?/);
    expect(new URL(page.url()).searchParams.get('redirect')).toBe('/my-store');
  });

  test(`${design} confirmed empty directory leads signed-in customer to registration form`, async ({ page }) => {
    await setupMarket(page, 'empty', true);
    await page.goto('/partner-stores?ui=' + design);
    await page.locator('.partner-market').getByRole('link', { name: 'Đăng ký gian hàng' }).click();
    await expect(page).toHaveURL(/\/my-store$/);
    const welcome = page.getByRole('dialog', { name: 'Chào mừng chủ gian hàng!' });
    await expect(welcome).toBeVisible();
    await welcome.getByRole('button', { name: 'Đã hiểu, tiếp tục' }).click();
    await expect(page.getByRole('heading', { name: 'Đăng ký gian hàng liên kết' })).toBeVisible();
  });

  test(`${design} filtered empty state is not enrollment`, async ({ page }) => {
    await setupMarket(page, 'populated');
    await page.goto('/partner-stores?ui=' + design);
    await page.getByRole('searchbox', { name: 'Tìm gian hàng' }).fill('không tồn tại');
    const empty = page.locator('.partner-market .v2-office-shop-empty');
    await expect(empty).toContainText('Không có gian hàng khớp với tìm kiếm hoặc bộ lọc.');
    await expect(empty.getByRole('link', { name: 'Đăng ký gian hàng' })).toHaveCount(0);
    await empty.getByRole('button', { name: 'Xóa bộ lọc' }).click();
    await expect(page.getByRole('heading', { name: store.name })).toBeVisible();
  });

  test(`${design} unavailable market offers retry, not enrollment`, async ({ page }) => {
    await setupMarket(page, 'error');
    await page.goto('/partner-stores?ui=' + design);
    const empty = page.locator('.partner-market .v2-office-shop-empty');
    await expect(empty).toContainText('Chưa tải được danh sách gian hàng.');
    await expect(empty.getByRole('button', { name: 'Thử lại' })).toBeVisible();
    await expect(empty.getByRole('link', { name: 'Đăng ký gian hàng' })).toHaveCount(0);
  });
}

test('V1 checkout directs invalid delivery to fields, then restores the confirmation action', async ({ page }) => {
  const product = {
    id: 'sku-fixture', name: 'Snack thử', price: 10000, unit: 'Gói', category: 'snack',
    brand: 'DOP', active: true, inventory: { quantity: 10, availableQuantity: 10 },
  };
  let checkoutCalls = 0;
  await page.addInitScript(() => localStorage.setItem('dop_customer_access_token', 'fixture-customer'));
  await page.route('**/api/**', async route => {
    const path = new URL(route.request().url()).pathname;
    let json: unknown = [];
    if (path === '/api/commerce/profile') json = profile;
    if (path === '/api/products') json = [product];
    if (path === '/api/categories') json = [{ id: 'snack', name: 'Snack' }];
    if (path === '/api/commerce/cart') json = [{ productId: product.id, quantity: 1,
      unitPrice: product.price, availableUnitStock: 10, product }];
    if (path === '/api/commerce/quote') json = {
      subtotal: 10000, shippingFee: 0, shippingDiscount: 0, merchandiseDiscount: 0,
      discount: 0, total: 10000, reviewToken:'fixture-quote', amountDue: 10000,
      prepaid: { balance: 0, eligible: 10000, applied: 0, remaining: 0 },
    };
    if (path === '/api/commerce/checkout') checkoutCalls++;
    await route.fulfill({ json });
  });
  await page.goto('/checkout?ui=v1');
  await expect(page.locator('html')).toHaveAttribute('data-storefront-design', 'v1');
  await page.locator('#chk-name').fill('Người mua');
  const remedy = page.getByRole('button', { name:'Bổ sung thông tin', exact: true });
  await expect(remedy).toBeEnabled();
  await expect(page.locator('#checkout-delivery-reminder')).toContainText('số điện thoại, địa chỉ nhận hàng');
  await expect(page.getByRole('button', { name:'Xác nhận đặt hàng', exact: true })).toHaveCount(0);
  await remedy.click();
  await expect(page.locator('#chk-phone')).toBeFocused();
  await page.locator('#chk-phone').fill('1234');
  await expect(remedy).toBeVisible();
  expect(checkoutCalls).toBe(0);
  await page.locator('#chk-phone').fill('0900000000');
  await remedy.click();
  await expect(page.locator('#chk-street')).toBeFocused();
  await page.locator('#chk-street').fill('Bàn A12 tầng 3');
  await expect(page.getByRole('button', { name:'Xác nhận đặt hàng', exact: true })).toBeEnabled();
  await expect(page.locator('#checkout-delivery-reminder')).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(checkoutCalls).toBe(0);
});
