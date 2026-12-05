import { test, expect } from '@playwright/test';

test('homepage discovery navigation scrolls away while only utility header remains sticky', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  const header = page.locator('.commerce-header');
  const menu = page.locator('.commerce-discovery');
  await expect(header).toBeVisible();
  await expect(header.locator('.commerce-menu')).toHaveCount(0);
  if (page.viewportSize()!.width >= 960) {
    await expect(menu).toBeVisible();
    await page.evaluate(() => window.scrollTo({ top: 500, behavior: 'instant' }));
    await expect.poll(async () => (await menu.boundingBox())!.y + (await menu.boundingBox())!.height).toBeLessThanOrEqual(0);
    await expect.poll(async () => Math.abs((await header.boundingBox())!.y)).toBeLessThanOrEqual(1);
    expect((await header.boundingBox())!.height).toBeLessThan(70);
  } else {
    await expect(menu).toBeHidden();
  }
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
