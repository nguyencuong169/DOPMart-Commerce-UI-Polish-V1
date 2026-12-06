import {test,expect} from '@playwright/test';

test('login, order search and checkout share the same field contract',async({page})=>{
  const assertField=async(selector:string)=>{
    const field=page.locator(selector);
    await expect(field).toBeVisible();
    await expect(field).toHaveCSS('border-top-color','rgb(145, 138, 128)');
    await expect(field).toHaveCSS('border-top-left-radius','10px');
    expect((await field.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  };
  await page.goto('/login');
  await assertField('#auth-contact');
  await page.locator('#auth-contact').focus();
  await expect(page.locator('#auth-contact')).toHaveCSS('outline-style','solid');
  await page.goto('/orders');
  await assertField('.customer26-search');
  await page.getByRole('textbox',{name:'Tìm theo mã đơn hoặc sản phẩm'}).focus();
  await expect(page.locator('.customer26-search')).toHaveCSS('outline-style','solid');
  await page.goto('/product?id=p1');
  await page.getByRole('button',{name:'Mua ngay',exact:true}).click();
  await assertField('#chk-name');
  await page.locator('#chk-name').press('Enter');
  await expect(page.locator('#chk-name')).toHaveAttribute('aria-invalid','true');
  await expect(page.locator('#chk-name')).toHaveCSS('border-top-color','rgb(184, 45, 53)');
});

test('account forms, vouchers and history do not overflow at narrow widths',async({page})=>{
  await page.setViewportSize({width:320,height:800});
  for(const path of ['/account','/account?tab=vouchers','/orders','/login','/products','/deals']){
    await page.goto(path);
    await expect(page.locator('.storefront-content')).toBeVisible();
    expect(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth+1),path).toBeTruthy();
  }
  await page.goto('/account?tab=addresses');
  await page.getByRole('button',{name:'Thêm địa chỉ',exact:true}).click();
  const address=page.getByLabel('Địa chỉ chi tiết');
  await expect(address).toHaveCSS('font-size','16px');
  expect(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth+1)).toBeTruthy();
});
