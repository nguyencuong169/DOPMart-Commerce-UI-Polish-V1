import { test, expect } from '@playwright/test';

test('shared states retain correct heading, icon and navigation at all project widths', async ({page}) => {
  test.setTimeout(90000);
  const cases = [
    {path:'/cart', title:'Giỏ hàng đang trống', level:2, variant:'empty', action:'Khám phá cửa hàng', href:'/products'},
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
  await missing.getByRole('button',{name:'Xóa từ khóa'}).click();
  await expect(page.locator('.commerce-product-card').first()).toBeVisible();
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
