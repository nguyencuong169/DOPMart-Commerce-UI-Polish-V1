import { test, expect } from '@playwright/test';

test('gallery masthead stays independent from campaign slides and keeps search reachable', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  const layout = page.locator('.storefront-layout');
  const header = page.locator('.commerce-header');
  const gallery = page.getByRole('region', { name: 'Chọn món yêu thích.' });
  const hero = page.locator('#hero-section');
  await expect(header).toHaveCount(1);
  await expect(layout).toHaveAttribute('data-header-mode', 'gallery');
  await expect(page.locator('.top-strip')).toHaveCount(0);
  await expect(header.getByText('Small money — Big Happy')).toBeVisible();
  const landing = page.locator('.home-showcase');
  await expect(landing.getByRole('heading', { level: 1 })).toHaveText(/Giờ nghỉ,\s*vui hơn/);
  await expect(landing.getByRole('link', { name: 'Xem sản phẩm', exact: true })).toHaveAttribute('href', '/products');
  await expect(gallery).toBeVisible();
  const galleryBackground = await gallery.locator('.dop-gallery-light').evaluate(el => getComputedStyle(el).backgroundImage);
  expect(galleryBackground).toContain('radial-gradient');
  const headerColor = await header.evaluate(el => getComputedStyle(el).backgroundColor);
  const colors = new Set<string>();
  for (const [index, theme] of ['brand', 'value', 'break'].entries()) {
    await hero.locator('.campaign-tab').nth(index).click();
    await expect(hero).toHaveAttribute('data-theme', theme);
    colors.add(await hero.locator('.campaign-banner').evaluate(el => getComputedStyle(el).backgroundImage));
    await expect(header).toHaveCSS('background-color', headerColor);
  }
  expect(colors.size).toBe(3);
  await expect.poll(async () => Math.abs((await header.boundingBox())!.y)).toBeLessThanOrEqual(1);
  if (page.viewportSize()!.width < 768) await header.getByRole('button', { name: 'Mở tìm kiếm sản phẩm' }).click();
  const search = header.getByRole('searchbox', { name: 'Tìm sản phẩm' });
  await search.fill('Coca');
  await search.press('Enter');
  await expect(page).toHaveURL(/products\?q=Coca/);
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

for (const width of [960, 1024, 1280, 1440, 1920]) {
  test('desktop primary navigation stays in one header row at ' + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    const header = page.locator('.commerce-header');
    const nav = header.getByRole('navigation', { name: 'Điều hướng chính' });
    await expect(nav).toBeVisible();
    await expect(header.getByRole('button', { name: 'Mở menu' })).toBeHidden();
    await expect(nav.getByRole('link')).toHaveCount(4);
    const fits = await header.evaluate(el => {
      const bounds = el.getBoundingClientRect();
      const children = Array.from(el.querySelector('.header-inner')!.children).map(child => child.getBoundingClientRect());
      return children.every((child, i) => child.left >= bounds.left && child.right <= bounds.right &&
        child.top >= bounds.top && child.bottom <= bounds.bottom &&
        (!i || child.left >= children[i-1].right - 1));
    });
    expect(fits).toBe(true);
    await expect(nav.getByRole('link', { name: 'Sản phẩm', exact: true })).toHaveCSS('color', await header.evaluate(el => getComputedStyle(el).color));
    await page.evaluate(() => window.scrollTo({ top: 500, behavior: 'instant' }));
    await expect(page.locator('.storefront-layout')).toHaveAttribute('data-header-mode', 'gallery');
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
