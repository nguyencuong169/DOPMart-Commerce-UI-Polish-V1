// Browser regression against locally built Storefront and V43. All API writes are mocked.
const assert = require('node:assert/strict');
const { mkdirSync, readFileSync } = require('node:fs');
const { resolve } = require('node:path');
const { chromium } = require('playwright');
const product = sku => readFileSync(resolve(__dirname, '../apps/api/uploads/products', sku, 'studio-product.webp'));
const oldPhoto = product('sku-00334'), newPhoto = product('sku-00341');
const screenshots = process.env.DOP_SCREENSHOTS;
if (screenshots) mkdirSync(screenshots, { recursive: true });

async function exercise(browser, ui, width) {
  const v43 = ui === 'v43';
  const height = width === 1440 ? 900 : 844;
  const context = await browser.newContext({ viewport: { width, height }, hasTouch: width < 600, reducedMotion: 'reduce' });
  try {
    const page = await context.newPage();
    page.setDefaultTimeout(9000);
    const button = name => page.getByRole('button', { name, exact: true });
    const form = page.locator(v43 ? '#new-ad' : '.cf-form');
    const editor = v43 ? page.getByRole('button', { name: 'Sửa tin của bạn', exact: true }) : button('Sửa');
    const save = () => button(v43 ? 'Lưu thay đổi' : 'Lưu bài');
    const now = Date.now();
    const original = { id: 'old', url: '/uploads/qa-old.webp' };
    const replacement = { id: 'new', url: '/uploads/qa-new.webp' };
    const mine = {
      id: 'mine', type: 'Cần bán', title: 'Kẹo Xylitol của tôi', body: 'Nội dung ban đầu',
      detail: '120.000đ', contact: 'Bàn QA', author: 'Kiểm thử', own: true,
      created: now - 5, until: now + 86_400_000, version: 1, ended: false, expired: false,
      likeCount: 0, commentCount: 0, liked: false, reaction: null,
      reactions: { heart: 0, haha: 0, wow: 0, sad: 0 }, images: [original],
    };
    let attempt = 0, compareReads = 0, stale = true, uploads = 0, directDeletes = 0;
    await page.addInitScript(() => localStorage.setItem('dop_customer_access_token', 'classified-recovery-test'));
    await page.route('**/*', async route => {
      const url = new URL(route.request().url()), p = url.pathname, method = route.request().method();
      if (/\/qa-(?:old|new)\.webp$/.test(p)) return route.fulfill({ contentType: 'image/webp', body: p.endsWith('old.webp') ? oldPhoto : newPhoto });
      if (!p.includes('/api/')) return route.continue();
      if (p.endsWith('/events')) return route.abort();
      const json = (data, status = 200) => route.fulfill({ json: data, status });
      if (p.endsWith('/profile')) return json({ id: 'qa', name: 'Kiểm thử', email: 'test@example.test' });
      if (p.endsWith('/mine') && method === 'PATCH') {
        attempt++;
        const data = route.request().postDataJSON();
        if (stale) {
          assert.equal(data.version, 1);
          mine.version = 2;
          mine.body = 'Đã sửa từ phiên khác';
          stale = false;
          return json({ message: 'Bài đã thay đổi' }, 409);
        }
        assert.equal(data.version, mine.version);
        Object.assign(mine, data, { version: mine.version + 1 });
        return json({ ok: true });
      }
      if (p.endsWith('/mine') && method === 'GET') {
        compareReads++;
        return json(mine);
      }
      if (p.endsWith('/mine/images/old/delete')) {
        directDeletes++;
        return json({ ok: true });
      }
      if (p.endsWith('/mine/images') && method === 'POST') {
        assert.equal(url.searchParams.get('replace'), 'old');
        uploads++;
        if (uploads === 1) return json({ message: 'Không tải được ảnh' }, 503);
        mine.images = [replacement];
        return json(replacement, 201);
      }
      if (p.endsWith('/classifieds')) return json({ entries: [mine], mine: [mine], hiddenCount: 0 });
      return json(p.includes('notifications') ? { items: [], unreadCount: 0 } : []);
    });
    const capture = async (name, loc) => {
      if (!screenshots) return;
      await loc.evaluate(el => el.scrollIntoView({ block: 'center' }));
      await page.evaluate(() => document.fonts.ready.then(() => true));
      await page.screenshot({ path: `${screenshots}/${ui}-${width}-${name}.png`, animations: 'disabled' });
    };
    const root = v43 ? 'http://127.0.0.1:5175/#rao-vat' : `http://127.0.0.1:5193/rao-vat?ui=${ui}`;
    await page.goto(root);
    await page.getByText(mine.title, { exact: true }).first().waitFor();
    await editor.first().click();
    const body = form.locator('textarea');
    await body.fill('Bản nháp đang sửa, không được mất.');
    const pickReplacement = async () => {
      await form.getByRole('button', { name: 'Bỏ ảnh 1', exact: true }).click();
      await form.locator('input[type=file]').setInputFiles({ name: 'replacement.webp', mimeType: 'image/webp', buffer: newPhoto });
    };
    await pickReplacement();
    await save().click();
    const conflict = form.getByRole('region', { name: 'Đối chiếu bản mới' });
    await conflict.waitFor();
    assert.equal(await body.inputValue(), 'Bản nháp đang sửa, không được mất.');
    assert.equal(await save().isDisabled(), true);
    assert.equal(uploads, 0, 'stale edit must not send pending photos');
    assert.equal(attempt, 1);
    await button('Tải bản mới để đối chiếu').click();
    await conflict.getByText('Đã sửa từ phiên khác', { exact: true }).waitFor();
    assert.equal(compareReads, 1);
    assert.equal(await body.inputValue(), 'Bản nháp đang sửa, không được mất.');
    assert.equal(await save().isDisabled(), true, 'comparison must not authorize overwriting');
    await capture('doi-chieu-ban-nhap', conflict);
    await button('Tiếp tục với bản nháp').click();
    await save().click();
    const partial = page.getByText(/Đã lưu (bài|tin), nhưng 1 ảnh chưa cập nhật được/);
    await partial.waitFor();
    const keptPhoto = page.locator('img[src$="qa-old.webp"]');
    await keptPhoto.waitFor();
    await keptPhoto.evaluate(img => { img.loading = 'eager'; return img.decode(); });
    assert.equal(directDeletes, 0, 'a failed swap cannot delete the old photo');
    assert.equal(uploads, 1, 'draft photo must survive the stale edit');
    assert.equal(mine.images[0].id, 'old');
    await capture('anh-cu-con-nguyen', page.locator('.cf-post,.v43-ad-card').first());
    await editor.first().click();
    await pickReplacement();
    await save().click();
    await page.locator('img[src$="qa-new.webp"]').waitFor();
    assert.equal(uploads, 2);
    assert.equal(directDeletes, 0);
    assert.equal(await page.locator('img[src$="qa-old.webp"]').count(), 0);
    console.log(`${ui} ${width}px: stale version, compare/reapply, failed replacement, successful retry PASS`);
  } finally {
    await context.close();
  }
}

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.DOP_BROWSER || '/usr/bin/chromium', args: ['--no-sandbox'] });
  try {
    for (const ui of ['v1', 'v3', 'v43']) for (const width of [1440, 390]) await exercise(browser, ui, width);
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
