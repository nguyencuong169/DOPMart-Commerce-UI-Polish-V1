import {test,expect} from '@playwright/test';
test('account repeat purchase reviews current prices and allows exclusions',async({page})=>{
  await page.goto('/account');
  await page.getByRole('link',{name:'Chọn món mua lại'}).click();
  const panel=page.locator('.customer216-rebuy');
  await expect(panel).toBeVisible();
  await expect(panel.getByRole('checkbox')).toHaveCount(5);
  await panel.getByRole('checkbox',{name:'Mua lại Coca-Cola 330ml'}).uncheck();
  await expect(panel.locator('.customer216-rebuy-total')).toContainText('5 sản phẩm đã chọn');
  await panel.getByRole('button',{name:'Thêm món đã chọn'}).click();
  await expect(page).toHaveURL(/\/cart/);
  await expect(page.locator('.cart25-row')).toHaveCount(4);
  await expect(page.locator('.cart25-row').filter({hasText:'Coca-Cola 330ml'})).toHaveCount(0);
});
test('active order cards expose a compact tracker; details keep full timeline',async({page})=>{
  await page.goto('/orders?status=active');
  const order=page.locator('.customer26-order').first();
  await expect(order.getByRole('progressbar')).toBeVisible();
  await order.getByRole('button',{name:'Chi tiết',exact:true}).click();
  await expect(order.locator('.customer26-timeline [aria-current=step]')).toBeVisible();
  await expect(order.getByRole('progressbar')).toHaveCount(0);
});
test('account saved voucher goes to cart without applying discount',async({page})=>{
  await page.goto('/deals');
  await page.locator('.voucher-ticket').filter({hasText:'DOP10K'}).getByRole('button',{name:'Lưu mã'}).click();
  await page.goto('/product?id=p1');
  await page.getByRole('button',{name:'Thêm vào giỏ',exact:true}).click();
  await page.goto('/account?tab=vouchers');
  await page.getByRole('button',{name:'Chọn mã DOP10K'}).click();
  await expect(page).toHaveURL(/\/cart/);
  await expect(page.locator('.cart215-voucher-note')).toContainText('Đã chọn DOP10K');
});
