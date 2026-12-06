import {test,expect} from '@playwright/test';

test('card keeps its dimensions when quantity reaches the limit',async({page})=>{
  await page.addInitScript(()=>localStorage.setItem('dop_v2_cart',JSON.stringify([{id:'p1',qty:98,stock:99,checked:true}])));
  await page.goto('/products?category=drinks');
  const card=page.locator('.commerce-product-card').filter({hasText:'Coca-Cola 330ml'}).first();
  const add=card.getByRole('button',{name:'Thêm Coca-Cola 330ml vào giỏ'});
  await expect(add).toBeEnabled();
  const before=await card.boundingBox(),buttonBefore=await add.boundingBox();
  await add.click();
  await expect(card.locator('.commerce218-card-status')).toHaveText('Đã đạt giới hạn');
  await expect(add).toBeDisabled();
  const after=await card.boundingBox(),buttonAfter=await add.boundingBox();
  expect(Math.abs(before!.height-after!.height)).toBeLessThan(2);
  expect(Math.abs(buttonBefore!.width-buttonAfter!.width)).toBeLessThan(2);
  await expect(card.locator('.product-title')).toBeVisible();
});

test('shared heading and controls remain within the viewport',async({page})=>{
  await page.goto('/');
  const heading=page.locator('#featured-shelf .commerce218-section-head');
  await expect(heading.getByRole('heading',{level:2})).toBeVisible();
  await expect(heading.getByRole('button',{name:'Xem tất cả →'})).toBeVisible();
  expect(await heading.getByRole('button').evaluate(e=>e.getBoundingClientRect().height)).toBeGreaterThanOrEqual(44);
  for(const route of ['/cart','/checkout','/account','/orders']){
    await page.goto(route);
    await expect(page.locator('.commerce218-page-heading h1')).toBeVisible();
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  }
  await page.goto('/login');
  const password=page.locator('#auth-pass');
  const toggle=page.getByRole('button',{name:'Hiện mật khẩu'});
  await expect(toggle).toHaveAttribute('aria-pressed','false');
  await toggle.click();
  await expect(password).toHaveAttribute('type','text');
  await expect(page.getByRole('button',{name:'Ẩn mật khẩu'})).toHaveAttribute('aria-pressed','true');
});
