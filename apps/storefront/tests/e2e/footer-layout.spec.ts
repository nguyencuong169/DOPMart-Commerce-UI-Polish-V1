import { test, expect, type Page } from '@playwright/test';

async function assertFooterAtEnd(page:Page) {
  const footer=page.locator('.site-footer.commerce-footer');
  await expect(footer).toHaveCSS('position','static');
  await expect.poll(async()=>page.evaluate(()=>{
    // The footer must be reachable above fixed mobile navigation and purchase controls.
    window.scrollTo({top:document.documentElement.scrollHeight,behavior:'instant'});
    const footer=document.querySelector('.site-footer')!.getBoundingClientRect();
    const fixed=Array.from(document.querySelectorAll('.mobile-bnav,.purchase-mobile-rail'))
      .filter(el=>getComputedStyle(el).position==='fixed'&&el.getBoundingClientRect().height>0)
      .map(el=>el.getBoundingClientRect().top);
    return Math.abs(footer.bottom-Math.min(innerHeight,...fixed));
  })).toBeLessThanOrEqual(2);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
}

test('normal-flow footer meets the viewport edge on short and long routes',async({page})=>{
  test.setTimeout(180000);
  for(const width of [320,390,768,1024,1440,1920]){
    await page.setViewportSize({width,height:1100});
    for(const route of ['/cart','/checkout','/orders?order=unknown','/account?tab=wishlist','/login','/product?id=unknown','/products?q=unmatchedquery','/deals','/']){
      await page.goto(route);
      await expect(page.locator('.storefront-content > *').first()).toBeVisible();
      if(route.startsWith('/product?'))await expect(page.getByRole('heading',{name:'Không tìm thấy sản phẩm'})).toBeVisible();
      await assertFooterAtEnd(page);
    }
  }
});

test('bottom reserve follows purchase rail visibility and viewport changes',async({page})=>{
  await page.setViewportSize({width:390,height:850});
  await page.goto('/product?id=p1');
  await expect(page.getByRole('heading',{name:'Coca-Cola 330ml',exact:true})).toBeVisible();
  await assertFooterAtEnd(page);
  await page.getByRole('button',{name:'Thêm vào giỏ',exact:true}).click();
  await page.goto('/cart');
  await expect(page.locator('.cart25-row')).toHaveCount(1);
  await assertFooterAtEnd(page);
  await page.locator('.cart25-trash').click();
  await expect(page.locator('.cart25-row')).toHaveCount(0);
  await assertFooterAtEnd(page);
  await page.setViewportSize({width:1440,height:1100});
  await assertFooterAtEnd(page);
});
