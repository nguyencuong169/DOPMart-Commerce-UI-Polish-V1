import { expect, test } from '@playwright/test';

const missing='/missing/'+ 'ABC0123456789'.repeat(40)+'/%3Cscript%3E';
const placeholder='Tên món, thương hiệu';
for (const width of [320,390,1440]) {
  test(`V1 long missing URL preserves recovery controls and can expand safely at ${width}px`, async ({page})=>{
    await page.route('**/api/**',route=>route.fulfill({json:[]}));
    await page.setViewportSize({width,height:844});
    await page.goto(missing+'?ui=v1&private=qa-query-not-for-display');
    const main=page.locator('#not-found-view');
    const path=main.locator('.v1-not-found-path');
    const toggle=main.getByRole('button',{name:'Xem đường dẫn đầy đủ'});
    await expect(main.getByRole('heading',{name:'Không tìm thấy trang này'})).toBeVisible();
    await expect(toggle).toHaveAttribute('aria-expanded','false');
    expect((await path.innerText()).length).toBeLessThanOrEqual(80);
    await expect(main.getByLabel('Tìm nhanh sản phẩm')).toHaveAttribute('placeholder',placeholder);
    const inputBox=await main.getByLabel('Tìm nhanh sản phẩm').boundingBox();
    const toggleBox=await toggle.boundingBox();
    expect(Math.abs(inputBox!.x-toggleBox!.x)).toBeLessThanOrEqual(1);
    const home=main.getByRole('link',{name:'Về trang chủ'}),catalog=main.getByRole('link',{name:'Tất cả sản phẩm'});
    for(const control of [home,catalog]) {
      const box=await control.boundingBox();expect(box).not.toBeNull();
      expect(box!.y+box!.height).toBeLessThanOrEqual(width<768?770:844);
    }
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
    await toggle.focus();await page.keyboard.press('Enter');
    await expect(main.getByRole('button',{name:'Thu gọn đường dẫn'})).toHaveAttribute('aria-expanded','true');
    await expect(path).toHaveText(missing);
    await expect(main).not.toContainText('qa-query-not-for-display');
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
    await page.keyboard.press('Enter');await expect(toggle).toBeFocused();
    await expect(toggle).toHaveAttribute('aria-expanded','false');
    await main.getByLabel('Tìm nhanh sản phẩm').fill('  Red Bull 250ml  ');
    await main.getByRole('button',{name:'Tìm món',exact:true}).click();
    await expect(page).toHaveURL(url=>url.pathname==='/products'&&url.searchParams.get('q')==='Red Bull 250ml');
    await page.goBack();await expect(toggle).toHaveAttribute('aria-expanded','false');
  });
}

const designs = ['ai-snack-finder','smart-recovery','missing-snack','lac-quay'] as const;
for (const theme of designs) for (const width of [320,390,1440]) {
  test(`V1 404 configured ${theme} recovers at ${width}px`, async ({page})=>{
    await page.route('**/api/**', route=>route.fulfill({json:[]}));
    await page.route('**/api/storefront/settings', route=>route.fulfill({json:{notFoundDesign:theme}}));
    await page.setViewportSize({width,height:width===320?640:width===390?844:900});
    await page.goto('/missing/snack?ui=v1');
    const main=page.locator('#not-found-view');
    await expect(main.locator('.v1-not-found-card')).toHaveAttribute('data-404-design',theme);
    await expect(main.getByRole('heading',{name:'Không tìm thấy trang này'})).toBeVisible();
    const art=main.locator('img');
    await expect.poll(()=>art.evaluate((img:HTMLImageElement)=>img.complete && img.naturalWidth>0)).toBe(true);
    for (const button of [main.getByRole('button',{name:'Tìm món'}),main.getByRole('link',{name:'Về trang chủ'}),main.getByRole('link',{name:'Tất cả sản phẩm'})]) {
      const box=await button.boundingBox();expect(box).not.toBeNull();expect(box!.height).toBeGreaterThanOrEqual(44);
      expect(box!.y+box!.height).toBeLessThanOrEqual(width===320?640:width===390?844:900);
    }
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
    await main.getByLabel('Tìm nhanh sản phẩm').fill('  Red Bull 250ml  ');
    await main.getByLabel('Tìm nhanh sản phẩm').press('Enter');
    await expect(page).toHaveURL(url=>url.pathname==='/products'&&url.searchParams.get('q')==='Red Bull 250ml');
  });
}
test('V1 404 defaults safely, then respects persisted selection and offline fallback', async ({page})=>{
  await page.route('**/api/**', route=>route.fulfill({json:[]}));
  await page.route('**/api/storefront/settings',route=>route.fulfill({json:{notFoundDesign:'invalid'}}));
  await page.goto('/missing/first?ui=v1');
  const card=page.locator('.v1-not-found-card');
  await expect(card).toHaveAttribute('data-404-design','lac-quay');
  await page.unroute('**/api/storefront/settings');
  await page.route('**/api/storefront/settings',route=>route.fulfill({json:{notFoundDesign:'missing-snack'}}));
  await page.reload();
  await expect(card).toHaveAttribute('data-404-design','missing-snack');
  await page.unroute('**/api/storefront/settings');
  await page.route('**/api/storefront/settings',route=>route.abort());
  await page.reload();
  await expect(card).toHaveAttribute('data-404-design','missing-snack');
  await page.locator('#not-found-view').getByRole('link',{name:'Về trang chủ'}).click();
  await expect(page).toHaveURL(url=>url.pathname==='/');
});
