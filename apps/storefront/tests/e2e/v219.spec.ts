import {test,expect} from '@playwright/test';

test('quick purchase adds several products while preserving the catalog position',async({page})=>{
  await page.goto('/products?category=drinks');
  const card=page.locator('.commerce-product-card').filter({hasText:'Coca-Cola 330ml'}).first();
  const trigger=card.getByRole('button',{name:'Mua nhanh Coca-Cola 330ml'});
  await expect(trigger).toBeVisible();
  const grid=page.locator('.catalog213-results');
  const before=await grid.evaluate(el=>el.getBoundingClientRect().top+scrollY);
  await trigger.click();
  const quick=page.getByRole('dialog',{name:'Coca-Cola 330ml',exact:true});
  await expect(quick).toBeVisible();
  await quick.getByRole('button',{name:'Tăng số lượng mua nhanh'}).click();
  await expect(quick.locator('.commerce219-amount')).toContainText('30.000');
  await quick.getByRole('button',{name:'Thêm vào giỏ'}).click();
  await expect(quick.getByRole('status').filter({hasText:'Đã thêm 2 sản phẩm vào giỏ.'})).toBeVisible();
  await expect(quick.locator('.commerce219-in-cart')).toContainText('2');
  await page.keyboard.press('Escape');
  await expect(quick).toHaveCount(0);
  await expect(trigger).toBeFocused();
  await expect(card.locator('.commerce218-card-status')).toHaveText('2 trong giỏ');
  const after=await grid.evaluate(el=>el.getBoundingClientRect().top+scrollY);
  expect(Math.abs(before-after)).toBeLessThan(2);
  await expect(page).toHaveURL(/\/products\?category=drinks/);
});

test('buy now from quick purchase checks out only the selected product',async({page})=>{
  await page.addInitScript(()=>localStorage.setItem('dop_v2_cart',JSON.stringify([{id:'p2',qty:1,stock:99,checked:true}])));
  await page.goto('/products?category=drinks');
  await page.getByRole('button',{name:'Mua nhanh Coca-Cola 330ml'}).click();
  const quick=page.getByRole('dialog',{name:'Coca-Cola 330ml',exact:true});
  await expect(quick).toBeVisible();
  await quick.getByRole('button',{name:'Mua ngay',exact:true}).click();
  await expect(page).toHaveURL(/\/checkout/);
  await expect(page.locator('.checkout25-order-item')).toHaveCount(1);
  await expect(page.locator('.checkout25-order-item')).toContainText('Coca-Cola 330ml');
});

test('quick purchase is contained at 320px and respects the cart limit',async({page})=>{
  await page.setViewportSize({width:320,height:650});
  await page.addInitScript(()=>localStorage.setItem('dop_v2_cart',JSON.stringify([{id:'p1',qty:99,stock:99,checked:true}])));
  await page.goto('/products?category=drinks');
  await page.getByRole('button',{name:'Mua nhanh Coca-Cola 330ml'}).click();
  const quick=page.getByRole('dialog',{name:'Coca-Cola 330ml',exact:true});
  await expect(quick).toBeVisible();
  await expect(quick.getByRole('button',{name:'Thêm vào giỏ',exact:true})).toBeDisabled();
  await expect(quick.getByRole('button',{name:'Mua ngay',exact:true})).toBeEnabled();
  expect(await quick.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);
  const bbox=(await quick.boundingBox())!;
  expect(bbox.x).toBeGreaterThanOrEqual(0);
  expect(bbox.x+bbox.width).toBeLessThanOrEqual(320);
  await quick.getByRole('button',{name:'Đóng mua nhanh'}).click();
  await expect(quick).toHaveCount(0);
});
