import { expect, test, type Page, type Locator } from '@playwright/test';
import type { Product } from '../../src/types';

const product: Product = {
  id: 'sku-75708', name: 'Xúc xích heo Ponnie', unit: 'Gói 4 cây x 70g',
  category: 'noodles', brand: 'Ponnie', price: 33300, oldPrice: 38300,
  badge: '', isNew: false, isFeatured: true, desc: '', origin: 'Việt Nam',
  shelfLife: '', calories: '', sugar: '', sodium: '', protein: '',
  inventory: { quantity: 20 }, imagePath: null,
};
const profile = { id: 'qa-mobile', name: 'Nguyễn Minh Anh', email: 'qa@example.test', phone: '0900000000' };
const store = {
  id: 'qa-store', name: 'Gian hàng thử nghiệm', tagline: 'Đồ ăn nhà làm', description: '',
  ownerName: 'Nguyễn Minh Anh', contactInfo: '', themeTone: 'green', status: 'ACTIVE',
  dailyHours: null, sortOrder: 0, availability: 'open', isOpenNow: true,
  activeProductCount: 1, inStockProductCount: 1, availableProductCount: 1, previewProducts: [product],
};
async function fixture(page: Page) {
  await page.addInitScript(() => localStorage.setItem('dop_customer_access_token', 'qa-v1-mobile'));
  await page.route('**/api/**', async route => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith('/invite/missing')) return route.fulfill({ status: 404, json: { message: 'Not found' } });
    const json = path === '/api/products' ? [product]
      : path === '/api/categories' ? [{id:'noodles',name:'Mì & xúc xích'}]
      : path === '/api/commerce/profile' ? profile
      : path === '/api/commerce/cart' ? [{productId:product.id, quantity:1, unitPrice:product.price, unitName:product.unit, availableUnitStock:20, product}]
      : path === '/api/partner-stores' ? [store]
      : path === '/api/seller' ? { store, products:[product], vouchers:[] }
      : path === '/api/commerce/wishlist' ? [{productId:product.id}] : [];
    await route.fulfill({ json });
  });
  await page.emulateMedia({ reducedMotion:'reduce' });
}
async function inside(page: Page, el: Locator) {
  const box = await el.boundingBox(); expect(box).not.toBeNull();
  expect(box!.x).toBeGreaterThanOrEqual(0);
  expect(box!.x + box!.width).toBeLessThanOrEqual(page.viewportSize()!.width + 1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
  return box!;
}
for (const width of [320,390,430]) {
  test('V1 mobile action geometry and navigation '+width, async ({page}) => {
    await page.setViewportSize({width,height:844}); await fixture(page);
    await page.goto('/account?ui=v1');
    const menu = page.getByRole('button',{name:'Menu tài khoản'});
    await expect(menu).toBeVisible();
    const rect = await inside(page,menu);
    expect(rect.height).toBeGreaterThanOrEqual(44);
    expect(rect.x).toBeGreaterThan(0);
    expect(await menu.locator('..').evaluate(el=>getComputedStyle(el).borderTopWidth)).toBe('0px');
    await menu.click();
    await page.getByRole('navigation',{name:'Điều hướng tài khoản'}).getByRole('link',{name:'Đơn hàng',exact:true}).click();
    await expect(page).toHaveURL(/\/orders/);
    await expect(menu).toHaveAttribute('aria-expanded','false');
    await inside(page,menu);
    await expect(page.getByLabel('Tìm theo mã đơn hoặc sản phẩm')).toHaveCSS('font-size','16px');
    await page.goto('/partner-stores?ui=v1');
    const filters=page.getByRole('group',{name:'Lọc trạng thái gian hàng'}).getByRole('button');
    await expect(filters).toHaveCount(3);
    const boxes=await Promise.all((await filters.all()).map(el=>inside(page,el)));
    expect(boxes.every(b=>b.height>=44&&Math.abs(b.y-boxes[0]!.y)<=1)).toBe(true);
    await filters.nth(2).click();
    await expect(filters.nth(2)).toHaveAttribute('aria-pressed','true');
    await expect(page.getByText('Không có gian hàng khớp với tìm kiếm hoặc bộ lọc.')).toBeVisible();
    await filters.first().click();
    await expect(page.getByRole('heading',{name:store.name})).toBeVisible();
    await page.goto('/cart?ui=v1');
    const label=page.locator('.cart25-item-check').first();await expect(label).toBeVisible();
    const hit=await inside(page,label);expect(hit.width).toBeGreaterThanOrEqual(44);expect(hit.height).toBeGreaterThanOrEqual(44);
    const checkbox=label.getByRole('checkbox');await expect(checkbox).toBeChecked();
    await label.click({position:{x:3,y:3}});await expect(checkbox).not.toBeChecked();
    await label.click({position:{x:3,y:3}});await expect(checkbox).toBeChecked();
    await page.goto('/deals?ui=v1');
    await expect(page.locator('.v1-deals-mobile-kicker').first()).toBeVisible();
    await expect(page.getByRole('heading',{name:'Sản phẩm đang giảm giá'})).toBeVisible();
    const deal=page.getByRole('button',{name:/^Danh mục ưu đãi:/});
    expect((await inside(page,deal)).height).toBeGreaterThanOrEqual(44);
    await deal.click();await expect(page.getByRole('listbox')).toBeVisible();
    await page.keyboard.press('Escape');
    await page.getByRole('button',{name:/^Đến giỏ hàng/}).click();
    await expect(page).toHaveURL(/\/cart/);
    await page.goto('/group-order/missing?ui=v1');
    await expect(page.getByRole('alert').filter({hasText:'Không tìm thấy nhóm'})).toBeVisible();
    const failure=page.locator('.gs-v1-load-failure');await inside(page,failure);
    expect(await failure.evaluate(el=>parseFloat(getComputedStyle(el).paddingBottom))).toBeGreaterThan(0);
    await failure.getByRole('link',{name:'Về Nhóm của tôi'}).click();
    await expect(page).toHaveURL(/\/group-orders/);
  });
}
