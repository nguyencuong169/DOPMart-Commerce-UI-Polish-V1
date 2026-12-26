import { expect, test, type Page } from '@playwright/test';
import { fileURLToPath } from 'node:url';

const targets = [
  { version: 'v1', origin: process.env.DOP_SELLER_V1_ORIGIN },
  { version: 'v3', origin: process.env.DOP_SELLER_V3_ORIGIN },
  ...(process.env.DOP_SELLER_V43_ORIGIN ? [{ version: 'v43', origin: process.env.DOP_SELLER_V43_ORIGIN }] : []),
];
const profile = { id: 'owner-1', name: 'Chủ gian hàng', email: 'seller@example.test' };

async function mockSeller(page: Page, initial: 'new' | 'active' | 'error' = 'new') {
  let store: Record<string, unknown> | null = initial === 'active'
    ? { id: 'fixture-shop', name: 'Gian hàng thử', status: 'ACTIVE', operationsContact: 'Nội bộ' } : null;
  let failed = initial === 'error';
  const writes: unknown[] = [];
  await page.addInitScript(() => localStorage.setItem('dop_customer_access_token', 'fixture-seller'));
  await page.route('**/uploads/content/v43-reference-bottles.webp', route => route.fulfill({
    path: fileURLToPath(new URL('../../../api/uploads/content/v43-reference-bottles.webp', import.meta.url)),
  }));
  await page.route('**/api/**', async route => {
    const path = new URL(route.request().url()).pathname;
    let json: unknown = [];
    if (path === '/api/commerce/profile') json = profile;
    else if (path === '/api/seller') {
      if (failed) {
        return route.fulfill({ status: 503, json: { message: 'Chưa tải được' } });
      }
      json = { store, products: [], vouchers: [] };
    } else if (path === '/api/seller/register' && route.request().method() === 'POST') {
      const body = route.request().postDataJSON(); writes.push(body);
      store = { ...body, status: 'PENDING' }; json = store;
    } else if (path === '/api/seller/orders/queue') json = { open: 0, pending: 0 };
    else if (path === '/api/seller/orders/history') json = { page: 1, pageSize: 20, total: 0, items: [] };
    await route.fulfill({ json });
  });
  return { writes, allowLoad: () => { failed = false; } };
}

for (const { version, origin } of targets) {
  const url = (origin ?? '') + (version === 'v43' ? '/#gian-hang-cua-toi' : '/my-store?ui=' + version);
  test.describe(version, () => {
    for (const width of [320, 390, 1440]) {
      test('new seller sees welcome and can register at ' + width, async ({ page }) => {
        const { writes } = await mockSeller(page);
        await page.setViewportSize({ width, height: width === 320 ? 568 : 900 });
        await page.goto(url);
        if (version !== 'v43') await expect(page.locator('html')).toHaveAttribute('data-storefront-design', version);
        const welcome = page.getByRole('dialog', { name: 'Chào mừng chủ gian hàng!' });
        await expect(welcome).toBeVisible();
        await expect(welcome.getByRole('listitem')).toHaveCount(5);
        if(version==='v1' && width<=480){
          await expect(welcome.locator('.seller-rules-code small').first()).toBeHidden();
          await expect(welcome.locator('.seller-rules-code strong').first()).toHaveText('01');
        }
        await expect(welcome).toContainText('DOP Mart sẽ xem xét');
        expect(writes).toHaveLength(0);
        expect(await welcome.evaluate(el => {
          const r = el.getBoundingClientRect();
          return r.left >= 0 && r.right <= innerWidth + 1 && r.top >= 0 && r.bottom <= innerHeight + 1 && el.scrollWidth <= el.clientWidth + 1;
        })).toBe(true);
        await expect(welcome.getByRole('button', { name: 'Đã hiểu, tiếp tục' })).toBeInViewport({ ratio: 1 });
        await page.screenshot({ path: test.info().outputPath('welcome.png') });
        await welcome.getByRole('button', { name: 'Đã hiểu, tiếp tục' }).click();
        await expect(welcome).not.toBeVisible();
        const form = page.locator('.seller-profile-form');
        await expect(form).toBeVisible();
        await page.screenshot({ path: test.info().outputPath('registration.png'), fullPage: true });
        if (version === 'v1' && !process.env.DOP_SELLER_BASELINE) {
          const rail = page.locator('.seller-profile-rail');
          await expect(form.locator('.seller-profile-card')).toHaveCount(2);
          await expect(rail).toBeVisible();
          expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
          const f = (await form.boundingBox())!, r = (await rail.boundingBox())!;
          if (width === 1440) expect(r.x).toBeGreaterThanOrEqual(f.x + f.width);
          else expect(r.y).toBeGreaterThanOrEqual(f.y + f.height);
        }
        await form.getByRole('textbox', { name: 'Mã gian hàng' }).fill('fixture-shop');
        await form.getByRole('textbox', { name: 'Tên gian hàng' }).fill('Gian hàng thử');
        const rules = page.getByRole('button', { name: 'Nội quy gian hàng', exact: true });
        await rules.click();
        const dialog = page.getByRole('dialog', { name: 'Nội quy gian hàng' });
        await expect(dialog.getByRole('listitem')).toHaveCount(5);
        await page.keyboard.press('Escape');
        await expect(dialog).not.toBeVisible();
        await expect(rules).toBeFocused();
        await expect(form.getByRole('textbox', { name: 'Tên gian hàng' })).toHaveValue('Gian hàng thử');
        if (version === 'v1' && !process.env.DOP_SELLER_BASELINE) {
          for (const name of ['Xem đầy đủ bảng nội quy', 'Bảng nội quy gian hàng']) {
            const entry = page.getByRole('button', { name, exact: true });
            await entry.click();
            await expect(dialog).toBeVisible();
            await dialog.getByRole('button', { name: 'Đóng bảng nội quy', exact: true }).click();
            await expect(entry).toBeFocused();
            await expect(form.getByRole('textbox', { name: 'Tên gian hàng' })).toHaveValue('Gian hàng thử');
          }
          expect(writes).toHaveLength(0);
        }
        await form.getByRole('textbox', { name: 'Liên hệ vận hành' }).fill('Nội bộ');
        await form.getByRole('button', { name: 'Gửi đăng ký' }).click();
        await expect(page.getByText('Hồ sơ đang chờ mở bán.', { exact: false })).toBeVisible();
        expect(writes).toHaveLength(1);
        await page.reload();
        await expect(page.getByText('Hồ sơ đang chờ mở bán.', { exact: false })).toBeVisible();
        await expect(welcome).not.toBeVisible();
        await rules.click();
        await expect(dialog).toBeVisible();
        await page.screenshot({ path: test.info().outputPath('pending-rules.png') });
        await dialog.getByRole('button', { name: 'Đóng', exact: true }).click();
        await expect(dialog).not.toBeVisible();
        expect(writes).toHaveLength(1);
      });
    }
    test('active owner can reopen rules without touching the form', async ({ page }) => {
      const { writes } = await mockSeller(page, 'active');
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto(url);
      await expect(page.getByText('Gian hàng thử', { exact: true }).first()).toBeVisible();
      await expect(page.getByRole('dialog', { name: 'Chào mừng chủ gian hàng!' })).not.toBeVisible();
      const rules = page.getByRole('button', { name: 'Nội quy gian hàng', exact: true });
      await rules.click();
      const dialog = page.getByRole('dialog', { name: 'Nội quy gian hàng' });
      await expect(dialog).toBeVisible();
      await dialog.getByRole('button', { name: 'Đóng', exact: true }).click();
      await expect(rules).toBeFocused();
      expect(writes).toHaveLength(0);
    });
    test('load failure does not show welcome until successful retry', async ({ page }) => {
      const { allowLoad } = await mockSeller(page, 'error');
      await page.goto(url);
      const retry = page.getByRole('button', { name: 'Tải lại dữ liệu' });
      await expect(retry).toBeVisible();
      const welcome = page.getByRole('dialog', { name: 'Chào mừng chủ gian hàng!' });
      await expect(welcome).not.toBeVisible();
      allowLoad();
      await retry.click();
      await expect(welcome).toBeVisible();
    });
  });
}
