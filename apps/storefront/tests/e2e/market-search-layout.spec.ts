import { expect, test } from '@playwright/test';
import { mockVisualApi } from './visualFixture';

for (const width of [320, 390, 767, 768, 1024, 1366, 1440, 1920]) {
  test('V1 market search fills the available toolbar width at '+width+'px', async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await mockVisualApi(page);
    await page.route('**/api/partner-stores', route => route.fulfill({ json: [
      { id:'qa-open', name:'Quầy Bánh', status:'ACTIVE', isOpenNow:true, availability:'open', themeTone:'green', previewProducts:[], activeProductCount:0, inStockProductCount:0, availableProductCount:0 },
      { id:'qa-paused', name:'Quầy Nước', status:'PAUSED', isOpenNow:false, availability:'paused', themeTone:'navy', previewProducts:[], activeProductCount:0, inStockProductCount:0, availableProductCount:0 },
      { id:'qa-closed', name:'Quầy Trà', status:'ACTIVE', isOpenNow:false, availability:'outside_hours', themeTone:'orange', previewProducts:[], activeProductCount:0, inStockProductCount:0, availableProductCount:0 },
    ] }));
    await page.goto('/partner-stores?ui=v1');
    const toolbar = page.locator('.market-v1 .market-tools');
    const search = toolbar.locator('.market-search');
    const input = toolbar.getByRole('searchbox', {name:'Tìm gian hàng'});
    const chips = toolbar.getByRole('group', {name:'Lọc trạng thái gian hàng'});
    await expect(input).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    if (width === 1440 || width === 390) {
      await page.screenshot({ path:testInfo.outputPath('market-'+width+'.png') });
    }
    const t = (await toolbar.boundingBox())!, s = (await search.boundingBox())!, i = (await input.boundingBox())!;
    expect(s.width).toBeGreaterThan(140);
    expect(i.x + i.width).toBeGreaterThan(s.x + s.width - 20);
    if (width >= 768) {
      await expect(chips).toBeVisible();
      await expect(toolbar.getByRole('button',{name:/^Lọc trạng thái gian hàng:/})).toHaveCount(0);
      const c = (await chips.boundingBox())!;
      expect(Math.abs(c.y - s.y)).toBeLessThanOrEqual(2);
      expect(s.x - (c.x + c.width)).toBeGreaterThanOrEqual(0);
      expect(s.x - (c.x + c.width)).toBeLessThanOrEqual(16);
      expect(Math.abs(t.x+t.width-s.x-s.width)).toBeLessThanOrEqual(2);
      await chips.getByRole('button',{name:/Đang nhận đơn/}).click();
    } else {
      await expect(chips).toBeHidden();
      const filter=toolbar.getByRole('button',{name:/^Lọc trạng thái gian hàng:/});
      await expect(filter).toBeVisible();
      const f=(await filter.boundingBox())!;
      expect(f.x).toBeGreaterThanOrEqual(s.x+s.width);
      expect(Math.abs(f.y+f.height/2-s.y-s.height/2)).toBeLessThanOrEqual(2);
      await filter.click();
      await page.getByRole('listbox',{name:'Lọc trạng thái gian hàng'}).getByRole('option',{name:/Đang nhận đơn/}).click();
    }
    await expect(page.locator('.pm1-row')).toHaveCount(1);
    await input.fill('banh');
    await expect(page.locator('.pm1-row')).toHaveCount(1);
    await input.fill('nước');
    await expect(page.locator('.pm1-row')).toHaveCount(0);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
  });
}
