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

for (const width of [320, 390, 768, 1440]) {
  test(`campaign and discovery at ${width}px`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width, height: 844 });
    await page.goto('/');
    await expect(page.locator('#featured-shelf .cart-add-btn').first()).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    const hero = page.locator('#hero-section');
    expect(await hero.evaluate(el => el.offsetHeight)).toBeLessThanOrEqual(width < 768 ? 515 : 600);
    if (width < 768) {
      const nav = page.locator('.mobile-bnav');
      await expect(nav.locator('a')).toHaveCount(5);
      await expect(nav.getByRole('link', {name: 'Trang chủ'})).toHaveAttribute('aria-current','page');
      expect(await nav.locator('.bnav-label').evaluateAll(labels => labels.every(el => el.scrollWidth <= el.clientWidth + 1))).toBe(true);
    }
    const tabs = hero.locator('.campaign-tab');
    for (let i = 0; i < await tabs.count(); i++) {
      await tabs.nth(i).click();
      await expect(tabs.nth(i)).toHaveAttribute('aria-pressed', 'true');
      await expect(hero.locator('.campaign-pack')).toBeVisible();
      expect(await hero.locator('.campaign-title').evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
    }
  });
}
