import { expect, test } from '@playwright/test';

test('Homepage card rhythm, shared price/cart row and responsive grid', async ({ page }) => {
  for (const width of [320, 390, 768, 1024, 1440, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/');
    const featured = page.locator('#featured-shelf');
    const combo = page.locator('#combo-shelf');
    const regularGrid = featured.locator('.commerce-shelf-grid');
    const comboGrid = combo.locator('.commerce-combo-grid');
    await expect(regularGrid.locator('.commerce-product-card').first()).toBeVisible();
    await expect(comboGrid.locator('.commerce-combo-card')).toHaveCount(4);
    await expect(page.locator('.commerce-product-card .product-size-tag')).toHaveCount(0);
    const columns = (el: Element) => getComputedStyle(el).gridTemplateColumns.split(' ').length;
    expect(await regularGrid.evaluate(columns)).toBe(width >= 768 ? 4 : 2);
    expect(await comboGrid.evaluate(columns)).toBe(width >= 768 ? 4 : 2);
    for (const card of [regularGrid.locator('.commerce-product-card').first(), comboGrid.locator('.commerce-product-card').first()]) {
      await expect(card).toHaveCSS('background-color', 'rgb(255, 255, 255)');
      await expect(card.locator('.product-media')).toHaveCSS('background-color', 'rgb(245, 244, 240)');
      const row = card.locator('.product-bottom');
      const price = row.locator('.price-col');
      const button = row.locator('.cart-add-btn');
      const [p, b, r] = await Promise.all([price.boundingBox(), button.boundingBox(), row.boundingBox()]);
      expect(p).not.toBeNull();
      expect(b).not.toBeNull();
      expect(r).not.toBeNull();
      expect(b!.x).toBeGreaterThanOrEqual(p!.x + p!.width - 1);
      expect(Math.abs(p!.y + p!.height / 2 - b!.y - b!.height / 2)).toBeLessThan(2);
      expect(b!.width).toBeGreaterThanOrEqual(44);
      expect(b!.height).toBeGreaterThanOrEqual(44);
      expect(b!.x + b!.width).toBeLessThanOrEqual(r!.x + r!.width + 1);
      if (await button.isEnabled()) await expect(button).toHaveCSS('background-color', 'rgb(184, 45, 53)');
    }
    if (width >= 1024) {
      const regular = await regularGrid.locator('.commerce-product-card').first().boundingBox();
      const bundle = await comboGrid.locator('.commerce-product-card').first().boundingBox();
      expect(Math.abs(bundle!.width-regular!.width)).toBeLessThan(1);
      expect(Math.abs(bundle!.height-regular!.height)).toBeLessThan(2);
    }
    const promo = page.locator('#promo-banners');
    await expect(promo).toHaveCSS('background-color', 'rgb(255, 255, 255)');
    await expect(combo).toHaveCSS('background-color', 'rgb(255, 255, 255)');
    await expect(featured).toHaveCSS('background-color', 'rgb(247, 245, 241)');
    await expect(page.locator('#new-shelf')).toHaveCSS('background-color', 'rgb(247, 245, 241)');
    await expect(page.locator('.commerce219-quick-trigger')).toHaveCount(0);
    expect(Math.abs((await promo.boundingBox())!.y + (await promo.boundingBox())!.height - (await combo.boundingBox())!.y)).toBeLessThan(2);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    const homeCard=await regularGrid.locator('.commerce-product-card').first().boundingBox();
    await expect(comboGrid.locator('.product-img').first()).toHaveCSS('mix-blend-mode','normal');
    await page.goto('/products');
    const catalogCard=page.locator('#catalog-view .catalog-main .commerce-product-card').first();
    await expect(catalogCard).toBeVisible();
    const catalogBox=await catalogCard.boundingBox();
    expect(Math.abs(homeCard!.width-catalogBox!.width)).toBeLessThan(2);
  }
});
