import {test,expect} from '@playwright/test';

test('homepage uses one merchandising rail and does not overflow',async({page})=>{
  for(const width of [320,390,768,1024,1440,1920]){
    await page.setViewportSize({width,height:900});
    await page.goto('/');
    await expect(page.locator('#featured-shelf .commerce-product-card').first()).toBeVisible();
    const rail=await page.locator('#featured-shelf > .container').boundingBox();
    for(const selector of ['#categories-bar > .container','#combo-shelf > .container','#promo-banners > .container','.commerce213-about-wrap']){
      const box=await page.locator(selector).boundingBox();
      expect(Math.abs(box!.x-rail!.x)).toBeLessThan(1);
      expect(Math.abs(box!.width-rail!.width)).toBeLessThan(1);
    }
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
  }
});
test('catalog selection is solid red and keeps card geometry across category changes',async({page})=>{
  await page.goto('/products');
  const grid=page.locator('.catalog213-results > .product-grid');
  await expect(grid.locator('.commerce-product-card').first()).toBeVisible();
  const before=await grid.boundingBox();
  const beforeTop=await grid.evaluate(el=>el.getBoundingClientRect().top+window.scrollY);
  const category=page.locator('.catalog-sidebar:visible, .catalog-mobile-pills:visible').getByRole('button',{name:/Đồ uống/});
  await category.click();
  await expect(category).toHaveAttribute('aria-pressed','true');
  await expect(category).toHaveCSS('background-color','rgb(184, 45, 53)');
  await expect(category).toHaveCSS('color','rgb(255, 255, 255)');
  await expect(grid.locator('.commerce-product-card').first()).toBeVisible();
  const after=await grid.boundingBox();
  expect(Math.abs(before!.width-after!.width)).toBeLessThan(1);
  const afterTop=await grid.evaluate(el=>el.getBoundingClientRect().top+window.scrollY);
  expect(Math.abs(beforeTop-afterTop)).toBeLessThan(2);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
});
test('compact footer is keyboard accessible and mobile groups expand',async({page})=>{
  await page.goto('/');
  const footer=page.locator('.commerce-footer');
  if(page.viewportSize()!.width<960){
    await expect(footer.locator('details[open]')).toHaveCount(0);
    expect((await footer.boundingBox())!.height).toBeLessThan(350);
    await footer.getByText('Mua sắm',{exact:true}).click();
    await expect(footer.getByRole('link',{name:'Tất cả sản phẩm'})).toBeVisible();
    await footer.getByRole('link',{name:'Tất cả sản phẩm'}).click();
    await expect(page).toHaveURL(/\/products$/);
  }else{
    await expect(footer.locator('details[open]')).toHaveCount(3);
    expect((await footer.boundingBox())!.height).toBeLessThan(330);
  }
});
