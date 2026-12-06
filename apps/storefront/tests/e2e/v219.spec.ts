import {test,expect} from '@playwright/test';

// V2.28 replaces the card quick-view affordance with the existing direct PDP links.
test('product card stays clean and both image and name link to the product',async({page})=>{
  await page.goto('/products?category=drinks');
  const card=page.locator('.commerce-product-card').filter({hasText:'Coca-Cola 330ml'}).first();
  await expect(card).toBeVisible();
  await expect(card.locator('.commerce219-quick-trigger')).toHaveCount(0);
  await expect(card.getByRole('button',{name:/Mua nhanh/})).toHaveCount(0);
  await expect(card.locator('.product-title')).toHaveAttribute('href',/\/product.*id=p1/);
  await expect(card.locator('.product-media')).toHaveAttribute('href',/\/product.*id=p1/);
  await card.locator('.product-media').click();
  await expect(page.locator('#pdp-view')).toBeVisible();
  await expect(page.getByRole('heading',{name:'Coca-Cola 330ml',exact:true})).toBeVisible();
  await page.goBack();
  await card.locator('.product-title').click();
  await expect(page.locator('#pdp-view')).toBeVisible();
});

test('add from catalog still works without opening the product detail',async({page})=>{
  await page.goto('/products?category=drinks');
  const card=page.locator('.commerce-product-card').filter({hasText:'Coca-Cola 330ml'}).first();
  await card.getByRole('button',{name:'Thêm Coca-Cola 330ml vào giỏ'}).click();
  await expect(card.locator('.commerce218-card-status')).toHaveText('1 trong giỏ');
  await expect(page).toHaveURL(/\/products\?category=drinks/);
  await expect(card.getByRole('button',{name:'Yêu thích Coca-Cola 330ml'})).toBeVisible();
});

test('compact product card respects stock limit and remains navigable at 320px',async({page})=>{
  await page.setViewportSize({width:320,height:650});
  await page.addInitScript(()=>localStorage.setItem('dop_v2_cart',JSON.stringify([{id:'p1',qty:99,stock:99,checked:true}])));
  await page.goto('/products?category=drinks');
  const card=page.locator('.commerce-product-card').filter({hasText:'Coca-Cola 330ml'}).first();
  await expect(card.locator('.cart-add-btn')).toBeDisabled();
  await expect(card.locator('.commerce218-card-status')).toHaveText('Đã đạt giới hạn');
  await expect(card.locator('.commerce219-quick-trigger')).toHaveCount(0);
  const bbox=(await card.boundingBox())!;
  expect(bbox.x).toBeGreaterThanOrEqual(0);
  expect(bbox.x+bbox.width).toBeLessThanOrEqual(320);
  await card.locator('.product-title').click();
  await expect(page.locator('#pdp-view')).toBeVisible();
});
