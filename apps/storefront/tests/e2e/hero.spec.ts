import { test, expect } from '@playwright/test';

test('campaign carousel presents one CTA per slide and navigates to the intended store section', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.emulateMedia({ reducedMotion: 'reduce' });

  const slides = [
    { name: 'Slide 1: Chào DOP Mart', cta: 'Khám phá DOP Mart', url: '/products' },
    { name: 'Slide 2: Tiêu chí DOP', cta: 'Khám phá mì ly', url: '/products' },
    { name: 'Slide 3: Giờ nghỉ cùng DOP', cta: 'Khám phá đồ uống', url: '/products' },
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
    await expect(hero.locator('.campaign-burst')).toBeVisible();
    await expect(hero.locator('.campaign-pack')).toHaveCount(1);
    await expect(hero.locator('.campaign-pack')).toHaveAttribute('src', /premium-(snack|noodles|drinks)/);
    await expect(hero.locator('.campaign-floor')).toHaveCount(1);
    await expect(hero.locator('.campaign-banner .campaign-navigation')).toHaveCount(1);

    await hero.getByRole('button', { name: item.cta, exact: true }).click();
    await expect(page).toHaveURL(new RegExp(item.url + '$'));
    if (item.cta === 'Khám phá đồ uống') {
      await expect(page.locator('#catalog-view .product-card').first()).toBeVisible();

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

for (const width of [320,360,390,430,768,1024,1280,1440,1920]) {
 test('hero layout at '+width, async ({page})=>{
 await page.setViewportSize({width,height:900});
 await page.emulateMedia({reducedMotion:'reduce'});
 await page.goto('/');
 const hero=page.locator('#hero-section');
 for(let i=0;i<3;i++){
 await hero.locator('.campaign-tab').nth(i).click();
 await expect(hero.locator('.campaign-art-text')).toHaveCount(0);
 await expect(hero.locator('.campaign-tab-index')).toHaveCount(0);
 const fits=await hero.locator('.campaign-title span').evaluateAll(nodes=>nodes.every(n=>{
   const range = document.createRange();
   range.selectNodeContents(n);
   return range.getClientRects().length === 1 && range.getBoundingClientRect().right <= n.getBoundingClientRect().right+1;
 }));
 expect(fits).toBe(true);
 const nav=await hero.locator('.campaign-navigation').boundingBox();
 const banner=await hero.locator('.campaign-banner').boundingBox();
 expect(nav!.y+nav!.height).toBeLessThanOrEqual(banner!.y+banner!.height+1);
 }
 });
}

test('artwork and independent effects move continuously and can be paused', async ({ page }) => {
  await page.goto('/');
  const hero = page.locator('#hero-section');
  for (const selector of ['.campaign-pack', '.campaign-burst', '.campaign-floor']) {
    await expect(hero.locator(selector)).toHaveCSS('animation-iteration-count', 'infinite');
    await expect(hero.locator(selector)).toHaveCSS('animation-play-state', 'running');
  }
  await hero.getByRole('button', { name: 'Tạm dừng tự động', exact: true }).click();
  for (const selector of ['.campaign-pack', '.campaign-burst', '.campaign-floor']) {
    await expect(hero.locator(selector)).toHaveCSS('animation-play-state', 'paused');
  }
  await hero.getByRole('button', { name: 'Phát tự động', exact: true }).click();
  await expect(hero.locator('.campaign-pack')).toHaveCSS('animation-play-state', 'running');
});
