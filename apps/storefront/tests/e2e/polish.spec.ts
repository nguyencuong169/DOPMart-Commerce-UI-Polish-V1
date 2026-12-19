import { test,expect } from '@playwright/test';
test('homepage skips navigation and explains an empty catalog',async({page})=>{
  for(const endpoint of ['products','categories','combos']){
    await page.route(`**/api/${endpoint}*`,route=>route.fulfill({
      status:200,
      contentType:'application/json',
      body:'[]',
    }));
  }
  await page.goto('/');
  const skipLink=page.getByRole('link',{name:'Bỏ qua nội dung chính'});
  await expect(skipLink).toBeVisible();
  await page.keyboard.press('Tab');
  await expect(skipLink).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('#storefront-view')).toBeFocused();
  await expect(page.getByRole('heading',{name:'Chưa có sản phẩm để giới thiệu',level:2})).toBeVisible();
  await expect(page.locator('#promo-banners,#group-order-banner')).toHaveCount(0);
});
test('homepage exposes the catalog error at the same heading level as product shelves', async ({ page }) => {
  await page.route('**/api/products*', route => route.fulfill({ status: 503, json: {} }));
  await page.route('**/api/categories*', route => route.fulfill({ json: [] }));
  await page.route('**/api/combos*', route => route.fulfill({ json: [] }));
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Chưa tải được sản phẩm', level: 2 })).toBeVisible();
});
test('clear empty catalog state and keyboard search',async({page})=>{
  await page.goto('/products?q=not-a-product');
  await expect(page.locator('.commerce27-state')).toBeVisible();
  await page.getByRole('button',{name:'Xóa từ khóa',exact:true}).click();
  await expect(page.locator('.commerce-product-card').first()).toBeVisible();
  if(page.viewportSize()!.width<768)await page.getByRole('button',{name:'Mở tìm kiếm sản phẩm'}).click();
  const input=page.getByRole('searchbox',{name:'Tìm sản phẩm'});
  const name=(await page.locator('.commerce-product-card .product-title').first().innerText()).split(' ').slice(0,2).join(' ');
  await input.fill(name);
  await input.press('ArrowDown');
  await expect(page.locator('.commerce-suggestions button').first()).toBeFocused();
  await page.keyboard.press('Escape');
  if(page.viewportSize()!.width>=768)await expect(input).toBeFocused();
  await expect(page.locator('.commerce-suggestions')).toHaveCount(0);
});
for(const width of [320,390,768,1024,1440,1920]){
  test('V2.7 responsive layout '+width,async({page})=>{
    await page.setViewportSize({width,height:850});
    await page.emulateMedia({reducedMotion:'reduce'});
    for(const url of ['/','/products','/deals','/product?id=p1','/account','/orders','/cart','/checkout']){
      await page.goto(url);
      await expect(page.locator('.storefront-layout')).toBeVisible();
      expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    }
  });
}
