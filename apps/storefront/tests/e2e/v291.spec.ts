import { test, expect } from '@playwright/test';

test('homepage add to cart and detail links function on touch and desktop',async({page})=>{
  await page.goto('/');
  const first=page.locator('#best-shelf .commerce-product-card').filter({has:page.locator('.cart-add-btn:not(.has-units)')}).first();
  await expect(first).toBeVisible();
  const title=await first.locator('.product-title').innerText();
  const path=await first.locator('.product-media').getAttribute('href');
  // Pin the card by its title: its position on the shelf can change once it is in the basket.
  const card=page.locator('#best-shelf .commerce-product-card').filter({hasText:title}).first();
  await card.locator('.cart-add-btn').click();
  await expect(page.locator('#toast')).toContainText('Đã thêm '+title);
  await expect(card.locator('.card-qty-stepper')).toBeVisible();
  await card.locator('.product-media').click();
  await expect(page).toHaveURL(new RegExp(path!.replace('?','\\?')+'$'));
  await expect(page.locator('#pdp-view h1')).toHaveText(title);
  await page.reload();
  await expect(page.locator('#pdp-view h1')).toHaveText(title);
  await page.goto('/cart');
  await expect(page.locator('.cart25-row').filter({hasText:title})).toBeVisible();
});
test('discounts have a single full-width grid and saving a voucher asks anonymous visitors to sign in',async({page})=>{
  await page.goto('/deals');
  await expect(page.locator('#deals-hero-heading')).toHaveText(/Món ngon,giá hời\.|Món ngon,\s*giá hời\./);
  const grid=page.locator('#deals-hot-grid');
  await expect(grid.locator(':scope > .commerce-product-card').first()).toBeVisible();
  await expect(grid.locator('.product-grid')).toHaveCount(0);
  const columns=await grid.evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(' ').length);
  const width=page.viewportSize()!.width;
  expect(columns).toBe(width>=1720?6:width>=1360?5:width>=1100?4:width>=768?3:2);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  // Saving a voucher needs an account: anonymous visitors are sent to sign in and come back to the vouchers.
  await page.locator('.voucher-ticket .btn-save-code').first().click();
  await expect(page).toHaveURL(/\/login\?redirect=\/deals/);
});
