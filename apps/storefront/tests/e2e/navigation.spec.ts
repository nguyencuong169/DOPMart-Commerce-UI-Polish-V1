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
    await hero.locator('.campaign-tab').nth(index).click();
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
    await expect(layout).toHaveAttribute('data-home-theme', theme);
    await expect(layout).toHaveAttribute('data-header-mode', 'campaign');
    await expect(header).toBeVisible();
    const background = await header.evaluate(el => getComputedStyle(el).backgroundImage);
    colors.push(background);
    expect(background).toContain('linear-gradient');
    expect(await strip.evaluate(el => getComputedStyle(el).backgroundImage)).toBe(background);
    expect(await hero.locator('.campaign-banner').evaluate(el => getComputedStyle(el, '::before').backgroundImage)).toBe(background);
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
    await page.getByRole('button', { name: 'Bộ lọc', exact: true }).click();
    await expect(panel).toBeVisible();
    await page.getByLabel('Khoảng giá').selectOption('15000');
    await expect(page).toHaveURL(/maxPrice=15000/);
    await page.getByRole('button', { name: 'Xóa bộ lọc', exact: true }).click();
    await expect(page).toHaveURL(/category=drinks$/);
    await categories.getByRole('button', { name: 'Snack', exact: true }).click();
  }
  await expect(page).toHaveURL(/category=snacks/);
  await expect(page.locator('.commerce-discovery')).toHaveCount(0);
});
