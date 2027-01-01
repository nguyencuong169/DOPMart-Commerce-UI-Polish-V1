import { expect, test } from '@playwright/test';
import {expectDialogCTA} from './visualFixture';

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

for(const {design,width} of [{design:'v1',width:390},{design:'v1',width:1280},{design:'v3',width:1280}]) test(`${design.toUpperCase()} Classifieds route-leave confirmation ${width}`, async ({ page, context }) => {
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

  let nativeDialogTriggered = false, writes = 0;
  page.on('dialog', d => {
    nativeDialogTriggered = true;
    void d.dismiss();
  });

  await page.addInitScript(() => localStorage.setItem('dop_customer_access_token', 'qa-v1-cf'));
  await page.route('**/api/**', route => {
    const path = new URL(route.request().url()).pathname;
    if(path.includes('/classifieds') && ['POST','PUT','PATCH','DELETE'].includes(route.request().method())) writes++;
    if (path.endsWith('/classifieds')) return route.fulfill({ json: { entries: [ownPost], mine: [ownPost], hiddenCount: 0 } });
    if (path === '/api/commerce/profile') return route.fulfill({ json: { id: 'u1', name: 'Trần Minh', email: 'minh@example.test' } });
    if (path.endsWith('/notifications')) return route.fulfill({ json: { items: [], unreadCount: 0 } });
    return route.fulfill({ json: [] });
  });

  await page.setViewportSize({ width, height: 844 });
  await page.emulateMedia({reducedMotion:width<768?'reduce':'no-preference'});
  await page.goto('/rao-vat?ui='+design);
  const post = page.locator('#cf-post-post-own-1');
  await expect(post).toBeVisible();
  const overflow = post.locator('.cf-overflow > button');
  if (await overflow.count()) await overflow.click();
  await post.getByRole('button', { name: /Sửa/ }).click();
  await page.getByLabel('Tiêu đề').fill('Bàn phím cơ mini đã sửa tiêu đề');

  const draftTitle=page.getByLabel('Tiêu đề');
  const nav=width<768 ? page.locator('.mobile-bnav').getByRole('link',{name:'Sản phẩm',exact:true})
    : page.getByRole('link',{name:'Sản phẩm',exact:true}).first();
  const leaveDialog=page.getByRole('dialog',{name:'Rời trang khi chưa lưu?'});
  const physical=page.locator(design==='v1'?'.v1-confirmation-dialog':'.cf-leave-dialog');
  async function openLeave(){
    await nav.focus();await nav.click();
    await expect(leaveDialog).toBeVisible();
    await expect(leaveDialog.getByRole('button',{name:'Ở lại chỉnh sửa'})).toBeFocused();
    await expect(leaveDialog).toHaveClass(design==='v1'?/v1-confirmation-dialog/:/cf-leave-dialog/);
    expect(nativeDialogTriggered||writes>0).toBe(false);
  }
  async function verifyStayed(){
    if(design==='v1')await expect(physical).toHaveCount(0);
    else await expect(physical).not.toBeVisible();
    await expect(page).toHaveURL(/rao-vat/);
    await expect(draftTitle).toHaveValue('Bàn phím cơ mini đã sửa tiêu đề');
    if(design==='v1')await expect(nav).toBeFocused();
    expect(writes).toBe(0);
  }
  await openLeave();
  if(design==='v1'){
    await expect(leaveDialog).not.toHaveAttribute('data-dialog-preparing',/./);
    await expect(leaveDialog).not.toHaveAttribute('data-dialog-motion',/./);
    await expectDialogCTA(leaveDialog,'Ở lại chỉnh sửa','danger-secondary');
    const main=await leaveDialog.locator('[data-dialog-cta="primary"]').boundingBox();
    const danger=await leaveDialog.locator('[data-dialog-cta="danger-secondary"]').boundingBox();
    if(Math.abs(main!.y-danger!.y)<2)expect(main!.x).toBeGreaterThan(danger!.x);
    if(process.env.ROUTE_LEAVE_SHOTS)await page.screenshot({path:process.env.ROUTE_LEAVE_SHOTS+'/after-'+width+'.png'});
    // Both actions remain reachable via the common focus trap.
    await page.keyboard.press('Shift+Tab');
    await expect(leaveDialog.getByRole('button',{name:'Rời trang'})).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(leaveDialog.getByRole('button',{name:'Ở lại chỉnh sửa'})).toBeFocused();
  }
  await leaveDialog.getByRole('button',{name:'Ở lại chỉnh sửa'}).click();await verifyStayed();
  await openLeave();
  await page.keyboard.press('Escape');await verifyStayed();
  if(design==='v1'){
    await openLeave();
    if(width<768)await context.setOffline(true);
    await page.mouse.click(3,3);await verifyStayed();
    if(width<768)await context.setOffline(false);
  }
  // V3's legacy backdrop is not dismissible on the original master.
  // Keep its existing button/Escape/confirm behavior; this task is V1 only.
  await openLeave();
  if(design==='v1' && width>=768){
    // Programmatic navigation can supersede a pending route guard even while
    // the native top layer blocks physical clicks behind the dialog.
    await page.getByRole('link',{name:'Ưu đãi',exact:true}).first().evaluate((link:HTMLElement)=>link.click());
    await expect(physical).toHaveCount(1);
  }
  const historyBefore=await page.evaluate(()=>history.length);
  await leaveDialog.getByRole('button',{name:'Rời trang',exact:true}).click();
  await expect(page).toHaveURL(design==='v1'&&width>=768?/deals/:/products/);
  await expect(page.locator('.cf-leave-dialog[open], .v1-confirmation-dialog[open]')).toHaveCount(0);
  expect(await page.evaluate(()=>history.length)).toBe(historyBefore+1);
  expect(writes).toBe(0);
  expect(nativeDialogTriggered).toBe(false);
  if(design==='v1' && width>=768){
    // New-post text is auto-saved; an unuploaded local image still needs a
    // warning. Cancel preserves both, confirm discards only the local image.
    await page.goBack();await expect(page).toHaveURL(/rao-vat/);
    await page.getByRole('button',{name:'Đăng bài',exact:true}).first().click();
    await draftTitle.fill('Nháp mới có ảnh');
    await page.locator('input.cf-file').setInputFiles({
      name:'qa.png',mimeType:'image/png',
      buffer:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=','base64'),
    });
    const thumb=page.getByRole('button',{name:'Bỏ ảnh 1'});
    await expect(thumb).toBeVisible();
    await openLeave();await expect(leaveDialog).toContainText('Ảnh đã chọn sẽ không được giữ trong nháp');
    await leaveDialog.getByRole('button',{name:'Ở lại chỉnh sửa'}).click();
    await expect(physical).toHaveCount(0);
    await expect(thumb).toBeVisible();await expect(draftTitle).toHaveValue('Nháp mới có ảnh');
    await openLeave();await leaveDialog.getByRole('button',{name:'Rời trang',exact:true}).click();
    await expect(page).toHaveURL(/products/);
    await page.goBack();await expect(page).toHaveURL(/rao-vat/);
    await page.getByRole('button',{name:'Đăng bài',exact:true}).first().click();
    await expect(draftTitle).toHaveValue('Nháp mới có ảnh');
    await expect(thumb).toHaveCount(0);
    // Text-only draft can now leave without a misleading discard warning.
    await nav.click();await expect(page).toHaveURL(/products/);
    await expect(physical).toHaveCount(0);expect(writes).toBe(0);
  }
});
