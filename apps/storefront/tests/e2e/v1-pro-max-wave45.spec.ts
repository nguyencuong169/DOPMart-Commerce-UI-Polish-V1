import { expect, test } from '@playwright/test';

const dopProduct = {
  id: 'sku-dop-w45',
  name: 'Nước khoáng LaVie 500ml',
  unit: 'Chai 500ml',
  category: 'drinks',
  brand: 'LaVie',
  price: 12000,
  oldPrice: 15000,
  badge: '',
  isNew: false,
  isFeatured: true,
  salesRank: 1,
  desc: '',
  origin: 'Việt Nam',
  shelfLife: '',
  calories: '',
  sugar: '',
  sodium: '',
  protein: '',
  inventory: { quantity: 20, availableQuantity: 20 },
  imagePath: 'uploads/products/fixture/dop.svg',
  units: [{ id: 'u-dop-w45', productId: 'sku-dop-w45', name: 'Chai 500ml', multiplier: 1, price: 12000, isDefault: true, imagePath: 'uploads/products/fixture/dop.svg' }],
};

const partnerStore = {
  id: 'booth-1',
  name: 'Bếp Cô Ba',
  tagline: 'Món ngon nhà làm',
  themeTone: 'green',
  status: 'ACTIVE',
  isOpenNow: true,
  availability: 'open',
  voucherEligible: true,
  selfFulfilled: true,
  activeProductCount: 1,
  inStockProductCount: 1,
  availableProductCount: 1,
  previewProducts: [],
};

const partnerProduct = {
  ...dopProduct,
  id: 'sku-partner-w45',
  name: 'Trà sữa Ô Long kem trứng nướng',
  unit: 'Ly 500ml',
  price: 28000,
  oldPrice: null,
  partnerStoreId: 'booth-1',
  partnerStore,
  imagePath: 'uploads/products/fixture/partner.svg',
  units: [{ id: 'u-partner-w45', productId: 'sku-partner-w45', name: 'Ly 500ml', multiplier: 1, price: 28000, isDefault: true, imagePath: 'uploads/products/fixture/partner.svg' }],
};

const tinySvg = '<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32"><rect width="32" height="32" rx="6"/></svg>';

test('V1 Wave 4-5: 320px Hero philosophy fits, empty-history search ArrowDown works, dynamic titles update, and mobile inputs are >=16px', async ({ page }) => {
  await page.addInitScript(() => {
    if (!sessionStorage.getItem('w45-guest-seeded')) {
      sessionStorage.setItem('w45-guest-seeded', '1');
      localStorage.removeItem('dop_discovery_v1');
      localStorage.setItem('dop_remote_guest_cart', JSON.stringify([
        { id: 'sku-dop-w45:u-dop-w45', productId: 'sku-dop-w45', unitId: 'u-dop-w45', qty: 1, stock: 20, unitPrice: 12000, unitName: 'Chai 500ml', checked: true },
      ]));
    }
  });
  await page.route('**/uploads/**', route => route.fulfill({ contentType: 'image/svg+xml', body: tinySvg }));
  await page.route('**/api/**', route => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/products') return route.fulfill({ json: [dopProduct] });
    if (path === '/api/categories') return route.fulfill({ json: [{ id: 'drinks', name: 'Đồ uống', icon: '' }] });
    if (path === '/api/commerce/guest/quote') {
      return route.fulfill({
        json: {
          subtotal: 12000,
          shippingFee: 0,
          total: 12000,
          reviewToken: 'tok-w45',
          items: [{ productId: 'sku-dop-w45', unitId: 'u-dop-w45', quantity: 1, name: dopProduct.name, unitName: 'Chai 500ml', unitPrice: 12000 }],
        },
      });
    }
    return route.fulfill({ json: [] });
  });

  await page.setViewportSize({ width: 320, height: 844 });
  await page.goto('/?ui=v1');
  await expect(page).toHaveTitle('DOP Mart — Siêu thị ăn vặt văn phòng');
  const philosophy = page.locator('#hero-section .campaign-philosophy');
  await expect(philosophy).toBeVisible();
  expect(await philosophy.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);

  await page.setViewportSize({ width: 1280, height: 844 });
  const searchInput = page.locator('#desktop-search');
  await searchInput.click();
  await expect(page.locator('#commerce28-search-suggestions .v1-search-discovery')).toBeVisible();
  await page.keyboard.press('ArrowDown');
  expect(await page.evaluate(() => Boolean(document.activeElement?.closest('.v1-search-discovery')))).toBe(true);

  await page.goto('/duong-dan-khong-ton-tai?ui=v1');
  await expect(page).toHaveTitle('Không tìm thấy trang — DOP Mart');

  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/checkout?ui=v1');
  await expect(page).toHaveTitle('Thanh toán — DOP Mart');
  await page.getByRole('radio', { name: /DOP giao hàng/ }).check();
  const phoneFontSize = await page.locator('#guest-phone').evaluate(el => Number.parseFloat(getComputedStyle(el).fontSize));
  const noteFontSize = await page.locator('#guest-note').evaluate(el => Number.parseFloat(getComputedStyle(el).fontSize));
  expect(phoneFontSize).toBeGreaterThanOrEqual(16);
  expect(noteFontSize).toBeGreaterThanOrEqual(16);
});

test('V1 Wave 4-5: Prepaid syncs CustomerNav and MobileBnav active state, validates gift email inline, and Login offers return link', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('dop_customer_access_token', 'qa-w45-prepaid'));
  await page.route('**/api/**', route => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/commerce/profile') {
      return route.fulfill({ json: { id: 'u1', name: 'Trần Minh', email: 'minh@example.test', phone: '0901234567' } });
    }
    if (path.endsWith('/prepaid/plans')) {
      return route.fulfill({ json: [{ id: 'plan-200', name: 'Thẻ 200.000đ', faceValue: 200000, price: 190000, active: true }] });
    }
    if (path === '/api/commerce/prepaid') {
      return route.fulfill({ json: { cards: [], purchases: [], entries: [] } });
    }
    return route.fulfill({ json: [] });
  });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/account?ui=v1');
  await page.getByRole('button', { name: 'Menu tài khoản', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Menu tài khoản' });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('link', { name: 'Thẻ trả trước', exact: true }).click();

  await expect(page).toHaveURL(/\/prepaid/);
  await expect(page).toHaveTitle('Thẻ trả trước — DOP Mart');
  await expect(page.locator('.mobile-bnav').getByRole('button', { name: 'Menu tài khoản' })).toHaveAttribute('aria-current', 'page');

  await page.getByRole('radio', { name: 'Gửi tặng' }).check();
  await page.getByRole('button', { name: /Chỉ định email/ }).click();
  const emailInput = page.locator('#prepaid-recipient-input');
  await emailInput.fill('email-khong-hop-le');
  await page.locator('.prepaid-v1-summary button[type="submit"]').click();
  await expect(page.locator('#prepaid-recipient-error')).toHaveText('Email người nhận chưa đúng định dạng.');
  await expect(emailInput).toBeFocused();

  await page.evaluate(() => localStorage.removeItem('dop_customer_access_token'));
  await page.route('**/api/commerce/profile', route => route.fulfill({ status: 401, json: { message: 'Unauthorized' } }));
  await page.goto('/login?redirect=%2Fprepaid%3Ffor%3Dgift&intent=prepaid-purchase&ui=v1');
  await expect(page.getByRole('link', { name: 'Quay lại thẻ trả trước' })).toBeVisible();
});

test('V1 Wave 4-5: Checkout keeps summary mounted while typing voucher and clears partner voucher via chooser', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('dop_customer_access_token', 'qa-w45-checkout'));
  await page.route('**/uploads/**', route => route.fulfill({ contentType: 'image/svg+xml', body: tinySvg }));
  await page.route('**/api/**', route => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/commerce/profile') {
      return route.fulfill({ json: { id: 'u1', name: 'Trần Minh', email: 'minh@example.test', phone: '0901234567' } });
    }
    if (path === '/api/products') return route.fulfill({ json: [dopProduct, partnerProduct] });
    if (path === '/api/commerce/cart') {
      return route.fulfill({
        json: [
          { id: 'sku-dop-w45:u-dop-w45', productId: 'sku-dop-w45', unitId: 'u-dop-w45', quantity: 1, unitPrice: 12000, unitName: 'Chai 500ml', unitMultiplier: 1, availableUnitStock: 20, product: dopProduct },
          { id: 'sku-partner-w45:u-partner-w45', productId: 'sku-partner-w45', unitId: 'u-partner-w45', quantity: 1, unitPrice: 28000, unitName: 'Ly 500ml', unitMultiplier: 1, availableUnitStock: 20, product: partnerProduct },
        ],
      });
    }
    if (path === '/api/commerce/addresses') {
      return route.fulfill({ json: [{ id: 'a1', label: 'Tầng 5', recipient: 'Trần Minh', phone: '0901234567', address: 'Bàn 12 Tầng 5', isDefault: true }] });
    }
    if (path === '/api/commerce/quote') {
      return route.fulfill({
        json: {
          subtotal: 40000,
          shippingFee: 0,
          discount: 0,
          merchandiseDiscount: 0,
          shippingDiscount: 0,
          total: 40000,
          reviewToken: 'rev-w45',
          sellerOrders: [
            { partnerStoreId: null, sellerName: 'DOP Mart', subtotal: 12000, shippingFee: 0, discount: 0, total: 12000, voucherCode: null },
            { partnerStoreId: 'booth-1', sellerName: 'Bếp Cô Ba', subtotal: 28000, shippingFee: 0, discount: 0, total: 28000, voucherCode: null },
          ],
        },
      });
    }
    return route.fulfill({ json: [] });
  });

  await page.setViewportSize({ width: 1280, height: 844 });
  await page.goto('/checkout?ui=v1');
  await page.locator('#chk-name').fill('Trần Minh');
  await page.locator('#chk-phone').fill('0901234567');
  await page.locator('#chk-street').fill('Bàn 12 Tầng 5');
  const costs = page.locator('.checkout-v1-costs');
  await expect(costs).toHaveClass(/checkout-v1-costs-ready/);
  await expect(page.getByRole('button', { name: 'Xác nhận đặt hàng', exact: true })).toBeEnabled();
  const initialBox = await costs.boundingBox();
  expect(initialBox!.height).toBeGreaterThan(36);

  await page.locator('#checkout-voucher').pressSequentially('DOP');
  await expect(costs).toHaveAttribute('data-quote-pending', 'true');
  const dirtyBox = await costs.boundingBox();
  expect(Math.abs(dirtyBox!.height - initialBox!.height)).toBeLessThanOrEqual(4);
  await expect(page.getByRole('button', { name: 'Xác nhận đặt hàng', exact: true })).toBeDisabled();

  const sellerInput = page.locator('#v1-voucher-booth-1');
  await sellerInput.fill('COBA10');
  const clearBtn = page.getByRole('button', { name: 'Bỏ mã gian hàng này', exact: true });
  await expect(clearBtn).toBeVisible();
  await clearBtn.click();
  await expect(sellerInput).toHaveValue('');
});

test('V1 Wave 4-5: Classifieds confirms comment deletion and Account mobile repeat-buy shows Partner title', async ({ page }) => {
  const now = Date.now();
  const postRecord = {
    id: 'post-c1',
    author: 'Trần Minh',
    title: 'Chia lại tai nghe',
    type: 'Cần bán',
    body: 'Xem tại tầng 5.',
    contact: 'Zalo 0901234567',
    detail: '250.000đ',
    created: now - 30_000,
    until: now + 86_400_000,
    own: true,
    ended: false,
    expired: false,
    version: 1,
    likeCount: 0,
    commentCount: 1,
    liked: false,
    reaction: null,
    reactions: { heart: 0, haha: 0, wow: 0, sad: 0 },
    images: [],
  };
  let deleteCalls = 0;

  await page.addInitScript(() => localStorage.setItem('dop_customer_access_token', 'qa-w45-cf-acct'));
  await page.route('**/uploads/**', route => route.fulfill({ contentType: 'image/svg+xml', body: tinySvg }));
  await page.route('**/api/**', route => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    if (path === '/api/commerce/profile') {
      return route.fulfill({ json: { id: 'u1', name: 'Trần Minh', email: 'minh@example.test', phone: '0901234567' } });
    }
    if (path === '/api/products') return route.fulfill({ json: [dopProduct, partnerProduct] });
    if (path === '/api/commerce/orders') {
      return route.fulfill({
        json: [
          {
            id: 'ord-delivered-1',
            status: 'completed',
            createdAt: new Date(now - 3600_000).toISOString(),
            subtotal: 40000,
            shippingFee: 0,
            discount: 0,
            merchandiseDiscount: 0,
            shippingDiscount: 0,
            total: 40000,
            recipient: 'Trần Minh',
            phone: '0901234567',
            address: 'Bàn 12 Tầng 5',
            items: [
              { productId: 'sku-dop-w45', unitId: 'u-dop-w45', unitName: 'Chai 500ml', quantity: 1, unitPrice: 12000, productNameAtSale: dopProduct.name },
              { productId: 'sku-partner-w45', unitId: 'u-partner-w45', unitName: 'Ly 500ml', quantity: 1, unitPrice: 28000, productNameAtSale: partnerProduct.name },
            ],
          },
        ],
      });
    }
    if (path.endsWith('/classifieds')) {
      return route.fulfill({ json: { entries: [postRecord], mine: [postRecord], hiddenCount: 0 } });
    }
    if (path.endsWith('/post-c1/comments')) {
      return route.fulfill({
        json: {
          comments: [{ id: 'cmt-1', author: 'Trần Minh', body: 'Vẫn còn nhé mọi người', created: now - 10_000, own: true, likeCount: 0, liked: false, parentId: null }],
        },
      });
    }
    if (path.endsWith('/comments/cmt-1/delete') && req.method() === 'POST') {
      deleteCalls++;
      return route.fulfill({ json: { ok: true } });
    }
    if (path.endsWith('/notifications')) return route.fulfill({ json: { items: [], unreadCount: 0 } });
    return route.fulfill({ json: [] });
  });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/rao-vat?ui=v1');
  const post = page.locator('#cf-post-post-c1');
  await post.getByRole('button', { name: /^Bình luận\s*1$/ }).click();
  const comment = post.locator('#cf-comment-cmt-1');
  await expect(comment).toBeVisible();

  await comment.getByRole('button', { name: 'Xóa', exact: true }).click();
  expect(deleteCalls).toBe(0);
  const confirm = page.getByRole('dialog', { name: 'Xóa bình luận?' });
  await expect(confirm).toBeVisible();
  await confirm.getByRole('button', { name: 'Hủy', exact: true }).click();
  await expect(confirm).toHaveCount(0);

  await comment.getByRole('button', { name: 'Xóa', exact: true }).click();
  await confirm.getByRole('button', { name: 'Xóa', exact: true }).click();
  await expect(comment).toHaveCount(0);
  expect(deleteCalls).toBe(1);

  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/account?ui=v1');
  const reorderSection = page.locator('.acct-reorder');
  await expect(reorderSection).toBeVisible();
  const dopStrongWidth = await reorderSection.locator('.customer26-order-product:not([data-repeat-partner]) strong').first().evaluate(el => el.getBoundingClientRect().width);
  const partnerStrongWidth = await reorderSection.locator('.customer26-order-product[data-repeat-partner="true"] strong').first().evaluate(el => el.getBoundingClientRect().width);
  expect(dopStrongWidth).toBeLessThanOrEqual(2);
  expect(partnerStrongWidth).toBeGreaterThan(60);
});
