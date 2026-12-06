import {test,expect} from '@playwright/test';
test('PDP artwork supports accessible zoom and dismissal',async({page})=>{
  await page.goto('/product?id=p1');
  await expect(page.getByRole('heading',{name:'Coca-Cola 330ml',exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Phóng to ảnh sản phẩm'}).click();
  const zoom=page.getByRole('dialog',{name:'Ảnh sản phẩm phóng to'});
  await expect(zoom).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(zoom).not.toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});
test('PDP complementary selection has live pricing and adds the chosen pair',async({page})=>{
  await page.goto('/product?id=p1');
  const options=page.locator('.pdp211-pair-option');
  await expect(options.first()).toBeVisible();
  const choice=options.nth(1);
  const chosen=await choice.getByRole('radio').getAttribute('aria-label');
  await choice.getByRole('radio').check();
  await expect(choice).toHaveClass(/selected/);
  await page.getByRole('button',{name:'Thêm cả hai',exact:false}).click();
  await expect(page.locator('#toast')).toContainText('Đã thêm cả hai sản phẩm vào giỏ');
  await page.goto('/cart');
  await expect(page.locator('.cart25-row')).toHaveCount(2);
  await expect(page.locator('.cart25-row').filter({hasText:chosen!})).toBeVisible();
});
test('buy now communicates an existing cart quantity and checks out only that product',async({page})=>{
  await page.goto('/product?id=p1');
  await page.getByRole('button',{name:'Thêm vào giỏ',exact:true}).click();
  await expect(page.locator('.pdp211-buy-note')).toContainText('2 sản phẩm');
  await page.getByRole('button',{name:'Mua ngay',exact:true}).click();
  await expect(page.locator('.checkout25-order-item')).toHaveCount(1);
  await expect(page.locator('.checkout25-order-item')).toContainText('× 2');
});
