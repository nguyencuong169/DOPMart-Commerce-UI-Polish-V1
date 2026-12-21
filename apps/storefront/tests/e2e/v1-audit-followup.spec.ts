import { expect, test } from '@playwright/test';

const pack = {
  id: 'red', name: 'Red Bull test', price: 70700, oldPrice: null,
  unit: 'Lon 250ml', category: 'drinks', brand: 'DOP',
  imagePath: 'uploads/products/fixture/pack.webp', active: true,
  inventory: {quantity: 40}, units: [
    {id: 'single', name: 'Lon 250ml', multiplier: 1, price: 12500, imagePath: 'uploads/products/fixture/single.webp', isDefault: true},
    {id: 'pack', name: 'Lốc 6 lon', multiplier: 6, price: 70700, imagePath: 'uploads/products/fixture/pack.webp', isDefault: false},
  ],
};

test.beforeEach(async ({page}) => {
  await page.addInitScript(() => localStorage.setItem('dop_customer_access_token', 'fixture-customer'));
  await page.route('**/api/**', async route => {
    const path = new URL(route.request().url()).pathname;
    const result = path === '/api/products' ? [pack]
      : path === '/api/commerce/wishlist' ? [{productId: pack.id}]
      : path === '/api/commerce/profile' ? {id: 'customer', name: 'Người mua', email: 'fixture@example.test'}
      : [];
    await route.fulfill({json: result});
  });
  await page.route('**/uploads/products/fixture/**', route => route.fulfill({
    contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16"><rect width="16" height="16"/></svg>',
  }));
});

test('V1 saved product uses one unit for artwork, price, label and detail', async ({page}) => {
  await page.setViewportSize({width:1440,height:900});
  await page.goto('/account?tab=wishlist');
  const card = page.locator('.customer212-wish-card .product-card');
  await expect(card).toHaveCount(1);
  await expect(card).toContainText('12.500đ');
  await expect(card).toContainText('Lon 250ml');
  await expect(card).not.toContainText('70.700đ');
  await expect(card.locator('.product-media img')).toHaveAttribute('src', /\/single\.webp$/);
  await expect(card.locator('.product-title')).toHaveAttribute('href', /id=red&homeUnit=single/);
});

test('V1 invalid group invite is not a network error and can return to the join entry', async ({page}) => {
  await page.route('**/api/commerce/group-orders/invite/missing', route => route.fulfill({status:404,json:{message:'Not found'}}));
  await page.goto('/group-order/missing');
  await expect(page.getByRole('alert').filter({hasText:'Không tìm thấy nhóm'})).toBeVisible();
  await expect(page.getByRole('button',{name:'Thử lại',exact:true})).toHaveCount(0);
  await page.getByRole('link',{name:'Về Nhóm của tôi'}).click();
  await expect(page).toHaveURL(/\/group-orders#cart-group-order$/);
  await page.getByRole('button',{name:'Nhập mã mời',exact:true}).click();
  await expect(page.getByRole('textbox',{name:'Mã mời hoặc link nhóm'})).toBeFocused();
});

test('V1 temporary group loading error still offers a retry', async ({page}) => {
  let tries = 0;
  await page.route('**/api/commerce/group-orders/invite/temporary', route => {
    tries++;
    return route.fulfill({status:503,json:{message:'Unavailable'}});
  });
  await page.goto('/group-order/temporary');
  await expect(page.getByRole('alert').filter({hasText:'Không tải được nhóm'})).toBeVisible();
  await page.getByRole('button',{name:'Thử lại',exact:true}).click();
  await expect.poll(() => tries).toBeGreaterThanOrEqual(2);
});

test('V1 narrow Deals CTA keeps its label and arrow on the same row', async ({page}) => {
  await page.setViewportSize({width:320,height:740});
  await page.goto('/deals');
  const cta=page.getByRole('button',{name:'Xem món giảm giá',exact:true});
  await expect(cta).toBeVisible();
  const [label, arrow] = await cta.locator('span').evaluateAll(els => els.map(el => {
    const {left,right,y,height} = el.getBoundingClientRect();
    return {left,right,y:y+height/2};
  }));
  expect(Math.abs(label.y-arrow.y)).toBeLessThan(2);
  expect(arrow.left).toBeGreaterThan(label.right);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
