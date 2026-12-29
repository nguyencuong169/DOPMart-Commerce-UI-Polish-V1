import { expect, test } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import { mockVisualApi, product } from './visualFixture';

for (const width of [320, 375, 390, 430, 767, 768, 1024, 1366, 1440, 1920]) {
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
    // Availability labels remain visible independently of stall artwork.
    const openStatus=page.locator('[data-store-id="qa-open"] .pm1-status');
    const pausedStatus=page.locator('[data-store-id="qa-paused"] .pm1-status');
    const closedStatus=page.locator('[data-store-id="qa-closed"] .pm1-status');
    await expect(openStatus).toBeVisible();
    await expect(pausedStatus).toBeVisible();
    await expect(closedStatus).toBeVisible();
    await expect(openStatus).toHaveCSS('font-size','12px');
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
    const clear=toolbar.getByRole('button',{name:'Xóa từ khóa tìm gian hàng'});
    const clearBox=(await clear.boundingBox())!;
    expect(clearBox.width).toBeGreaterThanOrEqual(44);
    expect(clearBox.height).toBeGreaterThanOrEqual(44);
    await clear.click();
    await expect(input).toHaveValue('');
    await expect(input).toBeFocused();
    await expect(page.locator('.pm1-row')).toHaveCount(1);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
  });
}


test('V1 partner previews count only visible cards and align real mobile rows after resizing', async ({page}) => {
  await mockVisualApi(page);
  const imagePath='uploads/products/sku-07156/box.webp';
  const products=Array.from({length:6},(_,index)=>({
    ...product, id:'booth-item-'+index, name:index%2?'Món có tên dài hơn để kiểm thử':'Món '+index,
    imagePath, inventory:{quantity:index===1?2:20,availableQuantity:index===1?2:20},
    units:[{...product.units[0]!,id:'booth-unit-'+index,productId:'booth-item-'+index,imagePath}],
  }));
  await page.route('**/'+imagePath+'*',route=>route.fulfill({path:fileURLToPath(new URL('../../../api/'+imagePath,import.meta.url))}));
  await page.route('**/api/partner-stores',route=>route.fulfill({json:[
    {id:'qa-big',name:'Góc ăn vặt',status:'ACTIVE',themeTone:'green',availability:'open',isOpenNow:true,previewProducts:products,activeProductCount:8,inStockProductCount:8,availableProductCount:8,voucherEligible:false},
    {id:'qa-small',name:'Góc bánh',status:'ACTIVE',themeTone:'navy',availability:'open',isOpenNow:true,previewProducts:products.slice(0,2),activeProductCount:2,inStockProductCount:2,availableProductCount:2,voucherEligible:false},
  ]}));
  await page.goto('/partner-stores?ui=v1');
  const booth=page.locator('[data-store-id="qa-big"]');
  const second=page.locator('[data-store-id="qa-small"]');
  for(const width of [320,390,768,1024,1440,1920,390]){
    await page.setViewportSize({width,height:844});
    const cards=booth.locator('.commerce-product-card:visible');
    const label=booth.locator('.pm1-preview-count:visible');
    await expect(label).toHaveCount(1);
    const count=await cards.count();
    expect(count).toBeGreaterThanOrEqual(3);
    expect(count).toBeLessThanOrEqual(5);
    await expect(label).toHaveText('Xem trước '+count+' / 8 món');
    await expect(second.locator('.pm1-preview-count:visible')).toHaveCount(0);
    await expect(second.locator('.commerce-product-card:visible')).toHaveCount(2);
    if(width<768){
      const metrics=await cards.evaluateAll(elements=>elements.map(el=>{
        const frame=el.getBoundingClientRect(), bottom=el.querySelector('.product-bottom')!.getBoundingClientRect();
        return {y:frame.y,h:frame.height,bottom:bottom.bottom};
      }));
      for(let i=0;i<metrics.length;i+=2){
        expect(Math.abs(metrics[i]!.y-metrics[i+1]!.y)).toBeLessThanOrEqual(1);
        expect(Math.abs(metrics[i]!.h-metrics[i+1]!.h)).toBeLessThanOrEqual(1);
        expect(Math.abs(metrics[i]!.bottom-metrics[i+1]!.bottom)).toBeLessThanOrEqual(1);
      }
      for(const button of await cards.locator('.cart-add-btn').all()){
        const box=(await button.boundingBox())!;
        expect(box.height).toBeGreaterThanOrEqual(44);
        expect(box.width).toBeGreaterThanOrEqual(44);
      }
    }
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
  }
  const visit=booth.getByRole('link',{name:'Khám phá gian hàng'});
  await expect(visit).toHaveCSS('font-size','14px');
  await visit.click();
  await expect(page).toHaveURL(/store=qa-big/);
});
