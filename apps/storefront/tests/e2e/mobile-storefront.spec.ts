import { test, expect } from '@playwright/test';

test.use({ viewport: { width: 390, height: 850 }, hasTouch: true, isMobile: true });

test('compact mobile header, search toggle and image-first slide', async ({ page }) => {
  await page.goto('/');
  const header = page.locator('.commerce-header');
  const logo = header.locator('.brand-logo');
  await expect(logo).toBeVisible();
  await expect(header.locator('form')).toBeHidden();
  expect((await header.boundingBox())!.height).toBeLessThanOrEqual(58);
  const box = (await logo.boundingBox())!;
  expect(Math.abs(box.x + box.width / 2 - 195)).toBeLessThan(1);
  for (const button of ['.mobile-search-toggle', '#hdr-cart-btn']) {
    await expect(header.locator(button)).toHaveCSS('border-top-width', '0px');
    await expect(header.locator(button)).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
  }
  await header.getByRole('button', { name: 'Mở tìm kiếm' }).tap();
  await expect(header.getByRole('searchbox')).toBeFocused();
  await header.getByRole('button', { name: 'Đóng tìm kiếm' }).tap();
  await expect(header.locator('form')).toBeHidden();

  const events = await page.evaluateHandle(() => {
    const starts: number[] = [];
    document.addEventListener('animationstart', e => {
      if (e.animationName.startsWith('premium-in')) starts[0] = e.timeStamp;
      if (e.animationName.startsWith('copy-in')) starts[1] = e.timeStamp;
    });
    return starts;
  });
  await page.getByRole('button', { name: 'Slide sau' }).tap();
  await expect.poll(() => events.evaluate(times => times[1] - times[0])).toBeGreaterThan(60);
  await expect(page.locator('.campaign-title')).toContainText('Ăn ngon.');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.getByRole('button', { name: 'Slide sau' }).tap();
  await expect(page.locator('.campaign-copy')).toHaveCSS('animation-name', 'none');
  await expect(page.locator('.campaign-art')).toHaveCSS('animation-name', 'none');
});

test('swipe mobile catalog rail and filter by a later category', async ({ page }) => {
  await page.goto('/products');
  const rail = page.locator('.catalog-mobile-pills');
  await expect(rail).toBeVisible();
  const tile = rail.locator('button').first();
  const box = (await tile.boundingBox())!;
  expect(Math.abs(box.width - box.height)).toBeLessThan(2);
  const y = box.y + box.height / 2;
  const swipe = await rail.evaluateHandle(el => {
    const done = new Promise<void>(resolve => el.addEventListener('scrollend', () => resolve(), { once: true }));
    return { done };
  });
  const cdp = await page.context().newCDPSession(page);
  for (let x = 325; x >= 45; x -= 20) {
    await cdp.send('Input.dispatchTouchEvent', {
      type: x === 325 ? 'touchStart' : 'touchMove', touchPoints: [{ x, y }],
    });
  }
  // Hold the last touch point briefly to release the rail without a fling.
  await page.waitForTimeout(180);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await swipe.evaluate(state => state.done);
  await expect.poll(() => rail.evaluate(el => el.scrollLeft)).toBeGreaterThan(100);
  const combo = rail.getByRole('button', { name: 'Combo', exact: true });
  await combo.tap();
  await expect(combo).toHaveAttribute('aria-pressed', 'true');
  await expect(page).toHaveURL(/category=combo/);
  await expect(combo).toBeInViewport({ ratio: .95 });
  expect(await page.evaluate(() => document.body.scrollWidth <= innerWidth)).toBe(true);
});
