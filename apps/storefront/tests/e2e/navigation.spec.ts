import { test, expect } from '@playwright/test';

test('homepage has one category navigation and a campaign-colored masthead that becomes sticky on scroll', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  const layout = page.locator('.storefront-layout');
  const header = page.locator('.commerce-header');
  const strip = page.locator('.top-strip');
  const hero = page.locator('#hero-section');
  await expect(header).toHaveCount(1);
  await expect(page.locator('.commerce-discovery, .commerce-menu')).toHaveCount(0);
  await expect(page.locator('#categories-bar')).toBeVisible();
  const colors: string[] = [];
  for (const [index, theme] of ['brand', 'value', 'break'].entries()) {
    if(await hero.locator('.campaign-tab').nth(index).isVisible()) await hero.locator('.campaign-tab').nth(index).click();
    else if(index) await hero.getByRole('button',{name:'Slide sau',exact:true}).click();
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
    await expect(layout).toHaveAttribute('data-home-theme', theme);
    await expect(layout).toHaveAttribute('data-header-mode', 'campaign');
    await expect(header).toBeVisible();
    await expect(layout).toHaveAttribute('data-surface-ready', 'true');
    const surface = page.locator('.campaign-surface');
    await expect(surface).toHaveCount(1);
    const background = await surface.evaluate(el => getComputedStyle(el).backgroundImage);
    colors.push(background);
    expect(background).toContain('linear-gradient');
    await expect(surface).toHaveCSS('z-index','0');
    await expect(page.locator('.storefront-content')).toHaveCSS('background-color','rgba(0, 0, 0, 0)');
    for (const el of [strip, header, hero.locator('.campaign-banner')]) {
      await expect(el).toHaveCSS('background-image', 'none');
      await expect(el).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
    }
    await expect(strip).toHaveCSS('border-bottom-width', '0px');
    await expect(header).toHaveCSS('border-bottom-color', 'rgba(0, 0, 0, 0)');
    await expect(header).toHaveCSS('box-shadow', 'none');
    const surfaceBox = (await surface.boundingBox())!;
    const heroEnd = (await hero.boundingBox())!;
    expect(Math.abs(surfaceBox.y - (await strip.boundingBox())!.y)).toBeLessThanOrEqual(1);
    expect(Math.abs(surfaceBox.y + surfaceBox.height - heroEnd.y - heroEnd.height)).toBeLessThanOrEqual(1);
    const stageGlow = (await hero.locator('.campaign-glow').boundingBox())!;
    const sharedGlow = (await surface.locator('.campaign-surface-glow').boundingBox())!;
    for(const key of ['x','y','width','height'] as const) expect(Math.abs(sharedGlow[key] - stageGlow[key])).toBeLessThanOrEqual(1);
    const headerBox = (await header.boundingBox())!;
    const heroBox = (await hero.boundingBox())!;
    expect(Math.abs(heroBox.y - (headerBox.y + headerBox.height))).toBeLessThanOrEqual(1);
  }
  expect(new Set(colors).size).toBe(3);
  await page.evaluate(() => window.scrollTo({ top: 500, behavior: 'instant' }));
  await expect(layout).toHaveAttribute('data-header-mode', 'standard');
  await expect(header).toHaveCSS('background-color', 'rgb(255, 255, 255)');
  await expect.poll(async () => Math.abs((await header.boundingBox())!.y)).toBeLessThanOrEqual(1);
  await expect.poll(async () => (await strip.boundingBox())!.y + (await strip.boundingBox())!.height).toBeLessThanOrEqual(0);
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  await expect(layout).toHaveAttribute('data-header-mode', 'campaign');
  await header.getByRole('searchbox', { name: 'Tìm sản phẩm' }).fill('Coca');
  await header.getByRole('button', { name: 'Tìm', exact: true }).click();
  await expect(page).toHaveURL(/products\?q=Coca/);
  await expect(layout).not.toHaveAttribute('data-home-theme', /.+/);
  await expect(page.locator('.campaign-surface')).toHaveCount(0);
  await expect(layout).toHaveAttribute('data-header-mode', 'standard');
  await expect(header).toHaveCSS('background-color', 'rgb(255, 255, 255)');
});

test('catalog presents one category navigation, with compact filters on mobile', async ({ page }) => {
  await page.goto('/products?category=drinks');
  await expect(page.locator('.commerce-discovery')).toHaveCount(0);
  await expect(page.getByRole('heading', { level: 1, name: 'Đồ uống' })).toBeVisible();
  const sidebar = page.locator('.catalog-sidebar');
  const categories = page.locator('.catalog-mobile-pills');
  const panel = page.locator('#catalog-filter-panel');
  if (page.viewportSize()!.width >= 960) {
    await expect(sidebar).toBeVisible();
    await expect(categories).toBeHidden();
    await expect(panel).toBeVisible();
    await expect(sidebar.getByRole('button', { name: /Đồ uống/ })).toHaveAttribute('aria-pressed', 'true');
    await sidebar.getByRole('button', { name: /Snack/ }).click();
  } else {
    await expect(sidebar).toBeHidden();
    await expect(categories).toBeVisible();
    await expect(panel).toBeHidden();
    await expect(categories.getByRole('button', { name: 'Đồ uống', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await page.locator('.catalog-filter-toggle').click();
    await expect(panel).toBeVisible();
    await page.getByRole('button', { name: /^Khoảng giá:/ }).click();
    await page.getByRole('option', { name: /15\.000/ }).click();
    await expect(page).toHaveURL(/maxPrice=15000/);
    await page.getByRole('button', { name: 'Xóa bộ lọc', exact: true }).click();
    await expect(page).toHaveURL(/category=drinks$/);
    const closeSheet = page.getByRole('button', { name: 'Đóng bộ lọc' });
    if (await closeSheet.isVisible()) await closeSheet.click();
    await categories.getByRole('button', { name: 'Snack', exact: true }).click();
  }
  await expect(page).toHaveURL(/category=snacks/);
  await expect(page.locator('.commerce-discovery')).toHaveCount(0);
});

for (const width of [960, 1024, 1280, 1440, 1920]) {
  test('desktop primary navigation stays in one header row at ' + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    const header = page.locator('.commerce-header');
    const nav = header.getByRole('navigation', { name: 'Điều hướng chính' });
    await expect(nav).toBeVisible();
    await expect(header.getByRole('button', { name: 'Mở menu' })).toBeHidden();
    await expect(nav.getByRole('link')).toHaveCount(5);
    await expect(nav.getByRole('link', { name: 'Đặt nhóm', exact: true })).toHaveAttribute('href', '/cart#cart-group-order');
    const fits = await header.evaluate(el => {
      const bounds = el.getBoundingClientRect();
      const children = Array.from(el.querySelector('.header-inner')!.children).map(child => child.getBoundingClientRect());
      return children.every((child, i) => child.left >= bounds.left && child.right <= bounds.right &&
        child.top >= bounds.top && child.bottom <= bounds.bottom &&
        (!i || child.left >= children[i-1].right - 1));
    });
    expect(fits).toBe(true);
    await expect(nav.getByRole('link', { name: 'Sản phẩm', exact: true })).toHaveCSS('color', 'rgb(255, 255, 255)');
    await page.evaluate(() => window.scrollTo({ top: 500, behavior: 'instant' }));
    await expect(page.locator('.storefront-layout')).toHaveAttribute('data-header-mode', 'standard');
    await expect(nav).toBeVisible();
    await nav.getByRole('link', { name: 'Sản phẩm', exact: true }).click();
    await expect(page).toHaveURL(/\/products$/);
    await expect(nav.getByRole('link', { name: 'Sản phẩm', exact: true })).toHaveAttribute('aria-current', 'page');
    await nav.getByRole('link', { name: 'Combo', exact: true }).click();
    await expect(page).toHaveURL(/\/products\?category=combo$/);
    await expect(nav.getByRole('link', { name: 'Combo', exact: true })).toHaveAttribute('aria-current', 'page');
    await expect(nav.getByRole('link', { name: 'Sản phẩm', exact: true })).not.toHaveAttribute('aria-current', 'page');
    await nav.getByRole('link', { name: 'Ưu đãi', exact: true }).click();
    await expect(page).toHaveURL(/\/deals$/);
    await nav.getByRole('link', { name: 'Về DOP Mart', exact: true }).click();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.locator('#about-dop')).toBeInViewport();
  });
}
for (const width of [390, 768, 959]) {
  test('compact header uses hamburger only at ' + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/');
    await expect(page.locator('.commerce-primary-nav')).toBeHidden();
    await expect(page.locator('.commerce-header').getByRole('button', { name: 'Mở menu' })).toBeVisible();
  });
}
