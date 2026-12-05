import { test, expect } from '@playwright/test';

test('campaign carousel presents one CTA per slide and navigates to the intended store section', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.emulateMedia({ reducedMotion: 'reduce' });

  const slides = [
    { name: 'Slide 1: Chào DOP Mart', cta: 'Khám phá DOP Mart', url: '/products' },
    { name: 'Slide 2: Tiêu chí DOP', cta: 'Khám phá ưu đãi', url: '/deals' },
    { name: 'Slide 3: Giờ nghỉ cùng DOP', cta: 'Khám phá combo', url: '/products' },
  ];
  for (const item of slides) {
    await page.goto('/');
    const hero = page.locator('#hero-section');
    const tab = hero.getByRole('button', { name: item.name, exact: true });
    await tab.click();
    await expect(tab).toHaveAttribute('aria-pressed', 'true');
    await expect(hero.locator('.campaign-cta')).toHaveCount(1);
    await expect(hero.getByRole('button', { name: item.cta, exact: true })).toBeVisible();
    await expect.poll(() => hero.locator('img').evaluateAll(images => images.every(image => (image as HTMLImageElement).complete && (image as HTMLImageElement).naturalWidth > 0))).toBe(true);
    const fitsViewport = await hero.evaluate(el => el.scrollWidth <= el.clientWidth);
    expect(fitsViewport).toBe(true);
    const banner = await hero.locator('.campaign-banner').boundingBox();
    expect(banner?.x).toBeCloseTo(0, 0);
    expect(banner?.width).toBeCloseTo(page.viewportSize()!.width, 0);
    await expect(hero.locator('.campaign-burst--chips')).toBeVisible();
    if (item.cta === 'Khám phá combo') await expect(hero.locator('.campaign-burst--ice')).toBeVisible();

    await hero.getByRole('button', { name: item.cta, exact: true }).click();
    await expect(page).toHaveURL(new RegExp(item.url + '$'));
    if (item.cta === 'Khám phá combo') {
      await expect(page.locator('#catalog-view .product-card').first()).toBeVisible();
      await expect(page.locator('#catalog-view .product-card')).toHaveCount(4);
    }
  }
  expect(errors).toEqual([]);
});

test('carousel arrows wrap and reduced motion disables autoplay initially', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  const hero = page.locator('#hero-section');
  await expect(hero.getByRole('button', { name: 'Phát tự động', exact: true })).toBeVisible();
  await hero.getByRole('button', { name: 'Slide trước', exact: true }).click();
  await expect(hero.getByRole('button', { name: 'Slide 3: Giờ nghỉ cùng DOP', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await hero.getByRole('button', { name: 'Slide sau', exact: true }).click();
  await expect(hero.getByRole('button', { name: 'Slide 1: Chào DOP Mart', exact: true })).toHaveAttribute('aria-pressed', 'true');
});
