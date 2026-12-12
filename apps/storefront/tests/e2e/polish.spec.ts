import { openHeaderSearch } from './headerSearch';
import { test,expect } from '@playwright/test';
test('clear empty catalog state and keyboard search',async({page})=>{
  await page.goto('/products?q=not-a-product');
  await expect(page.locator('.commerce27-state')).toBeVisible();
  await page.getByRole('button',{name:'Xem toàn bộ sản phẩm',exact:true}).click();
  await expect(page.locator('.commerce-product-card').first()).toBeVisible();
  await openHeaderSearch(page);
  const input=page.getByRole('searchbox',{name:'Tìm sản phẩm'});
  await input.fill('Coca-Cola');
  await input.press('ArrowDown');
  await expect(page.locator('.commerce-suggestions button').first()).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(input).toBeFocused();
  await expect(page.locator('.commerce-suggestions')).toHaveCount(0);
});
test('product image errors recover and feedback can be dismissed',async({page})=>{
  await page.route('**/assets/cola-*.webp',route=>route.abort());
  await page.goto('/products');
  const card=page.locator('.commerce-product-card').filter({hasText:'Coca-Cola 330ml'}).first();
  await expect(card).toBeVisible();
  await expect(card.locator('img')).toHaveAttribute('src',/^data:image/);
  await card.getByRole('button',{name:'Thêm Coca-Cola 330ml vào giỏ'}).click();
  await expect(page.locator('#toast')).toHaveAttribute('data-tone','success');
  await expect(page.locator('#toast')).toContainText('Đã thêm');
  await page.getByRole('button',{name:'Đóng thông báo'}).click();
  await expect(page.locator('#toast')).not.toHaveClass(/\bshow\b/);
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
