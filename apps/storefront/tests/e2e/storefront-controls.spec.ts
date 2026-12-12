import { expect, test } from '@playwright/test';

test('desktop icon actions mirror navigation and remain named', async ({ page }) => {
  await page.goto('/products');
  const actions = page.locator('.header-actions .icon-btn:visible');
  await expect(actions).toHaveCount(3);
  for (const action of await actions.all()) {
    await expect(action).toHaveAccessibleName(/.+/);
    await expect(action).toHaveCSS('border-top-width', '0px');
    await expect(action).toHaveCSS('color', 'rgb(24, 24, 27)');
    await action.hover();
    await expect(action).toHaveCSS('color', 'rgb(184, 45, 53)');
  }
  await page.locator('#hdr-cart-btn').click();
  await expect(page.locator('#hdr-cart-btn')).toHaveAttribute('aria-current', 'page');
  await expect(page.locator('#hdr-cart-btn')).toHaveCSS('background-color', 'rgb(184, 45, 53)');
});

test('catalog counts, icon-only cart, and three merchandise badge variants', async ({ page }) => {
  await page.goto('/products');
  await expect(page.locator('.catalog-heading-group')).not.toContainText('Hiển thị');
  const summary = page.locator('.catalog-pagination .catalog-page-summary');
  const cart = page.locator('.cart-add-btn').first();
  await expect(cart).toHaveAccessibleName(/Thêm .* vào giỏ/);
  await expect(cart).toHaveCSS('width', '44px');
  await expect(cart.locator('span')).toHaveCSS('width', '1px');
  const colors = new Set<string>();
  for (const [index, range] of ['1–8', '9–16', '17–18'].entries()) {
    if (index) await page.getByRole('button', {name: 'Trang sau'}).click();
    await expect(summary).toHaveText('Hiển thị ' + range + ' trong 18 sản phẩm');
    for (const badge of await page.locator('.product-top .badge').all()) {
      await expect(badge).toHaveCSS('height', '24px');
      await expect(badge).toHaveCSS('color', 'rgb(255, 255, 255)');
      colors.add(await badge.evaluate(el => getComputedStyle(el).backgroundColor));
    }
  }
  expect(colors.size).toBe(3);
  await page.goto('/products?category=snacks');
  await expect(summary).toHaveText('Hiển thị 1–3 trong 3 sản phẩm');
  await expect(page.locator('.catalog-page-controls')).toHaveCount(0);
});

for (const width of [320, 390, 768, 960, 1024, 1440]) {
  test('consistent select geometry at ' + width, async ({ page }) => {
    await page.setViewportSize({width, height: 850});
    await page.goto('/products');
    if (width < 960) await page.locator('.catalog-filter-toggle').click();
    const fields = page.locator('button.dop-select:visible');
    await expect(fields).toHaveCount(width < 960 ? 5 : 4);
    for (const field of await fields.all()) {
      await expect(field).toHaveAccessibleName(/.+/);
      await expect(field).toHaveCSS('height', '44px');
      await expect(field).toHaveCSS('border-radius', '10px');
      await field.click();
      const popup = page.getByRole('listbox');
      await expect(popup).toBeVisible();
      await expect(popup).toHaveCSS('border-radius', '13px');
      await expect(popup.getByRole('option', {selected:true})).toHaveCount(1);
      await page.keyboard.press('Escape');
      await expect(popup).toHaveCount(0);
    }
    if (width >= 960) {
      const y = await fields.evaluateAll(els => els.map(el => Math.round(el.getBoundingClientRect().y)));
      expect(Math.max(...y) - Math.min(...y)).toBeLessThan(2);
    }
    expect(await page.evaluate(() => document.body.scrollWidth <= innerWidth)).toBe(true);
  });
}

test.describe('mobile carousel gestures', () => {
  test.use({viewport: {width: 390, height: 844}, isMobile: true, hasTouch: true});
  test('transparent controls, swipe, tap to pause, mouse drag, and vertical scroll', async ({page}) => {
    await page.goto('/');
    await expect(page.locator('.campaign-pagination')).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
    await expect(page.locator('.campaign-pagination')).toHaveCSS('border-top-width', '0px');
    await expect(page.locator('.campaign-dot')).toHaveCount(3);
    const tabs = page.locator('.campaign-tab');
    const cdp = await page.context().newCDPSession(page);
    async function swipe(x: number, y: number, dx: number, dy: number) {
      for (let i = 0; i <= 5; i++) {
        await cdp.send('Input.dispatchTouchEvent', {
          type: i ? 'touchMove' : 'touchStart', touchPoints: [{x: x + dx * i, y: y + dy * i}],
        });
      }
      await cdp.send('Input.dispatchTouchEvent', {type: 'touchEnd', touchPoints: []});
    }
    await page.touchscreen.tap(200, 500);
    await expect(page.locator('#hero-section')).toHaveAttribute('data-motion-paused', 'true');
    await swipe(310, 520, -40, 0);
    await expect(tabs.nth(1)).toHaveAttribute('aria-pressed', 'true');
    await page.mouse.move(100, 500);
    await page.mouse.down();
    await page.mouse.move(300, 500, {steps: 3});
    await page.mouse.up();
    await expect(tabs.first()).toHaveAttribute('aria-pressed', 'true');
    await swipe(190, 510, 1, -40);
    await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(20);
    await expect(tabs.first()).toHaveAttribute('aria-pressed', 'true');
  });
});

for (const width of [390, 1440]) {
  test('catalog and offer states at ' + width, async ({ page }) => {
    await page.setViewportSize({width, height:850});
    await page.goto('/products');
    const cards = page.locator('.commerce-product-card:visible');
    await expect(cards.first().locator('.wish-btn')).toBeVisible();
    for (const card of await cards.all()) {
      await expect(card.locator('.product-title')).toHaveCSS('white-space', 'nowrap');
      const gap = await card.evaluate(el =>
        el.querySelector('.product-media img')!.getBoundingClientRect().top -
        el.querySelector('.wish-btn')!.getBoundingClientRect().bottom);
      expect(gap).toBeGreaterThanOrEqual(0);
    }
    if (width < 960) await page.locator('.catalog-filter-toggle').click();
    const brand = page.getByRole('combobox', {name:'Thương hiệu'});
    await brand.click();
    await expect(page.getByRole('option',{selected:true})).toBeFocused();
    await page.keyboard.press('End');
    await expect(page.getByRole('option').last()).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(brand).not.toHaveText('Tất cả');
    await brand.click();
    await expect(page.getByRole('option',{selected:true})).toBeFocused();
    await page.keyboard.press('Home');
    await expect(page.getByRole('option').first()).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(brand).toHaveText('Tất cả');

    await page.goto('/deals');
    const tiles = page.locator('#deals-category-grid [data-category]');
    await expect(tiles).toHaveCount(6);
    const drinks = page.locator('#deals-category-grid [data-category=drinks]');
    await drinks.hover();
    await expect(drinks.locator('.category-tile-arrow')).toHaveCSS('transform', /matrix\(0\.5, 0\.866/);
    await drinks.click();
    const empty = page.locator('#deals-hot-grid .commerce27-state');
    await expect(empty).toContainText('Chưa có sản phẩm giảm giá trong danh mục này');
    await expect(empty).not.toContainText('Chưa tìm thấy sản phẩm');
    await empty.getByText('Xem tất cả ưu đãi').click();
    await expect(page.locator('#deals-hot-grid .commerce-product-card').first()).toBeVisible();
  });
}
