import { expect, test, type Page } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import type { Product } from '../../src/types';

const product = (id: string, name: string, extra: Partial<Product> = {}): Product => ({
  id, name, price: 12000, oldPrice: null, category: 'snacks', badge: '', isNew: false, isFeatured: false, desc: '', unit: 'Hộp',
  brand: 'DOP', origin: '', shelfLife: '', calories: '', sugar: '', sodium: '', protein: '',
  inventory: { quantity: 20 }, imagePath: null, ...extra,
});
const products = [
  product('short', 'Snack Poca'),
  product('milk-a', 'TH true MILK không đường (lốc 4 hộp)', { category: 'drinks', brand: 'TH' }),
  product('milk-b', 'TH true MILK ít đường (lốc 4 hộp)', { category: 'drinks', brand: 'TH' }),
  product('gum', 'Lotte Xylitol chanh bạc hà hũ 55.1g', { category: 'snacks', brand: 'Lotte' }),
  product('chips', 'Snack khoai tây Lay’s vị tự nhiên', { category: 'snacks', brand: 'Lays' }),
];
const categories = [{ id: 'snacks', name: 'Snack' }, { id: 'drinks', name: 'Đồ uống' }];

test.beforeEach(async ({ page }) => {
  await page.route('**/api/products', route => route.fulfill({ json: products }));
  await page.route('**/api/categories', route => route.fulfill({ json: categories }));
  await page.route('**/api/combos', route => route.fulfill({ json: [] }));
  await page.route('**/api/promotions', route => route.fulfill({ json: [] }));
  await page.emulateMedia({ reducedMotion: 'reduce' });
});

const realArtwork = 'uploads/products/sku-07156/box.webp';
const cards = (page: Page) => page.locator('#catalog-view .product-grid .commerce-product-card');

test('desktop names use a single compact line, mobile cards keep the accessible link without reserving visual title space', async ({ page }) => {
  // Only a real displayed packshot may replace the visible mobile product name.
  await page.route('**/api/products', route => route.fulfill({json:products.map(p=>({...p,imagePath:realArtwork}))}));
  await page.route('**/'+realArtwork+'*', route => route.fulfill({path:fileURLToPath(new URL('../../../api/'+realArtwork, import.meta.url))}));
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/products');
    await expect(cards(page)).toHaveCount(products.length);
    const metrics = await cards(page).evaluateAll(list => list.map(card => {
      const title = card.querySelector<HTMLElement>('.product-title')!;
      const lineHeight = parseFloat(getComputedStyle(title).lineHeight);
      return {
        name: title.textContent!.trim(),
        lines: Math.round(title.getBoundingClientRect().height / lineHeight),
        clipped: title.scrollHeight > title.clientHeight + 1,
        whiteSpace: getComputedStyle(title).whiteSpace,
        clipPath: getComputedStyle(title).clipPath,
        titleHeight: title.getBoundingClientRect().height,
        specOffset: Math.round(card.querySelector('.commerce-units-tag')!.getBoundingClientRect().top - card.getBoundingClientRect().top),
        row: Math.round(card.getBoundingClientRect().top),priceOffset: Math.round(card.querySelector('.price-now')!.getBoundingClientRect().top - card.getBoundingClientRect().top),
      };
    }));
    for (const item of metrics) {
      if (width >= 768) {
        expect(item.whiteSpace, `${item.name} @${width}`).toBe('nowrap');
        expect(item.lines, `${item.name} @${width}`).toBeGreaterThanOrEqual(1);
        expect(item.lines, `${item.name} @${width}`).toBe(1);
      } else {
        expect(item.clipPath).toBe('inset(50%)');
        expect(item.titleHeight).toBeLessThanOrEqual(1);
      }
    }
    // The look-alike milks keep their distinguishing words visible.
    if (width >= 768) {
      expect(metrics.find(item => item.name === 'Snack Poca')!.lines).toBe(1);
      expect(metrics.find(item => item.name.includes('ít đường'))!.clipped).toBe(false);
      expect(metrics.find(item => item.name.includes('không đường'))!.clipped).toBe(false);
    } else {
      await expect(cards(page).first().getByRole('link')).toHaveCount(1);
      await expect(cards(page).first().locator('.v1-seller-chip')).toHaveCount(0);
      await expect(cards(page).first().locator('.product-title')).toHaveAttribute('aria-description','Gian hàng: DOP Mart');
      await expect(cards(page).first().locator('.commerce-units-tag')).toBeVisible();
      const namedLink = cards(page).first().getByRole('link');
      await namedLink.focus();
      await expect(cards(page).first()).toHaveCSS('outline-style', 'solid');
    }
    if(width>=768) {
      for(const row of new Set(metrics.map(item=>item.row))) {const prices=metrics.filter(m=>m.row===row).map(m=>m.priceOffset);expect(Math.max(...prices)-Math.min(...prices)).toBeLessThanOrEqual(2);}
    } else expect(new Set(metrics.map(item => item.specOffset)).size).toBe(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
});

test('V1 mobile missing artwork retains its product identity', async ({page}) => {
  await page.setViewportSize({width:390,height:844});
  await page.goto('/products?ui=v1');
  await expect(cards(page)).toHaveCount(products.length);
  await expect(cards(page).first().locator('.artwork-empty')).toBeVisible();
  await expect(cards(page).first().locator('.product-title')).not.toHaveCSS('clip-path','inset(50%)');
});

test('one modal filter works on mobile and desktop', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/products');
  const toggle = page.locator('.v1-catalog-filter-toggle');
  const panel = page.locator('#catalog-filter-panel');
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await expect(panel).toBeHidden();

  await toggle.click();
  const dialog = page.getByRole('dialog', { name: 'Bộ lọc' });
  await expect(dialog).toBeVisible();
  await expect(dialog).toHaveAttribute('aria-modal', 'true');
  await expect(dialog).toHaveClass(/dop-responsive-form-sheet/);
  await expect(dialog).toHaveAttribute('data-sheet-placement','center');
  await expect(page.getByRole('button', { name: 'Đóng bộ lọc' })).toBeFocused();
  await expect(dialog).not.toHaveAttribute('data-sheet-preparing',/./);
  await expect(dialog).not.toHaveAttribute('data-sheet-motion',/./);
  if(process.env.CAPTURE_SHEET_STAGE)await page.screenshot({path:process.env.CAPTURE_SHEET_STAGE+'/catalog-390.png',animations:'disabled'});

  // Tab never leaves the dialog, in either direction.
  for (let step = 0; step < 14; step++) {
    await page.keyboard.press('Tab');
    expect(await page.evaluate(() => document.querySelector('#catalog-filter-panel')!.contains(document.activeElement)), `Tab ${step}`).toBe(true);
  }
  for (let step = 0; step < 4; step++) {
    await page.keyboard.press('Shift+Tab');
    expect(await page.evaluate(() => document.querySelector('#catalog-filter-panel')!.contains(document.activeElement)), `Shift+Tab ${step}`).toBe(true);
  }

  // The page behind is hidden from keyboard and screen readers and cannot scroll.
  await expect(panel).toHaveJSProperty('open',true);
  expect(await panel.evaluate(el=>el.matches(':modal'))).toBe(true);
  await page.evaluate(()=>document.querySelector<HTMLElement>('.site-header a')?.focus());
  expect(await panel.evaluate(el=>el.contains(document.activeElement))).toBe(true);
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).overflow)).toBe('hidden');

  // Escape closes an open select first, then the sheet, and focus returns to the opener.
  await dialog.locator('.dop-select-trigger').first().click();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(panel).toBeHidden();
  await expect(toggle).toBeFocused();
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  expect(await page.evaluate(() => document.querySelectorAll('[inert]').length)).toBeLessThan(5);
  expect(await cards(page).first().evaluate(card => card.closest('[inert]') !== null)).toBe(false);
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).overflow)).not.toBe('hidden');

  await page.setViewportSize({ width: 1280, height: 900 });
  await expect(panel).toBeHidden();
  await toggle.click();
  await expect(panel).toHaveAttribute('role', 'dialog');
  await expect(panel).toHaveAttribute('aria-modal', 'true');
  await expect(panel).not.toHaveAttribute('data-sheet-preparing',/./);
  await expect(panel).not.toHaveAttribute('data-sheet-motion',/./);
  if(process.env.CAPTURE_SHEET_STAGE)await page.screenshot({path:process.env.CAPTURE_SHEET_STAGE+'/catalog-1280.png',animations:'disabled'});
  await page.setViewportSize({width:390,height:844});
  await expect(panel).toBeVisible();
  expect(await panel.evaluate(el=>el.matches(':modal'))).toBe(true);
  await page.setViewportSize({width:1280,height:900});
  await expect(panel).toBeVisible();
  expect(await panel.evaluate(el=>el.matches(':modal'))).toBe(true);
  await page.mouse.click(8,8);
  await expect(panel).toBeHidden();
  await expect(toggle).toBeFocused();
  expect(await page.evaluate(()=>getComputedStyle(document.documentElement).overflow)).not.toBe('hidden');
});

test('empty results name their cause and each recovery button changes only what it says', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const state = page.locator('.commerce29-state');

  await page.goto('/products?q=zzzzqq');
  await expect(state).toContainText('Không có sản phẩm nào khớp “zzzzqq”. Kiểm tra chính tả hoặc thử từ ngắn hơn.');
  await expect(state).not.toContainText('bộ lọc');
  await expect(state.getByRole('button')).toHaveText(['Xóa từ khóa']);
  await state.getByRole('button', { name: 'Xóa từ khóa' }).click();
  await expect(cards(page)).toHaveCount(products.length);
  await expect(page).not.toHaveURL(/q=/);

  await page.goto('/products?q=zzzzqq&category=snacks&inStock=0');
  await expect(state).toContainText('Không có sản phẩm nào khớp “zzzzqq” trong Snack với bộ lọc hiện tại.');
  await expect(state.getByRole('button')).toHaveText(['Xóa từ khóa', 'Xóa bộ lọc', 'Tìm trong tất cả danh mục']);

  await state.getByRole('button', { name: 'Xóa bộ lọc' }).click();
  await expect(page).toHaveURL(/category=snacks/);
  await expect(page).toHaveURL(/q=zzzzqq/);
  await expect(page).not.toHaveURL(/inStock/);

  await state.getByRole('button', { name: 'Tìm trong tất cả danh mục' }).click();
  await expect(page).not.toHaveURL(/category=/);
  await expect(page).toHaveURL(/q=zzzzqq/);

  await page.goto('/products?brand=Khong-co');
  await expect(state).toContainText('Không có sản phẩm nào khớp bộ lọc hiện tại. Bỏ bớt bộ lọc để xem thêm.');
  await expect(state.getByRole('button')).toHaveText(['Xóa bộ lọc']);
});

test('V1 catalog uses the same real unit artwork and price as detail while keeping the multi-unit picker', async ({page}) => {
  const milk = product('sku-07156', 'TH true MILK Hilo tự nhiên', {
    category: 'drinks', unit: 'Hộp 180ml', price: 10500,
    imagePath: 'uploads/products/sku-07156/packshot.webp',
    inventory: { quantity: 8 },
    units: [
      { id: 'box', productId: 'sku-07156', name: 'Hộp 180ml', multiplier: 1, price: 10500, oldPrice: null, imagePath: 'uploads/products/sku-07156/box.webp', isDefault: true, sortOrder: 0 },
      { id: 'pack', productId: 'sku-07156', name: 'Lốc 4 hộp', multiplier: 4, price: 40300, oldPrice: null, imagePath: 'uploads/products/sku-07156/packshot.webp', isDefault: false, sortOrder: 1 },
    ],
  });
  await page.route('**/api/products', route => route.fulfill({json:[milk]}));
  await page.route('**/api/products/sku-07156', route => route.fulfill({json:milk}));
  await page.route('**/uploads/products/sku-07156/**', route => {
    const path = new URL(route.request().url()).pathname;
    const file = path.endsWith('/box.webp') ? 'box.webp' : 'packshot.webp';
    return route.fulfill({path:fileURLToPath(new URL('../../../api/uploads/products/sku-07156/'+file, import.meta.url))});
  });
  for(const width of [1440,390,320]){
    await page.setViewportSize({width,height:844});
    await page.goto('/products?ui=v1&category=drinks');
    const card = cards(page).first();
    await expect(card.locator('.product-media img')).toHaveAttribute('src', /\/box\.webp/);
    await expect(card.locator('.commerce-units-tag')).toHaveText('Hộp 180ml');
    await expect(card.locator('.price-now')).toHaveText('10.500đ');
    await card.getByRole('button',{name:/Chọn quy cách cho/}).click();
    const picker = page.getByRole('dialog',{name:/Chọn quy cách/});
    await expect(picker).toBeVisible();
    await expect(picker.locator('.card-unit-option').filter({hasText:'Hộp 180ml'}).locator('img')).toHaveAttribute('src', /\/box\.webp/);
    await expect(picker.locator('.card-unit-option').filter({hasText:'Lốc 4 hộp'}).locator('img')).toHaveAttribute('src', /\/packshot\.webp/);
    await page.keyboard.press('Escape');
    await expect(picker).toHaveCount(0);
    await card.locator('.product-media').click();
    await expect(page.locator('.pdp25-stage img')).toHaveAttribute('src', /\/box\.webp/);
    await expect(page.locator('.pdp25-prices strong')).toHaveText('10.500đ');
    if (width < 768) {
      const rail = page.locator('.pdp25-actions.purchase-mobile-rail');
      const basket = rail.locator('.pdp25-mobile-basket');
      const buy = rail.locator(':scope > .purchase-btn');
      const add = basket.locator('.pdp25-mobile-add');
      const basketBox = (await basket.boundingBox())!, buyBox = (await buy.boundingBox())!, addBox = (await add.boundingBox())!;
      expect(Math.abs(basketBox.width-buyBox.width)).toBeLessThanOrEqual(1);
      expect(buyBox.height).toBe(44);
      expect(addBox.width).toBe(44);
      expect(addBox.height).toBe(44);
    }
    await page.getByRole('radio',{name:/Lốc 4 hộp/}).click();
    await expect(page.locator('.pdp25-stage img')).toHaveAttribute('src', /\/packshot\.webp/);
    await expect(page.locator('.pdp25-prices strong')).toHaveText('40.300đ');
    await page.goBack();
    await expect(page).toHaveURL(/category=drinks/);
    await expect(cards(page)).toHaveCount(1);
  }
});

test('V1 mobile list aligns each row and retains original 44px filter actions', async ({page}) => {
  const imagePath='uploads/products/sku-07156/box.webp';
  await page.route('**/uploads/products/sku-07156/**', route=>route.fulfill({path:fileURLToPath(new URL('../../../api/'+imagePath,import.meta.url))}));
  const items = [
    product('low','Món còn ít', {inventory:{quantity:2},imagePath,unit:'Hộp 180ml'}),
    product('sale','Món ưu đãi', {oldPrice:14000,imagePath,unit:'Hộp 180ml'}),
    product('available','Món còn hàng',{imagePath,unit:'Hộp 180ml'}),
    product('low2','Món còn ít khác',{inventory:{quantity:3},imagePath,unit:'Hộp 180ml'}),
  ];
  await page.route('**/api/products',route=>route.fulfill({json:items}));
  for(const width of [320,390,430]){
    await page.setViewportSize({width,height:844});
    await page.goto('/products?ui=v1');
    await expect(cards(page)).toHaveCount(4);
    const rows = await cards(page).evaluateAll(list=>list.map(card=>({
      y:card.getBoundingClientRect().y, h:card.getBoundingClientRect().height,
      bottom:card.querySelector('.product-bottom')!.getBoundingClientRect().bottom,
    })));
    for(let i=0;i<rows.length;i+=2){
      expect(Math.abs(rows[i]!.y-rows[i+1]!.y)).toBeLessThanOrEqual(1);
      expect(Math.abs(rows[i]!.h-rows[i+1]!.h)).toBeLessThanOrEqual(1);
      expect(Math.abs(rows[i]!.bottom-rows[i+1]!.bottom)).toBeLessThanOrEqual(1);
    }
    await page.getByRole('button',{name:'Bộ lọc',exact:true}).click();
    const sheet=page.getByRole('dialog',{name:'Bộ lọc'});
    const apply=sheet.getByRole('button',{name:/Xem 4 sản phẩm/});
    await expect(apply).toBeVisible();
    const a=(await apply.boundingBox())!, b=(await sheet.boundingBox())!;
    expect(a.height).toBeGreaterThanOrEqual(44);
    expect(a.width).toBeLessThan(b.width-28);
    expect(await apply.evaluate(el=>getComputedStyle(el).flexGrow)).toBe("1");
    await apply.click();
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  }
});

test('V1 browse reflects available sale units, not reserved physical units', async ({page}) => {
  const single = {id:'single', productId:'reserved', name:'Hộp', multiplier:1, price:10000, oldPrice:null, imagePath:realArtwork, isDefault:false, sortOrder:0};
  const pack = {id:'pack', productId:'reserved', name:'Lốc 4 hộp', multiplier:4, price:39000, oldPrice:null, imagePath:'uploads/products/sku-07156/packshot.webp', isDefault:true, sortOrder:1};
  const item = product('reserved','Sữa kiểm thử giữ hàng', {category:'drinks',unit:pack.name,price:pack.price,
    imagePath:pack.imagePath,units:[single,pack],inventory:{quantity:8,availableQuantity:3}});
  await page.route('**/api/products',route=>route.fulfill({json:[item]}));
  await page.route('**/api/products/reserved',route=>route.fulfill({json:item}));
  await page.route('**/uploads/products/sku-07156/**',route=>route.fulfill({path:fileURLToPath(new URL('../../../api/'+realArtwork,import.meta.url))}));
  await page.goto('/products?ui=v1');
  const card=cards(page).first();
  await expect(card.locator('.commerce-units-tag')).toHaveText('Hộp');
  await expect(card.locator('.price-now')).toHaveText('10.000đ');
  await expect(card.locator('.commerce-stock-quantity')).toHaveText('Sắp hết · còn 3');
  await card.getByRole('button',{name:/Chọn quy cách/}).click();
  await expect(page.getByRole('dialog',{name:/Chọn quy cách/}).getByRole('button',{name:/Lốc 4 hộp/})).toBeDisabled();
  await page.keyboard.press('Escape');
  await card.locator('.product-media').click();
  await expect(page.locator('.pdp25-prices strong')).toHaveText('10.000đ');
  await expect(page.getByRole('radio',{name:/Lốc 4 hộp/})).toBeDisabled();
});

test('V1 related shelf aligns the visible product cards as it scrolls', async ({page})=>{
  const items=Array.from({length:6},(_,i)=>product('related-'+i,'Hộp sữa '+i,{
    category:'drinks',imagePath:realArtwork,unit:'Hộp 180ml',inventory:{quantity:i===3?2:20}
  }));
  await page.route('**/api/products',route=>route.fulfill({json:items}));
  await page.route('**/api/products/related-0',route=>route.fulfill({json:items[0]}));
  await page.route('**/'+realArtwork+'*',route=>route.fulfill({path:fileURLToPath(new URL('../../../api/'+realArtwork,import.meta.url))}));
  await page.setViewportSize({width:390,height:844});
  await page.goto('/product?id=related-0&ui=v1');
  const rail=page.locator('.pdp211-related-carousel');
  await rail.scrollIntoViewIfNeeded();
  await expect(rail.locator(':scope > .commerce-product-card')).toHaveCount(5);
  const aligned=()=>rail.evaluate(el=>{
    const frame=el.getBoundingClientRect(),visible=[...el.querySelectorAll(':scope > .commerce-product-card')].filter(card=>{
      const b=card.getBoundingClientRect();return b.left>=frame.left-2&&b.right<=frame.right+2;
    });
    if(visible.length<2)return false;
    const rects=visible.map(card=>card.getBoundingClientRect());
    return rects.every(b=>Math.abs(b.height-rects[0]!.height)<=2&&b.bottom<=frame.bottom+1);
  });
  await expect.poll(aligned).toBe(true);
  await rail.evaluate(el=>{el.scrollLeft=el.scrollWidth;});
  await expect.poll(aligned).toBe(true);
});
