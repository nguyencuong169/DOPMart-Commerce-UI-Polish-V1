import { test, expect } from '@playwright/test';

for (const reducedMotion of ['no-preference', 'reduce'] as const) {
  test('homepage interactions with motion preference ' + reducedMotion, async ({ page }) => {
    await page.emulateMedia({ reducedMotion });
    await page.goto('/');
    const shelf = page.locator('#featured-shelf');
    const card = shelf.locator('.commerce-product-card:not(.commerce27-card-skeleton)').first();
    await expect(card).toBeVisible();
    const events = await page.evaluateHandle(() => {
      const names: string[] = [];
      document.addEventListener('animationstart', e => names.push(e.animationName));
      return names;
    });
    const count = (name: string) => events.evaluate((names, key) => names.filter(n => n === key).length, name);
    await card.evaluate(el => el.scrollIntoView({ behavior: 'instant', block: 'center' }));
    if (reducedMotion === 'no-preference') {
      await expect.poll(() => count('home-reveal')).toBeGreaterThan(0);
    }
    await expect(card).toHaveCSS('opacity', '1');
    const wish = card.locator('.wish-btn');
    await wish.click();
    await expect(wish).toHaveAttribute('aria-pressed', 'true');
    if (reducedMotion === 'no-preference') await expect.poll(() => count('wish-pop')).toBe(1);
    await wish.click();
    await expect(wish).toHaveAttribute('aria-pressed', 'false');
    const cart = card.locator('.cart-add-btn');
    await cart.click();
    await expect(cart).toHaveClass(/added/);
    await expect(cart).not.toHaveClass(/added/);
    const expected = reducedMotion === 'reduce' ? 0 : 1;
    expect(await count('wish-pop')).toBe(expected);
    expect(await count('commerce27-check-in')).toBe(expected);
    if (!expected) expect(await count('home-reveal')).toBe(0);
    expect(await page.evaluate(() => document.body.scrollWidth <= innerWidth)).toBe(true);
  });
}
