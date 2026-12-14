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

for (const width of [320, 390, 768, 1440]) {
  test(`offers and group ordering at ${width}px`, async ({page}) => {
    await page.setViewportSize({width, height: 844});
    await page.goto('/');
    const offers = page.locator('#promo-banners');
    await expect(offers.locator('article')).toHaveCount(2);
    await expect(page.locator('#new-shelf + #promo-banners')).toBeVisible();
    const heights = await offers.locator('article').evaluateAll(rows => rows.map(row => row.offsetHeight));
    expect(heights[0]).toBe(heights[1]);
    expect(Math.max(...heights)).toBeLessThanOrEqual(width < 768 ? 200 : 230);
    const group = page.locator('.group-banner-card');
    expect(await group.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    expect(await group.evaluate(el => el.offsetHeight)).toBeLessThanOrEqual(width < 768 ? 485 : 380);
    await group.locator('.group-invite-toggle').click();
    await expect(group.locator('input')).toBeVisible();
    await group.locator('.group-invite-toggle').click();
    await expect(group.locator('input')).toHaveCount(0);
    if (!await page.locator('#combo-shelf').count()) {
      await offers.locator('.combo-promo button').click();
      await expect(group.locator('.dop-select-trigger')).toBeFocused();
    }
  });
}

for (const width of [320, 390, 768, 1440]) {
test(`active combo matches the offer height at ${width}px`, async ({page}) => {
  await page.setViewportSize({width, height: 844});
  await page.route('**/api/products', async route => {
    const response = await route.fetch();
    const rows = await response.json();
    const pair = rows.filter((p: {imagePath?: string}) => p.imagePath).slice(0, 2);
    await route.fulfill({response, json: [...rows, {...pair[0], id:'combo:sample', category:'combo', name:'Combo thử nghiệm',
      comboItems: pair.map((p: {id: string}) => ({productId:p.id, qty:1}))}]});
  });
  await page.goto('/');
  await expect(page.locator('#promo-banners + #combo-shelf .commerce223-combo-slot img')).toHaveCount(2);
  await expect(page.locator('#combo-shelf + #group-order-banner')).toBeVisible();
  const height = await page.locator('.combo-promo').evaluate(el => el.offsetHeight);
  const card = page.locator('#combo-shelf .commerce-product-card').first();
  expect(Math.abs(await card.evaluate(el => el.offsetHeight) - height)).toBeLessThanOrEqual(1);
  await page.locator('.combo-promo button').click();
  await expect(page).toHaveURL(/products.*category=combo/);
});
}

test('empty catalog explains the state without blank shelves', async ({page}) => {
  await page.route('**/api/products', route => route.fulfill({json: []}));
  await page.goto('/');
  await expect(page.getByRole('heading', {name: 'Chưa có sản phẩm'})).toBeVisible();
  await expect(page.locator('.commerce-shelf')).toHaveCount(0);
});
