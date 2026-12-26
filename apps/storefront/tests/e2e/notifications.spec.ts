import { expect, test, type Page } from '@playwright/test';

const first = {
  id: 'delivery-1', kind: 'order_shipping', title: 'Đơn hàng đang giao',
  body: 'Đơn #order-123 đang trên đường đến bạn.',
  href: '/orders?order=order-123' as string | null, createdAt: '2026-12-19T08:00:00Z', readAt: null as string | null,
};
const second = {
  id: 'group-2', kind: 'order_confirmed', title: 'Đơn nhóm đã xác nhận',
  body: 'Đơn của nhóm Văn phòng đã được xác nhận.',
  href: '/group-order/room-123', createdAt: '2026-12-19T07:45:00Z', readAt: null as string | null,
};
const third = {
  id: 'receipt-3', kind: 'order_placed', title: 'Đã nhận đơn hàng',
  body: 'DOP Mart đã nhận đơn #order-123.',
  href: 'https://example.com/orders?order=1', createdAt: '2026-12-19T07:10:00Z', readAt: '2026-12-19T07:20:00Z',
};

async function fixture(page: Page, signedIn = true, options: { failFirst?: boolean; empty?: boolean; group?: boolean } = {}) {
  const items = options.empty ? [] : [first, second, third].map(item => ({ ...item }));
  const reads: string[] = [];
  let gets = 0;
  let failed = options.failFirst ?? false;
  if (signedIn) await page.addInitScript(({ group }) => {
    localStorage.setItem('dop_customer_access_token', 'fixture-auth');
    if (group) localStorage.setItem('dop_group_shopping_v1', JSON.stringify({ code: 'room-123', mode: 'personal' }));
  }, { group: options.group });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.route('**/api/**', async route => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith('/commerce/notifications/events')) {
      return route.fulfill({ status: 503, json: {} });
    }
    if (path.includes('/commerce/notifications')) {
      const method = route.request().method();
      if (method === 'GET') gets++;
      if (route.request().headers().authorization !== 'Bearer fixture-auth') {
        return route.fulfill({ status: 401, json: {} });
      }
      if (method === 'GET') {
        if (failed) {
          failed = false;
          return route.fulfill({ status: 503, json: {} });
        }
        return route.fulfill({ json: { items, unreadCount: items.filter(item => !item.readAt).length } });
      }
      if (method === 'POST' && path.endsWith('/read-all')) {
        reads.push('all');
        items.forEach(item => { item.readAt ??= new Date().toISOString(); });
      } else if (method === 'PATCH' && path.endsWith('/read')) {
        const id = path.split('/').at(-2);
        const item = items.find(item => item.id === id);
        if (!item) return route.fulfill({ status: 404, json: {} });
        reads.push(item.id);
        item.readAt ??= new Date().toISOString();
      } else {
        return route.fulfill({ status: 405, json: {} });
      }
      return route.fulfill({ json: { ok: true } });
    }
    if (path.endsWith('/commerce/profile')) return route.fulfill({ json: { name: 'Khách kiểm thử', email: 'preview@example.test' } });
    if (options.group && path.endsWith('/group-orders/invite/room-123')) {
      return route.fulfill({ json: {
        id: 'fixture-group', inviteCode: 'room-123', name: 'Nhóm kiểm thử', status: 'OPEN',
        expiresAt: new Date(Date.now() + 60_000).toISOString(), isMember: true,
        members: [{ isMe: true, items: [{ productId: 'product-0', quantity: 2 }] }],
      } });
    }
    return route.fulfill({ json: [] });
  });
  return { items, reads, requests: () => gets };
}

test('guests have no notifications entry or API requests', async ({ page }) => {
  await mockNotificationStream(page);
  const { requests } = await fixture(page, false);
  await page.goto('/');
  await expect(page.locator('.site-header .brand-logo')).toBeVisible();
  await expect(page.getByRole('button', { name: /^Thông báo/ })).toHaveCount(0);
  expect(requests()).toBe(0);
  expect(await page.evaluate(() => window.notificationTestStream.connections)).toEqual([]);
});

test('accessible inbox, safe links, read receipts and focus restoration', async ({ page }) => {
  const { reads } = await fixture(page);
  await page.goto('/');
  const bell = page.locator('.commerce-notification-trigger');
  await expect(bell).toHaveAccessibleName('Thông báo, 2 chưa đọc');
  await bell.focus();
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Thông báo' });
  const close = dialog.getByRole('button', { name: 'Đóng thông báo' });
  await expect(dialog).toBeVisible();
  await expect(close).toBeFocused();
  await expect(dialog.getByRole('link', { name: /Đơn hàng đang giao/ })).toHaveAttribute('href', '/orders?order=order-123');
  await expect(dialog.getByRole('link', { name: 'Vào nhóm: Đơn nhóm đã xác nhận' })).toHaveAttribute('href', '/group-order/room-123');
  await expect(dialog.getByRole('link', { name: /Đã nhận đơn hàng/ })).toHaveCount(0);

  const markOne = dialog.getByRole('button', { name: 'Đánh dấu đã đọc: Đơn hàng đang giao' });
  await markOne.focus();
  await page.keyboard.press('Enter');
  await expect(markOne).toHaveCount(0);
  await expect(close).toBeFocused();
  await expect(bell).toHaveAccessibleName('Thông báo, 1 chưa đọc');

  await dialog.getByRole('button', { name: /^(Đánh dấu tất cả đã đọc|Đọc hết)$/ }).click();
  await expect(bell).toHaveAccessibleName('Thông báo');
  expect(reads).toEqual(['delivery-1', 'all']);
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(bell).toBeFocused();
  await page.reload();
  await expect(bell).toHaveAccessibleName('Thông báo');
});

test('desktop inbox anchors to the bell and dismisses without blocking the page', async ({ page }) => {
  await fixture(page);
  await page.setViewportSize({ width: 1440, height: 680 });
  await page.goto('/account');
  const bell = page.getByRole('button', { name: 'Thông báo, 2 chưa đọc' });
  const dialog = page.getByRole('dialog', { name: 'Thông báo' });
  const close = dialog.getByRole('button', { name: 'Đóng thông báo' });
  await bell.click();
  await expect(dialog).toBeVisible();
  await expect(close).toBeFocused();
  expect(await dialog.evaluate(node => getComputedStyle(node, '::backdrop').backgroundColor)).toBe('rgba(0, 0, 0, 0)');
  const [anchor, panel] = await Promise.all([bell.boundingBox(), dialog.boundingBox()]);
  // Positioning rounds the top up to a whole CSS pixel after the 8px gap.
  const gap = panel!.y - anchor!.y - anchor!.height;
  expect(gap).toBeGreaterThanOrEqual(7.99);
  expect(gap).toBeLessThan(9.01);
  expect(panel!.x + panel!.width).toBeCloseTo(anchor!.x + anchor!.width, 0);

  await bell.click();
  await expect(dialog).toBeHidden();
  await bell.click();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(bell).toBeFocused();

  await bell.click();
  await page.mouse.click(4, 120);
  await expect(dialog).toBeHidden();
  await bell.click();
  await page.setViewportSize({ width: 375, height: 812 });
  await expect(dialog).toBeHidden();
  await bell.click();
  await expect(dialog).toBeVisible();
  const mobilePanel = (await dialog.boundingBox())!;
  expect(mobilePanel.y + mobilePanel.height).toBeCloseTo(812, 0);
});

test('labels mixed notices and keeps unread orders ahead of newer campaigns', async ({ page }) => {
  const { items } = await fixture(page);
  items.unshift(
    { ...first, id: 'promo', kind: 'announcement_promotions', title: 'Ưu đãi kiểm thử', href: '/deals', createdAt: '2026-12-19T09:00:00Z' },
    { ...first, id: 'news', kind: 'announcement_news', title: 'Bản tin kiểm thử', href: null, createdAt: '2026-12-19T08:55:00Z' },
  );
  await page.goto('/account');
  await page.getByRole('button', { name: 'Thông báo, 4 chưa đọc' }).click();
  const dialog = page.getByRole('dialog', { name: 'Thông báo' });
  const rows = dialog.getByRole('listitem');
  await expect(rows.locator('strong')).toHaveText([
    first.title, second.title, 'Ưu đãi kiểm thử', 'Bản tin kiểm thử', third.title,
  ]);
  await expect(rows.locator('.notification-type')).toHaveText(['Đơn hàng', 'Đơn nhóm', 'Khuyến mãi', 'Tin DOP Mart', 'Đơn hàng']);
  await expect(dialog.getByRole('link', { name: 'Xem ưu đãi: Ưu đãi kiểm thử' })).toHaveAttribute('href', '/deals');
  await expect(rows.nth(3).getByRole('link')).toHaveCount(0);
  await rows.first().getByRole('button', { name: /Đánh dấu đã đọc/ }).click();
  await expect(rows.locator('strong')).toHaveText([
    second.title, 'Ưu đãi kiểm thử', 'Bản tin kiểm thử', first.title, third.title,
  ]);
});

test('opens the group without waiting for a failed read receipt and allows retry', async ({ page }) => {
  const { items, reads } = await fixture(page, true, { group: true });
  await page.goto('/account');
  const bell = page.getByRole('button', { name: 'Thông báo, 2 chưa đọc' });
  await bell.click();
  const dialog = page.getByRole('dialog', { name: 'Thông báo' });
  const path = '**/api/commerce/notifications/group-2/read';
  const started = waitGate(), held = waitGate();
  await page.route(path, async route => {
    started.release();
    await held.promise;
    return route.fulfill({ status: 503, json: {} });
  });
  const link = dialog.getByRole('link', { name: 'Vào nhóm: Đơn nhóm đã xác nhận' });
  const failed = page.waitForResponse(response => response.url().endsWith('/group-2/read') && response.status() === 503);
  try {
    await link.click();
    await started.promise;
    await expect(page).toHaveURL(/\/group-order\/room-123$/);
    await expect(dialog).toBeHidden();
    await expect(bell).toBeAttached();
  } finally {
    held.release();
  }
  await failed;
  await page.unroute(path);
  await bell.click();
  const mark = dialog.getByRole('button', { name: 'Đánh dấu đã đọc: Đơn nhóm đã xác nhận' });
  await expect(mark).toBeVisible();
  expect(items.find(item => item.id === 'group-2')?.readAt).toBeNull();
  await expect(mark).not.toHaveAttribute('aria-disabled', 'true');
  await mark.click();
  await expect(mark).toHaveCount(0);
  expect(reads).toEqual(['group-2']);
});

test('opens the order after acknowledging the notification', async ({ page }) => {
  const { reads } = await fixture(page);
  await page.goto('/products');
  await page.getByRole('button', { name: 'Thông báo, 2 chưa đọc' }).click();
  await page.getByRole('link', { name: /Xem đơn hàng: Đơn hàng đang giao/ }).click();
  await expect(page).toHaveURL(/\/orders\?order=order-123$/);
  await expect(page.getByRole('dialog', { name: 'Thông báo' })).toBeHidden();
  await expect.poll(() => reads).toEqual(['delivery-1']);
});

test('retry distinguishes a failed fetch from an empty inbox', async ({ page }) => {
  await fixture(page, true, { failFirst: true, empty: true });
  const failed = page.waitForResponse(response => response.url().endsWith('/commerce/notifications') && response.status() === 503);
  await page.goto('/');
  await failed;
  // Opening the inbox retries. Keep the error visible long enough to test
  // the explicit retry control rather than mistaking the failure for empty.
  let failing = true;
  await page.route('**/api/commerce/notifications', route => failing
    ? route.fulfill({ status: 503, json: {} })
    : route.fallback());
  await page.getByRole('button', { name: 'Thông báo' }).click();
  const dialog = page.getByRole('dialog', { name: 'Thông báo' });
  await expect(dialog.getByText('Chưa tải được thông báo.')).toBeVisible();
  await expect(dialog.getByText('Chưa có thông báo')).toHaveCount(0);
  failing = false;
  await dialog.getByRole('button', { name: 'Thử lại' }).click();
  await expect(dialog.getByText('Chưa có thông báo')).toBeVisible();
});

test('polling refreshes the unread badge without navigation', async ({ page }) => {
  await page.clock.install();
  const { items } = await fixture(page);
  await page.goto('/');
  const bell = page.locator('.commerce-notification-trigger');
  await expect(bell).toHaveAccessibleName('Thông báo, 2 chưa đọc');
  items.unshift({ ...first, id: 'delivery-4', title: 'Đơn đã giao' });
  await page.clock.fastForward(31_000);
  await expect(bell).toHaveAccessibleName('Thông báo, 3 chưa đọc');
});

test('bell fits beside mobile search and inbox stays inside the viewport', async ({ page }) => {
  await fixture(page, true, { group: true });
  for (const width of [320, 375, 390, 768, 960, 1440]) {
    await page.setViewportSize({ width, height: 780 });
    await page.goto('/');
    const bell = page.locator('.commerce-notification-trigger');
    const logo = page.locator('.site-header .brand-logo');
    await expect(bell).toBeVisible();
    const bellBox = (await bell.boundingBox())!;
    expect(bellBox.width).toBeGreaterThanOrEqual(44);
    expect(bellBox.height).toBeGreaterThanOrEqual(44);
    const nav = width < 768 ? page.getByRole('navigation', { name: 'Điều hướng di động' }) : page.locator('.header-actions');
    await expect(nav.getByRole('link', { name: /Giỏ cá nhân/ })).toBeVisible();
    await expect(nav.getByRole('link', { name: /Giỏ nhóm/ })).toHaveAttribute('href', '/group-order/room-123');
    if (width < 768) {
      const search = page.getByRole('button', { name: 'Mở tìm kiếm sản phẩm' });
      expect(bellBox.x + bellBox.width).toBeLessThanOrEqual((await search.boundingBox())!.x);
      const logoBox = (await logo.boundingBox())!;
      expect(logoBox.x + logoBox.width).toBeLessThanOrEqual(bellBox.x);
      await search.click();
      const searchbox = page.getByRole('searchbox', { name: 'Tìm sản phẩm' });
      await expect(searchbox).toBeVisible();
      await expect(bell).toBeHidden();
      await searchbox.click({ position: { x: 24, y: 16 } });
      await expect(searchbox).toBeFocused();
      await page.keyboard.press('Escape');
      await expect(bell).toBeVisible();
    }
    await bell.click();
    const dialog = page.getByRole('dialog', { name: 'Thông báo' });
    await expect(dialog).toBeVisible();
    const dialogBox = (await dialog.boundingBox())!;
    expect(dialogBox.x).toBeGreaterThanOrEqual(0);
    expect(dialogBox.x + dialogBox.width).toBeLessThanOrEqual(width);
    expect(dialogBox.y + dialogBox.height).toBeLessThanOrEqual(780);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    if (process.env.DOP_NOTIFICATION_PREVIEW_DIR && [390, 1440].includes(width) &&
      test.info().project.name === (width === 390 ? 'viewport-390' : 'viewport-1440')) {
      await page.screenshot({ path: `${process.env.DOP_NOTIFICATION_PREVIEW_DIR}/storefront-thong-bao-${width}.png` });
    }
    await dialog.getByRole('button', { name: 'Đóng thông báo' }).click();
  }
});

type Connection = { method: string; search: string; accept: string | null; auth: string | null; credentials: RequestCredentials | undefined };
declare global {
  interface Window {
    notificationTestStream: {
      connections: Connection[];
      aborts: number;
      sync(count?: number): void;
      disconnect(): void;
    };
  }
}

async function mockNotificationStream(page: Page) {
  await page.addInitScript(() => {
    const originalFetch = window.fetch.bind(window);
    const encoder = new TextEncoder();
    let stream: ReadableStreamDefaultController<Uint8Array> | undefined;
    let closeStream: (() => void) | undefined;
    const transport: Window['notificationTestStream'] = {
      connections: [],
      aborts: 0,
      sync(count = 1) {
        stream?.enqueue(encoder.encode('data: {"kind":"sync"}\n\n'.repeat(count)));
      },
      disconnect() { closeStream?.(); },
    };
    window.notificationTestStream = transport;
    window.fetch = (input, init) => {
      const url = new URL(input instanceof Request ? input.url : input.toString(), window.location.origin);
      if (!url.pathname.endsWith('/commerce/notifications/events')) return originalFetch(input, init);
      const headers = new Headers(init?.headers);
      transport.connections.push({
        method: init?.method ?? 'GET',
        search: url.search,
        accept: headers.get('accept'),
        auth: headers.get('authorization'),
        credentials: init?.credentials,
      });
      let detach = () => {};
      const body = new ReadableStream<Uint8Array>({
        start(controller) {
          stream = controller;
          const signal = init?.signal;
          const abort = () => {
            transport.aborts++;
            closeStream?.();
          };
          detach = () => signal?.removeEventListener('abort', abort);
          closeStream = () => {
            stream = undefined;
            closeStream = undefined;
            detach();
            controller.close();
          };
          signal?.addEventListener('abort', abort, { once: true });
        },
        cancel() { stream = undefined; closeStream = undefined; detach(); },
      });
      return Promise.resolve(new Response(body, { headers: { 'content-type': 'text/event-stream' } }));
    };
  });
}

function waitGate() {
  let release!: () => void;
  const promise = new Promise<void>(resolve => { release = resolve; });
  return { promise, release };
}

function countInboxGets(page: Page) {
  let count = 0;
  page.on('request', r => {
    if (r.method() === 'GET' && new URL(r.url()).pathname.endsWith('/commerce/notifications')) count++;
  });
  return () => count;
}

test('Bearer SSE refreshes without waiting for polling and coalesces a burst during an inbox GET', async ({ page }) => {
  await mockNotificationStream(page);
  const { items } = await fixture(page);
  const countGets = countInboxGets(page);
  await page.goto('/');
  const bell = page.locator('.commerce-notification-trigger');
  await expect(bell).toHaveAccessibleName('Thông báo, 2 chưa đọc');
  await expect.poll(() => page.evaluate(() => window.notificationTestStream.connections)).toEqual([{
    method: 'GET', search: '', accept: 'text/event-stream', auth: 'Bearer fixture-auth', credentials: 'omit',
  }]);
  expect(countGets()).toBe(1);

  const started = waitGate(), held = waitGate();
  let hold = true;
  await page.route('**/api/commerce/notifications', async route => {
    if (!hold) return route.fallback();
    hold = false;
    const stale = { items: items.map(item => ({ ...item })), unreadCount: 2 };
    started.release();
    await held.promise;
    return route.fulfill({ json: stale });
  });
  try {
    await page.evaluate(() => window.notificationTestStream.sync());
    await started.promise;
    items.unshift({ ...first, id: 'realtime-new', title: 'Đơn mới cập nhật' });
    await page.evaluate(() => window.notificationTestStream.sync(3));
    expect(countGets()).toBe(2);
  } finally {
    held.release();
  }
  await expect(bell).toHaveAccessibleName('Thông báo, 3 chưa đọc');
  expect(countGets()).toBe(3);
});

test('SSE arrivals during read receipts trigger one canonical refresh after the receipt', async ({ page }) => {
  await mockNotificationStream(page);
  const { items } = await fixture(page);
  const countGets = countInboxGets(page);
  await page.goto('/');
  await page.getByRole('button', { name: 'Thông báo, 2 chưa đọc' }).click();
  const dialog = page.getByRole('dialog', { name: 'Thông báo' });
  await expect(dialog.getByText(first.title)).toBeVisible();
  await expect.poll(countGets).toBe(2);

  const started = waitGate(), held = waitGate();
  await page.route('**/api/commerce/notifications/delivery-1/read', async route => {
    started.release();
    await held.promise;
    return route.fallback();
  });
  try {
    await dialog.getByRole('button', { name: `Đánh dấu đã đọc: ${first.title}` }).click();
    await started.promise;
    items.unshift({ ...first, id: 'during-receipt', title: 'Thông báo trong lúc đánh dấu' });
    await page.evaluate(() => window.notificationTestStream.sync(4));
    expect(countGets()).toBe(2);
  } finally {
    held.release();
  }
  await expect(dialog.getByText('Thông báo trong lúc đánh dấu')).toBeVisible();
  await expect(dialog.getByRole('button', { name: `Đánh dấu đã đọc: ${first.title}` })).toHaveCount(0);
  await expect(page.locator('.commerce-notification-trigger')).toHaveAccessibleName('Thông báo, 2 chưa đọc');
  expect(countGets()).toBe(3);
});

test('an interrupted stream reconnects and logout aborts it without a new connection', async ({ page }) => {
  await page.clock.install();
  await mockNotificationStream(page);
  const { items } = await fixture(page);
  await page.goto('/account');
  const bell = page.locator('.commerce-notification-trigger');
  await expect(bell).toHaveAccessibleName('Thông báo, 2 chưa đọc');
  await expect.poll(() => page.evaluate(() => window.notificationTestStream.connections.length)).toBe(1);
  await page.evaluate(() => window.notificationTestStream.disconnect());
  await page.clock.fastForward(2_000);
  await expect.poll(() => page.evaluate(() => window.notificationTestStream.connections.length)).toBe(2);
  items.unshift({ ...first, id: 'after-reconnect', title: 'Cập nhật sau khi kết nối lại' });
  await page.evaluate(() => window.notificationTestStream.sync());
  await expect(bell).toHaveAccessibleName('Thông báo, 3 chưa đọc');
  const nav = page.getByRole('navigation', { name: 'Điều hướng tài khoản' });
  const toggle = page.getByRole('button', { name: 'Menu tài khoản', exact: true });
  await expect.poll(async () => await nav.isVisible() || await toggle.isVisible()).toBe(true);
  if (!(await nav.isVisible())) await toggle.click();
  await expect(nav).toBeVisible();
  await page.locator('#account-view').getByRole('button', { name: 'Đăng xuất', exact: true }).click();
  await expect(page).toHaveURL(/\/login(?:\?|$)/);
  await expect(bell).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => window.notificationTestStream.aborts)).toBe(1);
  await page.clock.fastForward(35_000);
  expect(await page.evaluate(() => window.notificationTestStream.connections.length)).toBe(2);
});
