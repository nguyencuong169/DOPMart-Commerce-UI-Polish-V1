import {test,expect} from '@playwright/test';

test('V2.23 homepage combos use valid catalog product routes and buying actions',async({page})=>{
  await page.goto('/');
  const cards=page.locator('#combo-shelf .commerce-product-card');
  await expect(cards).toHaveCount(4);
  const card=cards.first();
  const title=(await card.locator('.product-title').innerText()).trim();
  const href=await card.locator('.product-title').getAttribute('href');
  await card.locator('.cart-add-btn').click();
  await expect(card.locator('.commerce218-card-status')).toContainText('trong giỏ');
  await page.goto(href!);
  await expect(page.getByRole('heading',{name:title,exact:true})).toBeVisible();
  await page.goto('/cart');
  await expect(page.locator('.cart25-row')).toContainText(title);
});

test('V2.24 select complementary items and apply a budget in a responsive cart',async({page})=>{
  await page.goto('/product?id=p5');
  await page.getByRole('button',{name:'Thêm vào giỏ',exact:true}).click();
  await page.goto('/cart');
  const shelf=page.getByRole('region',{name:'Chọn món mua kèm'});
  await expect(shelf).toBeVisible();
  await shelf.getByRole('combobox',{name:'Ngân sách mỗi món'}).click();
  await page.getByRole('option',{name:'Đến 15.000đ',exact:true}).click();
  const items=shelf.locator('.commerce224-item');
  await expect(items.first()).toBeVisible();
  for (const item of await items.all()){
    const price=Number((await item.locator('.price-now').innerText()).replace(/[^0-9]/g,''));
    expect(price).toBeLessThanOrEqual(15000);
  }
  const select=items.first().locator('.commerce224-select');
  await select.click();
  await expect(select).toHaveAttribute('aria-pressed','true');
  await expect(shelf.locator('.commerce224-selection')).toContainText('Đã chọn 1 món');
  await shelf.getByRole('button',{name:'Thêm món đã chọn'}).click();
  await expect(shelf.getByRole('status')).toContainText('Đã thêm 1 món');
  await expect(page.locator('.cart25-row')).toHaveCount(2);
  for(const width of [320,390,768,1024,1440,1920]){
    await page.setViewportSize({width,height:900});
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  }
});
