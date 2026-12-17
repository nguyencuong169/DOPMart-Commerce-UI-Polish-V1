import { test, expect } from '@playwright/test';

for (const width of [320, 390, 768, 1440, 1920]) {
  test('V2.4 discovery and responsive cards at ' + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    const categories = page.locator('#categories-bar');
    await expect(categories.getByRole('button', { name: 'Snack', exact: true })).toBeVisible();
    const card = page.locator('.commerce-product-card').first();
    await expect(card).toBeVisible();
    await expect(card.locator('.cart-add-btn')).toHaveCSS('min-height', '44px');
    const fits = await card.evaluate(el => {
      const bounds = el.getBoundingClientRect();
      return Array.from(el.querySelectorAll('button')).every(button => {
        const rect = button.getBoundingClientRect();
        if (!rect.width) return true; // hidden controls (the wishlist heart needs a login) take no space
        return rect.left >= bounds.left - 1 && rect.right <= bounds.right + 1;
      });
    });
    expect(fits).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    // "Ưu đãi" is one destination: the tile opens /deals, and discounted products stay reachable through the sale filter.
    await categories.getByRole('button', {name:'Ưu đãi',exact:true}).click();
    await expect(page).toHaveURL(/\/deals$/);
    await page.goto('/products?category=sale');
    await expect(page).toHaveURL(/\/products\?quick=sale$/);
    await expect(page.locator('#catalog-view .commerce-product-card').first()).toBeVisible();
    await expect(page.locator('#catalog-view .commerce-product-card .badge-sale').first()).toBeVisible();
    await page.locator('#catalog-view .commerce-product-card .product-title').first().focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('#pdp-view')).toBeVisible();
  });
}
