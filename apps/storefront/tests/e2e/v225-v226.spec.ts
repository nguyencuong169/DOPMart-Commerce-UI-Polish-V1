import {test,expect} from '@playwright/test';

test('V2.25 highest discount sorting survives reload and mobile filters can be collapsed',async({page})=>{
  await page.setViewportSize({width:390,height:850});
  await page.goto('/products');
  await page.getByRole('combobox',{name:'Sắp xếp'}).click();
  await page.getByRole('option',{name:'Ưu đãi cao nhất',exact:true}).click();
  await expect(page).toHaveURL(/sort=discount-desc/);
  await page.reload();
  await expect(page.getByLabel('Sắp xếp')).toHaveText('Ưu đãi cao nhất');
  const filter=page.getByRole('button',{name:'Bộ lọc'});
  await filter.click();
  await page.getByRole('combobox',{name:'Khoảng giá'}).click();
  await page.getByRole('option',{name:'Đến 30.000đ',exact:true}).click();
  await expect(page).toHaveURL(/maxPrice=30000/);
  await page.locator('.commerce225-filter-done').click();
  await expect(filter).toHaveAttribute('aria-expanded','false');
  await expect(filter).toBeFocused();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});

test('V2.26 checkout readiness and confirmation remain readable at mobile widths',async({page})=>{
  await page.goto('/product?id=p1');
  await page.getByRole('button',{name:'Mua ngay',exact:true}).click();
  await expect(page).toHaveURL(/checkout/);
  const ready=page.locator('.commerce226-ready');
  await expect(ready).toBeVisible();
  await page.locator('#chk-name').fill('Nguyễn Văn A');
  await page.locator('#chk-phone').fill('0912345678');
  await page.locator('#chk-street').fill('Văn phòng, Hà Nội');
  await expect(ready).toContainText('Đầy đủ');
  await expect(ready).toContainText('Đã kiểm tra');
  await page.getByRole('button',{name:'Xác nhận đặt hàng'}).click();
  const confirmation=page.getByRole('region',{name:'Xác nhận đơn hàng'});
  await expect(confirmation).toContainText('Cảm ơn bạn đã mua sắm!');
  await expect(confirmation).toContainText('Tổng thanh toán');
  for(const width of [320,390,768,1024,1440,1920]){
    await page.setViewportSize({width,height:850});
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  }
});
