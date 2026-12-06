import { test, expect } from '@playwright/test';

test('homepage add to cart and detail links function on touch and desktop',async({page})=>{
  await page.goto('/');
  const card=page.locator('#featured-shelf .commerce-product-card').first();
  await expect(card).toBeVisible();
  const title=await card.locator('.product-title').innerText();
  const path=await card.locator('.product-media').getAttribute('href');
  await card.locator('.cart-add-btn').click();
  await expect(page.locator('#toast')).toContainText('Đã thêm '+title);
  await card.locator('.cart-add-btn').click();
  await card.locator('.product-media').click();
  await expect(page).toHaveURL(new RegExp(path!.replace('?','\\?')+'$'));
  await expect(page.locator('#pdp-view h1')).toHaveText(title);
  await page.reload();
  await expect(page.locator('#pdp-view h1')).toHaveText(title);
  await page.goto('/cart');
  await expect(page.locator('.cart25-row').filter({hasText:title})).toBeVisible();
});
test('discounts have a single full-width grid and voucher save feedback',async({page})=>{
  await page.goto('/deals');
  await expect(page.locator('#deals-hero-heading')).toHaveText(/Món ngon,giá hời\.|Món ngon,\s*giá hời\./);
  const grid=page.locator('#deals-hot-grid');
  await expect(grid.locator(':scope > .commerce-product-card').first()).toBeVisible();
  await expect(grid.locator('.product-grid')).toHaveCount(0);
  const columns=await grid.evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(' ').length);
  expect(columns).toBe(page.viewportSize()!.width>=768?4:2);
  await page.locator('.voucher-ticket .btn-save-code').first().click();
  await expect(page.locator('.voucher-ticket .btn-save-code').first()).toContainText('Đã lưu');
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});
