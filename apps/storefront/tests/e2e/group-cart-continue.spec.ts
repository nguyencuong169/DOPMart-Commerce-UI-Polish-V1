import { expect, test, type Page } from '@playwright/test';

const products = ['Bánh gạo DOP', 'Khoai tây DOP', 'Red Bull Extra'].map((name, i) => ({
  id: 'product-' + i, name, price: 15000, oldPrice: null, category: 'snacks', badge: '',
  isNew: true, isFeatured: false, desc: '', unit: 'Gói', brand: 'DOP', origin: '',
  shelfLife: '', calories: '', sugar: '', sodium: '', protein: '', inventory: {quantity: 30}, active: true,
  ...(i === 2 ? {units: [{id: 'can', name: 'Lon', multiplier: 1, price: 15000, isDefault: true},
    {id: 'six', name: 'Lốc 6 lon', multiplier: 6, price: 84000}]} : {}),
}));

async function fixture(page: Page, ready = false) {
  await page.addInitScript(() => {
    localStorage.setItem('dop_customer_access_token', 'fixture-member');
    // Model a persistent SSE connection. Fulfilling a single mocked frame
    // through page.route immediately ends the stream and races the next click.
    const fetchApi = window.fetch.bind(window);
    window.fetch = (input, options) => {
      const url = input instanceof Request ? input.url : String(input);
      if (!new URL(url, location.href).pathname.endsWith('/events')) return fetchApi(input, options);
      const signal = options?.signal;
      const stream = new ReadableStream<Uint8Array>({
        start(controller) {
          if (signal?.aborted) { controller.close(); return; }
          controller.enqueue(new TextEncoder().encode('data: {"kind":"sync"}\n\n'));
          signal?.addEventListener('abort', () => {
            if (controller.desiredSize !== null && controller.desiredSize > 0) controller.close();
          }, {once:true});
        },
      });
      return Promise.resolve(new Response(stream, {headers:{'Content-Type':'text/event-stream'}}));
    };
  });
  const phase = {status: 'OPEN', orderStatus: '', isMember: true, version: 0};
  const writes: {id: string; unitId: string; quantity: number}[] = [];
  const personalWrites: string[] = [];
  const lines: {id: string; productId: string; unitId: string; quantity: number; product: typeof products[number]}[] = [];
  await page.route('**/api/**', async route => {
    const request = route.request();
    const path = new URL(request.url()).pathname.replace(/^\/api/, '');
    const snapshot = {id: 'group-1', inviteCode: 'lunch', name: 'Nhóm DOP', status: phase.status,
      order: phase.orderStatus ? {status: phase.orderStatus} : null,
      revision: phase.version + writes.length, expiresAt: new Date(Date.now() + 120000).toISOString(),
      ownerId: 'host', owner: {id: 'host', name: 'Trưởng nhóm'}, isOwner: false, isMember: phase.isMember,
      members: [{id: 'member', customerId: 'member', isMe: true, customer: {id: 'member', name: 'Thành viên'},
        items: lines, readyAt: ready ? '2026-12-15T12:00:00Z' : null}], items: lines, total: 0, itemCount: lines.length};
    let json: unknown = [];
    if (path === '/commerce/group-orders/invite/lunch') json = snapshot;
    else if (path.startsWith('/commerce/group-orders/group-1/items/') && request.method() === 'PUT') {
      const id = path.split('/').at(-1)!;
      const {unitId, quantity} = request.postDataJSON();
      const product = products.find(p => p.id === id)!;
      const unit = product.units?.find(u => u.id === unitId);
      writes.push({id, unitId, quantity});
      const index = lines.findIndex(row => row.productId === id && row.unitId === unitId);
      if (index >= 0) lines.splice(index, 1);
      if (quantity) lines.push({id: id + ':' + unitId, productId: id, unitId, quantity,
        product: {...product, unit: unit?.name ?? product.unit, price: unit?.price ?? product.price}});
      json = snapshot;
    } else if (path === '/commerce/cart' || path.startsWith('/commerce/cart/')) {
      if (request.method() !== 'GET') personalWrites.push(path);
      json = [{productId: 'product-0', quantity: 4, product: products[0]}];
    } else if (path === '/commerce/wishlist') json = [{productId: 'product-1'}];
    else if (path === '/commerce/profile') json = {id: 'member', name: 'Thành viên', email: 'test@example.test'};
    else if (path === '/products') json = products;
    else if (path.startsWith('/products/')) json = products.find(p => p.id === path.split('/').at(-1));
    else if (path === '/categories') json = [{id: 'snacks', name: 'Snack'}];
    await route.fulfill({status: json ? 200 : 404, json: json ?? {}});
  });
  await page.emulateMedia({reducedMotion: 'reduce'});
  return {writes, personalWrites, async setPhase(status: string, orderStatus = '', isMember = true) {
    Object.assign(phase, {status, orderStatus, isMember, version: phase.version + 1});
    // Use the app's real background-tab restoration path, without a page reload.
    await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pageshow')));
  }};
}

for (const width of [320, 390, 1440]) {
  test(`continue shopping from group room at ${width}px`, async ({page}) => {
    await page.setViewportSize({width, height: 900});
    const {writes, personalWrites} = await fixture(page);
    await page.goto('/group-order/lunch');
    const cart = page.getByRole('region', {name: 'Giỏ hàng của bạn'});
    await expect(cart).toBeVisible();
    const others = page.getByRole('region', {name: 'Giỏ hàng đồng nghiệp'});
    await expect(others).toBeVisible();
    const [mineBox, othersBox] = await Promise.all([cart.boundingBox(), others.boundingBox()]);
    if (!mineBox || !othersBox) throw new Error('Expected both cart panels');
    if (width >= 901) {
      expect(mineBox.x + mineBox.width).toBeLessThan(othersBox.x);
      expect(Math.abs(mineBox.y - othersBox.y)).toBeLessThan(32);
    } else {
      expect(mineBox.y + mineBox.height).toBeLessThan(othersBox.y);
    }
    await expect(cart.getByText('Chọn sản phẩm', {exact: true})).toHaveCount(0);
    await expect(cart.getByRole('searchbox')).toHaveCount(0);
    const continueLink = page.getByRole('link', {name: 'Tiếp tục mua sắm', exact: true});
    await expect(continueLink).toHaveCount(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    if (process.env.CAPTURE_GROUP_AFTER) await page.screenshot({path: `/tmp/group-continue-after-${width}.png`});
    await continueLink.click();
    await expect(page).toHaveURL(/\/products$/);
    await page.getByRole('button', {name: /Thêm Khoai tây DOP vào giỏ nhóm/}).click();
    await expect.poll(() => writes.length).toBe(1);
    await page.getByRole('link', {name: 'DOP Mart — Trang chủ'}).click();
    await expect(page).toHaveURL(/\/$/);
    await page.getByRole('button', {name: /Thêm Bánh gạo DOP vào giỏ nhóm/}).first().click();
    await expect.poll(() => writes.length).toBe(2);
    if (width < 768) await page.getByRole('button', {name: 'Mở tìm kiếm sản phẩm'}).click();
    const search = page.getByRole('searchbox', {name: 'Tìm sản phẩm'});
    await search.fill('red bull');
    await page.locator('.commerce28-search-results').getByText('Red Bull Extra', {exact: true}).click();
    await expect(page).toHaveURL(/\/product\?id=product-2$/);
    await page.getByRole('radio', {name: /Lốc 6 lon/}).click();
    await page.getByRole('button', {name: 'Thêm vào giỏ nhóm', exact: true}).click();
    await expect.poll(() => writes).toEqual([
      {id: 'product-1', unitId: '', quantity: 1}, {id: 'product-0', unitId: '', quantity: 1},
      {id: 'product-2', unitId: 'six', quantity: 1},
    ]);
    expect(personalWrites).toEqual([]);
    await page.getByRole('link', {name: 'Xem giỏ nhóm', exact: true}).first().click();
    await expect(cart.getByText('Lốc 6 lon', {exact: true})).toBeVisible();
    await expect(cart.getByRole('group', {name: 'Số lượng Red Bull Extra'}).locator('output')).toHaveText('1');
  });
}

for(const width of [320,390,1440])test(`V1 header quick add uses the current group basket at ${width}px`,async({page})=>{
  await page.setViewportSize({width,height:900});
  const {writes,personalWrites}=await fixture(page);
  await page.goto('/group-order/lunch');
  await page.getByRole('link',{name:'Tiếp tục mua sắm'}).click();
  await expect(page.getByTestId('group-shopping-mode')).toHaveText('Đang mua cho nhóm');
  if(width<768)await page.getByRole('button',{name:'Mở tìm kiếm sản phẩm'}).click();
  await page.getByRole('searchbox',{name:'Tìm sản phẩm'}).fill('red bull');
  const row=page.locator('.v1-search-result-row').filter({hasText:'Red Bull Extra'});
  await expect(row.locator('.v1-search-unit')).toHaveText('Lon');
  await row.getByRole('button',{name:/\+ Thêm Red Bull Extra Lon vào giỏ nhóm/}).click();
  await expect.poll(()=>writes).toEqual([{id:'product-2',unitId:'can',quantity:1}]);
  expect(personalWrites).toEqual([]);
  await expect(row.getByRole('button',{name:/Đã thêm Red Bull Extra Lon vào giỏ nhóm/})).toBeVisible();
});

test('homepage link can leave the room directly, but confirmed members cannot resume group shopping', async ({page}) => {
  const accepted = await fixture(page);
  await page.goto('/group-order/lunch');
  await expect(page.getByRole('link', {name: 'Tiếp tục mua sắm'})).toBeVisible();
  await page.getByRole('link', {name: 'DOP Mart — Trang chủ'}).click();
  await page.getByRole('button', {name: /Thêm Bánh gạo DOP vào giỏ nhóm/}).first().click();
  await expect.poll(() => accepted.writes.length).toBe(1);

  const confirmed = await page.context().browser()!.newPage({baseURL: new URL(page.url()).origin});
  const locked = await fixture(confirmed, true);
  await confirmed.goto('/group-order/lunch');
  await expect(confirmed.getByRole('region', {name: 'Giỏ hàng của bạn'}).getByText('Đã chốt', {exact: true})).toBeVisible();
  await expect(confirmed.getByRole('link', {name: 'Tiếp tục mua sắm'})).toHaveCount(0);
  await confirmed.getByRole('link', {name: 'DOP Mart — Trang chủ'}).click();
  await confirmed.getByRole('button', {name: /Thêm Khoai tây DOP vào giỏ(?! nhóm)/}).first().click();
  await expect.poll(() => locked.personalWrites).toEqual(['/commerce/cart/product-1']);
  expect(locked.writes).toEqual([]);
  await confirmed.close();
});

for (const [width, terminal] of [[390, 'completed'], [1440, 'cancelled']] as const) {
  test(`group cart icon and badge follow the member lifecycle at ${width}px`, async ({page}) => {
    await page.setViewportSize({width, height: 900});
    const api = await fixture(page, false);
    const nav = width < 768 ? page.getByRole('navigation', {name: 'Điều hướng di động'}) : page.locator('.header-actions');
    const groupCart = (count: number) => nav.getByRole('link', {name: `Giỏ nhóm, ${count} sản phẩm`, exact: true});
    const badge = (count: number) => groupCart(count).locator('.badge-dot,.bnav-badge');
    const mode = page.getByTestId('group-shopping-mode');
    const personal = (name: string) => nav.getByRole('link', {name: `${name}, 4 sản phẩm`});

    await page.goto('/');
    await expect(personal('Giỏ hàng')).toBeVisible();
    await expect(groupCart(0)).toHaveCount(0);
    // Simulate a user opening their invite on this same window.
    await page.goto('/group-order/lunch');
    await expect(groupCart(0)).toBeVisible();
    await expect(badge(0)).toHaveCount(0);
    await page.getByRole('link', {name: 'DOP Mart — Trang chủ'}).click();
    await expect(mode).toHaveText('Đang mua cho nhóm');

    const add = page.getByRole('button', {name: /Thêm Khoai tây DOP vào giỏ nhóm/}).first();
    await add.click();
    await expect(badge(1)).toHaveText('1');
    await expect(groupCart(1)).toHaveAttribute('href', '/group-order/lunch');
    await expect(personal('Giỏ cá nhân')).toBeVisible();
    await page.getByRole('button', {name: 'Xóa Khoai tây DOP khỏi giỏ'}).first().click();
    await expect(groupCart(0)).toBeVisible();
    await expect(badge(0)).toHaveCount(0);
    await add.click();
    await expect(badge(1)).toHaveText('1');
    expect(api.personalWrites).toEqual([]);
    if (process.env.CAPTURE_LIFECYCLE_FIXED) {
      await mode.scrollIntoViewIfNeeded();
      await page.screenshot({path: `/tmp/dop-group-open-${width}.png`});
    }

    await api.setPhase('LOCKED');
    await expect(groupCart(1)).toBeVisible();
    await expect(mode).toHaveText('Chưa thể thêm món vào nhóm');
    await api.setPhase('ORDERED', 'shipping');
    await expect.poll(() => page.evaluate(() => !!document.querySelector('[data-shopping-group]'))).toBe(true);
    await expect(groupCart(1)).toBeVisible();
    await api.setPhase('ORDERED', terminal);
    await expect(groupCart(1)).toHaveCount(0);
    await expect(personal('Giỏ hàng')).toBeVisible();
    await expect(mode).toHaveCount(0);
    await page.reload();
    await expect(personal('Giỏ hàng')).toBeVisible();
    await expect(mode).toHaveCount(0);
    if (process.env.CAPTURE_LIFECYCLE_FIXED) await page.screenshot({path: `/tmp/dop-group-ended-after-${width}.png`});
    await page.getByRole('button', {name: /Thêm Khoai tây DOP vào giỏ(?! nhóm)/}).first().click();
    await expect.poll(() => api.personalWrites).toEqual(['/commerce/cart/product-1']);
    expect(api.writes).toHaveLength(3);
  });
}

test('refresh clears a persisted group shopping target once the group expires', async ({page}) => {
  await fixture(page);
  await page.route('**/api/commerce/group-orders/invite/lunch', route => route.fulfill({
    status: 200, json: {id: 'group-1', inviteCode: 'lunch', isMember: true, status: 'EXPIRED'},
  }));
  // Recover old clients whose group code was removed without clearing their shopping target.
  await page.addInitScript(() => localStorage.setItem('dop_group_shopping_v1',
    JSON.stringify({code: '', mode: 'group', target: 'lunch'})));
  await page.goto('/');
  await expect(page.getByRole('link', {name: 'Giỏ hàng, 4 sản phẩm'})).toBeVisible();
  await expect(page.getByTestId('group-shopping-mode')).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => localStorage.getItem('dop_group_shopping_v1'))).toBeNull();
});


test('sticky signal and shopping destinations agree on mobile', async ({page}) => {
  await page.setViewportSize({width:390,height:780});
  const {writes,personalWrites} = await fixture(page);
  const signal = page.locator('.group-signal');
  await page.goto('/group-order/lunch');
  await page.getByRole('link',{name:'Tiếp tục mua sắm',exact:true}).click();
  await expect(signal).toHaveAttribute('data-state','ready');
  await page.evaluate(() => scrollTo(0,300));
  await expect.poll(async () => {
    const [bar,header] = await Promise.all([
      signal.boundingBox(), page.locator('.site-header').boundingBox(),
    ]);
    return !!bar && !!header && bar.y >= header.y + header.height - 1 && bar.y < 115;
  }).toBe(true);
  await page.goto('/deals');
  // Mobile Deals uses the canonical bottom navigation; the duplicate header cart was intentionally removed.
  const dealsGroup=page.getByRole('navigation',{name:'Điều hướng di động'}).getByRole('link',{name:'Giỏ nhóm, 0 sản phẩm'});
  await expect(dealsGroup).toBeVisible();
  await dealsGroup.click();
  await expect(page).toHaveURL(/group-order\/lunch$/);
  await page.getByRole('link',{name:'Tiếp tục mua sắm',exact:true}).click();
  await page.goto('/account?tab=wishlist');
  await expect(signal).toHaveAttribute('data-state','ready');
  await page.getByRole('button',{name:'Chọn món',exact:true}).click();
  await page.getByRole('checkbox',{name:'Chọn Khoai tây DOP'}).check();
  await page.getByRole('button',{name:'Thêm vào giỏ nhóm',exact:true}).click();
  await expect.poll(() => writes.length).toBe(1);
  expect(personalWrites).toEqual([]);
  const feedback = page.locator('.customer212-feedback');
  await expect(feedback).toContainText('1 món vào giỏ nhóm');
  await expect(feedback.getByRole('link',{name:'Xem giỏ nhóm'})).toHaveAttribute('href','/group-order/lunch');
  await page.getByRole('button',{name:'Mua cá nhân',exact:true}).click();
  await expect(signal).toHaveCount(0);
  await page.getByRole('checkbox',{name:'Chọn Khoai tây DOP'}).check();
  await page.getByRole('button',{name:'Thêm vào giỏ cá nhân',exact:true}).click();
  await expect.poll(() => personalWrites.length).toBe(1);
  expect(writes).toHaveLength(1);
});

test('carts, checkout and group history follow the Storefront content edges', async ({page}) => {
  test.setTimeout(90000);
  await fixture(page);
  const contentEdges = (selector: string, inner = false) => page.locator(selector).first().evaluate((el, usePadding) => {
    const box = el.getBoundingClientRect();
    const style = getComputedStyle(el);
    return {
      left: box.left + (usePadding ? parseFloat(style.paddingLeft) : 0),
      right: box.right - (usePadding ? parseFloat(style.paddingRight) : 0),
    };
  }, inner);
  for (const width of [320, 390, 768, 1440, 2048]) {
    await page.setViewportSize({width, height:900});
    await page.goto('/products');
    const reference = await contentEdges('#catalog-view > .container', true);
    await page.goto('/group-order/lunch');
    await expect(page.getByRole('region',{name:'Giỏ hàng đồng nghiệp'})).toBeVisible();
    const group = await contentEdges('.group-studio .gs-overview');
    await page.goto('/group-orders');
    const history = await contentEdges('#group-orders-view > .container', true);
    await page.goto('/cart');
    const cart = await contentEdges('#cart-view > .container', true);
    await page.goto('/checkout');
    const checkout = await contentEdges('#checkout-view > .container', true);
    for (const [name, edges] of Object.entries({group, history, cart, checkout})) {
      expect(Math.abs(edges.left-reference.left), name+' left at '+width).toBeLessThan(1);
      expect(Math.abs(edges.right-reference.right), name+' right at '+width).toBeLessThan(1);
    }
  }
});

test('Storefront page titles share typography and phone search shows the query', async ({page}) => {
  test.setTimeout(45000);
  await page.setViewportSize({width:1440,height:900});
  await fixture(page);
  const pageTitleStyle = () => page.locator('.storefront-content .commerce-page-title').first().evaluate(el => {
    const s = getComputedStyle(el);
    return [s.fontFamily, s.fontSize, s.fontWeight, s.lineHeight];
  });
  await page.goto('/products');
  const reference = await pageTitleStyle();
  for (const url of ['/product?id=product-0','/account?tab=wishlist','/orders','/group-order/lunch','/group-orders']) {
    await page.goto(url);
    await expect.poll(pageTitleStyle, {message:url}).toEqual(reference);
  }
  // The approved V1 overview and awning auth form have their own heading
  // hierarchy rather than impersonating the generic commerce page heading.
  for (const [url, name] of [['/account',/Tài khoản của tôi/], ['/login',/Đăng nhập/]] as const) {
    await page.goto(url);
    const heading = page.getByRole('heading', {level:1,name});
    await expect(heading).toBeVisible();
    await expect(page.getByRole('heading',{level:1})).toHaveCount(1);
    if(url==='/account')await expect(page.getByText(/Xin chào, Thành viên/)).toBeVisible();
    expect(await heading.evaluate(el => getComputedStyle(el).fontFamily)).toBe(reference[0]);
  }
  await page.setViewportSize({width:320,height:900});
  const query = 'Bánh gạo '.repeat(12).trim();
  await page.goto('/products?q='+encodeURIComponent(query));
  const title = page.getByRole('heading',{level:1,name:`Kết quả cho “${query}”`});
  const box = await title.boundingBox();
  expect(box?.width ?? 0).toBeGreaterThan(100);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.goto('/cart');
  await expect(page.getByRole('navigation',{name:'Tiến trình đặt hàng'}).locator('[aria-current="step"]')).toContainText('Giỏ hàng');
  await page.goto('/checkout');
  await expect(page.getByRole('navigation',{name:'Tiến trình đặt hàng'}).locator('[aria-current="step"]')).toContainText('Thanh toán');
});

test('wishlist controls fit the phone panel and recent-shelf heading can wrap', async ({ page }) => {
  await fixture(page);
  for (const width of [320, 390]) {
    await page.setViewportSize({width,height:850});
    await page.goto('/account?tab=payments');
    const heading = page.locator('.commerce218-page-heading');
    await expect(heading.getByRole('heading', {name:'Phương thức thanh toán'})).toBeVisible();
    expect(await heading.locator('h1').evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);

    await page.goto('/account?tab=wishlist');
    const panel = page.locator('.customer26-search-row.v1-wish-search-actions');
    const select = panel.getByRole('button', {name:'Chọn món',exact:true});
    await expect(select).toBeVisible();
    const bounds = (await panel.boundingBox())!;
    for (const button of [select, panel.getByRole('button', {name:'Làm mới'})]) {
      const box = (await button.boundingBox())!;
      expect(box.x + box.width).toBeLessThanOrEqual(bounds.x + bounds.width + 1);
      expect(box.height).toBeGreaterThanOrEqual(44);
    }
    const sort = page.getByRole('button', {name:'Sắp xếp yêu thích: Mới lưu'});
    await expect(sort).toBeVisible();
    expect(await sort.locator('span').evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
    await sort.click();
    await page.getByRole('option', {name:'Giá tăng'}).click();
    await expect(page.getByRole('button', {name:'Sắp xếp yêu thích: Giá tăng'})).toBeVisible();
    await select.click();
    await expect(panel.getByRole('button', {name:'Hủy chọn'})).toBeVisible();
    await page.goto('/product?id=product-1');
    await expect(page.locator('#pdp-view h1')).toContainText('Khoai tây DOP');
    await page.goto('/account');
    const recent = page.getByRole('heading', {name:'Sản phẩm đã xem gần đây'});
    await expect(recent).toBeVisible();
    expect(await recent.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
  }
});


test('logout is accessible in desktop account navigation and the mobile account menu and still signs out', async ({page}) => {
  await fixture(page);
  for (const width of [320, 1440]) {
    await page.setViewportSize({width,height:900});
    for (const tab of ['wishlist','vouchers','addresses','profile','payments']) {
      await page.goto('/account?tab='+tab);
      await expect(page.locator('#account-view .commerce-page-title')).toBeVisible();
      const logout = page.getByRole('button',{name:'Đăng xuất',exact:true});
      if (width >= 960) await expect(logout).toBeVisible();
      else await expect(logout).toHaveCount(0);
    }
    await page.goto('/account');
    const logout = page.getByRole('button',{name:'Đăng xuất',exact:true});
    if(width<960) {
      await expect(logout).toHaveCount(0);
      await page.getByRole('button',{name:'Menu tài khoản',exact:true}).click();
      await expect(page.getByRole('dialog',{name:'Menu tài khoản'})).toBeVisible();
    }
    await expect(logout).toBeVisible();
    const box = (await logout.boundingBox())!;
    expect(box.x + box.width).toBeLessThanOrEqual(width - 8);
    if(width<960)await page.getByRole('button',{name:'Đóng menu tài khoản'}).click();
  }
  await page.getByRole('button',{name:'Đăng xuất',exact:true}).click();
  await expect(page).toHaveURL(/\/login(?:\?|$)/);
  expect(await page.evaluate(()=>localStorage.getItem('dop_customer_access_token'))).toBeNull();
});


test('payment settings show one page title and keep the COD details', async ({page}) => {
  await fixture(page);
  for (const width of [320, 1440]) {
    await page.setViewportSize({width,height:900});
    await page.goto('/account?tab=payments');
    const account = page.locator('#account-view');
    await expect(account.getByRole('heading', {name:'Phương thức thanh toán',exact:true})).toHaveCount(1);
    await expect(account.getByRole('heading', {name:'Thanh toán',exact:true})).toHaveCount(0);
    await expect(account.getByText('Thanh toán khi nhận hàng (COD)',{exact:true})).toBeVisible();
    await expect(account.getByText('Không cần lưu thông tin thẻ.',{exact:true})).toBeVisible();
  }
});
