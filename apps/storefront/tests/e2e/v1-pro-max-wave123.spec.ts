import { expect, test } from '@playwright/test';

const dopProduct = {
  id: 'sku-dop-1',
  name: 'Nước khoáng LaVie 500ml',
  unit: 'Chai 500ml',
  category: 'drinks',
  brand: 'LaVie',
  price: 6000,
  oldPrice: null,
  badge: '',
  isNew: false,
  isFeatured: true,
  desc: '',
  origin: 'Việt Nam',
  shelfLife: '',
  calories: '',
  sugar: '',
  sodium: '',
  protein: '',
  inventory: { quantity: 20, availableQuantity: 20 },
  imagePath: 'uploads/products/fixture/dop.svg',
  units: [{ id: 'u-dop-1', productId: 'sku-dop-1', name: 'Chai 500ml', multiplier: 1, price: 6000, isDefault: true, imagePath: 'uploads/products/fixture/dop.svg' }],
};

const partnerStore = {
  id: 'booth-1',
  name: 'Bếp Cô Ba',
  tagline: 'Món ngon nhà làm',
  themeTone: 'green',
  status: 'ACTIVE',
  isOpenNow: true,
  availability: 'open',
  activeProductCount: 1,
  inStockProductCount: 1,
  availableProductCount: 1,
  previewProducts: [],
};

const partnerProduct = {
  ...dopProduct,
  id: 'sku-partner-1',
  name: 'Trà sữa Ô Long kem trứng nướng',
  unit: 'Ly 500ml',
  price: 28000,
  partnerStoreId: 'booth-1',
  partnerStore,
  imagePath: 'uploads/products/fixture/partner.svg',
  units: [{ id: 'u-partner-1', productId: 'sku-partner-1', name: 'Ly 500ml', multiplier: 1, price: 28000, isDefault: true, imagePath: 'uploads/products/fixture/partner.svg' }],
};

const comboProduct = {
  ...dopProduct,
  id: 'combo: afternoon',
  name: 'Combo Xế Chiều Tỉnh Táo',
  category: 'combo',
  price: 30000,
  oldPrice: 34000,
  comboItems: [
    { productId: 'sku-dop-1', qty: 2 },
    { productId: 'sku-partner-1', qty: 1 },
  ],
  units: undefined,
};

test('V1 404 route keeps mistyped URL and offers inline search and recovery links', async ({ page }) => {
  await page.route('**/api/**', route => route.fulfill({ json: [] }));
  for (const width of [320, 1440]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto('/duong-dan-khong-ton-tai?ui=v1');
    await expect(page).toHaveURL(/\/duong-dan-khong-ton-tai/);
    await expect(page.getByRole('heading', { level: 1, name: 'Không tìm thấy trang này' })).toBeVisible();
    await expect(page.locator('.v1-not-found-path')).toContainText('/duong-dan-khong-ton-tai');
    await expect(page.locator('#not-found-view').getByRole('link', { name: 'Về trang chủ' })).toBeVisible();
    await expect(page.locator('#not-found-view').getByRole('link', { name: 'Tất cả sản phẩm' })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
  }
});

test('V1 navigation surfaces Prepaid and My Store in Header Account, Mobile Drawer, and Footer', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('dop_customer_access_token', 'qa-v1-nav'));
  await page.route('**/api/**', route => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/commerce/profile') {
      return route.fulfill({ json: { id: 'u1', name: 'Trần Minh', email: 'minh@example.test', phone: '0901234567' } });
    }
    if (path === '/api/categories') {
      return route.fulfill({ json: [{ id: 'drinks', name: 'Đồ uống' }] });
    }
    return route.fulfill({ json: [] });
  });

  await page.setViewportSize({ width: 1280, height: 844 });
  await page.goto('/?ui=v1');
  await page.locator('#hdr-account-btn').click();
  const accountMenu = page.locator('#storefront-account-links');
  await expect(accountMenu.getByRole('link', { name: 'Thẻ trả trước' })).toHaveAttribute('href', '/prepaid');
  await expect(accountMenu.getByRole('link', { name: 'Gian hàng của tôi' })).toHaveAttribute('href', '/my-store');
  await expect(page.locator('footer#about-dop .v1-desktop-footer-inner').getByRole('link', { name: 'Thẻ trả trước' })).toHaveAttribute('href', '/prepaid');

  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator('.mobile-menu-btn').click();
  const drawer = page.locator('#mobile-drawer');
  await expect(drawer.getByRole('link', { name: 'Thẻ trả trước' })).toHaveAttribute('href', '/prepaid');
  await expect(drawer.getByRole('link', { name: 'Gian hàng của tôi' })).toHaveAttribute('href', '/my-store');
});

test('V1 mobile cards show titles for Combo and Partner dishes while aligning price row with DOP items', async ({ page }) => {
  await page.route('**/uploads/**', route =>
    route.fulfill({
      contentType: 'image/svg+xml',
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32"><rect width="32" height="32" rx="6"/></svg>',
    }),
  );
  await page.route('**/api/**', route => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/products') return route.fulfill({ json: [dopProduct, partnerProduct, comboProduct] });
    if (path === '/api/categories') return route.fulfill({ json: [{ id: 'drinks', name: 'Đồ uống' }, { id: 'combo', name: 'Combo' }] });
    return route.fulfill({ json: [] });
  });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/products?ui=v1');
  const cards = page.locator('#catalog-results .commerce-product-card');
  await expect(cards).toHaveCount(3);

  const dopCard = cards.filter({ has: page.getByRole('link', { name: /^Nước khoáng LaVie/ }) });
  const partnerCard = cards.filter({ has: page.getByRole('link', { name: /^Trà sữa Ô Long/ }) });
  const comboCard = cards.filter({ has: page.getByRole('link', { name: /^Combo Xế Chiều/ }) });

  const dopTitleWidth = await dopCard.locator('.product-title').evaluate(el => el.getBoundingClientRect().width);
  const partnerTitleWidth = await partnerCard.locator('.product-title').evaluate(el => el.getBoundingClientRect().width);
  const comboTitleWidth = await comboCard.locator('.product-title').evaluate(el => el.getBoundingClientRect().width);

  expect(dopTitleWidth).toBeLessThanOrEqual(2);
  expect(partnerTitleWidth).toBeGreaterThan(60);
  expect(comboTitleWidth).toBeGreaterThan(60);

  for (const card of [dopCard, partnerCard]) {
    const [priceBox, addBox] = await Promise.all([
      card.locator('.price-col').boundingBox(),
      card.locator('.cart-add-btn').boundingBox(),
    ]);
    expect(priceBox!.x + priceBox!.width).toBeLessThanOrEqual(addBox!.x + 1);
  }
});

test('V1 Guest Checkout delays phone error until blur and surfaces missing delivery fields calmly', async ({ page }) => {
  await page.addInitScript(({ row }) => {
    if (!sessionStorage.getItem('wave-guest-init')) {
      sessionStorage.setItem('wave-guest-init', '1');
      localStorage.setItem('dop_remote_guest_cart', JSON.stringify([row]));
    }
  }, { row: { id: 'sku-dop-1:u-dop-1', productId: 'sku-dop-1', unitId: 'u-dop-1', qty: 1, stock: 20, unitPrice: 6000, unitName: 'Chai 500ml', checked: true } });

  await page.route('**/api/**', route => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/products') return route.fulfill({ json: [dopProduct] });
    if (path === '/api/commerce/guest/quote') {
      return route.fulfill({ json: { subtotal: 6000, shippingFee: 0, total: 6000, reviewToken: 'tok', items: [{ productId: 'sku-dop-1', unitId: 'u-dop-1', quantity: 1, name: dopProduct.name, unitName: 'Chai 500ml', unitPrice: 6000 }] } });
    }
    return route.fulfill({ json: [] });
  });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/checkout?ui=v1');
  await expect(page.getByRole('heading', { level: 1, name: 'Đặt hàng nhanh' })).toBeVisible();
  await page.getByRole('radio', { name: /DOP giao hàng/ }).check();
  await expect(page.locator('#guest-missing-hint')).toContainText('Tên người nhận');

  const phoneInput = page.getByLabel(/Số điện thoại/);
  await expect(phoneInput).toHaveCSS('font-size','16px');
  await phoneInput.click();
  await phoneInput.pressSequentially('09');
  await expect(page.locator('#guest-phone-error')).toHaveCount(0);
  await page.getByLabel(/Tên người nhận/).click();
  await expect(page.locator('#guest-phone-error')).toBeVisible();
});

test('V1 Classifieds uses native <dialog> instead of window.confirm on unsaved edit route leave', async ({ page }) => {
  const now = Date.now();
  const ownPost = {
    id: 'post-own-1',
    author: 'Trần Minh',
    title: 'Bàn phím cơ mini',
    type: 'Cần bán',
    body: 'Còn mới 98%, xem tại tầng 14.',
    contact: 'Zalo 0901234567',
    detail: '450.000đ',
    created: now - 60_000,
    until: now + 86_400_000,
    own: true,
    ended: false,
    expired: false,
    version: 1,
    likeCount: 0,
    commentCount: 0,
    liked: false,
    reaction: null,
    reactions: { heart: 0, haha: 0, wow: 0, sad: 0 },
    images: [],
  };

  let nativeDialogTriggered = false;
  page.on('dialog', d => {
    nativeDialogTriggered = true;
    void d.dismiss();
  });

  await page.addInitScript(() => localStorage.setItem('dop_customer_access_token', 'qa-v1-cf'));
  await page.route('**/api/**', route => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith('/classifieds')) return route.fulfill({ json: { entries: [ownPost], mine: [ownPost], hiddenCount: 0 } });
    if (path === '/api/commerce/profile') return route.fulfill({ json: { id: 'u1', name: 'Trần Minh', email: 'minh@example.test' } });
    if (path.endsWith('/notifications')) return route.fulfill({ json: { items: [], unreadCount: 0 } });
    return route.fulfill({ json: [] });
  });

  await page.setViewportSize({ width: 1280, height: 844 });
  await page.goto('/rao-vat?ui=v1');
  const post = page.locator('#cf-post-post-own-1');
  await expect(post).toBeVisible();
  const overflow = post.locator('.cf-overflow > button');
  if (await overflow.count()) await overflow.click();
  await post.getByRole('button', { name: /Sửa/ }).click();
  await page.getByLabel('Tiêu đề').fill('Bàn phím cơ mini đã sửa tiêu đề');

  await page.locator('header.commerce-header').getByRole('link', { name: 'Sản phẩm', exact: true }).click();
  const leaveDialog = page.getByRole('dialog', { name: 'Rời trang khi chưa lưu?' });
  await expect(leaveDialog).toBeVisible();
  expect(nativeDialogTriggered).toBe(false);

  await leaveDialog.getByRole('button', { name: 'Ở lại chỉnh sửa' }).click();
  await expect(leaveDialog).toBeHidden();
  await expect(page).toHaveURL(/\/rao-vat/);

  await page.locator('header.commerce-header').getByRole('link', { name: 'Sản phẩm', exact: true }).click();
  await expect(leaveDialog).toBeVisible();
  await leaveDialog.getByRole('button', { name: 'Rời trang' }).click();
  await expect(page).toHaveURL(/\/products/);
});
