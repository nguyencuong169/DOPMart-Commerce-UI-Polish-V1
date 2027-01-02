import { expect, test, type Page, type Locator } from '@playwright/test';
import {fileURLToPath} from 'node:url';

// Compare visible disks as well as the hit areas; CSS class names alone do
// not prove that the shared component renders at the same size.
async function commonStepperGeometry(stepper:Locator){
  await expect(stepper).toBeVisible();
  const expectedDisk=44;
  const actual=await stepper.evaluate(el=>({
    height:el.getBoundingClientRect().height,
    targets:Array.from(el.querySelectorAll('button')).map(b=>({
      w:b.getBoundingClientRect().width,h:b.getBoundingClientRect().height,
      disk:parseFloat(getComputedStyle(b,'::before').width),
      color:getComputedStyle(b,'::before').backgroundColor,
    })),
    track:getComputedStyle(el,'::before').backgroundColor,
  }));
  expect(actual.height).toBeCloseTo(44,0);
  expect(actual.targets).toHaveLength(2);
  for(const target of actual.targets){
    expect(target.w).toBeCloseTo(44,0);
    expect(target.h).toBeCloseTo(44,0);
    expect(target.disk).toBeCloseTo(expectedDisk,0);
  }
  expect(actual.targets[0].color).not.toBe(actual.targets[1].color);
  return actual;
}

const products = ['Bánh gạo DOP', 'Khoai tây DOP', 'Red Bull Extra'].map((name, i) => ({
  id: 'product-' + i, name, price: 15000, oldPrice: null, category: 'snacks', badge: '',
  isNew: true, isFeatured: false, desc: '', unit: 'Gói', brand: 'DOP', origin: '',
  shelfLife: '', calories: '', sugar: '', sodium: '', protein: '', inventory: {quantity: 30}, active: true,
  ...(i === 2 ? {units: [{id: 'can', name: 'Lon', multiplier: 1, price: 15000, isDefault: true},
    {id: 'six', name: 'Lốc 6 lon', multiplier: 6, price: 84000}]} : {}),
}));

async function fixture(page: Page, ready = false, copied = false) {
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
  const personal = [{productId:"product-0",unitId:"",quantity:4,product:products[0]}];
  if(copied) lines.push({id:"product-0",...personal[0]});
  const roomRows=()=>lines.map(row=>{
    const multiplier=row.product.units?.find(u=>u.id===row.unitId)?.multiplier??1;
    return {...row,unitMultiplier:multiplier,availableUnitStock:Math.floor(row.product.inventory.quantity/multiplier),
      product:{...row.product,inventory:{...row.product.inventory,reservedQuantity:0}}};
  });
  await page.route('**/api/**', async route => {
    const request = route.request();
    const path = new URL(request.url()).pathname.replace(/^\/api/, '');
    const snapshot = {id: 'group-1', inviteCode: 'lunch', name: 'Nhóm DOP', status: phase.status,
      order: phase.orderStatus ? {status: phase.orderStatus} : null,
      revision: phase.version + writes.length, expiresAt: new Date(Date.now() + 120000).toISOString(),
      ownerId: 'host', owner: {id: 'host', name: 'Trưởng nhóm'}, isOwner: false, isMember: phase.isMember,
      members: [{id: 'member', customerId: 'member', isMe: true, customer: {id: 'member', name: 'Thành viên'},
        items: roomRows(), readyAt: ready ? '2026-12-15T12:00:00Z' : null}], items: roomRows(), total: 0, itemCount: lines.length};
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
      if (request.method() !== 'GET') {
        personalWrites.push(path);
        if(copied){
          const id=path.split('/').at(-1)!;
          const {quantity,unitId}=request.postDataJSON();
          const index=personal.findIndex(row=>row.productId===id&&row.unitId===(unitId||''));
          if(index>=0)personal.splice(index,1);
          if(quantity)personal.push({productId:id,unitId:unitId||'',quantity,product:products.find(p=>p.id===id)!});
        }
      }
      json = personal;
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
    // V1 stacks full-width member tables at every viewport so their columns match.
    expect(mineBox.y + mineBox.height).toBeLessThan(othersBox.y);
    const ownPanel=await page.locator('.gs-sections > .gs-desk').boundingBox();
    expect(Math.abs(ownPanel!.width-othersBox.width)).toBeLessThanOrEqual(1);
    // Step 1 is physically contiguous: no independent shadow/card or exterior
    // gap separates the title, own table and colleague roster.
    const surface=await page.locator('.gs-v1-cart-room').evaluate(root=>{
      const head=root.querySelector<HTMLElement>('.gs-overview')!,body=root.querySelector<HTMLElement>('.gs-scroll')!;
      const mine=root.querySelector<HTMLElement>('.gs-sections > .gs-desk')!,others=root.querySelector<HTMLElement>('.gs-roster')!;
      return {gap:body.getBoundingClientRect().top-head.getBoundingClientRect().bottom,
              bodyTop:getComputedStyle(body).borderTopWidth,headBottom:getComputedStyle(head).borderBottomWidth,
              sectionGap:others.getBoundingClientRect().top-mine.getBoundingClientRect().bottom,
              sectionShadow:getComputedStyle(mine).boxShadow,rosterShadow:getComputedStyle(others).boxShadow,
              headColor:getComputedStyle(head).backgroundColor,bodyColor:getComputedStyle(body).backgroundColor};
    });
    expect(Math.abs(surface.gap)).toBeLessThanOrEqual(1);
    expect(Math.abs(surface.sectionGap)).toBeLessThanOrEqual(1);
    expect(surface.bodyTop).toBe('0px');expect(surface.headBottom).toBe('0px');
    expect(surface.sectionShadow).toBe('none');expect(surface.rosterShadow).toBe('none');
    expect(surface.headColor).toBe(surface.bodyColor);
    await expect(page.getByRole('region',{name:'Bước 1 · Giỏ hàng nhóm'})).toBeVisible();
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
  const artwork='uploads/products/fixture/red-bull.svg';
  await page.route('**/api/products',route=>route.fulfill({json:products.map(p=>p.id==='product-2'?{...p,imagePath:artwork,units:p.units?.map(u=>({...u,imagePath:artwork}))}:p)}));
  await page.route('**/uploads/products/fixture/red-bull.svg',route=>route.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="40" height="80"><rect width="40" height="80"/></svg>'}));
  await page.goto('/group-order/lunch');
  await page.getByRole('link',{name:'Tiếp tục mua sắm'}).click();
  await expect(page.getByTestId('group-shopping-mode')).toHaveText('Đang mua cho nhóm');
  if(width<768)await page.getByRole('button',{name:'Mở tìm kiếm sản phẩm'}).click();
  const input=page.getByRole('searchbox',{name:'Tìm sản phẩm'});
  await input.click();
  const row=page.locator('.v1-search-result-row').filter({hasText:'Red Bull Extra'});
  await expect(row.locator('.v1-search-unit')).toHaveText('Lon');
  const add=row.getByRole('button',{name:/\+ Thêm Red Bull Extra Lon vào giỏ nhóm/});
  const addDisk=await add.evaluate(el=>{
    const style=getComputedStyle(el),box=el.getBoundingClientRect();
    return {w:box.width,h:box.height,disk:box.width-parseFloat(style.paddingInlineStart)-parseFloat(style.paddingInlineEnd)};
  });
  expect(addDisk.w).toBeCloseTo(44,0); expect(addDisk.h).toBeCloseTo(44,0);
  await expect(add).toHaveCSS('background-clip','content-box');
  await add.click();
  await expect.poll(()=>writes).toEqual([{id:'product-2',unitId:'can',quantity:1}]);
  expect(personalWrites).toEqual([]);
  await expect(row.locator('.card-qty-value')).toHaveText('1');
  const geometry=await commonStepperGeometry(row.locator('.card-qty-stepper'));
  expect(addDisk.disk).toBeCloseTo(geometry.targets[1].disk,0);
  await input.fill('red bull');
  await row.getByRole('button',{name:/Tăng số lượng/}).click();
  await expect.poll(()=>writes).toEqual([{id:'product-2',unitId:'can',quantity:1},{id:'product-2',unitId:'can',quantity:2}]);
  expect(personalWrites).toEqual([]);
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
    const ordinaryDockHeight=width<768?(await nav.boundingBox())!.height:0;
    // Simulate a user opening their invite on this same window.
    await page.goto('/group-order/lunch');
    // The accessory has a separate group cart link and exact room management button.
    if (width < 768) {
      const management = nav.getByRole('button', {name: 'Menu đặt hàng nhóm', exact: true});
      await expect(management).toBeVisible();
      await expect(management).toHaveAttribute('aria-haspopup', 'dialog');
      await expect(management.locator('.bnav-badge')).toHaveCount(0);
      await expect(groupCart(0)).toBeVisible();
      await expect(badge(0)).toHaveCount(0);
      await management.click();
      await expect(page.locator('#mobile-group-menu')).toBeVisible();
      await page.getByRole('button', {name: 'Đóng menu đặt hàng nhóm'}).click();
    } else {
      await expect(groupCart(0)).toBeVisible();
      await expect(badge(0)).toHaveCount(0);
    }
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
    await expect(mode).toHaveCount(0);
    if (width < 768) {
      await expect(nav.locator('.bnav-group-accessory')).toHaveCount(0);
      await expect(nav).not.toHaveClass(/mobile-bnav--accessory/);
      await expect.poll(async()=>Math.abs((await nav.boundingBox())!.height-ordinaryDockHeight)).toBeLessThanOrEqual(1);
      await expect(personal('Giỏ hàng')).toBeVisible();
      const community = page.getByRole('button',{name:'Menu cộng đồng',exact:true});
      await community.click();
      const tracking = page.locator('#mobile-community-menu').getByRole('link',{name:'Theo dõi đơn nhóm',exact:true});
      await expect(tracking).toHaveAttribute('href','/group-order/lunch');
      await tracking.click();
      await expect(page).toHaveURL(/group-order\/lunch/);
      await expect(nav.locator('.bnav-group-accessory')).toHaveCount(0);
      await community.click();await expect(tracking).toHaveAttribute('aria-current','page');
      await page.getByRole('button',{name:'Đóng menu cộng đồng'}).click();
      await page.getByRole('link',{name:'DOP Mart — Trang chủ'}).click();
      await expect(mode).toHaveCount(0);
      await expect(nav.locator('.bnav-group-accessory')).toHaveCount(0);
      await page.reload();await expect(personal('Giỏ hàng')).toBeVisible();
      await community.click();await expect(tracking).toBeVisible();
      await page.getByRole('button',{name:'Đóng menu cộng đồng'}).click();
    } else {
      await expect(groupCart(1)).toBeVisible();
    }
    await api.setPhase('ORDERED', terminal);
    await expect(groupCart(1)).toHaveCount(0);
    await expect(personal('Giỏ hàng')).toBeVisible();
    await expect(mode).toHaveCount(0);
    if(width<768){
      await page.getByRole('button',{name:'Menu cộng đồng',exact:true}).click();
      await expect(page.locator('#mobile-community-menu').getByRole('link',{name:'Theo dõi đơn nhóm',exact:true})).toHaveCount(0);
      await page.getByRole('button',{name:'Đóng menu cộng đồng'}).click();
    }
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


test('bottom group signal and shopping destinations agree on mobile', async ({page}) => {
  await page.setViewportSize({width:390,height:780});
  const {writes,personalWrites} = await fixture(page);
  const signal = page.locator('.bnav-group-accessory[data-shopping-group]');
  await page.goto('/group-order/lunch');
  await page.getByRole('link',{name:'Tiếp tục mua sắm',exact:true}).click();
  await expect(signal).toHaveAttribute('data-state','ready');
  await page.evaluate(() => scrollTo(0,300));
  await expect.poll(async () => {
    const [bar,dock] = await Promise.all([
      signal.boundingBox(), page.locator('.mobile-bnav').boundingBox(),
    ]);
    return !!bar && !!dock && bar.y >= dock.y && bar.y+bar.height < dock.y+dock.height && dock.y+dock.height<=781;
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
    const heading = page.getByRole('heading', {name:'Hồ sơ & cài đặt',exact:true,level:1});
    await expect(heading).toBeVisible();
    expect(await heading.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);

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
    await expect(account.getByRole('heading', {name:'Hồ sơ & cài đặt',exact:true,level:1})).toHaveCount(1);
    await expect(account.locator('h1')).toHaveCount(1);
    await expect(account.getByRole('heading', {name:'Thanh toán',exact:true,level:2})).toHaveCount(1);
    await expect(account.getByText('Thanh toán khi nhận hàng (COD)',{exact:true})).toBeVisible();
    await expect(account.getByText('Không cần lưu thông tin thẻ.',{exact:true})).toBeVisible();
  }
});

for(const width of [320,390,1440])test(`V1 copied SKU stays independent and personal cart can edit during resync at ${width}px`,async({page},testInfo)=>{
  await page.setViewportSize({width,height:900});
  const {writes,personalWrites}=await fixture(page,false,true);
  await page.goto('/group-order/lunch');
  const room=page.getByRole('region',{name:'Giỏ hàng của bạn'});
  await expect(room.locator('.purchase-quantity output')).toHaveText('4');
  await room.getByRole('button',{name:/Tăng số lượng bánh gạo/i}).click();
  await expect(room.locator('.purchase-quantity output')).toHaveText('5');
  expect(personalWrites).toEqual([]);
  await page.screenshot({path:testInfo.outputPath('group-cart.png')});
  await page.getByRole('link',{name:'Tiếp tục mua sắm'}).click();
  const card=page.locator('.commerce-product-card').filter({has:page.getByRole('link',{name:/^Bánh gạo DOP/})}).first();
  await expect(card.locator('.card-qty-value')).toHaveText('5');
  for(const button of await card.locator('.card-qty-btn').all()){
    const rect=(await button.boundingBox())!;
    if(width<768)expect(rect.width).toBeGreaterThanOrEqual(44);
  }
  await page.locator('a[aria-label="Giỏ cá nhân, 4 sản phẩm"]:visible').first().click();
  await expect(page).toHaveURL(/\/cart$/);
  const personal=page.locator('#cart-view .purchase-quantity').first();
  await expect(personal.locator('output')).toHaveText('4');
  await expect(personal.getByRole('button',{name:/Tăng/})).toBeEnabled();
  let release:()=>void=()=>{};
  let started=false, lateReleased=false;
  const wait=new Promise<void>(resolve=>{release=resolve;});
  // Hold one background read open without delaying the mutation's fresh read.
  await page.route('**/api/commerce/cart',async route=>{
    if(!started){started=true;await wait;await route.fulfill({json:[{productId:'product-0',unitId:'',quantity:4,product:products[0]}]});lateReleased=true;return;}
    await route.fallback();
  });
  try {
    await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
    await expect.poll(()=>started).toBe(true);
    await expect(personal.getByRole('button',{name:/Tăng/})).toBeEnabled();
    await personal.getByRole('button',{name:/Tăng/}).click();
    await expect.poll(()=>personalWrites).toEqual(['/commerce/cart/product-0']);
    await expect(personal.locator('output')).toHaveText('5');
    await expect(page.getByText('Đang tải giỏ hàng…',{exact:true})).toHaveCount(0);
  }finally{release();}
  await expect.poll(()=>lateReleased).toBe(true);
  await expect(personal.getByRole('button',{name:/Tăng/})).toBeEnabled();
  await expect(personal.locator('output')).toHaveText('5');
  await personal.getByRole('button',{name:/Tăng/}).click();
  await expect(personal.locator('output')).toHaveText('6');
  await page.screenshot({path:testInfo.outputPath('personal-cart.png')});
  await page.getByRole('link',{name:'Tiếp tục mua sắm'}).click();
  await page.locator('a[aria-label="Giỏ nhóm, 5 sản phẩm"]:visible').first().click();
  await expect(room.locator('.purchase-quantity output')).toHaveText('5');
  expect(writes).toEqual([{id:'product-0',unitId:'',quantity:5}]);
});

const layoutProducts=[
  {id:'sku-07617',name:'Red Bull Extra',price:11200,unit:'Lon 250ml',imagePath:'uploads/products/sku-07617/packshot.webp'},
  {id:'sku-00058',name:'TH true MILK không đường',price:11500,unit:'Hộp 180ml',imagePath:'uploads/products/sku-00058/box.webp'},
  {id:'sku-00341',name:'Lotte Xylitol chanh bạc hà',price:30600,unit:'Hũ 55.1g',imagePath:'uploads/products/sku-00341/studio-product.webp'},
].map((p,i)=>({...p,active:true,category:i===2?'candy':'drinks',inventory:{quantity:99,availableQuantity:99}}));

for(const width of [320,390,430,768,1024,1440])test(`V1 group and personal cart shared information layout ${width}px`,async({page},testInfo)=>{
  await page.setViewportSize({width,height:900});
  await fixture(page);
  const own=layoutProducts.map((product,i)=>({id:'own-'+i,productId:product.id,unitId:'',unitMultiplier:1,quantity:[2,1,3][i],product}));
  const other=[{id:'other-0',productId:layoutProducts[1].id,unitId:'',unitMultiplier:1,quantity:2,product:layoutProducts[1]}];
  for(const p of layoutProducts)await page.route('**/'+p.imagePath+'*',route=>route.fulfill({path:fileURLToPath(new URL('../../../api/'+p.imagePath,import.meta.url))}));
  await page.route('**/api/products',route=>route.fulfill({json:layoutProducts}));
  await page.route('**/api/commerce/cart',route=>route.fulfill({json:own.map(i=>({...i,unitName:i.product.unit,unitPrice:i.product.price,availableUnitStock:99}))}));
  await page.route('**/api/commerce/group-orders/invite/lunch',route=>route.fulfill({json:{
    id:'group-1',inviteCode:'lunch',name:'Giờ nghỉ cùng team',status:'OPEN',revision:1,expiresAt:new Date(Date.now()+120000).toISOString(),
    ownerId:'member',owner:{id:'member',name:'Minh Anh'},isOwner:true,isMember:true,
    members:[{id:'member',customerId:'member',isMe:true,customer:{id:'member',name:'Minh Anh'},items:own,readyAt:null},
      {id:'other',customerId:'other',isMe:false,customer:{id:'other',name:'Hồng Nhung'},items:other,readyAt:'2026-12-15T12:00:00Z'}],
    items:[...own,...other],total:148700,itemCount:8,
  }}));
  await page.goto('/group-order/lunch?ui=v1');
  const group=page.getByRole('region',{name:'Giỏ hàng của bạn'});
  await expect(group.locator('.gs-line')).toHaveCount(3);
  await expect(group.locator('img.gs-photo[data-loaded]')).toHaveCount(3);
  if([390,1440].includes(width)){
    await group.locator('img').evaluateAll(async images=>{await Promise.all(images.map(i=>(i as HTMLImageElement).decode()));await new Promise<void>(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r())));});
    await page.screenshot({path:testInfo.outputPath('group-cart.png'),fullPage:true,animations:'disabled'});
    if(width===390)await page.screenshot({path:testInfo.outputPath('group-own-viewport.png'),animations:'disabled'});
  }
  const baseline=!!process.env.CART_LAYOUT_BASELINE;
  if(!baseline){
    await expect(group.locator('.gs-own-subtotal strong')).toHaveText('125.700đ');
    await expect(page.locator('.gs-colleague-subtotal')).toHaveText('23.000đ');
    await expect(page.locator('.gs-roster-total strong')).toHaveText('148.700đ');
    await expect(page.locator('.gs-roster .cart25-row .cart25-trash')).toHaveCount(0);
    const peerToggle=page.getByRole('button',{name:'Giỏ hàng của Hồng Nhung'});
    await expect(peerToggle).toHaveAttribute('aria-expanded','false');
    await expect(page.locator('.gs-roster .cart25-row')).toBeHidden();
    const ownToggle=group.getByRole('button',{name:/Giỏ hàng của bạn/});
    await expect(ownToggle).toHaveAttribute('aria-expanded','true');
    await ownToggle.click();await expect(group.locator('.gs-line').first()).toBeHidden();
    await ownToggle.click();await expect(group.locator('.gs-line').first()).toBeVisible();
    await peerToggle.click();await expect(page.locator('.gs-roster .cart25-row')).toBeVisible();
    await expect(page.locator('.gs-roster .purchase-quantity')).toHaveCount(0);
    if(width<768){
      await expect(page.locator('.gs-head').getByRole('button',{name:'Hủy nhóm',exact:true})).toBeHidden();
      await page.getByRole('button',{name:'Menu đặt hàng nhóm'}).click();
      const menu=page.getByRole('dialog',{name:'Đặt hàng nhóm'});
      await expect(menu.getByRole('button',{name:'Gia hạn 30 phút'})).toBeVisible();
      await expect(menu.getByRole('button',{name:'Hủy nhóm',exact:true})).toBeVisible();
      await menu.getByRole('button',{name:'Xóa thành viên'}).click();
      await expect(menu.getByRole('button',{name:'Xóa Hồng Nhung'})).toBeVisible();
      if(width===390)await page.screenshot({path:testInfo.outputPath('group-menu.png')});
      await page.keyboard.press('Escape');
    }else await expect(page.getByRole('button',{name:'Hủy nhóm',exact:true})).toBeVisible();
    const peerPhoto=(await page.locator('.gs-roster .cart25-image').boundingBox())!, ownPhoto=(await group.locator('.cart25-image').nth(1).boundingBox())!;
    expect(Math.abs(peerPhoto.height-ownPhoto.height)).toBeLessThanOrEqual(1);
    expect(Math.abs(peerPhoto.width-ownPhoto.width)).toBeLessThanOrEqual(1);
    if(width<768){
      const peerQty=(await page.locator('.gs-roster .gs-qty').boundingBox())!, mineQty=(await group.locator('.gs-qty').nth(1).boundingBox())!;
      expect(Math.abs(peerQty.width-mineQty.width)).toBeLessThanOrEqual(1);
      expect(Math.abs(peerQty.x-mineQty.x)).toBeLessThanOrEqual(1);
    }
    if([320,390,1440].includes(width)){
      await page.evaluate(()=>scrollTo(0,0));await page.waitForTimeout(200);
      await page.screenshot({path:testInfo.outputPath('group-expanded.png'),fullPage:true,animations:'disabled'});
      if(width===390){await peerToggle.scrollIntoViewIfNeeded();await page.screenshot({path:testInfo.outputPath('group-peer-viewport.png')});}
    }
    const btn=group.getByRole('button',{name:'Xác nhận chọn xong'});
    const area=(await group.boundingBox())!,action=(await btn.boundingBox())!;
    expect(action.width).toBeLessThan(area.width);expect(action.height).toBeGreaterThanOrEqual(44);
    for(const row of await group.locator('.gs-line').all()){
      await commonStepperGeometry(row.locator('.purchase-quantity'));
      const frame=(await row.boundingBox())!, photo=(await row.locator('.gs-photo-tile').boundingBox())!;
      const qty=(await row.locator('.gs-qty').boundingBox())!;
      await expect(row.locator('.cart25-trash')).toHaveCount(0);
      expect(photo.width).toBeGreaterThanOrEqual(width<768?70:64);
      expect(qty.x+qty.width).toBeLessThanOrEqual(frame.x+frame.width+1);
      if(width<768){
        const unit=(await row.locator('.cart25-unit-price').boundingBox())!,amount=(await row.locator('.cart25-line-total').boundingBox())!,rail=(await row.locator('.gs-calc-prices').boundingBox())!;
        const title=(await row.locator('.cart25-product-name').boundingBox())!, meta=(await row.locator('.gs-cart-copy-meta').boundingBox())!;
        expect(rail.x).toBeGreaterThanOrEqual(photo.x+photo.width-1);
        expect(Math.abs(rail.x-title.x)).toBeLessThanOrEqual(1);
        expect(rail.y).toBeGreaterThanOrEqual(qty.y+qty.height-1);
        expect(meta.x+meta.width).toBeLessThanOrEqual(qty.x+1);
        expect(Math.abs(meta.y+meta.height/2-qty.y-qty.height/2)).toBeLessThanOrEqual(2);
        expect(unit.x+unit.width).toBeLessThan(amount.x);
        expect(Math.abs(unit.y+unit.height/2-amount.y-amount.height/2)).toBeLessThanOrEqual(3);
        expect(amount.y).toBeGreaterThanOrEqual(qty.y+qty.height-1);
        expect(Math.abs(amount.x+amount.width-qty.x-qty.width)).toBeLessThanOrEqual(1);
        expect(Math.abs(amount.x+amount.width-rail.x-rail.width)).toBeLessThanOrEqual(1);
        expect(await row.locator('.cart25-image').evaluate(el=>getComputedStyle(el).backgroundColor)).toBe('rgba(0, 0, 0, 0)');
      }else{
        const price=(await row.locator('.gs-line-price').boundingBox())!;
        expect(price.x).toBeGreaterThanOrEqual(qty.x+qty.width-1);
      }
      expect(await row.evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(' ').length)).toBe(width<768?3:4);
    }
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  }
  await page.goto('/cart?ui=v1');
  await expect(page.locator('.cart25-row')).toHaveCount(3);
  await expect(page.locator('.cart25-image img[data-loaded]')).toHaveCount(3);
  if([390,1440].includes(width)){
    await page.locator('.cart25-image img').evaluateAll(async images=>{await Promise.all(images.map(i=>(i as HTMLImageElement).decode()));await new Promise<void>(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r())));});
    await page.screenshot({path:testInfo.outputPath('personal-cart.png'),fullPage:true,animations:'disabled'});
  }
  if(baseline)return;
  await expect(page.getByRole('heading',{name:'Giỏ cá nhân',exact:true,level:2})).toBeVisible();
  await expect(page.locator('.cart25-group-return')).toBeVisible();
  for(const row of await page.locator('.cart25-row').all()){
    await commonStepperGeometry(row.locator('.purchase-quantity'));
    const frame=(await row.boundingBox())!,photo=(await row.locator('.cart25-image').boundingBox())!;
    const qty=(await row.locator('.purchase-quantity').boundingBox())!,trash=(await row.locator('.cart25-trash').boundingBox())!;
    expect(photo.width).toBeGreaterThanOrEqual(width<768?70:64);
    expect(qty.x+qty.width).toBeLessThanOrEqual(frame.x+frame.width+1);
    if(width<768){
      const check=(await row.locator('.cart25-item-check').boundingBox())!;
      expect(check.width).toBeGreaterThanOrEqual(44);
      expect(trash.height).toBeGreaterThanOrEqual(44);
      expect(Math.abs(trash.x-check.x)).toBeLessThanOrEqual(1);
      expect(qty.x).toBeGreaterThanOrEqual(photo.x+photo.width-1);
      const priceRail=(await row.locator('.cart25-mobile-price').boundingBox())!, amount=(await row.locator('.cart25-mobile-price strong').boundingBox())!;
      expect(Math.abs(priceRail.x+priceRail.width-amount.x-amount.width)).toBeLessThanOrEqual(1);
    }
  }
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await page.locator('.cart25-group-return').click();
  await expect(group.locator('.gs-own-subtotal strong')).toHaveText('125.700đ');
});

for(const width of [320,1440])test(`V1 group smart cart edits each unit without touching personal basket at ${width}px`,async({page})=>{
  await page.setViewportSize({width,height:900});
  const {writes,personalWrites}=await fixture(page);
  await page.goto('/group-order/lunch');
  await page.getByRole('link',{name:'Tiếp tục mua sắm'}).click();
  await expect(page.getByTestId('group-shopping-mode')).toHaveText('Đang mua cho nhóm');
  const card=page.locator('#catalog-results .commerce-product-card').filter({hasText:'Red Bull Extra'});
  const rail=card.locator('.product-bottom'),dialog=card.getByRole('dialog',{name:/Chọn quy cách/});
  await rail.locator('.cart-add-btn').click();
  const can=dialog.locator('.card-unit-option').filter({hasText:'Lon'}).first();
  const pack=dialog.locator('.card-unit-option').filter({hasText:'Lốc 6 lon'});
  await can.getByRole('button',{name:/Thêm Lon/}).click();
  await expect(can.locator('output')).toHaveText('1');
  await pack.getByRole('button',{name:/Thêm Lốc 6 lon/}).click();
  await expect(pack.locator('output')).toHaveText('1');
  await expect(rail.locator('.card-unit-summary')).toHaveText('1 lon · 1 lốc 6');
  await pack.locator('.card-qty-btn').first().click();
  await expect(pack.locator('output')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(rail.locator('output')).toHaveText('1');
  expect(writes).toEqual([{id:'product-2',unitId:'can',quantity:1},{id:'product-2',unitId:'six',quantity:1},{id:'product-2',unitId:'six',quantity:0}]);
  expect(personalWrites).toEqual([]);
});


// Hypothetical high-value fixture (no API/DB mutations): the arithmetic and
// collapsed basket summaries must retain exact VND digits at every viewport.
for(const width of [320,390,430,768,1440])test(`V1 group cart exact large money and no overlap ${width}px`,async({page},testInfo)=>{
  await page.setViewportSize({width,height:900});
  await fixture(page);
  const products=layoutProducts.map((p,i)=>({...p,price:[100000,125000,500000000][i]}));
  const own=products.map((product,i)=>({id:'large-own-'+i,productId:product.id,unitId:'',unitMultiplier:1,quantity:[2,8,2][i],product}));
  const peerProduct={...products[2],price:1000000001};
  const other=[{id:'large-peer',productId:peerProduct.id,unitId:'',unitMultiplier:1,quantity:1,product:peerProduct}];
  for(const p of products)await page.route('**/'+p.imagePath+'*',route=>route.fulfill({path:fileURLToPath(new URL('../../../api/'+p.imagePath,import.meta.url))}));
  await page.route('**/api/products',route=>route.fulfill({json:products}));
  await page.route('**/api/commerce/group-orders/invite/lunch',route=>route.fulfill({json:{
    id:'group-1',inviteCode:'lunch',name:'Kiểm thử số tiền lớn',status:'OPEN',revision:1,expiresAt:new Date(Date.now()+120000).toISOString(),
    ownerId:'member',owner:{id:'member',name:'Minh Anh'},isOwner:true,isMember:true,
    members:[{id:'member',customerId:'member',isMe:true,customer:{id:'member',name:'Minh Anh'},items:own,readyAt:null},
      {id:'other',customerId:'other',isMe:false,customer:{id:'other',name:'Hồng Nhung'},items:other,readyAt:'2026-12-15T12:00:00Z'}],
    items:[...own,...other],total:2001200001,itemCount:13,
  }}));
  await page.goto('/group-order/lunch?ui=v1');
  const group=page.getByRole('region',{name:'Giỏ hàng của bạn'});
  await expect(group.locator('.cart25-unit-price')).toHaveText(['100.000đ','125.000đ','500.000.000đ']);
  await expect(group.locator('.cart25-line-total')).toHaveText(['200.000đ','1.000.000đ','1.000.000.000đ']);
  await expect(group.locator('.gs-own-subtotal strong')).toHaveText('1.001.200.000đ');
  await expect(page.locator('.gs-colleague-subtotal')).toHaveText('1.000.000.001đ');
  await expect(page.locator('.gs-roster-total strong')).toHaveText('2.001.200.001đ');
  await page.getByRole('button',{name:'Giỏ hàng của Hồng Nhung'}).click();
  await expect(page.locator('.gs-roster .cart25-line-total')).toHaveText('1.000.000.001đ');
  for(const row of await page.locator('.cart25-row.gs-line').all()){
    const rowRect=(await row.boundingBox())!;
    const elements=['.cart25-unit-price','.gs-qty','.cart25-line-total'];
    const bounds=await Promise.all(elements.map(x=>row.locator(x).boundingBox()));
    for(const b of bounds){
      expect(b).not.toBeNull();
      expect(b!.x).toBeGreaterThanOrEqual(rowRect.x-1);
      expect(b!.x+b!.width).toBeLessThanOrEqual(rowRect.x+rowRect.width+1);
    }
    for(let i=0;i<bounds.length;i++)for(let j=i+1;j<bounds.length;j++){
      const a=bounds[i]!,b=bounds[j]!;
      const overlap=Math.min(a.x+a.width,b.x+b.width)-Math.max(a.x,b.x)>1 && Math.min(a.y+a.height,b.y+b.height)-Math.max(a.y,b.y)>1;
      expect(overlap).toBe(false);
    }
    for(const money of await row.locator('.cart25-unit-price strong,.cart25-line-total').all()){
      expect(await money.evaluate(el=>{const range=document.createRange();range.selectNodeContents(el);const a=range.getBoundingClientRect(),b=el.getBoundingClientRect();return a.left>=b.left-1&&a.right<=b.right+1;})).toBe(true);
    }
    if(await row.locator('.purchase-quantity').count())await commonStepperGeometry(row.locator('.purchase-quantity'));
    if(width<768){
      await expect(row.getByRole('group',{name:'Thành tiền',exact:true})).toBeVisible();
      const rail=(await row.locator('.gs-calc-prices').boundingBox())!,image=(await row.locator('.cart25-image').boundingBox())!;
      expect(rail.x).toBeGreaterThanOrEqual(image.x+image.width-1);
      for(const b of bounds){expect(b!.x).toBeGreaterThanOrEqual(rail.x-1);expect(b!.x+b!.width).toBeLessThanOrEqual(rail.x+rail.width+1);}
      const qty=bounds[1]!,amount=bounds[2]!;
      expect(amount.y).toBeGreaterThanOrEqual(qty.y+qty.height-1);
      expect(Math.abs(amount.x+amount.width-qty.x-qty.width)).toBeLessThanOrEqual(1);
      const meta=(await row.locator('.gs-cart-copy-meta').boundingBox())!;
      expect(meta.x+meta.width).toBeLessThanOrEqual(qty.x+1);
      expect(Math.abs(meta.y+meta.height/2-qty.y-qty.height/2)).toBeLessThanOrEqual(2);
      if(Math.abs(bounds[0]!.y-amount.y)<4)expect(bounds[0]!.x+bounds[0]!.width).toBeLessThanOrEqual(amount.x+1);
      else expect(amount.y).toBeGreaterThanOrEqual(bounds[0]!.y+bounds[0]!.height-1);
    }
  }
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  if([320,390,1440].includes(width)){
    await page.evaluate(()=>scrollTo(0,0));await page.waitForTimeout(150);
    await page.screenshot({path:testInfo.outputPath('large-money.png'),animations:'disabled'});
    if(width<768){await page.locator('.gs-roster .cart25-row').scrollIntoViewIfNeeded();await page.screenshot({path:testInfo.outputPath('large-money-peer.png')});}
  }
});

test('V1 group shopping pauses immediately offline with no personal fallback',async({page})=>{
  await page.setViewportSize({width:1440,height:900});
  const {writes,personalWrites}=await fixture(page,false,true);
  await page.goto('/group-order/lunch?ui=v1');
  await page.getByRole('link',{name:'Tiếp tục mua sắm'}).click();
  const mode=page.getByTestId('group-shopping-mode');
  await expect(mode).toHaveText('Đang mua cho nhóm');
  const card=page.locator('.commerce-product-card').filter({has:page.getByRole('link',{name:/^Bánh gạo DOP/})}).first();
  await expect(card.locator('.card-qty-value')).toHaveText('4');
  await page.context().setOffline(true);
  await expect(mode).toHaveText('Chưa thể thêm món vào nhóm');
  expect(writes).toEqual([]);expect(personalWrites).toEqual([]);
  await page.context().setOffline(false);
  await expect(mode).toHaveText('Đang mua cho nhóm');
  await expect(card.locator('.card-qty-value')).toHaveText('4');
  expect(writes).toEqual([]);expect(personalWrites).toEqual([]);
});

for (const width of [320,390,1440]) test('V1 group quantity keeps member panels stationary '+width,async({page})=>{
  await page.setViewportSize({width,height:900});
  const {writes,personalWrites}=await fixture(page,false,true);
  // Keep the real write/readback paths, but make their delay visible to the browser.
  await page.route('**/api/commerce/group-orders/group-1/items/**',async r=>{
    await new Promise(resolve=>setTimeout(resolve,350));await r.fallback();
  });
  await page.goto('/group-order/lunch');
  const own=page.getByRole('region',{name:'Giỏ hàng của bạn'}), other=page.getByRole('region',{name:'Giỏ hàng đồng nghiệp'});
  const control=own.getByRole('button',{name:/Tăng số lượng bánh gạo/i});
  await expect(own.locator('.purchase-quantity output')).toHaveText('4',{timeout:20000});
  await expect(control).toBeEnabled({timeout:15000});await control.scrollIntoViewIfNeeded();await page.evaluate(()=>document.fonts.ready);
  await page.waitForTimeout(600);
  await expect(other).toBeVisible();
  await page.evaluate(()=>{
    const w=window as any;w.__cartPanelFrames=[];w.__cartPanelStop=false;
    const targets=['#gs-own-basket','[aria-label="Giỏ hàng của bạn"]','[aria-label="Giỏ hàng đồng nghiệp"]','.storefront-content','footer'];
    function take(){
      const values:Record<string,number[]>={};
      for(const sel of targets){const e=document.querySelector(sel);if(e){const r=e.getBoundingClientRect();values[sel]=[r.x,r.y+scrollY,r.width,r.height];}}
      w.__cartPanelFrames.push({values,scroll:scrollY,doc:document.documentElement.scrollHeight});
      if(!w.__cartPanelStop)requestAnimationFrame(take);
    }requestAnimationFrame(take);
  });
  await page.waitForTimeout(100);
  await control.click();await expect(own.locator('.purchase-quantity output')).toHaveText('5');
  await page.waitForTimeout(750);
  const frames=await page.evaluate(()=>{const w=window as any;w.__cartPanelStop=true;return w.__cartPanelFrames});
  const base=frames[0];
  expect(Object.keys(base.values)).toContain('#gs-own-basket');
  const changed:Record<string,number>={};
  for(const frame of frames){
    for(const [key,rect] of Object.entries(base.values) as [string,number[]][]){
      expect(frame.values[key],key+' disappeared').toBeDefined();
      const delta=Math.max(...rect.map((n,i)=>Math.abs(n-frame.values[key][i])));
      if(delta>1)changed[key]=Math.max(changed[key]||0,delta);
    }
    expect(Math.abs(frame.scroll-base.scroll)).toBeLessThanOrEqual(1);
  }
  expect(changed).toEqual({});
  expect(writes).toEqual([{id:'product-0',unitId:'',quantity:5}]);expect(personalWrites).toEqual([]);
});

// The actual room response carries physical inventory + selected unit multiplier.
// No catalogue refresh or personal-basket state is needed to bound room edits.
for(const width of [320,390,768,1440])test(`V1 GROUP-02 shared stock stepper ${width}px`,async({page})=>{
  await page.setViewportSize({width,height:900});
  const {personalWrites}=await fixture(page);
  let revision=10,single=1,ownPack=1,peerPack=1;
  const writes:{unitId:string;quantity:number;expectedQuantity:number}[]=[];
  const product={...products[2]!,inventory:{quantity:12,reservedQuantity:2}};
  const rows=()=> {
    const row=(id:string,unitId:string,quantity:number,multiplier:number,unit:string,price:number)=>({
      id,productId:product.id,unitId,resolvedUnitId:unitId,quantity,unitMultiplier:multiplier,availableUnitStock:Math.floor(10/multiplier),
      product:{...product,unit,price},
    });
    return {
      own:[row('own-single','can',single,1,'Lon',12000),row('own-pack','four',ownPack,4,'Lốc 4 lon',44000)].filter(r=>r.quantity),
      peer:[row('peer-pack','four',peerPack,4,'Lốc 4 lon',44000)].filter(r=>r.quantity),
    };
  };
  await page.route('**/api/commerce/group-orders/invite/lunch',route=>{
    const {own,peer}=rows();
    return route.fulfill({json:{id:'group-1',inviteCode:'lunch',name:'QA GROUP-02',status:'OPEN',revision,expiresAt:new Date(Date.now()+120000).toISOString(),
      ownerId:'member',owner:{id:'member',name:'Minh Anh'},isOwner:true,isMember:true,
      members:[{id:'member',customerId:'member',isMe:true,customer:{id:'member',name:'Minh Anh'},items:own,readyAt:null},
        {id:'peer',customerId:'peer',isMe:false,customer:{id:'peer',name:'Hồng Nhung'},items:peer,readyAt:null}],
      items:[...own,...peer],total:single*12000+(ownPack+peerPack)*44000,itemCount:single+ownPack+peerPack}});
  });
  await page.route('**/api/commerce/group-orders/group-1/items/*',route=>{
    const body=route.request().postDataJSON();
    writes.push(body);
    expect(body.expectedQuantity).toBe(body.unitId==='can'?single:ownPack);
    if(body.unitId==='can')single=body.quantity;else ownPack=body.quantity;
    expect(single+4*(ownPack+peerPack)).toBeLessThanOrEqual(10);
    revision++;
    return route.fulfill({json:{ok:true}});
  });
  await page.goto('/group-order/lunch?ui=v1');
  const room=page.getByRole('region',{name:'Giỏ hàng của bạn'});
  const pack=room.locator('.gs-line').filter({has:page.getByText('Lốc 4 lon',{exact:true})});
  const one=room.locator('.gs-line').filter({has:page.getByText('Lon',{exact:true})});
  const plus=(r:Locator)=>r.getByRole('button',{name:/^Tăng số lượng/});
  await expect(plus(pack)).toBeDisabled();
  await expect(pack.locator('.cart25-quantity-hint')).toHaveText('Giỏ nhóm đã đủ');
  await expect(pack.getByRole('group',{name:/Số lượng/})).toHaveAccessibleDescription('Giỏ nhóm đã đủ');
  await expect(plus(one)).toBeEnabled();
  expect(writes).toEqual([]);
  await plus(one).click();
  await expect(one.locator('output')).toHaveText('2');
  await expect(plus(one)).toBeDisabled();
  await expect(one.locator('.cart25-quantity-hint')).toBeVisible();
  await expect(plus(pack)).toBeDisabled();
  expect(writes).toEqual([{unitId:'can',quantity:2,expectedQuantity:1}]);
  const overlap=await one.evaluate(row=>{
    const r=row.getBoundingClientRect(), hint=row.querySelector('.cart25-quantity-hint')!.getBoundingClientRect();
    const price=row.querySelector('.cart25-line-total')!.getBoundingClientRect();
    return {inside:hint.left>=r.left-1&&hint.right<=r.right+1&&hint.bottom<=r.bottom+1,
      overlap:hint.left<price.right&&hint.right>price.left&&hint.top<price.bottom&&hint.bottom>price.top};
  });
  expect(overlap).toEqual({inside:true,overlap:false});
  peerPack=0;revision++;
  // The room subscribes to visibilitychange (not pageshow). Live SSE is
  // verified against the real backend separately; use the actual refresh path.
  await page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
  await expect(plus(pack)).toBeEnabled();
  await expect(plus(one)).toBeEnabled();
  await plus(pack).click();
  await expect(pack.locator('output')).toHaveText('2');
  await expect(plus(pack)).toBeDisabled();
  await expect(plus(one)).toBeDisabled();
  await one.getByRole('button',{name:/^Giảm số lượng/}).click();
  await expect(one.locator('output')).toHaveText('1');
  await expect(plus(one)).toBeEnabled();
  await expect(plus(pack)).toBeDisabled();
  await one.getByRole('button',{name:/^Xóa /}).click();
  await expect(one).toHaveCount(0);
  expect(personalWrites).toEqual([]);
  expect(writes.map(w=>[w.unitId,w.quantity])).toEqual([['can',2],['four',2],['can',1],['can',0]]);
});
