import { test, expect } from '@playwright/test';

test('shared states retain correct heading, icon and navigation at all project widths', async ({page}) => {
  test.setTimeout(90000);
  const cases = [
    {path:'/cart', title:'Giỏ hàng đang trống', level:2, variant:'empty', action:'Khám phá cửa hàng', href:'/products'},
    {path:'/checkout', title:'Chưa có sản phẩm để thanh toán', level:2, variant:'empty', action:'Về giỏ hàng', href:'/cart'},
    {path:'/account?tab=wishlist', title:'Chưa có món yêu thích', level:3, variant:'empty', action:'Khám phá sản phẩm', href:'/products'},
    {path:'/account?tab=vouchers', title:'Chưa có mã đã lưu', level:3, variant:'empty', action:'Xem ưu đãi', href:'/deals'},
    {path:'/product?id=unknown', title:'Không tìm thấy sản phẩm', level:1, variant:'search', action:'Khám phá cửa hàng', href:'/products'},
  ];
  for(const item of cases){
    await page.goto(item.path);
    const state=page.locator('.commerce29-state').filter({has:page.getByRole('heading',{name:item.title,exact:true})});
    await expect(state).toBeVisible();
    await expect(state).toHaveAttribute('data-state',item.variant);
    await expect(state.getByRole('heading',{name:item.title,level:item.level})).toBeVisible();
    await expect(state.locator('.commerce27-state-icon')).toHaveCSS('width','56px');
    await expect(state.getByRole('link',{name:item.action})).toHaveAttribute('href',item.href);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  }
  await page.goto('/products?q=v229-no-such-product');
  const missing=page.locator('.commerce29-state');
  await expect(missing).toBeVisible();
  await expect(missing).toHaveAttribute('data-state','search');
  await missing.getByRole('button',{name:'Xem toàn bộ sản phẩm'}).click();
  await expect(page.locator('.commerce-product-card').first()).toBeVisible();
});

test('regular and combo cards share the same visual metrics and keep the price action row',async({page})=>{
  test.setTimeout(90000);
  for(const width of [320,390,768,1024,1440,1920]){
    await page.setViewportSize({width,height:900});
    await page.goto('/');
    const regular=page.locator('#featured-shelf .commerce-product-card').first();
    const combo=page.locator('#combo-shelf .commerce-product-card').first();
    await expect(regular).toBeVisible();
    await expect(combo).toBeVisible();
    for(const card of [regular,combo]){
      const media=card.locator('.product-media'), title=card.locator('.product-title'), button=card.locator('.cart-add-btn');
      const size=(await media.boundingBox())!;
      expect(Math.abs(size.width-size.height)).toBeLessThan(2);
      await expect(media).toHaveCSS('background-color','rgb(245, 244, 240)');
      const titleMetrics=await title.evaluate(el=>{
        const style=getComputedStyle(el);
        return Math.abs(el.getBoundingClientRect().height-2*parseFloat(style.lineHeight));
      });
      expect(titleMetrics).toBeLessThan(1);
      expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      await expect(card.locator('.commerce219-quick-trigger')).toHaveCount(0);
    }
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  }
});

test('quantity limit takes precedence over transient added feedback',async({page})=>{
  await page.addInitScript(()=>localStorage.setItem('dop_v2_cart',JSON.stringify([{id:'p1',qty:98,stock:99,checked:true}])));
  await page.goto('/products?category=drinks');
  const card=page.locator('.commerce-product-card').filter({hasText:'Coca-Cola 330ml'}).first();
  const button=card.locator('.cart-add-btn');
  await button.click();
  await expect(button).toBeDisabled();
  await expect(button).not.toHaveClass(/\badded\b/);
  await expect(card.locator('.commerce218-card-status')).toHaveText('Đã đạt giới hạn');
  await expect(button).toHaveCSS('background-color','rgb(238, 236, 233)');
});
