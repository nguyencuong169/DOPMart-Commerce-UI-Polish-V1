import { expect, test, type Page } from '@playwright/test';
import { fileURLToPath } from 'node:url';

const product = {
  id: 'sku-04990', name: 'Red Bull 250 ml', category: 'drinks', price: 12500, unit: 'Lon 250 ml',
  active: true, imagePath: '/uploads/products/sku-04990/can.webp',
  inventory: { quantity: 8, reservedQuantity: 2 },
};
const order = {
  id: 'seller-part-demo', orderId: 'DOP-DEMO', sellerName: 'Xế Chiều Demo', status: 'pending',
  subtotal: 25000, total: 25000, shippingFee: 0, discount: 0, createdAt: '2026-12-22T08:00:00Z',
  items: [{ productId: product.id, productNameAtSale: product.name, quantity: 2, unitName: product.unit, unitPrice: product.price }],
};

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.route('**/uploads/products/sku-0*/can.webp', route => {
    const image = new URL(route.request().url()).pathname;
    return route.fulfill({path: fileURLToPath(new URL('../../../api' + image, import.meta.url))});
  });
  await page.addInitScript(() => localStorage.setItem('dop_customer_access_token', 'fixture-seller'));
});

async function sellerFixture(page: Page, status = 'ACTIVE') {
  let quantity = 8;
  const writes: { path: string; body: unknown }[] = [];
  await page.route('**/api/**', async route => {
    const path = new URL(route.request().url()).pathname;
    let result: unknown = [];
    if (route.request().method() !== 'GET') {
      const body = route.request().postDataJSON();
      writes.push({ path, body });
      if (path === '/api/seller/products/sku-04990/stock') quantity += body.delta;
      result = {};
    } else if (path === '/api/commerce/profile') {
      result = { name: 'Chủ gian hàng', email: 'seller@example.test' };
    } else if (path === '/api/seller') {
      result = { store: { id: 'demo', name: 'Xế Chiều Demo', status, operationsContact: 'Nội bộ' },
        products: [{ ...product, inventory: { ...product.inventory, quantity } },
          { ...product, id: 'sku-07617', name: 'Red Bull Extra 250 ml', imagePath: '/uploads/products/sku-07617/can.webp',
            price: 14500, inventory: { quantity: 3, reservedQuantity: 3 } },
          { ...product, id: 'draft-01', name: 'Trà chanh', imagePath: null,
            unit: 'Ly', price: 15000, active: false, inventory: { quantity: 0, reservedQuantity: 0 } },
        ], vouchers: [] };
    } else if (path === '/api/categories') {
      result = [{ id: 'drinks', name: 'Đồ uống' }];
    } else if (path === '/api/seller/orders/queue') {
      result = { open: 1, pending: 1 };
    } else if (path === '/api/seller/orders/history') {
      result = { page: 1, pageSize: 20, total: 0, items: [] };
    } else if (path === '/api/seller/orders') {
      result = [order];
    }
    await route.fulfill({ json: result });
  });
  return writes;
}

test('desktop V3 keeps the filtered row still; draft guard and keyboard focus work', async ({ page }, info) => {
  test.skip((info.project.use.viewport?.width ?? 1440) < 1024, 'Desktop interaction');
  await sellerFixture(page);
  for (const width of [1440, 1280, 1024]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/my-store?ui=v3');
    const search = page.getByRole('searchbox', { name: 'Tìm sản phẩm của gian hàng' });
    await search.fill('Red Bull');
    const row = page.locator('.seller-product-row').filter({ has: page.getByText(product.name, { exact: true }) });
    const edit = row.getByRole('button', { name: 'Sửa', exact: true });
    const before = await row.boundingBox();
    await edit.click();
    const editor = page.getByRole('dialog', { name: 'Sửa sản phẩm' });
    const name = editor.getByRole('textbox', { name: 'Tên sản phẩm' });
    await expect(name).toBeFocused();
    const after = await row.boundingBox();
    expect(before).not.toBeNull();
    expect(after).not.toBeNull();
    for (const key of ['x', 'y', 'width', 'height'] as const) {
      expect(Math.abs(after![key] - before![key])).toBeLessThan(1);
    }
    await name.fill('Bản nháp');
    await page.keyboard.press('Escape');
    const discard = page.getByRole('dialog', { name: 'Bỏ thay đổi chưa lưu?' });
    await discard.getByRole('button', { name: 'Tiếp tục chỉnh sửa' }).click();
    await expect(name).toHaveValue('Bản nháp');
    await page.keyboard.press('Escape');
    await discard.getByRole('button', { name: 'Bỏ thay đổi', exact: true }).click();
    await expect(editor).toHaveCount(0);
    await expect(edit).toBeFocused();
    await expect(search).toHaveValue('Red Bull');
    await expect(row.getByRole('button', { name: 'Điều chỉnh tồn', exact: true })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    if (process.env.DOP_SELLER_PREVIEW_DIR) {
      await search.clear();
      await expect(page.locator('.seller-product-row')).toHaveCount(3);
      await page.evaluate(() => document.fonts.ready);
      await page.screenshot({path: `${process.env.DOP_SELLER_PREVIEW_DIR}/V3-${width}-Bang-san-pham.png`});
      await edit.click();
      await page.screenshot({path: `${process.env.DOP_SELLER_PREVIEW_DIR}/V3-${width}-Sua-san-pham.png`});
    }
  }
});

test('desktop stock writes once; tab preference never overrides an order link', async ({ page }, info) => {
  test.skip((info.project.use.viewport?.width ?? 1440) < 1024, 'Desktop interaction');
  const writes = await sellerFixture(page);
  await page.goto('/my-store?ui=v3');
  const row = page.locator('.seller-product-row').filter({ has: page.getByText(product.name, { exact: true }) });
  await row.getByRole('button', { name: 'Điều chỉnh tồn', exact: true }).click();
  const stock = page.getByRole('dialog', { name: 'Điều chỉnh tồn' });
  await stock.getByLabel('Số lượng thay đổi').fill('3');
  await stock.getByLabel('Lý do').fill('Nhập thêm');
  await stock.getByRole('button', { name: 'Xác nhận cập nhật tồn' }).click();
  await expect(stock).toHaveCount(0);
  await expect(row).toContainText('9 khả dụng');
  expect(writes).toEqual([{ path: '/api/seller/products/sku-04990/stock',
    body: { delta: 3, reason: 'Nhập thêm', expectedQuantity: 8, expectedReservedQuantity: 2, key: expect.any(String) } }]);
  await page.locator('.seller-workspace-tabs').getByRole('button', { name: 'Voucher' }).click();
  await expect(page.getByRole('heading', { name: 'Voucher của quầy' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Voucher của quầy' })).toBeVisible();
  await page.goto('/my-store?ui=v3&order=' + order.id);
  const part = page.locator('#seller-part-' + order.id);
  await expect(part).toHaveAttribute('aria-current', 'true');
  await part.getByRole('button', { name: 'Hủy phần đơn', exact: true }).click();
  await expect(part.getByRole('heading', { name: 'Xác nhận: Hủy phần đơn' })).toBeFocused();
  await expect(part.getByRole('button', { name: 'Hủy phần đơn', exact: true })).toHaveClass(/v3-seller-confirm-cancel/);
  if (process.env.DOP_SELLER_PREVIEW_DIR)
    await page.screenshot({path: `${process.env.DOP_SELLER_PREVIEW_DIR}/V3-1440-Huy-phan-don.png`});
  await part.getByRole('button', { name: 'Quay lại', exact: true }).click();
  expect(writes).toHaveLength(1);
});

test('V3 mobile retains the inline editor and the original overflow actions', async ({ page }, info) => {
  test.skip((info.project.use.viewport?.width ?? 1440) > 610, 'Mobile regression');
  await sellerFixture(page);
  await page.goto('/my-store?ui=v3');
  await expect(page.getByRole('heading', { name: 'Hồ sơ gian hàng' })).toBeVisible();
  await page.locator('.seller-workspace-tabs').getByRole('button', { name: 'Sản phẩm' }).click();
  const row = page.locator('.seller-product-row').filter({ has: page.getByText(product.name, { exact: true }) });
  await row.getByLabel('Thao tác ' + product.name).click();
  await expect(row.getByRole('button', { name: 'Điều chỉnh tồn' })).toBeVisible();
  await row.getByRole('button', { name: 'Sửa', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Sửa sản phẩm' })).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('V3 desktop keeps a shop awaiting approval on its profile', async ({ page }, info) => {
  test.skip((info.project.use.viewport?.width ?? 1440) < 1024, 'Desktop interaction');
  await sellerFixture(page, 'PENDING');
  await page.goto('/my-store?ui=v3');
  await expect(page.getByRole('heading', { name: 'Hồ sơ gian hàng' })).toBeVisible();
});
