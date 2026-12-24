import { test, expect } from '@playwright/test';

test('shared states retain correct heading, icon and navigation at all project widths', async ({page}) => {
  test.setTimeout(90000);
  const cases = [
    {path:'/cart', title:'Giỏ hàng đang trống', level:2, variant:'empty', action:'Khám phá cửa hàng', href:'/products', icon:'42px'},
    {path:'/product?id=unknown', title:'Không tìm thấy sản phẩm', level:1, variant:'search', action:'Khám phá cửa hàng', href:'/products', icon:'56px'},
  ];
  for(const item of cases){
    await page.goto(item.path);
    const state=page.locator('.commerce29-state').filter({has:page.getByRole('heading',{name:item.title,exact:true})});
    await expect(state).toBeVisible();
    await expect(state).toHaveAttribute('data-state',item.variant);
    await expect(state.getByRole('heading',{name:item.title,level:item.level})).toBeVisible();
    await expect(state.locator('.commerce27-state-icon')).toHaveCSS('width',item.icon);
    await expect(state.getByRole('link',{name:item.action})).toHaveAttribute('href',item.href);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  }
  await page.goto('/products?q=v229-no-such-product');
  const missing=page.locator('.commerce29-state');
  await expect(missing).toBeVisible();
  await expect(missing).toHaveAttribute('data-state','search');
  await missing.getByRole('button',{name:'Xóa từ khóa'}).click();
  await expect(page.locator('.commerce-product-card').first()).toBeVisible();
});

test('an empty basket leaves out the checkout steps and is only called empty once it has been read', async ({page}) => {
  let answer: 'hold' | 'fail' | 'empty' = 'hold';
  let release = () => {};
  await page.addInitScript(() => localStorage.setItem('dop_customer_access_token', 'mock-browser-test'));
  await page.route('**/api/**', async route => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith('/commerce/cart')) {
      if (answer === 'hold') { await new Promise<void>(done => { release = done; }); return route.fulfill({ status: 503, json: {} }); }
      return answer === 'fail' ? route.fulfill({ status: 503, json: {} }) : route.fulfill({ json: [] });
    }
    return route.fulfill({ json: path.endsWith('/profile') ? { id: 'qa', name: 'Khánh Vy', email: 'preview@example.test' }
      : path.endsWith('/notifications') ? { items: [], unreadCount: 0 } : [] });
  });
  await page.goto('/cart');
  const panel = page.locator('.cart-empty-panel');
  await expect(panel.getByRole('heading', { name: 'Đang tải giỏ hàng…' })).toBeVisible();
  release();
  await expect(panel.getByRole('heading', { name: 'Chưa tải được giỏ hàng' })).toBeVisible();
  answer = 'empty';
  await panel.getByRole('button', { name: 'Tải lại giỏ hàng' }).click();
  await expect(panel.getByRole('heading', { name: 'Giỏ hàng đang trống' })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Tiến trình đặt hàng' })).toHaveCount(0);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Giỏ hàng');
  const group = await page.locator('#cart-group-order').boundingBox();
  expect((await panel.boundingBox())!.y).toBeLessThan(group!.y);
});

test('regular and combo shelf cards have compact mobile names, whole-line desktop names and a 44px price action',async({page})=>{
  test.setTimeout(90000);
  for(const width of [320,390,768,1024,1440,1920]){
    await page.setViewportSize({width,height:900});
    await page.goto('/');
    const regular=page.locator('#best-shelf .commerce-product-card').first();
    const combo=page.locator('#combo-shelf .commerce-product-card').first();
    await expect(regular).toBeVisible();
    await expect(combo).toBeVisible();
    for(const card of [regular,combo]){
      const title=card.locator('.product-title'), button=card.locator('.cart-add-btn');
      if (width < 768) {
        await expect(title).toHaveCSS('clip-path','inset(50%)');
        expect((await title.boundingBox())!.height).toBeLessThanOrEqual(1);
      } else {
        const lines=await title.evaluate(el=>el.getBoundingClientRect().height/parseFloat(getComputedStyle(el).lineHeight));
        expect(Math.abs(lines-Math.round(lines))).toBeLessThan(0.05);
        expect(Math.round(lines)).toBeLessThanOrEqual(2);
      }
      expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      await expect(card.locator('.commerce219-quick-trigger')).toHaveCount(0);
    }
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  }
});
