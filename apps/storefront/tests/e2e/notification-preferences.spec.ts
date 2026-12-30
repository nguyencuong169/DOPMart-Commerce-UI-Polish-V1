import { expect, test, type Page } from '@playwright/test';

const settingsPath = '/account?tab=notifications';
const prefsPath = '/api/commerce/notification-preferences';
const promo = {
  id: 'promo-inbox', kind: 'promotion', title: 'Ưu đãi cuối tuần', body: 'Xem các món đang giảm giá.',
  href: '/deals', createdAt: '2026-12-19T08:00:00Z', readAt: null as string | null,
};
const news = {
  id: 'news-inbox', kind: 'news', title: 'Tin cửa hàng', body: 'DOP Mart có món mới.',
  href: null, createdAt: '2026-12-19T07:00:00Z', readAt: null as string | null,
};

async function fixture(page: Page, options: { signedIn?: boolean; fetchFailure?: boolean; saveFailure?: boolean; lostSave?: boolean } = {}) {
  const inbox = [promo, news].map(item => ({ ...item }));
  const preferences = new Map([
    ['fixture-a', { news: false, promotions: false }],
    ['fixture-b', { news: false, promotions: true }],
  ]);
  const updates: Array<{ token: string; change: Record<string, boolean> }> = [];
  let loads = 0, fetchFailure = options.fetchFailure, saveFailure = options.saveFailure, lostSave=options.lostSave;
  if (options.signedIn !== false) await page.addInitScript(() => localStorage.setItem('dop_customer_access_token', 'fixture-a'));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.context().route('**/api/**', async route => {
    const path = new URL(route.request().url()).pathname;
    const token = (route.request().headers().authorization ?? '').replace(/^Bearer /, '');
    if (path === prefsPath) {
      const values = preferences.get(token);
      if (route.request().method() === 'GET') loads++;
      if (!values) return route.fulfill({ status: 401, json: {} });
      if (route.request().method() === 'GET') {
        if (fetchFailure) {
          fetchFailure = false;
          return route.fulfill({ status: 503, json: {} });
        }
      } else if (route.request().method() === 'PATCH') {
        const change = route.request().postDataJSON() as Record<string, boolean>;
        updates.push({ token, change });
        if (saveFailure) {
          saveFailure = false;
          return route.fulfill({ status: 503, json: {} });
        }
        Object.assign(values, change);
        if(lostSave){lostSave=false;return route.abort('failed');}
      } else return route.fulfill({ status: 405, json: {} });
      return route.fulfill({ json: values });
    }
    if (path.endsWith('/commerce/notifications/events')) {
      return route.fulfill({ status: 503, json: {} });
    }
    if (path.endsWith('/commerce/notifications')) {
      return route.fulfill({ json: { items: inbox, unreadCount: inbox.filter(item => !item.readAt).length } });
    }
    if (path.endsWith('/commerce/notifications/promo-inbox/read')) {
      inbox[0].readAt = '2026-12-19T08:30:00Z';
      return route.fulfill({ json: { ok: true } });
    }
    if (path.endsWith('/commerce/profile')) {
      if (!preferences.has(token)) return route.fulfill({ status: 401, json: {} });
      return route.fulfill({ json: { name: token === 'fixture-a' ? 'Khách thử A' : 'Khách thử B', email: 'preview@example.test' } });
    }
    if (path.endsWith('/customer/login')) return route.fulfill({ json: { token: 'fixture-b' } });
    return route.fulfill({ json: [] });
  });
  await page.route('**/uploads/content/premium-snack-mobile.webp', route => route.fulfill({ status: 404 }));
  return { loads: () => loads, updates };
}

async function accountNav(page: Page) {
  const nav = page.getByRole('navigation', { name: 'Điều hướng tài khoản' });
  const toggle = page.getByRole('button', { name: 'Menu tài khoản', exact: true });
  // The post-login route is asynchronous. Wait for the desktop nav or mobile trigger,
  // rather than interpreting a not-yet-mounted desktop nav as the mobile layout.
  await expect.poll(async () => await nav.isVisible() || await toggle.isVisible()).toBe(true);
  if (!(await nav.isVisible())) await toggle.click();
  await expect(nav).toBeVisible();
  return nav;
}
async function closeAccountNav(page: Page) {
  const close = page.getByRole('button', {name:'Đóng menu tài khoản'});
  if (await close.isVisible()) await close.click();
}

test('an inbox footer opens durable account preferences; switches persist independently', async ({ page }) => {
  const { loads, updates } = await fixture(page);
  await page.goto('/');
  expect(loads()).toBe(0);
  await page.getByRole('button', { name: 'Thông báo, 2 chưa đọc' }).click();
  const inbox = page.getByRole('dialog', { name: 'Thông báo' });
  await expect(inbox.getByRole('link', { name: 'Cài đặt thông báo' })).toBeVisible();
  await expect(inbox.getByRole('switch')).toHaveCount(0);
  await inbox.getByRole('link', { name: 'Cài đặt thông báo' }).click();
  await expect(page).toHaveURL(/\/account\?tab=notifications$/);
  await expect(inbox).toBeHidden();
  const nav = await accountNav(page);
  const grouped=await page.locator('html').getAttribute('data-storefront-design')==='v1';
  await expect(nav.getByRole('link', { name: grouped?'Hồ sơ & cài đặt':'Thông báo' })).toHaveAttribute('aria-current', 'page');
  await closeAccountNav(page);
  const newsSwitch = page.getByRole('switch', { name: 'Tin DOP Mart' });
  const promoSwitch = page.getByRole('switch', { name: 'Khuyến mãi' });
  await expect(newsSwitch).not.toBeChecked();
  await expect(promoSwitch).not.toBeChecked();
  const policyText=page.getByText('Thông báo đơn hàng luôn hoạt động.', { exact: false });
  if ((page.viewportSize()?.width ?? 1440) <= 767) {
    await expect(policyText).toBeHidden();
    await expect(page.locator('.notification-preferences')).toHaveAccessibleDescription(/Thông báo đơn hàng luôn hoạt động/);
  } else await expect(policyText).toBeVisible();

  if (process.env.DOP_NOTIFICATION_PREVIEW_DIR) {
    const width = page.viewportSize()?.width;
    if (width === 390 || width === 1440) {
      await page.screenshot({ path: `${process.env.DOP_NOTIFICATION_PREVIEW_DIR}/storefront-tu-chon-thong-bao-${width}.png` });
    }
  }
  await newsSwitch.focus();
  await page.keyboard.press('Space');
  await expect(newsSwitch).toBeChecked();
  await expect(promoSwitch).not.toBeChecked();
  await promoSwitch.click();
  await expect(promoSwitch).toBeChecked();
  await page.reload();
  await expect(newsSwitch).toBeChecked();
  await expect(promoSwitch).toBeChecked();
  await newsSwitch.click();
  await expect(newsSwitch).not.toBeChecked();
  await expect(promoSwitch).toBeChecked();
  expect(updates.map(item => item.change)).toEqual([{ news: true }, { promotions: true }, { news: false }]);
  await expect(page.getByRole('button', { name: 'Thông báo, 2 chưa đọc' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('campaign notices link only to offers, while DOP Mart news needs no link', async ({ page }) => {
  await fixture(page);
  await page.goto('/');
  await page.getByRole('button', { name: 'Thông báo, 2 chưa đọc' }).click();
  const inbox = page.getByRole('dialog', { name: 'Thông báo' });
  const offers = inbox.getByRole('link', { name: 'Xem ưu đãi: Ưu đãi cuối tuần' });
  await expect(offers).toHaveAttribute('href', '/deals');
  await expect(inbox.getByText(news.title, { exact: true })).toBeVisible();
  await expect(inbox.getByRole('link', { name: /Tin cửa hàng/ })).toHaveCount(0);
  await offers.click();
  await expect(page).toHaveURL(/\/deals$/);
  await expect(page.getByRole('button', { name: 'Thông báo, 1 chưa đọc' })).toBeVisible();
});

test('load and save failures retain the confirmed settings and support retry', async ({ page }) => {
  const { updates } = await fixture(page, { fetchFailure: true, saveFailure: true });
  await page.goto(settingsPath);
  await expect(page.getByText('Chưa tải được tùy chọn nhận tin.')).toBeVisible();
  await expect(page.getByRole('switch')).toHaveCount(0);
  await page.getByRole('button', { name: 'Thử lại', exact: true }).click();
  const newsSwitch = page.getByRole('switch', { name: 'Tin DOP Mart' });
  const promoSwitch = page.getByRole('switch', { name: 'Khuyến mãi' });
  await expect(newsSwitch).not.toBeChecked();
  await promoSwitch.click();
  await expect(page.getByText('Chưa xác nhận được thay đổi.')).toBeVisible();
  await expect(promoSwitch).not.toBeChecked();
  await expect(newsSwitch).not.toBeChecked();
  await page.getByRole('button', { name: 'Thử lưu lại' }).click();
  await expect(promoSwitch).toBeChecked();
  await expect(newsSwitch).not.toBeChecked();
  expect(updates.map(item => item.change)).toEqual([{ promotions: true }, { promotions: true }]);
});

test('a guest cannot load preferences from the direct account URL', async ({ page }) => {
  const { loads, updates } = await fixture(page, { signedIn: false });
  await page.goto(settingsPath);
  await expect(page).toHaveURL(/\/login\?redirect=/);
  await expect(page.getByRole('switch')).toHaveCount(0);
  expect(loads()).toBe(0);
  expect(updates).toEqual([]);
});

test('a pending save from a signed-out account cannot overwrite the new account display', async ({ page }) => {
  const { updates } = await fixture(page);
  let release!: () => void;
  const pending = new Promise<void>(resolve => { release = resolve; });
  await page.route('**/api/commerce/notification-preferences', async route => {
    if (route.request().method() === 'PATCH') await pending;
    return route.fallback();
  });
  await page.goto(settingsPath);
  const newsSwitch = page.getByRole('switch', { name: 'Tin DOP Mart' });
  await expect(newsSwitch).not.toBeChecked();
  const saveSent = page.waitForRequest(request => request.method() === 'PATCH' && request.url().endsWith(prefsPath));
  await newsSwitch.click();
  await saveSent;
  try {
    await (await accountNav(page)).getByRole('link', { name: 'Tổng quan' }).click();
    await accountNav(page);
    await page.getByRole('button', { name: 'Đăng xuất', exact: true }).click();
    await expect(page).toHaveURL(/\/login$/);
    await page.locator('#auth-contact').fill('fixture-b@example.test');
    await page.locator('#auth-pass').fill('Fixture123456');
    await page.locator('form').getByRole('button', { name: 'Đăng nhập', exact: true }).click();
    const grouped=await page.locator('html').getAttribute('data-storefront-design')==='v1';
    await (await accountNav(page)).getByRole('link', { name: grouped?'Hồ sơ & cài đặt':'Thông báo' }).click();
    if(grouped&&page.viewportSize()!.width<768)await page.locator('#account-settings-notifications > summary').click();
    await expect(newsSwitch).not.toBeChecked();
    await expect(page.getByRole('switch', { name: 'Khuyến mãi' })).toBeChecked();
  } finally {
    release();
  }
  await expect.poll(() => updates).toEqual([{ token: 'fixture-a', change: { news: true } }]);
  await expect(newsSwitch).not.toBeChecked();
  await expect(page.getByRole('switch', { name: 'Khuyến mãi' })).toBeChecked();
});

test('V1 tabs refresh confirmed preferences in both directions without extra writes', async ({ page }) => {
  const { updates } = await fixture(page);
  await page.goto(settingsPath);
  const peer = await page.context().newPage();
  await peer.goto(settingsPath);
  const toggle = (tab: Page, name: string) => tab.getByRole('switch', { name, exact: true });
  await expect(toggle(peer, 'Tin DOP Mart')).not.toBeChecked();
  await toggle(page, 'Tin DOP Mart').click();
  await expect(toggle(peer, 'Tin DOP Mart')).toBeChecked();
  await toggle(peer, 'Khuyến mãi').click();
  await expect(toggle(page, 'Khuyến mãi')).toBeChecked();
  await toggle(page, 'Tin DOP Mart').click();
  await expect(toggle(peer, 'Tin DOP Mart')).not.toBeChecked();
  await expect(toggle(peer, 'Khuyến mãi')).toBeChecked();
  expect(updates.map(update => update.change)).toEqual([{ news: true }, { promotions: true }, { news: false }]);
});


test('V1 recovers a committed preference with lost acknowledgement by reading, not replaying', async ({page})=>{
  const {updates}=await fixture(page,{lostSave:true});
  await page.goto(settingsPath+'&ui=v1');
  const news=page.getByRole('switch',{name:'Tin DOP Mart'});
  await expect(news).not.toBeChecked();
  await news.click();
  await expect(news).toBeChecked();
  await expect(page.getByText('Đã lưu tùy chọn.')).toBeVisible();
  await expect(page.getByText('Chưa xác nhận được thay đổi.')).toHaveCount(0);
  expect(updates).toEqual([{token:'fixture-a',change:{news:true}}]);
});

test('V1 notification preferences shows pending on the initiating switch only',async({page})=>{
 const {updates}=await fixture(page);
 await page.goto(settingsPath+'&ui=v1');
 const news=page.getByRole('switch',{name:'Tin DOP Mart'});
 const promo=page.getByRole('switch',{name:'Khuyến mãi'});
 await expect(news).not.toBeChecked();
 let release!:()=>void;const gate=new Promise<void>(resolve=>{release=resolve;});
 let requests=0;
 await page.route('**'+prefsPath,async route=>{
   if(route.request().method()==='PATCH'){requests++;await gate;}
   await route.fallback();
 });
 await news.click();
 try{
  await expect.poll(()=>requests).toBe(1);
  await expect(news).toHaveAttribute('aria-busy','true');
  await expect(promo).not.toHaveAttribute('aria-busy','true');
  await expect(news).not.toBeChecked(); // until the write is confirmed
  await expect(news).toContainText('Đang lưu…');
  await expect(promo).toHaveAttribute('aria-disabled','true');
 }finally{release();}
 await expect(news).toBeChecked();
 expect(updates).toHaveLength(1);
});

test('V1 combined settings keeps a pending preference when its mobile section collapses',async({page})=>{
 await page.setViewportSize({width:390,height:844});
 const {updates}=await fixture(page);
 let release!:()=>void;const hold=new Promise<void>(resolve=>{release=resolve;});
 await page.route('**'+prefsPath, async r=>{
  if(r.request().method()!=='PATCH')return r.fallback();
  await hold;return r.fallback();
 });
 await page.goto(settingsPath+'&ui=v1');
 const section=page.locator('#account-settings-notifications');
 const newsSwitch=section.getByRole('switch',{name:'Tin DOP Mart'});
 const sent=page.waitForRequest(r=>r.url().endsWith(prefsPath)&&r.method()==='PATCH');
 await newsSwitch.click();await sent;
 await expect(newsSwitch).toBeDisabled();
 await page.locator('#account-settings-payments > summary').click();
 await expect(section).not.toHaveAttribute('open');
 await expect(page.locator('#account-settings-payments')).toHaveAttribute('open','');
 await section.locator('summary').click();
 await expect(newsSwitch).toBeDisabled();
 release();
 await expect(newsSwitch).toBeChecked();
 await expect(newsSwitch).toBeEnabled();
 expect(updates).toEqual([{token:'fixture-a',change:{news:true}}]);
});
