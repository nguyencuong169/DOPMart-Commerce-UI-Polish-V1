import { test, expect } from '@playwright/test';

test('campaign carousel presents one CTA per slide and navigates to the intended store section', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.emulateMedia({ reducedMotion: 'reduce' });

  const slides = [
    { name: 'Slide 1: Chào DOP Mart', cta: 'Khám phá sản phẩm', url: '/products' },
    { name: 'Slide 2: Tiêu chí DOP', cta: 'Khám phá mì ly', url: '/products?category=noodles' },
    { name: 'Slide 3: Giờ nghỉ cùng DOP', cta: 'Khám phá đồ uống', url: '/products?category=drinks' },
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
    expect(banner?.width).toBeCloseTo(await page.evaluate(() => document.body.clientWidth), 0);
    if (item.cta === 'Khám phá đồ uống') {
      await expect(hero.locator('.campaign-burst--back')).toHaveAttribute('src', /premium-ice-arc/);
      await expect(hero.locator('.campaign-burst--front')).toHaveCount(0);
      await expect(hero.locator('.campaign-burst--back')).toHaveCSS('opacity', '0.72');
      await expect(hero.locator('.campaign-ingredient--ice')).toHaveCount(5);
      await expect(hero.locator('.campaign-droplet')).toHaveCount(6);
      await expect(hero).toHaveCSS('--campaign-mid', '#f39b13');
    } else {
      await expect(hero.locator('.campaign-ingredient')).toHaveCount(6);
      if (item.cta === 'Khám phá mì ly') {
        await expect(hero.locator('.campaign-burst--back')).toHaveAttribute('src', /premium-noodle-ribbon/);
        await expect(hero.locator('.campaign-burst--front')).toHaveAttribute('src', /premium-noodle-ribbon/);
        await expect(hero.locator('.campaign-burst--front')).toHaveCSS('z-index', '4');
        await expect(hero.locator('.campaign-burst--front')).toHaveCSS('mask-image', /70%.*75%/);
        await expect(hero.locator('.campaign-pack')).toHaveAttribute('src', /premium-noodles-modern-corrected/);
        await expect(hero.locator('.campaign-pack')).toHaveCSS('z-index', '3');
        await expect(hero).toHaveCSS('--campaign-light', '#ff9e32');
      }
    }
    await expect(hero.locator('.campaign-philosophy')).toHaveText('Ở nhà có vợ–Ở công ty có DOP');
    await expect(hero.locator('.campaign-pack')).toHaveCount(1);
    await expect(hero.locator('.campaign-pack')).toHaveAttribute('src', /premium-(snack|noodles|drinks)/);
    await expect(hero.locator('.campaign-floor')).toHaveCount(1);
    await expect(hero.locator('.campaign-banner .campaign-navigation')).toHaveCount(1);

    await hero.getByRole('button', { name: item.cta, exact: true }).click();
    await expect(page).toHaveURL(url => url.pathname + url.search === item.url);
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

for (const width of [320,360,390,430,600,768,1024,1280,1440,1920,2560,3440]) {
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
 await expect(hero.locator('.campaign-philosophy')).toBeVisible({ visible: width >= 768 });
 const pack=await hero.locator('.campaign-pack').boundingBox();
 if (i === 1) {
   await expect(hero.locator('.campaign-pack')).toHaveAttribute('src', /premium-noodles-modern-corrected/);
   await expect(hero.locator('.campaign-burst')).toHaveCount(2);
   await expect(hero.locator('.campaign-burst--front')).toHaveCSS('animation-name', 'none');
   await expect(hero.locator('.campaign-pack')).toHaveCSS('animation-name', 'none');
   const stage = await hero.locator('.campaign-art').boundingBox();
   const ribbon = await hero.locator('.campaign-burst--front').boundingBox();
   expect(pack!.height / stage!.height).toBeCloseTo(.88, 2);
   expect(pack!.width / stage!.width).toBeCloseTo(.92, 2);
   expect(Math.abs((pack!.x + pack!.width / 2) - (ribbon!.x + ribbon!.width / 2))).toBeLessThan(2);
   // The pack ends inside the fully visible lower half of its orbit.
   const base = pack!.y + pack!.height * .95;
   expect(base).toBeGreaterThan(ribbon!.y + ribbon!.height * .75);
   expect(base).toBeLessThan(ribbon!.y + ribbon!.height * .9);
 }
 const cta=await hero.locator('.campaign-cta').boundingBox();
 const glow=await hero.locator('.campaign-glow').boundingBox();
 // Both spotlights stay centered on the artwork as copy width and layout change.
 expect(Math.abs((glow!.x + glow!.width*.49) - (pack!.x + pack!.width/2))).toBeLessThan(pack!.width*.08);
 expect(Math.abs((glow!.y + glow!.height*.49) - (pack!.y + pack!.height/2))).toBeLessThan(pack!.height*.08);
 expect(pack!.width).toBeGreaterThan(width < 768 ? Math.min(width * .74, 240) : Math.min(width, 1500) * .35);
 expect(pack!.x + pack!.width).toBeLessThanOrEqual(width + 1);
 if (width < 768) {
   expect(pack!.y).toBeGreaterThanOrEqual(cta!.y + cta!.height);
 } else {
   // Column gap based on the actual content region.
   const copy=await hero.locator('.campaign-copy').boundingBox();
   const gap = pack!.x - (copy!.x + copy!.width);
   expect(gap).toBeGreaterThanOrEqual(0);
   expect(gap).toBeLessThanOrEqual(copy!.width * .35);
 }
 }
 });
}

test('artwork and independent effects move continuously and can be paused', async ({ page }) => {
  await page.goto('/');
  const hero = page.locator('#hero-section');
  for (const selector of ['.campaign-pack', '.campaign-ingredient', '.campaign-floor']) {
    await expect(hero.locator(selector).first()).toHaveCSS('animation-iteration-count', 'infinite');
    await expect(hero.locator(selector).first()).toHaveCSS('animation-play-state', 'running');
  }
  await hero.getByRole('button', { name: 'Tạm dừng tự động', exact: true }).click();
  for (const selector of ['.campaign-pack', '.campaign-ingredient', '.campaign-floor']) {
    await expect(hero.locator(selector).first()).toHaveCSS('animation-play-state', 'paused');
  }
  await hero.getByRole('button', { name: 'Phát tự động', exact: true }).click();
  await expect(hero.locator('.campaign-pack')).toHaveCSS('animation-play-state', 'running');
  await hero.locator('.campaign-tab').nth(1).click();
  await expect(hero.locator('.campaign-pack')).toHaveCSS('animation-iteration-count', 'infinite');
  await expect(hero.locator('.campaign-ingredient').first()).toHaveCSS('animation-play-state', 'running');
  await hero.getByRole('button', { name: 'Tạm dừng tự động', exact: true }).click();
  await expect(hero.locator('.campaign-pack')).toHaveCSS('animation-play-state', 'paused');
  await expect(hero.locator('.campaign-ingredient').first()).toHaveCSS('animation-play-state', 'paused');
});

test('autoplay continues with pointer hover and after manually selecting a slide', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.clock.install();
  await page.goto('/');
  const hero = page.locator('#hero-section');
  await hero.locator('.campaign-cta').hover();
  await page.clock.fastForward(6600);
  await expect(hero.locator('.campaign-tab').nth(1)).toHaveAttribute('aria-pressed', 'true');
  await hero.locator('.campaign-tab').nth(2).click();
  await page.clock.fastForward(6600);
  await expect(hero.locator('.campaign-tab').nth(0)).toHaveAttribute('aria-pressed', 'true');
  await hero.getByRole('button', { name: 'Tạm dừng tự động', exact: true }).click();
  await page.clock.fastForward(6600);
  await expect(hero.locator('.campaign-tab').nth(0)).toHaveAttribute('aria-pressed', 'true');
  await hero.getByRole('button', { name: 'Phát tự động', exact: true }).click();
  await page.clock.fastForward(6600);
  await expect(hero.locator('.campaign-tab').nth(1)).toHaveAttribute('aria-pressed', 'true');
});

test('the original noodle ribbon and ice effect have no opaque canvas border', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  const hero = page.locator('#hero-section');
  for (const index of [1, 2]) {
    await hero.locator('.campaign-tab').nth(index).click();
    const effect = hero.locator('.campaign-burst--back');
    await expect.poll(() => effect.evaluate(img => (img as HTMLImageElement).complete && (img as HTMLImageElement).naturalWidth > 0)).toBe(true);
    const maxEdgeAlpha = await effect.evaluate(el => {
      const image = el as HTMLImageElement;
      const canvas = document.createElement('canvas');
      canvas.width = image.naturalWidth;
      canvas.height = image.naturalHeight;
      const context = canvas.getContext('2d')!;
      context.drawImage(image, 0, 0);
      const { width: w, height: h } = canvas;
      const edges = [context.getImageData(0, 0, w, 1), context.getImageData(0, h - 1, w, 1),
        context.getImageData(0, 0, 1, h), context.getImageData(w - 1, 0, 1, h)];
      let max = 0;
      for (const edge of edges) {
        for (let i = 3; i < edge.data.length; i += 4) max = Math.max(max, edge.data[i]!);
      }
      return max;
    });
    expect(maxEdgeAlpha).toBeLessThanOrEqual(2);
  }
});

test('studio lighting fades on all edges and ice and condensation animate independently', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/');
  const hero = page.locator('#hero-section');
  await hero.locator('.campaign-tab').nth(2).click();
  const lighting = page.locator('.campaign-surface-glow');
  await expect(lighting).toHaveCSS('background-image', /closest-side/);
  const rayMask = await lighting.evaluate(el => getComputedStyle(el, '::after').maskImage);
  expect(rayMask).toContain('closest-side');
  expect(rayMask).toContain('94%');
  for (const selector of ['.campaign-ingredient--ice', '.campaign-condensation', '.campaign-droplet']) {
    await expect(hero.locator(selector).first()).toHaveCSS('animation-iteration-count', 'infinite');
    await expect(hero.locator(selector).first()).toHaveCSS('animation-play-state', 'running');
  }
  await hero.getByRole('button', { name: 'Tạm dừng tự động', exact: true }).click();
  await expect(hero.locator('.campaign-droplet').first()).toHaveCSS('animation-play-state', 'paused');
  await expect(hero.locator('.campaign-ingredient--ice').first()).toHaveCSS('animation-play-state', 'paused');
});
