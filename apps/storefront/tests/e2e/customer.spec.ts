import { test,expect } from '@playwright/test';
test('V2.6 filters, expands and rebuys a historical mock order',async({page})=>{
  await page.goto('/orders');
  await expect(page.getByRole('heading',{name:'Đơn hàng của tôi',exact:true})).toBeVisible();
  await page.locator('.customer26-filters button').filter({hasText:'Đã giao'}).click();
  await expect(page.locator('.customer26-order').first()).toBeVisible();
  await page.getByRole('textbox',{name:'Tìm theo mã đơn hoặc sản phẩm'}).fill('DOP241128-0038');
  await expect(page.locator('.customer26-order')).toHaveCount(1);
  await page.getByRole('button',{name:'Chi tiết',exact:true}).click();
  await expect(page.locator('.customer26-timeline [aria-current="step"]')).toContainText('Đã giao');
  await page.getByRole('button',{name:'Mua lại',exact:true}).click();
  await expect(page.locator('.customer216-rebuy')).toBeVisible();
  await page.getByRole('button',{name:'Thêm món đã chọn',exact:true}).click();
  await expect(page).toHaveURL(/\/cart/);
  await expect(page.locator('.cart25-row')).toHaveCount(5);
});
test('V2.6 saves an address and uses it at checkout',async({page})=>{
  await page.goto('/account?tab=addresses');
  await page.getByRole('button',{name:'Thêm địa chỉ',exact:true}).click();
  await page.getByLabel('Tên địa chỉ').fill('Văn phòng test');
  await page.getByLabel('Người nhận').fill('Nguyễn Văn A');
  await page.getByLabel('Điện thoại').fill('0912345678');
  await page.getByLabel('Địa chỉ chi tiết').fill('Địa chỉ thử nghiệm Hà Nội');
  await page.getByRole('button',{name:'Lưu địa chỉ',exact:true}).click();
  await expect(page.getByText('Văn phòng test',{exact:true})).toBeVisible();
  await page.goto('/product?id=p1');
  await page.getByRole('button',{name:'Mua ngay',exact:true}).click();
  await expect(page).toHaveURL(/\/checkout/);
  await page.getByRole('combobox',{name:'Địa chỉ đã lưu'}).click();
  await page.getByRole('option',{name:'Địa chỉ thử nghiệm Hà Nội',exact:true}).click();
  await expect(page.locator('#chk-street')).toHaveValue('Địa chỉ thử nghiệm Hà Nội');
});
test('V2.6 wishlist supports searching and removal',async({page})=>{
  await page.goto('/products');
  await page.getByRole('button',{name:'Yêu thích Coca-Cola 330ml',exact:true}).click();
  await page.goto('/account?tab=wishlist');
  await expect(page.locator('.commerce-product-card')).toHaveCount(1);
  await page.getByRole('textbox',{name:'Tìm sản phẩm yêu thích'}).fill('missing');
  await expect(page.getByText('Không tìm thấy món phù hợp')).toBeVisible();
  await page.getByRole('button',{name:'Xóa từ khóa'}).click();
  await page.getByRole('button',{name:'Yêu thích Coca-Cola 330ml',exact:true}).click();
  await expect(page.getByText('Chưa có món yêu thích')).toBeVisible();
});
for(const width of [320,390,768,1024,1440,1920]){
  test('V2.6 customer layout '+width,async({page})=>{
    await page.setViewportSize({width,height:850});
    for(const path of ['/account','/account?tab=wishlist','/account?tab=addresses','/account?tab=profile','/orders']){
      await page.goto(path);
      await expect(page.locator('.customer26')).toBeVisible();
      expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    }
  });
}
