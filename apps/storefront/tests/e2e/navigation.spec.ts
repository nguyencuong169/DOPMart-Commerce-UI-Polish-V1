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
  for (const [index, theme] of ['brand', 'break', 'value'].entries()) {
    if(await hero.locator('.campaign-tab').nth(index).isVisible()) await hero.locator('.campaign-tab').nth(index).click();
    else if(index) await hero.getByRole('button',{name:'Slide sau',exact:true}).click();
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
    await expect(layout).toHaveAttribute('data-home-theme', theme);
    if (theme === 'brand') await expect(hero.getByRole('heading', { name: 'Small Money – Big Happy' })).toBeVisible();
    await expect(layout).toHaveAttribute('data-header-mode', 'campaign');
    await expect(header).toBeVisible();
    await expect(layout).toHaveAttribute('data-surface-ready', 'true');
    const surface = page.locator('.campaign-surface');
    await expect(surface).toHaveCount(1);
    const background = await surface.evaluate(el => getComputedStyle(el).backgroundImage);
    // Brand and value intentionally share a red base, but use different light and top shade.
    const art = await surface.evaluate(el => {
      const style = getComputedStyle(el);
      return [style.backgroundImage, style.getPropertyValue('--campaign-light'),
        style.getPropertyValue('--campaign-top-shade')].join('|');
    });
    colors.push(art);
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
    // The top strip is intentionally hidden on phones; compare the first visible masthead region.
    const masthead = (await strip.isVisible()) ? strip : header;
    expect(Math.abs(surfaceBox.y - (await masthead.boundingBox())!.y)).toBeLessThanOrEqual(1);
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
  if (await strip.isVisible()) await expect.poll(async () => (await strip.boundingBox())!.y + (await strip.boundingBox())!.height).toBeLessThanOrEqual(0);
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  await expect(layout).toHaveAttribute('data-header-mode', 'campaign');
  const searchbox = header.getByRole('searchbox', { name: 'Tìm sản phẩm' });
  if (!(await searchbox.isVisible())) await header.getByRole('button', { name: 'Mở tìm kiếm sản phẩm' }).click();
  await searchbox.fill('Coca');
  await header.getByRole('button', { name: 'Tìm', exact: true }).click();
  await expect(page).toHaveURL(/products\?q=Coca/);
  await expect(layout).not.toHaveAttribute('data-home-theme', /.+/);
  await expect(page.locator('.campaign-surface')).toHaveCount(0);
  await expect(layout).toHaveAttribute('data-header-mode', 'standard');
  await expect(header).toHaveCSS('background-color', 'rgb(255, 255, 255)');
});

test('catalog exposes one category control and one filter dialog at each width', async ({ page }) => {
  await page.goto('/products?category=drinks');
  await expect(page.getByRole('heading', { level: 1, name: 'Đồ uống' })).toBeVisible();
  const tools = page.locator('.v1-catalog-tools');
  const tabs = tools.getByRole('group', { name: 'Danh mục sản phẩm' });
  const panel = page.getByRole('dialog', { name: 'Bộ lọc' });
  await expect(panel).toBeHidden();
  await tools.getByRole('button', { name: 'Bộ lọc', exact:true }).click();
  await panel.getByRole('button', { name: /^Khoảng giá:/ }).click();
  await panel.getByRole('option', { name: /15\.000/ }).click();
  await expect(page).toHaveURL(/maxPrice=15000/);
  await panel.getByRole('button', { name: 'Xóa bộ lọc', exact:true }).click();
  await expect(page).toHaveURL(/category=drinks$/);
  await panel.getByRole('button', { name: 'Đóng bộ lọc' }).click();
  if (await tabs.isVisible()) {
    await expect(tabs.getByRole('button', { name:'Đồ uống' })).toHaveAttribute('aria-pressed','true');
    await tabs.getByRole('button', { name:'Snack',exact:true }).click();
  } else {
    await tools.getByRole('button', { name:'Danh mục: Đồ uống' }).click();
    await tools.getByRole('option', { name:'Snack',exact:true }).click();
  }
  await expect(page).toHaveURL(/category=snacks/);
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
    // V1's approved SaaS header groups community destinations in a disclosure.
    await expect(nav.locator(':scope > a')).toHaveCount(3);
    const community = nav.getByRole('button', { name: 'Cộng đồng', exact: true });
    await community.click();
    await expect(community).toHaveAttribute('aria-expanded', 'true');
    await expect(nav.getByRole('link', { name: /Đặt hàng nhóm/ })).toHaveAttribute('href', '/cart#cart-group-order');
    await expect(nav.getByRole('link', { name: /Gian hàng liên kết/ })).toHaveAttribute('href', '/partner-stores');
    await expect(nav.getByRole('link', { name: /Rao vặt/ })).toHaveAttribute('href', '/rao-vat');
    await page.keyboard.press('Escape');
    await expect(community).toHaveAttribute('aria-expanded', 'false');
    await expect(community).toBeFocused();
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
    await community.click();
    await nav.getByRole('link', { name: /Đặt hàng nhóm/ }).click();
    await expect(page).toHaveURL(/\/cart#cart-group-order$/);
    await expect(community).toHaveAttribute('data-active', 'true');
    await expect(community).toHaveAttribute('aria-expanded', 'false');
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
