import { expect, test } from '@playwright/test';

const pack = {
  id: 'red', name: 'Red Bull test', price: 70700, oldPrice: null,
  unit: 'Lon 250ml', category: 'drinks', brand: 'DOP',
  imagePath: 'uploads/products/fixture/pack.webp', active: true,
  inventory: {quantity: 40}, units: [
    {id: 'single', name: 'Lon 250ml', multiplier: 1, price: 12500, imagePath: 'uploads/products/fixture/single.webp', isDefault: true},
    {id: 'pack', name: 'Lốc 6 lon', multiplier: 6, price: 70700, imagePath: 'uploads/products/fixture/pack.webp', isDefault: false},
  ],
};

test.beforeEach(async ({page}) => {
  await page.addInitScript(() => localStorage.setItem('dop_customer_access_token', 'fixture-customer'));
  await page.route('**/api/**', async route => {
    const path = new URL(route.request().url()).pathname;
    const result = path === '/api/products' ? [pack]
      : path === '/api/products/red' ? pack
      : path === '/api/commerce/wishlist' ? [{productId: pack.id}]
      : path === '/api/commerce/profile' ? {id: 'customer', name: 'Người mua', email: 'fixture@example.test'}
      : [];
    await route.fulfill({json: result});
  });
  await page.route('**/uploads/products/fixture/**', route => route.fulfill({
    contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16"><rect width="16" height="16"/></svg>',
  }));
});

test('V1 saved product uses one unit for artwork, price, label and detail', async ({page}) => {
  await page.setViewportSize({width:1440,height:900});
  await page.goto('/account?tab=wishlist');
  const card = page.locator('.customer212-wish-card .product-card');
  await expect(card).toHaveCount(1);
  await expect(card).toContainText('12.500đ');
  await expect(card).toContainText('Lon 250ml');
  await expect(card).not.toContainText('70.700đ');
  await expect(card.locator('.product-media img')).toHaveAttribute('src', /\/single\.webp$/);
  await expect(card.locator('.product-title')).toHaveAttribute('href', /id=red&homeUnit=single/);
});

test('V1 invalid group invite is not a network error and can return to the join entry', async ({page}) => {
  await page.route('**/api/commerce/group-orders/invite/missing', route => route.fulfill({status:404,json:{message:'Not found'}}));
  await page.goto('/group-order/missing');
  await expect(page.getByRole('alert').filter({hasText:'Không tìm thấy nhóm'})).toBeVisible();
  await expect(page.getByRole('button',{name:'Thử lại',exact:true})).toHaveCount(0);
  await page.getByRole('link',{name:'Về Nhóm của tôi'}).click();
  await expect(page).toHaveURL(/\/group-orders#cart-group-order$/);
  await page.getByRole('button',{name:'Nhập mã mời',exact:true}).click();
  await expect(page.getByRole('textbox',{name:'Mã mời hoặc link nhóm'})).toBeFocused();
});

test('V1 temporary group loading error still offers a retry', async ({page}) => {
  let tries = 0;
  await page.route('**/api/commerce/group-orders/invite/temporary', route => {
    tries++;
    return route.fulfill({status:503,json:{message:'Unavailable'}});
  });
  await page.goto('/group-order/temporary');
  await expect(page.getByRole('alert').filter({hasText:'Không tải được nhóm'})).toBeVisible();
  await page.getByRole('button',{name:'Thử lại',exact:true}).click();
  await expect.poll(() => tries).toBeGreaterThanOrEqual(2);
});

test('V1 narrow Deals hero keeps two usable CTA and no redundant basket action', async ({page}) => {
  await page.setViewportSize({width:320,height:740});
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto('/deals');
  await page.locator('.deals-hero-visual img').evaluate((img:HTMLImageElement)=>img.decode());
  const hero=page.locator('.deals-hero-actions');
  await expect(hero.getByRole('button',{name:'Xem món giảm giá'})).toBeHidden();
  const links=hero.getByRole('link');
  await expect(links).toHaveCount(2);
  const a=(await links.nth(0).boundingBox())!, b=(await links.nth(1).boundingBox())!;
  expect(a.height).toBeGreaterThanOrEqual(43.5);expect(b.height).toBeGreaterThanOrEqual(43.5);
  const image=(await page.locator('.deals-hero-visual img').boundingBox())!;
  expect(a.y).toBeGreaterThanOrEqual(image.y+image.height-1);expect(a.width).toBeLessThanOrEqual(132);
  expect(Math.abs(a.y-b.y)).toBeLessThan(2);expect(a.x+a.width).toBeLessThan(b.x);
  await expect(page.locator('.v1-deals-list-cart')).toBeHidden();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('V1 narrow card shows the photo and accessible seller identity, keeps a named detail link, then opens at quantity one', async ({page}) => {
  await page.setViewportSize({width: 320, height: 760});
  await page.goto('/products?ui=v1');
  const card = page.locator('#catalog-results .commerce-product-card').first();
  const title = card.locator('.product-title');
  await expect(title).toContainText(pack.name);
  expect(await title.evaluate(el => el.clientWidth)).toBeLessThanOrEqual(1);
  await expect(title).toHaveCSS('clip-path', 'inset(50%)');
  await expect(card.getByRole('link')).toHaveCount(1);
  await expect(card.locator('.commerce-units-tag')).toBeVisible();
  await expect(card.locator('.v1-seller-chip')).toHaveCount(0);
  await expect(title).toHaveAttribute('aria-description','Gian hàng: DOP Mart');
  await card.locator('a.product-media').click();
  await expect(page.locator('.pdp25-mobile-basket').getByRole('button',{name:'Thêm vào giỏ',exact:true})).toBeVisible();
  await expect(page.locator('.pdp25-quantity-row')).toHaveCount(0);
  await expect(page.locator('.pdp211-mobile-price')).toContainText('1 món');
});

test('V1 pair subtotal follows the selected pack and changes back for a can', async ({page}) => {
  const snack = {...pack, id: 'snack', category: 'snacks', name: 'Bánh', unit: 'Gói', price: 12510, units: []};
  await page.route('**/api/products', route => route.fulfill({json: [pack, snack]}));
  const writes: {productId:string; unitId:string; quantity:number}[] = [];
  await page.route('**/api/commerce/cart/**', async route => {
    if (route.request().method() === 'PUT') {
      writes.push({ productId:new URL(route.request().url()).pathname.split('/').at(-1)!, ...route.request().postDataJSON() });
    }
    await route.fulfill({json:[]});
  });
  await page.route('**/api/commerce/cart', route => route.fulfill({json:writes.map(row => ({
    ...row, product: row.productId === pack.id ? pack : snack,
  }))}));
  await page.goto('/product?id=red&ui=v1');
  await page.getByRole('radio', {name: /Lốc 6 lon/}).click();
  const pair = page.getByRole('region', {name:'Gợi ý mua cùng'});
  await expect(pair.locator('.pdp211-pair-primary')).toContainText('Lốc 6 lon');
  await expect(pair.locator('.pdp211-pair-primary img')).toHaveAttribute('src', /\/pack\.webp$/);
  await expect(pair.locator('.pdp211-bundle-summary')).toContainText('83.210đ');
  await page.getByRole('radio', {name: /Lon 250ml/}).click();
  await expect(pair.locator('.pdp211-bundle-summary')).toContainText('25.010đ');
  await expect(pair.locator('.pdp211-pair-primary')).toContainText('Lon 250ml');
  await expect(pair.locator('.pdp211-pair-primary img')).toHaveAttribute('src', /\/single\.webp$/);
  await page.getByRole('radio', {name: /Lốc 6 lon/}).click();
  await pair.getByRole('button', {name:'Thêm cả hai'}).click();
  await expect.poll(() => writes).toEqual([
    {productId:'red',unitId:'pack',quantity:1,expectedQuantity:0},
    {productId:'snack',unitId:'',quantity:1,expectedQuantity:0},
  ]);
});

test('V1 wallet prevents selecting expired codes and keeps valid codes usable', async ({page}) => {
  await page.route('**/api/commerce/saved-vouchers', route => route.fulfill({
    json: [{promotionCode: 'OLD'}, {promotionCode: 'OK'}, {promotionCode: 'MISSING'}],
  }));
  await page.route('**/api/commerce/voucher-catalog', route => route.fulfill({
    json: {offers: [{code: 'OLD', status: 'expired',kind:'percent',value:10,minimum:50000,endsAt:'2020-01-01T00:00:00Z'}, {code: 'OK', status: 'available',kind:'percent',value:15,minimum:75000}, {code:'USED',status:'used',ownUses:1,saved:false}]},
  }));
  await page.goto('/account?tab=vouchers&ui=v1');
  await expect(page.getByRole('button', {name: 'Chọn mã OK'})).toBeEnabled();
  await page.getByRole('button',{name:'Hết hiệu lực (2)'}).click();
  const expired = page.locator('.customer212-voucher').filter({hasText: 'OLD'});
  await expect(expired).toContainText('Đã hết hạn');
  await expect(expired.getByRole('button', {name: /Chọn mã/})).toHaveCount(0);
  await expect(expired).toContainText('Giảm 10%');
  await expect(expired).toContainText('món nguyên giá từ 50.000đ');
  const missing=page.locator('.customer212-voucher').filter({hasText:'MISSING'});
  await expect(missing).toContainText('Chưa có thông tin mức giảm');
  await expect(missing.getByRole('button',{name:/Chọn mã/})).toHaveCount(0);
  await page.getByRole('button',{name:'Đã dùng (1)'}).click();
  await expect(page.locator('.customer212-voucher').filter({hasText:'USED'})).toBeVisible();
  await expect(page.getByRole('button',{name:'Chọn mã USED'})).toHaveCount(0);
  await page.getByRole('button',{name:'Khả dụng (1)'}).click();
  await expect(page.locator('.customer212-voucher').filter({hasText:'OK'})).toContainText('Giảm 15%');
  await expect(page.locator('.customer212-voucher').filter({hasText:'OK'})).toContainText('món nguyên giá từ 75.000đ');
  await expect(page.getByRole('button', {name: 'Chọn mã OK'})).toBeEnabled();
});

test('V1 recovers a joined room on a second device and distinguishes failure from an empty list', async ({page}) => {
  let attempts = 0;
  await page.route('**/api/commerce/group-orders/active', route => ++attempts === 1
    ? route.fulfill({status: 503, json: {}})
    : route.fulfill({json: [{id: 'g', inviteCode: 'tea', name: 'Trà chiều', status: 'OPEN', isOwner: false, memberCount: 2}]}));
  await page.goto('/group-orders?ui=v1');
  await expect(page.getByText('Chưa tải được danh sách nhóm')).toBeVisible();
  await expect(page.getByText('Chưa có nhóm đang hoạt động')).toHaveCount(0);
  await page.getByRole('button', {name: 'Thử lại'}).click();
  const room = page.getByRole('link', {name: /Trà chiều/});
  await expect(room).toContainText('Thành viên');
  await expect(room).toHaveAttribute('href', /group-order\/tea/);
});

test('V1 mobile detail updates exact selected unit and buys existing quantity without adding again', async ({page}) => {
  await page.setViewportSize({width:390,height:844});
  const rows=new Map<string,number>([['pack',1]]);
  const writes:{unitId:string;quantity:number;expectedQuantity:number}[]=[];
  await page.route('**/api/commerce/cart/red',async route=>{
    const {unitId,quantity,expectedQuantity}=route.request().postDataJSON();
    writes.push({unitId,quantity,expectedQuantity});
    if(quantity)rows.set(unitId,quantity);else rows.delete(unitId);
    await route.fulfill({json:{ok:true}});
  });
  await page.route('**/api/commerce/cart',route=>route.fulfill({json:[...rows].map(([unitId,quantity])=>{
    const unit=pack.units.find(u=>u.id===unitId)!;
    return {productId:pack.id,unitId,quantity,unitName:unit.name,unitPrice:unit.price,unitMultiplier:unit.multiplier,availableUnitStock:Math.floor(40/unit.multiplier),product:pack};
  })}));
  await page.goto('/product?id=red&homeUnit=single&ui=v1');
  const basket=page.locator('.pdp25-mobile-basket'), output=basket.locator('output');
  const add=basket.getByRole('button',{name:'Thêm vào giỏ',exact:true});
  const plus=basket.getByRole('button',{name:'Tăng số lượng trong giỏ'});
  const minus=basket.getByRole('button',{name:'Giảm số lượng trong giỏ'});
  await expect(add).toBeVisible();
  await expect(page.locator('.pdp25-quantity-row')).toHaveCount(0);
  await expect(page.getByRole('button',{name:'Thông tin sản phẩm'})).toHaveAttribute('aria-expanded','false');
  await page.getByRole('button',{name:'Thông tin sản phẩm'}).click();
  await expect(page.locator('#pdp25-detail-content')).toBeVisible();
  await add.click();await expect(output).toHaveText('1');
  await plus.click();await expect(output).toHaveText('2');
  await minus.click();await expect(output).toHaveText('1');
  await minus.click();await expect(add).toBeVisible();
  await expect(page.getByRole('radio',{name:/Lốc 6 lon/})).toBeVisible();
  await page.getByRole('radio',{name:/Lốc 6 lon/}).click();
  await expect(output).toHaveText('1');
  await expect(page.locator('.pdp211-mobile-price')).toContainText('70.700đ');
  const before=writes.length;
  await page.getByRole('button',{name:'Mua ngay',exact:true}).click();
  await expect(page).toHaveURL(/checkout/);
  expect(writes).toHaveLength(before);
  expect(writes).toEqual([{unitId:'single',quantity:1,expectedQuantity:0},{unitId:'single',quantity:2,expectedQuantity:1},{unitId:'single',quantity:1,expectedQuantity:2},{unitId:'single',quantity:0,expectedQuantity:1}]);
  expect(rows.get('pack')).toBe(1);
});

for (const width of [320,359,360,390,430]) {
  test('V1 mobile detail compact disclosure, balanced rail and stage favorite '+width, async ({page}) => {
    await page.setViewportSize({width,height:844});
    let saved=true, quantity=0;
    const mutations:string[]=[];
    await page.route('**/api/commerce/wishlist',r=>r.fulfill({json:saved?[{productId:pack.id}]:[]}));
    await page.route('**/api/commerce/wishlist/red',async r=>{
      mutations.push(r.request().method());
      saved=r.request().method()==='PUT';
      await r.fulfill({json:{ok:true}});
    });
    await page.route('**/api/commerce/cart',r=>r.fulfill({json:quantity?[{
      productId:pack.id,unitId:'single',quantity,unitName:'Lon 250ml',unitPrice:12500,
      unitMultiplier:1,availableUnitStock:40,product:pack
    }]:[]}));
    await page.route('**/api/commerce/cart/red',r=>{
      quantity=r.request().postDataJSON().quantity;
      return r.fulfill({json:{ok:true}});
    });
    await page.goto('/product?id=red&homeUnit=single&ui=v1');
    const stage=page.locator('.pdp25-stage'), rail=page.locator('.pdp25-actions.purchase-mobile-rail');
    const heart=page.getByRole('button',{name:'Yêu thích '+pack.name,exact:true});
    const disclosure=page.getByRole('button',{name:'Thông tin sản phẩm'});
    await expect(heart).toHaveCount(1);
    await expect(stage.locator('.pdp25-stage-favorite')).toBeVisible();
    await expect(rail.locator('.pdp25-favorite')).toHaveCount(0);
    const art=(await stage.boundingBox())!, h=(await heart.boundingBox())!;
    const stock=stage.locator('.pdp25-stage-stock');
    await expect(stock).toHaveText('Còn hàng');
    await expect(page.locator('.pdp25-info .pdp25-stock')).toHaveCount(0);
    const st=(await stock.boundingBox())!, zoom=(await stage.locator('.pdp211-zoom').boundingBox())!;
    expect(st.x-art.x).toBeLessThanOrEqual(16);
    expect(st.x+st.width).toBeLessThan(zoom.x);
    expect(Math.abs(st.y+st.height/2-zoom.y-zoom.height/2)).toBeLessThanOrEqual(2);
    const title=(await page.locator('.pdp25-info h1').boundingBox())!;
    const price=(await page.locator('.pdp211-price-panel').boundingBox())!;
    expect(title.x+title.width).toBeLessThanOrEqual(price.x+1);
    expect(Math.abs(price.x+price.width-art.x-art.width)).toBeLessThanOrEqual(16);
    expect(h.width).toBeGreaterThanOrEqual(44);
    expect(h.height).toBeGreaterThanOrEqual(44);
    expect(art.x+art.width-h.x-h.width).toBeLessThanOrEqual(16);
    expect(h.y-art.y).toBeLessThanOrEqual(16);
    await expect(heart).toHaveAttribute('aria-pressed','true');
    await heart.click();await expect(heart).toHaveAttribute('aria-pressed','false');
    const feedback=page.locator('.commerce27-toast.toast-msg.show');
    await expect(feedback).toBeVisible();
    await expect(feedback).toHaveCSS('background-color','rgb(255, 255, 255)');
    await expect.poll(async()=>{
      const box=await feedback.boundingBox(), dock=await rail.boundingBox();
      return !!box && !!dock && box.y>h.y+h.height && box.y+box.height<=dock.y+1;
    }).toBe(true);
    // A toast must not hijack the relocated favorite or either purchase action.
    await heart.click();await expect(heart).toHaveAttribute('aria-pressed','true');
    expect(mutations).toEqual(['DELETE','PUT']);
    await expect(disclosure).toHaveAttribute('aria-expanded','false');
    const closed=(await page.locator('.pdp25-details').boundingBox())!;
    expect(closed.height).toBeLessThanOrEqual(48);
    await disclosure.click();await expect(page.locator('#pdp25-detail-content')).toBeVisible();
    await disclosure.click();await expect(page.locator('#pdp25-detail-content')).toBeHidden();
    const add=rail.getByRole('button',{name:'Thêm vào giỏ',exact:true});
    const buy=rail.getByRole('button',{name:'Mua ngay',exact:true});
    await expect(add.locator('svg')).toBeVisible();
    const icon=(await add.locator('svg').boundingBox())!;
    expect(icon.width).toBeGreaterThanOrEqual(16);
    expect(icon.height).toBeGreaterThanOrEqual(16);
    const a=(await add.boundingBox())!, b=(await buy.boundingBox())!;
    expect(a.height).toBe(44);expect(b.height).toBe(44);
    await expect(add).toHaveCSS('background-clip','content-box');
    const disk=await add.evaluate(el=>{
      const css=getComputedStyle(el);
      return el.getBoundingClientRect().width-parseFloat(css.paddingInlineStart)-parseFloat(css.paddingInlineEnd);
    });
    expect(disk).toBeCloseTo(44,0);
    await add.click();
    const stepper=rail.locator('.purchase-quantity');
    await expect(stepper.locator('output')).toHaveText('1');
    const q=(await stepper.boundingBox())!, b2=(await buy.boundingBox())!;
    expect(q.height).toBe(a.height);
    expect(disk).toBeCloseTo(await stepper.locator('button').last().evaluate(el=>parseFloat(getComputedStyle(el,'::before').width)),0);
    expect(Math.abs(q.width-b2.width)).toBeLessThanOrEqual(1);
    const plus=(await stepper.getByRole('button').last().boundingBox())!;
    const count=(await stepper.locator('output').boundingBox())!;
    expect(Math.abs(plus.x+plus.width-q.x-q.width)).toBeLessThanOrEqual(1);
    expect(Math.abs(count.x+count.width/2-q.x-q.width/2)).toBeLessThanOrEqual(1);
    expect(Math.abs((a.x+a.width/2)-(q.x+q.width/2))).toBeLessThanOrEqual(1);
    expect(Math.abs(b.x-b2.x)).toBeLessThanOrEqual(1);
    for(const btn of await stepper.getByRole('button').all()){
      const box=(await btn.boundingBox())!;
      expect(box.height).toBeGreaterThanOrEqual(44);
      expect(box.width).toBeGreaterThanOrEqual(44);
    }
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
    if(width===390){
      await page.setViewportSize({width:1440,height:900});
      await expect(stage.locator('.pdp25-stage-favorite')).toBeVisible();
      await expect(rail.locator('.pdp25-favorite')).toHaveCount(0);
      await expect(page.getByRole('button',{name:'Yêu thích '+pack.name,exact:true})).toHaveCount(1);
    }
  });
}

for(const width of [320,390,430]){
 test('V1 closed seller detail gives no purchasable quote and preserves removal '+width,async({page})=>{
  await page.setViewportSize({width,height:844});
  let open=false, quantity=0;
  const offer=()=>({...pack,partnerStoreId:'seller-qa',partnerStore:{id:'seller-qa',name:'Gian hàng QA',selfFulfilled:true,isOpenNow:open}});
  const writes:number[]=[];
  await page.route('**/api/products',r=>r.fulfill({json:[offer()]}));
  await page.route('**/api/products/red',r=>r.fulfill({json:offer()}));
  await page.route('**/api/commerce/cart',r=>r.fulfill({json:quantity?[{
    productId:pack.id,unitId:'single',quantity,unitName:'Lon 250ml',unitPrice:12500,
    unitMultiplier:1,availableUnitStock:40,product:offer()
  }]:[]}));
  await page.route('**/api/commerce/cart/red',r=>{
    quantity=r.request().postDataJSON().quantity;writes.push(quantity);
    return r.fulfill({json:{ok:true}});
  });
  await page.goto('/product?id=red&homeUnit=single&ui=v1');
  const rail=page.locator('.pdp211-mobile-price').first(), basket=page.locator('.pdp25-mobile-basket');
  const buy=page.getByRole('button',{name:'Mua ngay',exact:true});
  const add=basket.getByRole('button',{name:'Thêm vào giỏ',exact:true});
  await expect(rail.locator('span')).toHaveText('Gian hàng chưa nhận đơn');
  await expect(rail.locator('strong')).toHaveText('—');
  await expect(add).toBeDisabled();
  await expect(buy).toBeDisabled();
  expect(writes).toEqual([]);
  quantity=2;
  await page.reload();
  await expect(basket.locator('output')).toHaveText('2');
  await expect(rail.locator('span')).toHaveText('Gian hàng chưa nhận đơn');
  await expect(rail.locator('strong')).toHaveText('—');
  await expect(buy).toBeDisabled();
  await expect(basket.getByRole('button',{name:'Tăng số lượng trong giỏ'})).toBeDisabled();
  await basket.getByRole('button',{name:'Giảm số lượng trong giỏ'}).click();
  await expect(basket.locator('output')).toHaveText('1');
  expect(writes).toEqual([1]);
  open=true;
  await page.reload();
  await expect(rail.locator('span')).toHaveText('Trong giỏ · 1 món');
  await expect(rail.locator('strong')).toHaveText('12.500đ');
  await expect(buy).toBeEnabled();
  await expect(basket.getByRole('button',{name:'Tăng số lượng trong giỏ'})).toBeEnabled();
 });
}

test('V1 archived product cannot keep a stale detail CTA after refresh',async({page})=>{
 let archived=false;
 await page.route('**/api/products/red',route=>archived?route.fulfill({status:404,json:{}}):route.fulfill({json:pack}));
 await page.goto('/product?id=red&ui=v1');
 await expect(page.getByRole('button',{name:'Thêm vào giỏ',exact:true})).toBeVisible();
 archived=true;await page.reload();
 await expect(page.getByRole('heading',{name:'Không tìm thấy sản phẩm'})).toBeVisible();
 await expect(page.getByRole('button',{name:'Thêm vào giỏ',exact:true})).toHaveCount(0);
});

test('V1 image 404 shows a neutral accessible empty state and switching sale units recovers',async({page})=>{
 let missing=true;
 await page.route('**/uploads/products/fixture/single.webp*',route=>missing?route.fulfill({status:404,body:''}):route.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16"><rect width="16" height="16"/></svg>'}));
 await page.goto('/account?tab=wishlist&ui=v1');
 const card=page.locator('.customer212-wish-card .product-card');
 await expect(card.locator('.artwork-empty')).toBeVisible();
 await expect(card.locator('.product-media img')).toHaveCount(0);
 await card.locator('a.product-media').click();
 const stage=page.locator('.pdp25-stage');
 await expect(stage.locator('.artwork-empty')).toBeVisible();
 await page.getByRole('radio',{name:/Lốc 6 lon/}).click();
 await expect(stage.locator('img')).toHaveAttribute('src',/\/pack\.webp$/);
 await expect(stage.locator('img')).toHaveAttribute('data-loaded','true');
 missing=false;
 await page.getByRole('radio',{name:/Lon 250ml/}).click();
 await expect(stage.locator('img')).toHaveAttribute('src',/\/single\.webp$/);
 await expect(stage.locator('img')).toHaveAttribute('data-loaded','true');
 await expect(stage.locator('.artwork-empty')).toHaveCount(0);
});

test('V1 homepage catalog wishlist and recent shelf follow a replaced API image path after reload',async({page})=>{
 let replacement=false;
 const current=()=>{
  const imagePath='uploads/products/fixture/'+(replacement?'replacement.webp':'single.webp');
  return {...pack,price:12500,imagePath,homeShelf:'new',isNew:true,units:pack.units.map(u=>u.id==='single'?{...u,imagePath}:u)};
 };
 await page.route('**/api/products',route=>route.fulfill({json:[current()]}));
 await page.route('**/api/products/red',route=>route.fulfill({json:current()}));
 await page.route('**/uploads/products/fixture/single.webp*',route=>route.fulfill({status:404,body:''}));
 const media=(scope:string)=>page.locator(scope+' .product-card').filter({hasText:pack.name}).first().locator('.product-media');
 for(const [path,scope] of [['/','section[aria-labelledby="new-heading"]'],['/products','#catalog-view'],['/account?tab=wishlist','.customer212-wish-card']]){
  await page.goto(path+(path.includes('?')?'&':'?')+'ui=v1');
  await media(scope).scrollIntoViewIfNeeded();
  await expect(media(scope).locator('.artwork-empty')).toBeVisible();
 }
 await page.goto('/product?id=red&homeUnit=single&ui=v1');
 await expect(page.locator('.pdp25-stage .artwork-empty')).toBeVisible();
 replacement=true;
 for(const [path,scope] of [['/','section[aria-labelledby="new-heading"]'],['/products','#catalog-view'],['/account?tab=wishlist','.customer212-wish-card']]){
  await page.goto(path+(path.includes('?')?'&':'?')+'ui=v1');
  const photo=media(scope).locator('img');
  await photo.scrollIntoViewIfNeeded();
  await expect(photo).toHaveAttribute('src',/\/replacement\.webp$/);
  await expect(photo).toHaveAttribute('data-loaded','true');
 }
 await page.goto('/account?ui=v1');
 const recent=page.locator('section[data-discovery="recent"]');
 const photo=recent.locator('.product-card').filter({hasText:pack.name}).locator('.product-media img');
 await photo.scrollIntoViewIfNeeded();
 await expect(photo).toHaveAttribute('src',/\/replacement\.webp$/);
 await expect(photo).toHaveAttribute('data-loaded','true');
});


for(const width of [320,390,1440])test('V1 PDP information and zoom keyboard focus '+width,async({page})=>{
  await page.setViewportSize({width,height:844});
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto('/product?id=red&ui=v1');
  const info=page.getByRole('button',{name:'Thông tin sản phẩm'});
  if(width<768){
    await expect(info).toHaveAttribute('aria-expanded','false');
    await info.focus();
    await page.keyboard.press('Enter');
    await expect(info).toHaveAttribute('aria-expanded','true');
    await expect(page.locator('#pdp25-detail-content')).toBeVisible();
    await page.keyboard.press('Space');
    await expect(info).toHaveAttribute('aria-expanded','false');
    await expect(info).toBeFocused();
  }
  const zoom=page.getByRole('button',{name:'Phóng to ảnh sản phẩm'});
  await zoom.focus();
  await page.keyboard.press('Enter');
  const dialog=page.getByRole('dialog',{name:'Ảnh sản phẩm phóng to'});
  const close=dialog.getByRole('button',{name:'Đóng ảnh'});
  await expect(dialog).toBeVisible();
  await expect(close).toBeFocused();
  await page.keyboard.press('Tab');
  expect(await page.evaluate(()=>document.activeElement===document.body||!!document.activeElement?.closest('dialog[open]'))).toBe(true);
  await page.keyboard.press('Shift+Tab');
  expect(await page.evaluate(()=>document.activeElement===document.body||!!document.activeElement?.closest('dialog[open]'))).toBe(true);
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(zoom).toBeFocused();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
});

for(const width of [390,1440])test('V1 wishlist Back restores exact product context and scroll '+width,async({page})=>{
  await page.setViewportSize({width,height:844});
  await page.emulateMedia({reducedMotion:'reduce'});
  const many=Array.from({length:30},(_,i)=>({...pack,id:'audit-wish-'+i,name:'Red Bull QA '+i}));
  await page.route('**/api/products',route=>route.fulfill({json:many}));
  await page.route('**/api/products/audit-wish-*',route=>route.fulfill({json:many.find(p=>route.request().url().split('/').at(-1)===p.id)}));
  await page.route('**/api/commerce/wishlist',route=>route.fulfill({json:many.map(p=>({productId:p.id}))}));
  await page.goto('/account?tab=wishlist&ui=v1');
  const cards=page.locator('.v1-wish-listing .product-card');
  await expect(cards).toHaveCount(many.length);
  const link=cards.last().locator('a.product-media');
  await link.scrollIntoViewIfNeeded();
  const scroll=await page.evaluate(()=>scrollY);
  expect(scroll).toBeGreaterThan(120);
  const id=new URL((await link.getAttribute('href'))!,page.url()).searchParams.get('id')!;
  await link.click();
  await expect(page).toHaveURL(url=>url.pathname==='/product'&&url.searchParams.get('id')===id);
  await page.goBack();
  await expect(page).toHaveURL(url=>url.pathname==='/account'&&url.searchParams.get('tab')==='wishlist');
  await expect(cards).toHaveCount(many.length);
  await expect.poll(()=>page.evaluate(saved=>Math.abs(scrollY-saved),scroll)).toBeLessThan(12);
  await expect(link).toBeInViewport();
  if(width===390)expect(await page.evaluate(()=>{
    const layout=document.querySelector<HTMLElement>('.storefront-layout')!,dock=document.querySelector<HTMLElement>('.mobile-bnav')!;
    return Math.round(parseFloat(getComputedStyle(layout).paddingBottom))>=Math.round(dock.getBoundingClientRect().height);
  })).toBe(true);
});

test('V1 account menu navigates all personal tabs and restores wishlist scroll on actual Back',async({page})=>{
  await page.setViewportSize({width:390,height:844});
  await page.emulateMedia({reducedMotion:'reduce'});
  const many=Array.from({length:24},(_,i)=>({...pack,id:'audit-wish-'+i,name:'Red Bull QA '+i}));
  await page.route('**/api/products',route=>route.fulfill({json:many}));
  await page.route('**/api/commerce/wishlist',route=>route.fulfill({json:many.map(p=>({productId:p.id}))}));
  await page.goto('/account?tab=wishlist&ui=v1');
  const cards=page.locator('.v1-wish-listing .product-card');
  await expect(cards).toHaveCount(many.length);
  const last=cards.last().locator('a.product-media');
  for(const [label,tab] of [['Tổng quan','overview'],['Mã ưu đãi','vouchers'],['Hồ sơ & cài đặt','profile']]){
    await last.scrollIntoViewIfNeeded();
    const scroll=await page.evaluate(()=>scrollY);
    expect(scroll).toBeGreaterThan(120);
    const menu=page.getByRole('button',{name:'Menu tài khoản',exact:true});
    await menu.click();
    const dialog=page.getByRole('dialog',{name:'Menu tài khoản'});
    await expect(dialog).toBeVisible();
    const link=dialog.getByRole('link',{name:label,exact:true});
    await link.click();
    await expect(page).toHaveURL(url=>url.pathname==='/account'&&(url.searchParams.get('tab')??'overview')===tab);
    await expect(dialog).toBeHidden();
    await expect.poll(()=>page.evaluate(()=>scrollY)).toBeLessThan(3);
    await page.goBack();
    await expect(page).toHaveURL(url=>url.pathname==='/account'&&url.searchParams.get('tab')==='wishlist');
    await expect(cards).toHaveCount(many.length);
    await expect.poll(()=>page.evaluate(saved=>Math.abs(scrollY-saved),scroll)).toBeLessThan(12);
  }
});

for(const width of [390,1440])test('V1 filtered catalog page two Back retains exact query and scroll '+width,async({page})=>{
  await page.setViewportSize({width,height:844});
  await page.emulateMedia({reducedMotion:'reduce'});
  const many=Array.from({length:50},(_,i)=>({...pack,id:'catalog-qa-'+i,name:'Red Bull QA '+i,price:12500+i*100}));
  await page.route('**/api/products',route=>route.fulfill({json:many}));
  await page.route('**/api/products/catalog-qa-*',route=>route.fulfill({json:many.find(p=>route.request().url().split('/').at(-1)===p.id)}));
  const query='/products?category=drinks&q=Red+Bull+QA&brand=DOP&sort=price-desc&page=2&ui=v1';
  await page.goto(query);
  const cards=page.locator('.catalog213-results .commerce-product-card');
  await expect(cards).toHaveCount(24);
  const link=cards.last().locator('a.product-media');
  await link.scrollIntoViewIfNeeded();
  const scroll=await page.evaluate(()=>scrollY),urlBefore=new URL(page.url());
  expect(scroll).toBeGreaterThan(120);
  const id=new URL((await link.getAttribute('href'))!,page.url()).searchParams.get('id')!;
  await link.click();
  await expect(page).toHaveURL(url=>url.pathname==='/product'&&url.searchParams.get('id')===id);
  await page.goBack();
  await expect(page).toHaveURL(url=>url.pathname==='/products'&&['category','q','brand','sort','page'].every(key=>url.searchParams.get(key)===urlBefore.searchParams.get(key)));
  await expect(cards).toHaveCount(24);
  await expect.poll(()=>page.evaluate(saved=>Math.abs(scrollY-saved),scroll)).toBeLessThan(12);
  await expect(link).toBeInViewport();
});

// D03 design rollout: keep the exact offer and native keyboard semantics, but
// put the V1 companion choices into the shared accessible UI primitive.
for (const width of [320,390,768,1440]) test('V1 PDP companion choice uses a radio group and preserves subtotal '+width,async({page})=>{
  const snack={...pack,id:'snack',category:'snacks',name:'Bánh QA',unit:'Gói',price:12510,units:[]};
  const other={...snack,id:'other',name:'Bánh thứ hai QA',price:15000};
  await page.route('**/api/products',r=>r.fulfill({json:[pack,snack,other]}));
  await page.setViewportSize({width,height:844});
  await page.goto('/product?id=red&ui=v1');
  await page.getByRole('radio',{name:/Lốc 6 lon/}).click();
  const pair=page.getByRole('region',{name:'Gợi ý mua cùng'});
  const group=pair.getByRole('radiogroup',{name:'Chọn món mua cùng'});
  await expect(group.getByRole('radio')).toHaveCount(2);
  await expect(group.locator('input')).toHaveCount(0);
  const first=group.getByRole('radio',{name:/Bánh QA/}),second=group.getByRole('radio',{name:/Bánh thứ hai QA/});
  await first.click();await expect(first).toHaveAttribute('aria-checked','true');
  await expect(pair.locator('.pdp211-bundle-total')).toHaveText('83.210đ');
  await first.press('ArrowDown');await expect(second).toBeFocused();await expect(second).toHaveAttribute('aria-checked','true');
  await expect(pair.locator('.pdp211-bundle-total')).toHaveText('85.700đ');
  await second.press('ArrowUp');await expect(first).toBeFocused();await expect(first).toHaveAttribute('aria-checked','true');
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
});
for(const width of [768,1440])test('V1 PDP desktop main card has one semantic column divider '+width,async({page})=>{
  await page.setViewportSize({width,height:900});await page.goto('/product?id=red&ui=v1');
  const gallery=page.locator('.pdp211-gallery');await expect(gallery).toBeVisible();
  const d=await gallery.evaluate(el=>{const s=getComputedStyle(el,'::after');return {content:s.content,width:s.borderInlineEndWidth,style:s.borderInlineEndStyle,color:s.borderInlineEndColor,token:getComputedStyle(el).getPropertyValue('--border-subtle').trim()}});
  expect(d.content).not.toBe('none');expect(d.width).toBe('1px');expect(d.style).toBe('solid');
  // CSS variables may compute to different serialized representations;
  // resolve via an actual temporary element on the same surface.
  const token=await gallery.evaluate(el=>{const p=document.createElement('span');p.style.color='var(--border-subtle)';el.append(p);const value=getComputedStyle(p).color;p.remove();return value;});
  expect(d.color).toBe(token);
});

test('V1 PDP companion keyboard skips a fully allocated sale unit',async({page})=>{
  const make=(id:string,name:string,price:number)=>({...pack,id,name,price,category:'snacks',unit:'Gói',units:[],inventory:{quantity:40}});
  const first=make('first','Bánh A QA',12000),blocked=make('blocked','Bánh B QA',13000),last=make('last','Bánh C QA',14000);
  await page.route('**/api/products',r=>r.fulfill({json:[pack,first,blocked,last]}));
  await page.route('**/api/commerce/cart',r=>r.fulfill({json:[{productId:blocked.id,unitId:'',quantity:40,unitPrice:blocked.price,product:blocked}]}));
  await page.setViewportSize({width:390,height:844});await page.goto('/product?id=red&ui=v1');
  const group=page.getByRole('radiogroup',{name:'Chọn món mua cùng'});
  const a=group.getByRole('radio',{name:/Bánh A QA/}),b=group.getByRole('radio',{name:/Bánh B QA/}),c=group.getByRole('radio',{name:/Bánh C QA/});
  await expect(b).toBeDisabled();await a.click();await expect(a).toHaveAttribute('aria-checked','true');
  await a.press('ArrowDown');await expect(c).toBeFocused();await expect(c).toHaveAttribute('aria-checked','true');await expect(b).toHaveAttribute('aria-checked','false');
});
