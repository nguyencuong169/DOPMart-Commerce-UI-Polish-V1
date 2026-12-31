import { test, expect, type Page } from '@playwright/test';

async function assertFooterAtEnd(page:Page) {
  const footer=page.locator('.site-footer.commerce-footer');
  await expect(footer).toHaveCSS('position', /^(static|relative)$/);
  await expect.poll(async()=>page.evaluate(()=>{
    // The dark footer runs to the window edge, and its last line must clear the fixed mobile navigation and purchase controls.
    window.scrollTo({top:document.documentElement.scrollHeight,behavior:'instant'});
    const footerEl=document.querySelector('.site-footer')!;
    const footer=footerEl.getBoundingClientRect();
    const fixed=Array.from(document.querySelectorAll('.mobile-bnav,.purchase-mobile-rail'))
      .filter(el=>getComputedStyle(el).position==='fixed'&&el.getBoundingClientRect().height>0)
      .map(el=>el.getBoundingClientRect().top);
    const lastLine=Math.max(...Array.from(footerEl.querySelectorAll('*'))
      .filter(el=>!el.children.length&&el.textContent?.trim()&&el.checkVisibility({checkVisibilityCSS:true}))
      .map(el=>el.getBoundingClientRect().bottom));
    const clearance=Math.min(innerHeight,...fixed)-lastLine;
    return Math.abs(footer.bottom-innerHeight)+(clearance<0?99:0);
  })).toBeLessThanOrEqual(2);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
}

test('normal-flow footer meets the viewport edge on short and long routes',async({page})=>{
  test.setTimeout(180000);
  // Keep the unknown-product route in its not-found state even when the
  // storefront is served without an API.
  await page.route('**/api/products', route => route.fulfill({json:[]}));
  await page.route('**/api/products/unknown', route => route.fulfill({status:404,json:{}}));
  for(const width of [320,390,768,1024,1440,1920]){
    await page.setViewportSize({width,height:1100});
    for(const route of ['/cart','/checkout','/orders?order=unknown','/account?tab=wishlist','/login','/product?id=unknown','/products?q=unmatchedquery','/deals','/']){
      await page.goto(route);
      await expect(page.locator('.storefront-content > *').first()).toBeVisible();
      if(route.startsWith('/product?'))await expect(page.getByRole('heading',{name:'Không tìm thấy sản phẩm'})).toBeVisible();
      if(width<768) {
        if(route==='/') await expect(page.locator('.site-footer.commerce-footer .v1-mobile-footer-toggle')).toBeVisible();
        else await expect(page.locator('.site-footer.commerce-footer')).toBeHidden();
        await expect(page.locator('.mobile-bnav')).toBeVisible();
        expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
      } else await assertFooterAtEnd(page);
    }
  }
});
