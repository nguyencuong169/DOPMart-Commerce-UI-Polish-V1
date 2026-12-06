import {test,expect} from '@playwright/test';
test('account voucher hub updates the saved codes',async({page})=>{
 await page.goto('/deals');
 await page.locator('.voucher-ticket').filter({hasText:'DOP10K'}).getByRole('button',{name:'Lưu mã'}).click();
 await page.goto('/account?tab=vouchers');
 await expect(page.locator('.customer212-voucher')).toContainText('DOP10K');
 await page.getByRole('button',{name:'Bỏ lưu DOP10K'}).click();
 await page.reload();
 await expect(page.getByText('Chưa có mã đã lưu')).toBeVisible();
});
test('wishlist selection adds the selected product',async({page})=>{
 await page.goto('/products');
 await page.getByRole('button',{name:'Yêu thích Coca-Cola 330ml',exact:true}).click();
 await page.goto('/account?tab=wishlist');
 await page.getByRole('button',{name:'Chọn món',exact:true}).click();
 await page.getByRole('checkbox',{name:'Chọn Coca-Cola 330ml'}).check();
 await page.getByRole('button',{name:'Thêm đã chọn'}).click();
 await expect(page.locator('.customer212-feedback')).toContainText('Đã thêm 1 món');
 await page.locator('.customer212-feedback').getByRole('link',{name:'Xem giỏ hàng'}).click();
 await expect(page.locator('.cart25-row')).toHaveCount(1);
});
test('account link opens active filter and order tracking deep link',async({page})=>{
 await page.goto('/account');
 await page.locator('.customer26-stats').getByRole('link',{name:/Đơn đang xử lý/}).click();
 await expect(page.locator('.customer26-filters [aria-pressed=true]')).toContainText('Đang xử lý');
 await page.goto('/orders?order=DOP241128-0038');
 await expect(page.locator('.customer26-timeline [aria-current=step]')).toContainText('Đã giao');
});
