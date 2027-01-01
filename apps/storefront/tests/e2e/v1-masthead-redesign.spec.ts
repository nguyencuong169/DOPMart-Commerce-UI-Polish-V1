import { expect, test } from '@playwright/test';
import { mockVisualApi, semanticColor } from './visualFixture';

for (const width of [320, 390, 960, 1440]) {
  test(`V1 default and sticky masthead retain one layout and 44px targets at ${width}px`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: 900 });
    await mockVisualApi(page);
    await page.addInitScript(() => localStorage.setItem('dop_customer_access_token', 'fixture-masthead'));
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/?ui=v1');

    const layout = page.locator('.storefront-layout');
    const header = page.locator('.site-header.commerce-header');
    const logo = header.getByRole('link', { name: 'DOP Mart — Trang chủ' });
    const bell = header.locator('.commerce-notification-trigger');
    const bounds = () => header.evaluate(el => {
      const inner = el.querySelector('.header-inner')!;
      const get = (selector: string) => {
        const r = inner.querySelector(selector)!.getBoundingClientRect();
        return { x: r.x, width: r.width, height: r.height };
      };
      return { logo: get('.brand-logo'), nav: get('.commerce-primary-nav'), search: get('.commerce-search'), header: el.getBoundingClientRect().height };
    });
    const validateMobile = async () => {
      const menu = header.getByRole('button', { name: 'Mở menu' });
      const search = header.getByRole('button', { name: 'Mở tìm kiếm sản phẩm' });
      const area = (await header.boundingBox())!;
      const brand = (await logo.boundingBox())!;
      expect(Math.abs(brand.x + brand.width / 2 - area.x - area.width / 2)).toBeLessThanOrEqual(1);
      let edge = 0;
      for (const control of [menu, logo, bell, search]) {
        const r = (await control.boundingBox())!;
        expect(r.x).toBeGreaterThanOrEqual(edge - 1);
        expect(r.height).toBeGreaterThanOrEqual(44);
        if (control !== logo) expect(r.width).toBeGreaterThanOrEqual(44);
        edge = r.x + r.width;
      }
      expect(edge).toBeLessThanOrEqual(area.x + area.width + 1);
    };

    await expect(layout).toHaveAttribute('data-header-mode', 'campaign');
    await expect(bell).toBeVisible();
    await expect(header).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
    await expect(header).toHaveCSS('backdrop-filter', 'none');

    if (width < 768) await validateMobile();
    else {
      const nav = header.getByRole('navigation', { name: 'Điều hướng chính' });
      for (const control of await nav.locator(':scope > a, .saas-community-button').all()) {
        expect((await control.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      }
      const search = header.getByRole('searchbox', { name: 'Tìm sản phẩm' });
      const submit = header.getByRole('button', { name: 'Tìm', exact: true });
      await semanticColor(submit, 'background-color', '--commerce-paper');
      const fieldBox = (await search.boundingBox())!, buttonBox = (await submit.boundingBox())!;
      expect(Math.abs(fieldBox.height - buttonBox.height)).toBeLessThanOrEqual(1);
      expect(Math.abs(fieldBox.y - buttonBox.y)).toBeLessThanOrEqual(1);
      expect(Math.abs(fieldBox.x + fieldBox.width - buttonBox.x - buttonBox.width)).toBeLessThanOrEqual(1);
    }
    const before = await bounds();
    if (process.env.HEADER_REDESIGN_SHOTS) await page.screenshot({path: info.outputPath('default.png'), animations: 'disabled'});

    await page.evaluate(() => window.scrollTo({ top: 500, behavior: 'instant' }));
    await expect(layout).toHaveAttribute('data-header-mode', 'standard');
    const after = await bounds();
    expect(Math.abs(before.header - after.header)).toBeLessThanOrEqual(1);
    for (const key of ['logo', 'nav', 'search'] as const) {
      if (width < 768 && key !== 'logo') continue;
      expect(Math.abs(before[key].x - after[key].x)).toBeLessThanOrEqual(1);
      expect(Math.abs(before[key].width - after[key].width)).toBeLessThanOrEqual(1);
    }
    if (width < 768) {
      await validateMobile();
      await semanticColor(header, 'background-color', '--commerce-action');
    } else {
      const nav = header.getByRole('navigation', { name: 'Điều hướng chính' });
      await semanticColor(nav, 'background-color', '--commerce-neutral');
      await semanticColor(header.getByRole('button', { name: 'Tìm', exact: true }), 'background-color', '--v1-nav-accent');
    }
    if (process.env.HEADER_REDESIGN_SHOTS) await page.screenshot({path: info.outputPath('sticky.png'), animations: 'disabled'});
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
  });
}
