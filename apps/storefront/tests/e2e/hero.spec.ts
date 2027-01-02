import { test, expect, type Locator, type Page } from '@playwright/test';
import { mockVisualApi } from './visualFixture';

test.beforeEach(({ page }) => mockVisualApi(page));

const themes=['brand','break','value'];
async function selectSlide(hero:Locator,index:number){
  const button=hero.locator('.campaign-tab').nth(index);
  if(await button.isVisible()){
    await button.click();
    await expect(button).toHaveAttribute('aria-pressed','true');
  }else{
    const current=themes.indexOf(await hero.locator('.campaign-banner').getAttribute('data-theme')??'brand');
    if(current!==index){
      await hero.getByRole('button',{name:(current+1)%themes.length===index?'Slide sau':'Slide trước',exact:true}).click();
    }
    await expect(hero.locator('.campaign-counter')).toHaveText((index+1) + '/3');
  }
  await expect(hero.locator('.campaign-banner')).toHaveAttribute('data-theme',themes[index]!);
}

// Sample the actual painted state, not CSS animation properties: GSAP owns
// the pack, floor and pieces, while droplets still use native CSS keyframes.
async function sampleMotion(hero: Locator, selectors: string[]) {
  return hero.evaluate(async (root, selectors) => {
    const values = selectors.map(() => new Set<string>());
    const start = performance.now();
    let frames = 0;
    do {
      await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
      for (const [i, selector] of selectors.entries()) {
        const element = root.querySelector(selector);
        if (!element) throw new Error('Missing motion target: ' + selector);
        const css = getComputedStyle(element);
        values[i]!.add(css.transform + '|' + css.opacity);
      }
      frames++;
    } while (performance.now() - start < 550 || (frames < 3 && performance.now() - start < 2500));
    return { frames, unique: values.map(value => value.size) };
  }, selectors);
}
async function expectMotion(hero: Locator, selectors: string[], running: boolean) {
  const sample = await sampleMotion(hero, selectors);
  expect(sample.frames).toBeGreaterThanOrEqual(3);
  for (const [index, selector] of selectors.entries()) {
    if (running) expect(sample.unique[index], selector + ' changes across frames').toBeGreaterThan(1);
    else expect(sample.unique[index], selector + ' stays still').toBe(1);
  }
}
async function toggleMotion(page: Page, hero: Locator, paused: boolean) {
  await hero.getByRole('button', { name: paused ? 'Tạm dừng tự động' : 'Phát tự động', exact: true }).click();
  await expect(hero).toHaveAttribute('data-motion-paused', String(paused));
  // A physical desktop click can start the existing pointer-parallax tween.
  // Leave it time to settle before measuring the automatic idle animation.
  await page.waitForTimeout(650);
}

test('campaign carousel presents one CTA per slide and navigates to the intended store section', { tag: '@visual' }, async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.emulateMedia({ reducedMotion: 'reduce' });

  const slides = [
    { cta: 'Xem sản phẩm', url: '/products' },
    { cta: 'Khám phá đồ uống', url: '/products?category=drinks' },
    { cta: 'Khám phá mì ly', url: '/products?category=noodles' },
  ];
  for (const [index,item] of slides.entries()) {
    await page.goto('/');
    const hero = page.locator('#hero-section');
    await selectSlide(hero,index);
    await expect(hero.locator('.campaign-cta')).toHaveCount(1);
    const note = hero.locator('.campaign-note');
    if (index === 1) await expect(note).toContainText('8:30 – 17:30');
    else await expect(note).toHaveCount(0);
    const ctaName = index === 0 && await hero.locator('.campaign-cta-mobile-label').isVisible()
      ? 'Chọn món' : item.cta;
    await expect(hero.getByRole('button', { name: ctaName, exact: true })).toBeVisible();
    await expect.poll(() => hero.locator('img').evaluateAll(images => images.every(image => (image as HTMLImageElement).complete && (image as HTMLImageElement).naturalWidth > 0))).toBe(true);
    const fitsViewport = await hero.evaluate(el => el.scrollWidth <= el.clientWidth);
    expect(fitsViewport).toBe(true);
    const banner = await hero.locator('.campaign-banner').boundingBox();
    expect(banner?.x).toBeCloseTo(0, 0);
    // html reserves a scrollbar gutter from 960px, so full-bleed means the width of the body, not of the window
    const contentWidth = await page.evaluate(() => document.body.getBoundingClientRect().width);
    expect(banner?.width).toBeCloseTo(contentWidth, 0);
    if (item.cta === 'Khám phá đồ uống') {
      await expect(hero.locator('.campaign-burst--back')).toHaveAttribute('src', /premium-ice-arc/);
      await expect(hero.locator('.campaign-burst--front')).toHaveCount(0);
      await expect(hero.locator('.campaign-burst--back')).toHaveCSS('opacity', '0.72');
      await expect(hero.locator('.campaign-ingredient--ice')).toHaveCount(5);
      await expect(hero.locator('.campaign-droplet')).toHaveCount(6);
      expect(await hero.evaluate(el=>getComputedStyle(el).getPropertyValue('--campaign-mid').trim())).toBe(await hero.evaluate(el=>getComputedStyle(el).getPropertyValue('--v1-gift-jade-light').trim()));
    } else {
      await expect(hero.locator('.campaign-ingredient')).toHaveCount(6);
      if (item.cta === 'Khám phá mì ly') {
        await expect(hero.locator('.campaign-burst--back')).toHaveAttribute('src', /premium-noodle-ribbon/);
        await expect(hero.locator('.campaign-burst--front')).toHaveAttribute('src', /premium-noodle-ribbon/);
        await expect(hero.locator('.campaign-burst--front')).toHaveCSS('z-index', '4');
        await expect(hero.locator('.campaign-burst--front')).toHaveCSS('mask-image', /70%.*75%/);
        await expect(hero.locator('.campaign-pack')).toHaveAttribute('src', /premium-noodles-modern-corrected/);
        await expect(hero.locator('.campaign-pack')).toHaveCSS('z-index', '3');
        expect(await hero.evaluate(el=>getComputedStyle(el).getPropertyValue('--campaign-mid').trim())).toBe(await hero.evaluate(el=>getComputedStyle(el).getPropertyValue('--v1-gift-sapphire-light').trim()));
        expect(await hero.evaluate(el=>getComputedStyle(el).getPropertyValue('--campaign-light').trim())).toBe(await hero.evaluate(el=>getComputedStyle(el.closest('.storefront-layout')!).getPropertyValue('--campaign-light').trim()));
      }
    }
    await expect(hero.locator('.campaign-philosophy')).toHaveText(/Ở nhà có vợ\s*–\s*Ở công ty có DOP/);
    await expect(hero.locator('.campaign-pack')).toHaveCount(1);
    await expect(hero.locator('.campaign-pack')).toHaveAttribute('src', /premium-(snack|noodles|drinks)/);
    await expect(hero.locator('.campaign-floor')).toHaveCount(1);
    await expect(hero.locator('.campaign-banner .campaign-navigation')).toHaveCount(1);

    await hero.getByRole('button', { name: ctaName, exact: true }).click();
    await expect(page).toHaveURL(url => url.pathname + url.search === item.url);
    if (item.cta === 'Khám phá đồ uống') {
      await expect(page.locator('#catalog-view .product-card').first()).toBeVisible();

    }
  }
  expect(errors).toEqual([]);
});

test('carousel arrows wrap and reduced motion disables autoplay initially', { tag: '@visual' }, async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  const hero = page.locator('#hero-section');
  await expect(hero.getByRole('button', { name: 'Phát tự động', exact: true })).toBeVisible();
  await hero.getByRole('button', { name: 'Slide trước', exact: true }).click();
  await expect(hero.locator('.campaign-banner')).toHaveAttribute('data-theme','value');
  await hero.getByRole('button', { name: 'Slide sau', exact: true }).click();
  await expect(hero.locator('.campaign-banner')).toHaveAttribute('data-theme','brand');
});

for (const width of [320,360,390,430,600,768,1024,1280,1440,1920,2560,3440]) {
 test('hero layout at '+width, async ({page})=>{
 await page.setViewportSize({width,height:900});
 await page.emulateMedia({reducedMotion:'reduce'});
 await page.goto('/');
 const hero=page.locator('#hero-section');
 await hero.locator('.campaign-title').waitFor();
 await page.evaluate(()=>document.fonts.ready);
 const heroBottom=()=>hero.evaluate(el=>el.getBoundingClientRect().bottom+scrollY);
 const initialBottom=await heroBottom();
 for(let i=0;i<3;i++){
 await selectSlide(hero,i);
 if (width>=768) {
   await expect(hero.locator('.campaign-banner')).toHaveAttribute('data-theme',themes[i]!);
   expect(await heroBottom(), 'campaign switch must not move the shopping rail').toBe(initialBottom);
 }
 await expect(hero.locator('.campaign-art-text')).toHaveCount(0);
 await expect(hero.locator('.campaign-tab-index')).toHaveCount(0);
 const fits=await hero.locator('.campaign-title-primary, .campaign-accent-text').evaluateAll(nodes=>nodes.every(n=>{
   const range = document.createRange();
   range.selectNodeContents(n);
   return range.getClientRects().length === 1 && range.getBoundingClientRect().right <= n.getBoundingClientRect().right+1;
 }));
 expect(fits).toBe(true);
 const nav=await hero.locator('.campaign-navigation').boundingBox();
 const banner=await hero.locator('.campaign-banner').boundingBox();
 expect(nav!.y+nav!.height).toBeLessThanOrEqual(banner!.y+banner!.height+1);
 await expect(hero.locator('.campaign-philosophy')).toBeVisible();
 const pack=await hero.locator('.campaign-pack').boundingBox();
 if (themes[i] === 'value') {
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
 // Stage and artwork each round to subpixels. The value slide independently
 // reserves its 4% inset on both sides; preserve its exact 92% ratio above.
 expect(pack!.width).toBeGreaterThanOrEqual((width < 768 ? width * .75 : Math.min(width, 1500) * .35) - 2);
 expect(pack!.x + pack!.width).toBeLessThanOrEqual(width + 1);
 if (width < 768) {
   expect(pack!.y).toBeGreaterThanOrEqual(cta!.y + cta!.height);
 } else {
   // Column gap based on the actual content region.
   const copy=await hero.locator('.campaign-copy').boundingBox();
   const stage=await hero.locator('.campaign-art').boundingBox();
   // The stage is deliberately capped and aligned to the masthead; distinguish
   // grid gutter from its remaining track space and the product pack inset.
   const expectedGap=await hero.locator('.campaign-banner').evaluate(el=>{
     const grid=getComputedStyle(el), tracks=grid.gridTemplateColumns.split(' ').map(parseFloat);
     const copy=el.querySelector('.campaign-copy')!.getBoundingClientRect(),art=el.querySelector('.campaign-art')!;
     const free=Math.max(0,tracks[1]!-art.getBoundingClientRect().width);
     return (parseFloat(grid.columnGap)||0)+Math.max(0,tracks[0]!-copy.width)+free*(getComputedStyle(art).justifySelf==='end'?1:.5);
   });
   const actualGap=stage!.x - (copy!.x + copy!.width);
   expect(actualGap).toBeGreaterThanOrEqual(-1);
   expect(Math.abs(actualGap-expectedGap)).toBeLessThanOrEqual(2);
 }
 }
 });
}

for (const width of [390, 1440]) {
  test('artwork and independent effects move continuously and can be paused at ' + width, { tag: '@visual' }, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.goto('/?ui=v1');
    const hero = page.locator('#hero-section');
    const selectors = ['.campaign-pack', '.campaign-ingredient', '.campaign-floor'];
    await expect.poll(() => hero.locator('.campaign-pack').evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true);
    // Entrance completes before the idle GSAP timeline takes ownership.
    await page.waitForTimeout(1400);
    await expectMotion(hero, selectors, true);
    await toggleMotion(page, hero, true);
    await expectMotion(hero, selectors, false);
    await toggleMotion(page, hero, false);
    await expectMotion(hero, selectors, true);
    await selectSlide(hero, 1);
    await page.waitForTimeout(700);
    await expectMotion(hero, selectors, true);
    await toggleMotion(page, hero, true);
    await expectMotion(hero, selectors, false);
  });
}

test('autoplay continues with pointer hover and after manually selecting a slide', { tag: '@visual' }, async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.clock.install();
  await page.goto('/');
  const hero = page.locator('#hero-section');
  await hero.locator('.campaign-cta').hover();
  await page.clock.fastForward(6600);
  await expect(hero.locator('.campaign-banner')).toHaveAttribute('data-theme','break');
  await selectSlide(hero,2);
  await page.clock.fastForward(6600);
  await expect(hero.locator('.campaign-banner')).toHaveAttribute('data-theme','brand');
  await hero.getByRole('button', { name: 'Tạm dừng tự động', exact: true }).click();
  await page.clock.fastForward(6600);
  await expect(hero.locator('.campaign-banner')).toHaveAttribute('data-theme','brand');
  await hero.getByRole('button', { name: 'Phát tự động', exact: true }).click();
  await page.clock.fastForward(6600);
  await expect(hero.locator('.campaign-banner')).toHaveAttribute('data-theme','break');
});

test('the original noodle ribbon and ice effect have no opaque canvas border', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  const hero = page.locator('#hero-section');
  for (const index of [1, 2]) {
    await selectSlide(hero,index);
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
  await selectSlide(hero,1);
  const lighting = page.locator('.campaign-surface-glow');
  await expect(lighting).toHaveCSS('background-image', /closest-side/);
  const rayMask = await lighting.evaluate(el => getComputedStyle(el, '::after').maskImage);
  expect(rayMask).toContain('closest-side');
  // The approved V1 break/value spotlight is tighter than the original 94% mask,
  // particularly on tablet, to protect the white copy from the bright rays.
  const width = page.viewportSize()!.width;
  const rayEnd = width >= 768 && width <= 1119 ? 65 : 76;
  expect(rayMask).toMatch(new RegExp(`rgba\\(0,\\s*0,\\s*0,\\s*0\\)\\s+${rayEnd}%\\)$`));
  await page.waitForTimeout(700);
  const moving = ['.campaign-ingredient--ice', '.campaign-condensation', '.campaign-droplet'];
  await expectMotion(hero, moving, true);
  await expect(hero.locator('.campaign-droplet').first()).toHaveCSS('animation-iteration-count', 'infinite');
  await expect(hero.locator('.campaign-droplet').first()).toHaveCSS('animation-play-state', 'running');
  await expect(hero.locator('.campaign-burst--back')).toHaveCSS('opacity', '0.72');
  await toggleMotion(page, hero, true);
  await expectMotion(hero, moving, false);
  await expect(hero.locator('.campaign-droplet').first()).toHaveCSS('animation-play-state', 'paused');
  await toggleMotion(page, hero, false);
  await expectMotion(hero, moving, true);
  await expect(hero.locator('.campaign-burst--back')).toHaveCSS('opacity', '0.72');
});

test('keyboard focus on carousel controls pauses until explicitly resumed', { tag: '@visual' }, async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.clock.install();
  await page.goto('/');
  const hero = page.locator('#hero-section');
  const previous = hero.getByRole('button', { name: 'Slide trước', exact: true });
  await page.keyboard.press('Tab');
  await previous.focus();
  await expect(previous).toBeFocused();
  await expect(hero.getByRole('button', { name: 'Phát tự động', exact: true })).toBeVisible();
  await page.clock.fastForward(6600);
  await expect(hero.locator('.campaign-counter')).toHaveText('1/3');
  await page.getByRole('link', { name: 'Sản phẩm', exact: true }).last().focus();
  await page.clock.fastForward(6600);
  await expect(hero.locator('.campaign-counter')).toHaveText('1/3');
  await hero.getByRole('button', { name: 'Phát tự động', exact: true }).press('Enter');
  await page.clock.fastForward(6600);
  await expect(hero.locator('.campaign-counter')).toHaveText('2/3');
});

test('V1 hero recovers from a failed mobile candidate without substituting a product', async ({page})=>{
  await page.setViewportSize({width:390,height:844});
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.route('**/assets/premium-snack-mobile-*.webp', route=>route.abort());
  await page.goto('/?ui=v1');
  const hero=page.locator('#hero-section');
  const art=hero.locator('.campaign-pack');
  await expect(art).toHaveAttribute('data-artwork-retry','true');
  await expect.poll(()=>art.evaluate((el:HTMLImageElement)=>el.complete&&el.naturalWidth>0)).toBe(true);
  await expect(art).toBeVisible();
  await expect(hero.locator('.campaign-cta')).toBeVisible();
});
// Both failures may arrive before, during or after the GSAP entrance. The
// stage geometry is independent of the removed absolute artwork.
for (const [width, reduced] of [[320, true], [390, false], [768, false], [1440, true]] as const) {
  test('V1 hero keeps layout and CTA usable if both real assets fail at ' + width, async ({page})=>{
    await page.setViewportSize({width,height:900});
    await page.emulateMedia({reducedMotion: reduced ? 'reduce' : 'no-preference'});
    await page.route('**/assets/premium-snack*.webp', async route=>{
      if (!reduced) await new Promise(resolve => setTimeout(resolve, 180));
      await route.abort();
    });
    await page.goto('/?ui=v1');
    const hero=page.locator('#hero-section');
    const art=hero.locator('.campaign-pack');
    await expect(art).toHaveAttribute('data-artwork-failed','true');
    const geometry = await hero.locator('.campaign-art').boundingBox();
    expect(geometry?.height).toBeGreaterThan(0);
    // Observe the state through the entire remaining entrance, not just at
    // the instant when the error handler fires.
    const frames = await art.evaluate(async el => {
      const start = performance.now();
      const states = [];
      do {
        await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
        states.push(getComputedStyle(el).display === 'none');
      } while (performance.now() - start < 1100);
      return states;
    });
    expect(frames.length).toBeGreaterThan(3);
    expect(frames.every(Boolean)).toBe(true);
    await expect(art).toBeHidden();
    expect(await hero.locator('.campaign-art').boundingBox()).toEqual(geometry);
    await expect(hero.locator('.campaign-cta')).toBeVisible();
    await hero.locator('.campaign-cta').click();
    await expect(page).toHaveURL(url => url.pathname === '/products' && !url.search);
    await page.goto('/?ui=v1');
    await expect(hero.locator('.campaign-pack')).toHaveAttribute('data-artwork-failed','true');
    await selectSlide(hero,1);
    await expect.poll(()=>hero.locator('.campaign-pack').evaluate((el:HTMLImageElement)=>el.complete&&el.naturalWidth>0)).toBe(true);
    await expect(hero.locator('.campaign-pack')).toBeVisible();
    await expect(hero.locator('.campaign-burst--back')).toHaveCSS('opacity','0.72');
    await hero.locator('.campaign-cta').click();
    await expect(page).toHaveURL(url => url.pathname === '/products' && url.searchParams.get('category') === 'drinks');
  });
}

for (const reduced of [false,true]) {
  test('V1 hero hides failed decorative arc during slide transition, reducedMotion=' + reduced, async ({page})=>{
    await page.setViewportSize({width:390,height:844});
    await page.emulateMedia({reducedMotion: reduced ? 'reduce' : 'no-preference'});
    await page.route('**/assets/premium-ice-arc*.webp', async route=>{
      await new Promise(resolve => setTimeout(resolve, 100));
      await route.abort();
    });
    await page.goto('/?ui=v1');
    const hero = page.locator('#hero-section');
    await selectSlide(hero,1);
    const arc = hero.locator('.campaign-burst--back');
    await expect(arc).toHaveAttribute('data-artwork-failed','true');
    await page.waitForTimeout(700);
    await expect(arc).toBeHidden();
    await expect(hero.locator('.campaign-pack')).toBeVisible();
    await expect(hero.locator('.campaign-cta')).toBeVisible();
    await selectSlide(hero,2);
    await expect(hero.locator('.campaign-burst--back')).toBeVisible();
    await expect.poll(()=>hero.locator('.campaign-pack').evaluate((el:HTMLImageElement)=>el.complete&&el.naturalWidth>0)).toBe(true);
  });
}
