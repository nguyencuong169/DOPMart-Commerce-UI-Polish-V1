// Admin checkout-free acceptance fixture. Start the Admin app and run with
// DOP_ADMIN_BROWSER=/path/to/chromium node tests/ui/prepaid-admin.cjs.
const assert = require('node:assert/strict');
const { mkdir } = require('node:fs/promises');
const { join } = require('node:path');
const { chromium } = require('playwright');
const { expect: playwrightExpect } = require('@playwright/test');
const expect = playwrightExpect.configure({ timeout: 30000 });
const site = process.env.DOP_ADMIN_URL || 'http://127.0.0.1:5174';
const plan = { id: 'qa-plan-a', name: 'Thẻ DOP 200K', faceValue: 200000, price: 190000, active: true };
const purchaseId = 'qa-purchase-north';
const cardId = 'qa-card-north';
const createdAt = '2026-12-23T03:00:00Z';
const makePurchase = () => ({ id: purchaseId, planId: plan.id, name: plan.name, createdAt,
  mode: 'gift', status: 'PENDING', faceValue: plan.faceValue, price: plan.price, buyerName: 'Khách QA' });
const card = { revision:0, id: cardId, purchaseId, name: plan.name, status: 'ACTIVE', faceValue: plan.faceValue, balance: 130000, claimedAt: createdAt };
const entries = [
  { id: 'issue', cardId, kind: 'ISSUE', amount: 200000, createdAt },
  { id: 'debit', cardId, kind: 'DEBIT', amount: -70000, orderId: 'qa-dop-order', createdAt },
];
const order = { id: 'qa-dop-order', recipient: 'Khách QA', phone: '0000', address: 'Khu thử', status: 'shipping',
  createdAt, sourceChannel: 'APP', channel: 'app', payment: 'cod', subtotal: 95000, merchandiseDiscount: 10000,
  shippingFee: 0, total: 85000, prepaidAmount: 70000, amountDue: 15000, partialFulfillment: true, items: [] };
async function fixture(context, role, preview = false) {
  const staff = { id: 'staff-qa', name: 'Nhân viên QA', email: 'staff@example.invalid', role };
  await context.addInitScript(x => {
    localStorage.setItem('dopmart_access', 'fixture-access');
    localStorage.setItem('dopmart_refresh', 'fixture-refresh');
    localStorage.setItem('dopmart_staff', JSON.stringify(x));
  }, staff);
  let purchase = makePurchase();
  let lost = true;
  let currentPlans = [{ ...plan }];
  const previewPurchases = [
    { ...makePurchase(), id: 'qa-receipt-south', name: 'Thẻ DOP 500K', faceValue: 500000, price: 475000, buyerName: 'Đồng nghiệp A', mode: 'self' },
    { ...makePurchase(), id: 'qa-receipt-east', name: 'Thẻ DOP 300K', faceValue: 300000, price: 280000, buyerName: 'Đồng nghiệp B', status: 'CONFIRMED', confirmedAt: createdAt, paymentReference: 'QA-XMAS-003' },
    { ...makePurchase(), id: 'qa-receipt-west', name: 'Thẻ DOP 100K', faceValue: 100000, price: 95000, buyerName: 'Đồng nghiệp C', status: 'CONFIRMED', mode: 'self', confirmedAt: createdAt, paymentReference: 'QA-XMAS-004' },
    { ...makePurchase(), id: 'qa-receipt-expired', name: 'Thẻ DOP 200K', status: 'EXPIRED', expiresAt: createdAt, buyerName: 'Đồng nghiệp D' },
  ];
  const writes = { confirms: 0, create: 0, toggle: 0, reconcile: 0, prepaid: 0 };
  await context.route(/\/api(?:\/|$)/, async r => {
    const path = new URL(r.request().url()).pathname;
    const method = r.request().method();
    if (path === '/api/auth/session') return r.fulfill({ json: staff });
    if (path === '/api/admin/notifications/events') return r.fulfill({ contentType: 'text/event-stream', body: ': QA fixture\n\n' });
    if (path === '/api/admin/prepaid/cards/'+cardId+'/control' && method==='POST'){
      assert.deepEqual(r.request().postDataJSON(),{operation:'freeze',revision:0,reason:'QA locked'});
      card.status='SUSPENDED';card.revision++;
      return r.fulfill({json:{ok:true}});
    }
    if (path === '/api/admin/prepaid') {
      writes.prepaid++;
      const published = purchase.status === 'CONFIRMED';
      const purchases = preview ? [purchase, ...previewPurchases] : [purchase];
      return r.fulfill({ json: { plans: currentPlans, purchases, cards: published ? [card] : [], entries: [],
        variance: 0,
        summary: { cashCollected: (published ? 190000 : 0) + (preview ? 375000 : 0), faceValueIssued: (published ? 200000 : 0) + (preview ? 400000 : 0),
          unspent: (published ? 130000 : 0) + (preview ? 350000 : 0) }, pagination: { page: 1, pageSize: 100, purchaseCount: purchases.length, cardCount: published ? 1 : 0 } } });
    }
    if (path === '/api/admin/prepaid/plans' && method === 'POST') {
      writes.create++;
      const input = r.request().postDataJSON();
      assert.deepEqual(input, { name: 'Gói thử 300K', faceValue: 300000, price: 280000 });
      const next = { ...input, id: 'qa-plan-b', active: true };
      currentPlans.push(next);
      return r.fulfill({ json: next });
    }
    if (path === '/api/admin/prepaid/plans/qa-plan-b' && method === 'PATCH') {
      writes.toggle++;
      const input = r.request().postDataJSON();
      assert.deepEqual(input, { active: false });
      currentPlans = currentPlans.map(x => x.id === 'qa-plan-b' ? { ...x, active: false } : x);
      return r.fulfill({ json: currentPlans[1] });
    }
    if (path === '/api/admin/prepaid/purchases/' + purchaseId + '/confirm') {
      writes.confirms++;
      assert.deepEqual(r.request().postDataJSON(), { paymentReference: 'QA-190-REF' });
      purchase = { ...purchase, status: 'CONFIRMED', confirmedAt: createdAt, paymentReference: 'QA-190-REF' };
      if (lost) { lost = false; return r.abort('connectionreset'); }
      return r.fulfill({ json: purchase });
    }
    if (path === '/api/admin/prepaid/purchases/' + purchaseId) {
      writes.reconcile++;
      return r.fulfill({ json: purchase });
    }
    if (path === '/api/admin/prepaid/cards/' + cardId) return r.fulfill({ json: { card, entries, pagination: { page: 1, pageSize: 100, entryCount: 2 } } });
    if (path === '/api/admin/orders/' + order.id) return r.fulfill({ json: order });
    if (path === '/api/admin/orders/worklist') return r.fulfill({ json: { rows: [], counts: {}, scopeTotal: 0, backlogCount: 0, total: 0, page: 1, pageSize: 20, totalPages: 1, filteredTotal: '0' } });
    return r.fulfill({ json: [] });
  });
  return writes;
}
async function snapshot(page, name) {
  const directory = process.env.DOP_ADMIN_PREVIEW_DIR;
  if (!directory) return;
  await mkdir(directory, { recursive: true });
  await page.screenshot({ path: join(directory, name + '.png') });
}
async function run() {
  const browser = await chromium.launch({ executablePath: process.env.DOP_ADMIN_BROWSER, args: ['--no-sandbox'] });
  try {
    for (const width of [1440, 768, 375]) {
      const context = await browser.newContext({ viewport: { width, height: 920 }, reducedMotion: 'reduce' });
      const writes = await fixture(context, width === 1440 ? 'SUPER_ADMIN' : 'STORE_MANAGER');
      const page = await context.newPage();
      await page.goto(site + '/prepaid');
      await expect(page.getByRole('heading', { name: 'Yêu cầu mua' })).toBeVisible();
      const reconcile = page.getByRole('button', { name: 'Đối soát', exact: true });
      assert.ok(await reconcile.evaluate(el => el.getBoundingClientRect().width < el.parentElement.getBoundingClientRect().width || el.getBoundingClientRect().width <= 115), 'compact row action');
      await reconcile.click();
      const modal = page.getByRole('dialog', { name: 'Xác nhận đã nhận tiền' });
      await expect(modal).toBeVisible();
      await expect(modal.getByText('Mã đối soát chỉ dùng trong sổ thu tiền, không phải mã nhận quà.', { exact: false })).toBeVisible();
      await expect(modal.getByText('Người mua nhận mã hoặc liên kết nhận quà', { exact: false })).toBeVisible();
      await modal.getByLabel('Mã tham chiếu giao dịch').fill('QA-preserve');
      await modal.getByRole('checkbox').check();
      // Click the actual backdrop, not the dialog, including the mobile bottom sheet.
      await page.locator('.pos-modal-backdrop').click({ position: { x: 2, y: 2 } });
      await expect(modal).toBeVisible();
      await expect(modal.getByLabel('Mã tham chiếu giao dịch')).toHaveValue('QA-preserve');
      await expect(modal.getByRole('checkbox')).toBeChecked();
      assert.equal(writes.confirms, 0);
      assert.ok(await modal.getByRole('button', {name: 'Xác nhận và phát hành'}).evaluate(el => el.offsetWidth < el.parentElement.offsetWidth), 'dialog action is not full width');
      await page.keyboard.press('Escape');
      await expect(modal).toBeHidden();
      await expect(reconcile).toBeFocused();
      assert.equal(writes.confirms, 0);
      await reconcile.click();
      await expect(modal.getByLabel('Mã tham chiếu giao dịch')).toHaveValue('');
      await modal.getByLabel('Mã tham chiếu giao dịch').fill('QA-cancel');
      await modal.getByRole('button', { name: 'Hủy', exact: true }).click();
      await expect(modal).toBeHidden();
      await expect(reconcile).toBeFocused();
      assert.equal(writes.confirms, 0);
      await reconcile.click();
      await modal.getByRole('button', { name: 'Xác nhận và phát hành' }).click();
      await expect(modal.getByRole('alert')).toContainText('Xác nhận đã đối soát');
      await modal.getByRole('checkbox').check();
      await modal.getByLabel('Mã tham chiếu giao dịch').fill('QA-190-REF');
      await modal.getByRole('button', { name: 'Xác nhận và phát hành' }).click();
      await expect(modal).toBeHidden();
      await expect(page.locator('[data-kind="purchase"]').getByText('Đã nhận tiền', { exact: true })).toBeVisible();
      assert.equal(writes.confirms, 1, 'a lost confirm response does not cause a second write');
      assert.equal(writes.reconcile, 1);
      await snapshot(page, 'admin-prepaid-' + width);
      await page.getByRole('button', { name: 'Thẻ đã cấp', exact: true }).click();
      const freeze=page.getByRole('button',{name:'Tạm khóa',exact:true});
      if(width===1440){
        await freeze.click();
        await page.keyboard.press('Escape');
        await expect(freeze).toBeFocused();
        assert.equal(card.revision,0);
        await freeze.click();
        await page.getByLabel('Lý do đối soát').fill('QA locked');
        await page.getByRole('button',{name:'Xác nhận',exact:true}).click();
        await expect(page.getByRole('button',{name:'Mở khóa'})).toBeVisible();
        assert.equal(card.revision,1);
      }else await expect(freeze).toHaveCount(0);
      await page.getByRole('button', { name: 'Lịch sử', exact: true }).click();
      const detail = page.getByRole('dialog', { name: 'Lịch sử thẻ' });
      await expect(detail.getByText('Dùng cho đơn')).toBeVisible();
      await expect(detail.getByText(/−?70\.000/)).toBeVisible();
      if (width === 1440) await snapshot(page, 'admin-prepaid-ledger');
      if (width === 1440) {
        await detail.getByRole('link', { name: /Mở đơn/ }).click();
        const receipt = page.getByRole('region', { name: 'Nội dung đơn và biên lai' });
        await expect(receipt.getByText('Đã trả bằng thẻ:')).toBeVisible();
        await expect(receipt.locator('.r80-grand-total')).toHaveText(/CÒN THU\s*15\.000đ/);
        await expect(receipt.getByText('85.000đ', { exact: true })).toBeVisible();
        await receipt.locator('.r80-grand-total').scrollIntoViewIfNeeded();
        await snapshot(page, 'admin-prepaid-order');
        await page.goto(site + '/prepaid');
        const create = page.locator('[data-module-action-id="prepaid-plan"]');
        await create.click();
        const form = page.getByRole('dialog', { name: 'Tạo gói thẻ trả trước' });
        await form.getByLabel('Tên gói').fill('Gói thử 300K');
        await form.getByLabel('Mệnh giá (đ)').fill('300000');
        await form.getByLabel('Giá bán (đ)').fill('280000');
        await form.getByRole('button', { name: 'Tạo gói', exact: true }).click();
        await expect(form).toBeHidden();
        await expect(page.getByRole('heading', { name: 'Gói thẻ', exact: true })).toBeVisible();
        const newPlan = page.locator('[data-kind="plan"]').filter({ hasText: 'Gói thử 300K' });
        await expect(newPlan).toContainText('280.000');
        await newPlan.getByRole('button', { name: 'Dừng bán' }).click();
        await page.getByRole('dialog', { name: 'Dừng bán gói thẻ?' }).getByRole('button', { name: 'Xác nhận' }).click();
        await expect(newPlan).toContainText('Đã dừng bán');
        assert.equal(writes.create, 1); assert.equal(writes.toggle, 1);
      } else await page.keyboard.press('Escape');
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      await context.close();
      console.log('PASS Admin prepaid UI, ' + width);
    }
    if (process.env.DOP_ADMIN_PREVIEW_DIR) {
      for (const width of [1440, 768, 375]) {
        const context = await browser.newContext({ viewport: { width, height: 920 }, reducedMotion: 'reduce' });
        await fixture(context, 'SUPER_ADMIN', true);
        const page = await context.newPage();
        await page.goto(site + '/prepaid');
        await expect(page.locator('[data-kind="purchase"]')).toHaveCount(5);
        await snapshot(page, 'gift-admin-preview-' + width);
        await page.locator('#prepaid-admin-purchase-' + purchaseId).getByRole('button', { name: 'Đối soát' }).click();
        const modal = page.getByRole('dialog', { name: 'Xác nhận đã nhận tiền' });
        await modal.getByLabel('Mã tham chiếu giao dịch').fill('NOEL_2026_200K');
        await snapshot(page, 'gift-admin-preview-dialog-' + width);
        await context.close();
      }
    }
    // Order notification sets a purchase-specific search. It must not hide
    // the independent plan catalog or repopulate after a refresh.
    const deepContext = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    await fixture(deepContext, 'SUPER_ADMIN');
    const deep = await deepContext.newPage();
    await deep.goto(site + '/prepaid?purchase=' + purchaseId);
    await expect(deep.locator('#prepaid-admin-purchase-' + purchaseId)).toBeVisible();
    const searchBox = deep.getByRole('textbox', {name: 'Tìm mã hoặc tên trong danh sách đang xem…'});
    await expect(searchBox).toHaveValue(purchaseId);
    await deep.getByRole('button', {name: 'Gói thẻ', exact: true}).click();
    await expect(searchBox).toHaveValue('');
    await expect(deep.locator('[data-kind="plan"]')).toHaveCount(1);
    await expect(deep).toHaveURL(site + '/prepaid');
    await expect(deep.getByRole('button', {name: 'Gói thẻ', exact: true})).toHaveAttribute('aria-pressed', 'true');
    await snapshot(deep, 'admin-prepaid-plan-switch');
    await searchBox.fill('khong-ton-tai');
    await expect(deep.locator('[data-kind="plan"]')).toHaveCount(0);
    await deep.getByRole('button', {name: 'Yêu cầu mua', exact: true}).click();
    await expect(searchBox).toHaveValue('');
    await expect(deep.locator('[data-kind="purchase"]')).toBeVisible();
    await deepContext.close();
    const context = await browser.newContext();
    const writes = await fixture(context, 'SALES_STAFF');
    const page = await context.newPage();
    await page.goto(site + '/prepaid');
    await expect(page).toHaveURL(site + '/');
    assert.equal(writes.prepaid, 0);
    await context.close();
  } finally {
    await browser.close();
  }
}
run().catch(error => { console.error(error); process.exitCode = 1; });
