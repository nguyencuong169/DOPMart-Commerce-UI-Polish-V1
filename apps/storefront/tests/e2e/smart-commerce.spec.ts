import { openHeaderSearch } from './headerSearch';
import {test,expect} from '@playwright/test';
test('V2.8 ranked typo tolerant search and query history',async({page})=>{
  await page.goto('/');
  await openHeaderSearch(page);
  const input=page.getByRole('searchbox',{name:'Tìm sản phẩm'});
  await input.fill('pespi 330ml');
  await expect(page.locator('.commerce28-search-product').first()).toContainText('Pepsi 330ml');
  await input.press('Enter');
  await expect(page.locator('.commerce28-match-note')).toBeVisible();
  await expect(page.locator('.commerce-product-card').first()).toContainText('Pepsi 330ml');
  await page.goto('/');
  await openHeaderSearch(page);
  await input.focus();
  await expect(page.locator('.commerce28-history-row').first()).toContainText('pespi 330ml');
  await page.locator('.commerce28-search-head').getByRole('button',{name:'Xóa',exact:true}).click();
  await expect(page.locator('.commerce28-history-row')).toHaveCount(0);
});
test('V2.8 recent views survive refresh and can be cleared',async({page})=>{
  await page.goto('/product?id=p1');
  await expect(page.getByRole('heading',{name:'Coca-Cola 330ml',exact:true})).toBeVisible();
  await page.goto('/product?id=p5');
  await expect(page.locator('[data-discovery=recent]')).toContainText('Coca-Cola 330ml');
  await page.goto('/');
  await expect(page.locator('[data-discovery=recent] .commerce-product-card').first()).toContainText('Mì Hảo Hảo');
  await page.getByRole('button',{name:'Xóa lịch sử xem'}).click();
  await expect(page.locator('[data-discovery=recent]')).toHaveCount(0);
});
test('V2.8 cart cross sell excludes products already added',async({page})=>{
  await page.goto('/product?id=p5');
  await page.getByRole('button',{name:'Thêm vào giỏ',exact:true}).click();
  await expect(page.getByRole('button',{name:'Đã thêm',exact:true})).toBeVisible();
  await page.goto('/cart');
  const shelf=page.getByRole('region',{name:'Chọn món mua kèm'});
  await expect(shelf).toBeVisible();
  await expect(shelf.locator('.commerce224-item').filter({hasText:'Mì Hảo Hảo tôm chua cay'})).toHaveCount(0);
  await shelf.locator('.commerce224-select').first().click();
  await shelf.getByRole('button',{name:'Thêm món đã chọn'}).click();
  await expect(page.locator('.cart25-row')).toHaveCount(2);
});
for(const width of [320,390,768,1024,1440,1920]){
  test('V2.8 responsive suggestions '+width,async({page})=>{
    await page.setViewportSize({width,height:850});
    await page.goto('/product?id=p1');
    await expect(page.getByRole('heading',{name:'Coca-Cola 330ml',exact:true})).toBeVisible();
    await page.goto('/product?id=p5');
    await expect(page.locator('[data-discovery=recent]')).toBeVisible();
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    await page.goto('/');
    await openHeaderSearch(page);
    await page.getByRole('searchbox',{name:'Tìm sản phẩm'}).fill('mi');
    await expect(page.locator('.commerce28-search-product').first()).toBeVisible();
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  });
}
