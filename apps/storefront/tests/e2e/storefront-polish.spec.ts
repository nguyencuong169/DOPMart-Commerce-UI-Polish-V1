import { expect, test } from '@playwright/test';

// Run with the local API and product seed, in a fresh browser context per width.
for (const width of [320, 360, 390, 430, 768, 1024, 1440]) {
  test(`product controls and card stability at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto('/');
    const card = page.locator('#featured-shelf .commerce-product-card').first();
    const add = card.locator('.cart-add-btn');
    await expect(add).toBeEnabled();
    await expect(add.locator(width < 768 ? '.cart-add-plus-icon' : '.cart-add-cart-icon')).toBeVisible();
    await expect(card.locator('.wish-btn svg')).toBeVisible();
    await expect(card.locator('.product-title')).toHaveCSS('white-space', 'normal');
    await expect(page.locator('.group-duration-field')).toContainText('30 phút');
    await page.evaluate(() => document.fonts.ready);
    await add.scrollIntoViewIfNeeded();
    const height = await card.evaluate(el => el.offsetHeight);
    await add.click();
    await expect(card.locator('.card-qty-value')).toHaveText('1');
    expect(Math.abs(await card.evaluate(el => el.offsetHeight) - height)).toBeLessThanOrEqual(1);
    expect(await card.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
    await card.locator('.card-qty-btn--plus').click();
    await expect(card.locator('.card-qty-value')).toHaveText('2');
    await card.locator('.card-qty-btn').first().click();
    await expect(card.locator('.card-qty-value')).toHaveText('1');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
}
