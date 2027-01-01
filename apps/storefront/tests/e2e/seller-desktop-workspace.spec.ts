import {captureButtonSize,expectButtonSize,expectDialogCTA} from './visualFixture';
import { expect, test, type Page } from '@playwright/test';
import { fileURLToPath } from 'node:url';

const product = {
  id: 'sku-04990', name: 'Red Bull 250 ml', category: 'drinks', price: 12500, unit: 'Lon 250 ml',
  active: true, imagePath: '/uploads/products/sku-04990/can.webp',
  inventory: { quantity: 8, reservedQuantity: 2 },
};
const order = {
  id: 'seller-part-demo', orderId: 'DOP-DEMO', sellerName: 'Xế Chiều Demo', status: 'pending',
  subtotal: 25000, total: 25000, shippingFee: 0, discount: 0, createdAt: '2026-12-22T08:00:00Z',
  items: [{ productId: product.id, productNameAtSale: product.name, quantity: 2, unitName: product.unit, unitPrice: product.price }],
};

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.route('**/uploads/products/sku-0*/can.webp', route => {
    const image = new URL(route.request().url()).pathname;
    return route.fulfill({path: fileURLToPath(new URL('../../../api' + image, import.meta.url))});
  });
  await page.addInitScript(() => localStorage.setItem('dop_customer_access_token', 'fixture-seller'));
});

async function sellerFixture(page: Page, status = 'ACTIVE', extraRows = 0, hiddenRows=false) {
  let quantity = 8;
  let soldOutQuantity = 3;
  const writes: { path: string; body: unknown }[] = [];
  await page.route('**/api/**', async route => {
    const path = new URL(route.request().url()).pathname;
    let result: unknown = [];
    if (route.request().method() !== 'GET') {
      const body = route.request().postDataJSON();
      writes.push({ path, body });
      if (path === '/api/seller/products/sku-04990/stock') quantity += body.delta;
      if (path === '/api/seller/products/sku-07617/stock') soldOutQuantity += body.delta;
      result = {};
    } else if (path === '/api/commerce/profile') {
      result = { name: 'Chủ gian hàng', email: 'seller@example.test' };
    } else if (path === '/api/seller') {
      result = { store: { id: 'demo', name: 'Xế Chiều Demo', status, operationsContact: 'Nội bộ' },
        products: [
          ...Array.from({ length: extraRows }, (_, i) => ({
            ...product, id: 'fixture-' + i, name: 'Sản phẩm thử ' + i, active:!hiddenRows,
            inventory: { quantity: i % 2 ? 8 : 0, reservedQuantity: 0 },
          })),
          { ...product, inventory: { ...product.inventory, quantity } },
          { ...product, id: 'sku-07617', name: 'Red Bull Extra 250 ml', imagePath: '/uploads/products/sku-07617/can.webp',
            price: 14500, inventory: { quantity: soldOutQuantity, reservedQuantity: 3 } },
          { ...product, id: 'draft-01', name: 'Trà chanh', imagePath: null,
            unit: 'Ly', price: 15000, active: false, inventory: { quantity: 0, reservedQuantity: 0 } },
        ], vouchers: [] };
    } else if (path === '/api/categories') {
      result = [{ id: 'drinks', name: 'Đồ uống' }];
    } else if (path === '/api/seller/orders/queue') {
      result = { open: 1, pending: 1 };
    } else if (path === '/api/seller/orders/history') {
      result = { page: 1, pageSize: 20, total: 0, items: [] };
    } else if (path === '/api/seller/orders') {
      result = [order];
    }
    await route.fulfill({ json: result });
  });
  return writes;
}

const targets = [
  { version: 'v1', origin: process.env.DOP_SELLER_V1_ORIGIN },
  { version: 'v3', origin: process.env.DOP_SELLER_V3_ORIGIN },
  ...(process.env.DOP_SELLER_V43_ORIGIN ? [{ version: 'v43', origin: process.env.DOP_SELLER_V43_ORIGIN }] : []),
];
for (const { version, origin } of targets) test.describe(version.toUpperCase(), () => {
  function sellerUrl(linkedOrder?: string) {
    const route = version === 'v43'
      ? '/#gian-hang-cua-toi' + (linkedOrder ? '?order=' + linkedOrder : '')
      : '/my-store?ui=' + version + (linkedOrder ? '&order=' + linkedOrder : '');
    return (origin ?? '') + route;
  }
  test('desktop keeps the filtered row still; draft guard and keyboard focus work', async ({ page }, info) => {
    test.skip((info.project.use.viewport?.width ?? 1440) < 1024, 'Desktop interaction');
    await sellerFixture(page);
    for (const width of [1440, 1280, 1024]) {
      // V43 uses hash navigation; start each viewport from a fresh app load.
      await page.goto('about:blank');
      await page.setViewportSize({ width, height: 900 });
      await page.goto(sellerUrl());
      const search = page.getByRole('searchbox', { name: 'Tìm sản phẩm của gian hàng' });
      await search.fill('Red Bull');
      const row = page.locator('.seller-product-row').filter({ has: page.getByText(product.name, { exact: true }) });
      if(version==='v1'){
        const art=row.locator('img[data-photo-calibrated][data-loaded]');
        await expect(art).toBeVisible();
        await expect(art).toHaveCSS('filter',/drop-shadow/);
      }
      const edit = row.getByRole('button', { name: 'Sửa', exact: true });
      const before = await row.boundingBox();
      await edit.click();
      const editor = page.getByRole('dialog', { name: 'Sửa sản phẩm' });
      const name = editor.getByRole('textbox', { name: 'Tên sản phẩm' });
      await expect(name).toBeFocused();
      if(version==='v1'){
        await expect(editor).toHaveClass(/dop-responsive-form-sheet/);
        await expect(editor).toHaveAttribute('data-sheet-placement','side');
        expect(await editor.evaluate(el=>el.matches(':modal'))).toBe(true);
        expect(await page.evaluate(()=>getComputedStyle(document.documentElement).overflow)).toBe('hidden');
        await expect(editor).not.toHaveAttribute('data-sheet-preparing',/./);
        await expect(editor).not.toHaveAttribute('data-sheet-motion',/./);
      }
      if(version==='v1'&&width===1440&&process.env.CAPTURE_SHEET_STAGE)await page.screenshot({path:process.env.CAPTURE_SHEET_STAGE+'/seller-product-1440.png',animations:'disabled'});
      const after = await row.boundingBox();
      expect(before).not.toBeNull();
      expect(after).not.toBeNull();
      for (const key of ['x', 'y', 'width', 'height'] as const) {
        expect(Math.abs(after![key] - before![key])).toBeLessThan(1);
      }
      await name.fill('Bản nháp');
      await page.keyboard.press('Escape');
      const discard = page.getByRole('dialog', { name: 'Bỏ thay đổi chưa lưu?' });
      if(version==='v1')await expectDialogCTA(discard,'Tiếp tục chỉnh sửa','danger-secondary');
      await discard.getByRole('button', { name: 'Tiếp tục chỉnh sửa' }).click();
      if(version==='v1') {
        // Escape below belongs to the editor, not to the closing native dialog.
        await expect(page.locator('.v1-confirmation-dialog')).toHaveCount(0);
        await expect(name).toBeFocused();
      }
      await expect(name).toHaveValue('Bản nháp');
      await page.keyboard.press('Escape');
      await discard.getByRole('button', { name: 'Bỏ thay đổi', exact: true }).click();
      await expect(editor).toHaveCount(0);
      await expect(edit).toBeFocused();
      await expect(search).toHaveValue('Red Bull');
      await expect(row.getByRole('button', { name: 'Điều chỉnh tồn', exact: true })).toBeVisible();
      const status = await row.locator('.seller-product-status').boundingBox();
      const action = await edit.boundingBox();
      expect(action!.x - (status!.x + status!.width)).toBeGreaterThanOrEqual(6);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      if (process.env.DOP_SELLER_PREVIEW_DIR) {
        await search.clear();
        await expect(page.locator('.seller-product-row')).toHaveCount(3);
        await page.evaluate(() => document.fonts.ready);
        await page.screenshot({path: `${process.env.DOP_SELLER_PREVIEW_DIR}/${version.toUpperCase()}-${width}-Bang-san-pham.png`});
        await edit.click();
        await expect(editor).toBeVisible();
        await page.screenshot({path: `${process.env.DOP_SELLER_PREVIEW_DIR}/${version.toUpperCase()}-${width}-Sua-san-pham.png`});
        await editor.getByRole('button', { name: 'Đóng', exact: true }).click();
        await expect(editor).toHaveCount(0);
      }
    }
  });

  test('V1 seller dropdowns match common controls and preserve selected values', async({page})=>{
    test.skip(version!=='v1');
    const writes=await sellerFixture(page);
    await page.goto(sellerUrl());
    await page.locator('.seller-workspace-tabs').getByRole('button',{name:'Sản phẩm'}).click();
    await page.getByRole('button',{name:'Thêm sản phẩm',exact:true}).click();
    const category=page.getByRole('button',{name:/^Danh mục:/});
    await expect(category).toBeVisible();await category.click();
    await expect(page.getByRole('listbox',{name:'Danh mục'})).toBeVisible();
    await page.getByRole('option',{name:'Đồ uống'}).click();
    await expect(category).toHaveAccessibleName(/Đồ uống/);
    await expect(category).toBeFocused();
    await page.getByRole('button',{name:'Đóng',exact:true}).click();
    await page.locator('.seller-workspace-tabs').getByRole('button',{name:'Voucher'}).click();
    await page.getByRole('button',{name:'Tạo voucher'}).click();
    const kind=page.getByRole('button',{name:/^Kiểu giảm:/});
    await kind.click();await page.getByRole('option',{name:'Giảm phần trăm (%)'}).click();
    await expect(kind).toHaveAccessibleName(/Giảm phần trăm/);
    await expect(page.getByRole('spinbutton',{name:'Giá trị giảm'})).toHaveAttribute('max','100');
    expect(writes).toHaveLength(0);
  });

  test('V1 import part selector handles more than 100 hidden products', async({page})=>{
    test.skip(version!=='v1');
    const writes=await sellerFixture(page,'ACTIVE',105,true);
    await page.goto(sellerUrl());
    await page.locator('.seller-workspace-tabs').getByRole('button',{name:'Sản phẩm'}).click();
    // On phones the independent import belongs to the account task menu.
    if ((page.viewportSize()?.width ?? 1440) <= 767) {
      await page.getByRole('button',{name:'Menu tài khoản',exact:true}).click();
      await expect(page.getByRole('dialog',{name:'Menu tài khoản'}).getByText('Tác vụ màn hình')).toBeVisible();
    } else {
      const more=page.locator('summary[aria-label="Tác vụ sản phẩm khác"]');
      if(await more.isVisible()) await more.click();
    }
    await page.getByRole('button',{name:'Nhập nhanh',exact:true}).click();
    const part=page.getByRole('button',{name:/^Phần danh sách:/});
    await expect(part).toBeVisible();
    await part.click();await page.getByRole('option',{name:'Phần 2',exact:true}).click();
    await expect(part).toHaveAccessibleName(/Phần 2/);
    expect(writes).toHaveLength(0);
  });

  test('V1 mobile stock sheet keeps validation and its row action linked', async({page})=>{
    test.skip(version!=='v1');
    const writes=await sellerFixture(page);
    await page.setViewportSize({width:390,height:844});
    await page.goto(sellerUrl());
    await page.locator('.seller-workspace-tabs').getByRole('button',{name:'Sản phẩm'}).click();
    const row=page.locator('.seller-product-row').filter({has:page.getByText(product.name,{exact:true})});
    await row.locator('summary').click();
    await row.getByRole('button',{name:'Điều chỉnh tồn',exact:true}).click();
    const sheet=page.getByRole('dialog',{name:'Điều chỉnh tồn: '+product.name});
    await expect(sheet).toBeVisible();
    const box=await sheet.boundingBox();
    expect(box!.x).toBe(0);
    expect(box!.y+box!.height).toBeGreaterThanOrEqual(842);
    await sheet.getByRole('button',{name:'Xác nhận cập nhật tồn'}).click();
    await expect(sheet.getByRole('spinbutton',{name:'Số lượng thay đổi'})).toBeFocused();
    await expect(sheet.getByText('Nhập số lượng thay đổi khác 0.')).toBeVisible();
    expect(writes).toHaveLength(0);
    await sheet.getByRole('spinbutton',{name:'Số lượng thay đổi'}).fill('2');
    await sheet.getByRole('textbox',{name:'Lý do'}).fill('Nhập thêm');
    if(process.env.CAPTURE_ACCOUNT_PATTERN)await page.screenshot({path:process.env.CAPTURE_ACCOUNT_PATTERN+'/seller-stock-sheet-390.png',animations:'disabled'});
    await page.keyboard.press('Escape');
    await page.getByRole('dialog',{name:'Bỏ thay đổi chưa lưu?'}).getByRole('button',{name:'Tiếp tục chỉnh sửa'}).click();
    await expect(sheet.getByRole('textbox',{name:'Lý do'})).toHaveValue('Nhập thêm');
    await sheet.getByRole('button',{name:'Xác nhận cập nhật tồn'}).click();
    await expect(sheet).toHaveCount(0);
    await expect(row).toContainText('8 khả dụng');
    expect(writes).toHaveLength(1);
  });

  test('V1 shared stock editor preserves a draft when desktop changes to mobile and back', async({page})=>{
    test.skip(version!=='v1');
    const writes=await sellerFixture(page);
    await page.emulateMedia({reducedMotion:'reduce'});
    await page.setViewportSize({width:1440,height:900});await page.goto(sellerUrl());
    const row=page.locator('.seller-product-row').filter({has:page.getByText(product.name,{exact:true})});
    await row.getByRole('button',{name:'Điều chỉnh tồn',exact:true}).click();
    const sheet=page.locator('dialog.dop-responsive-form-sheet[open]');
    await expect(sheet).toHaveCount(1);
    await sheet.getByLabel('Số lượng thay đổi').fill('3');
    await sheet.getByLabel('Lý do').fill('Nhập thêm khi đổi kích thước');
    for(const width of [390,1440]){
      await page.setViewportSize({width,height:900});
      await expect(sheet).toHaveCount(1);
      await expect(sheet.getByLabel('Số lượng thay đổi')).toHaveValue('3');
      await expect(sheet.getByLabel('Lý do')).toHaveValue('Nhập thêm khi đổi kích thước');
      await expect(sheet).toHaveAttribute('data-sheet-placement',width<768?'responsive':'side');
      expect(await sheet.evaluate(el=>el.matches(':modal'))).toBe(true);
      expect(writes).toHaveLength(0);
    }
    await sheet.getByRole('button',{name:'Xác nhận cập nhật tồn'}).click();
    await expect(sheet).toHaveCount(0);
    expect(writes).toHaveLength(1);
    await expect(row).toContainText('9 khả dụng');
    expect(await page.evaluate(()=>getComputedStyle(document.documentElement).overflow)).not.toBe('hidden');
  });

  test('desktop stock writes once; tab preference never overrides an order link', async ({ page }, info) => {
    test.skip((info.project.use.viewport?.width ?? 1440) < 1024, 'Desktop interaction');
    const writes = await sellerFixture(page);
    await page.goto(sellerUrl());
    const row = page.locator('.seller-product-row').filter({ has: page.getByText(product.name, { exact: true }) });
    await row.getByRole('button', { name: 'Điều chỉnh tồn', exact: true }).click();
    const stock = page.getByRole('dialog', { name: 'Điều chỉnh tồn' });
    await expect(stock).toBeVisible();
    if(version==='v1'){
      await expect(stock).toHaveClass(/dop-responsive-form-sheet/);
      await expect(stock).toHaveAttribute('data-sheet-placement','side');
      await expect(stock).not.toHaveAttribute('data-sheet-preparing',/./);
      await expect(stock).not.toHaveAttribute('data-sheet-motion',/./);
    }
    if(version==='v1'&&process.env.CAPTURE_SHEET_STAGE)await page.screenshot({path:process.env.CAPTURE_SHEET_STAGE+'/seller-stock-1440.png',animations:'disabled'});
    await stock.getByLabel('Số lượng thay đổi').fill('3');
    await stock.getByLabel('Lý do').fill('Nhập thêm');
    await stock.getByRole('button', { name: 'Xác nhận cập nhật tồn' }).click();
    await expect(stock).toHaveCount(0);
    await expect(row).toContainText('9 khả dụng');
    expect(writes).toEqual([{ path: '/api/seller/products/sku-04990/stock',
      body: { delta: 3, reason: 'Nhập thêm', expectedQuantity: 8, expectedReservedQuantity: 2, key: expect.any(String) } }]);
    await page.locator('.seller-workspace-tabs').getByRole('button', { name: 'Voucher' }).click();
    await expect(page.getByRole('heading', { name: 'Voucher của quầy' })).toBeVisible();
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Voucher của quầy' })).toBeVisible();
    await page.goto(sellerUrl(order.id));
    const part = page.locator('#seller-part-' + order.id);
    await expect(part).toHaveAttribute('aria-current', 'true');
    await part.getByRole('button', { name: 'Hủy phần đơn', exact: true }).click();
    const confirm = page.getByRole('dialog', { name: 'Xác nhận: Hủy phần đơn' });
    if (version === 'v1') {
      await expect(confirm.getByRole('button', { name: 'Quay lại', exact: true })).toBeFocused();
      await expect(confirm.getByRole('button', { name: 'Hủy phần đơn', exact: true })).toHaveClass(/purchase-btn-danger/);
    } else {
      await expect(part.getByRole('heading', { name: 'Xác nhận: Hủy phần đơn' })).toBeFocused();
      await expect(part.getByRole('button', { name: 'Hủy phần đơn', exact: true })).toHaveClass(/seller-confirm-cancel/);
    }
    if (process.env.DOP_SELLER_PREVIEW_DIR)
      await page.screenshot({path: `${process.env.DOP_SELLER_PREVIEW_DIR}/${version.toUpperCase()}-1440-Huy-phan-don.png`});
    await (version === 'v1' ? confirm : part).getByRole('button', { name: 'Quay lại', exact: true }).click();
    expect(writes).toHaveLength(1);
  });

  test('V1 seller decision modal cancels safely and sends one reviewed order update', async ({page}) => {
    test.skip(version !== 'v1', 'V1 modal only');
    const writes=await sellerFixture(page);
    for(const width of [320,390,1440]){
      await page.setViewportSize({width,height:width===320?568:900});await page.goto(sellerUrl(order.id));
      const part=page.locator('#seller-part-'+order.id), trigger=part.getByRole('button',{name:'Hủy phần đơn',exact:true});
      await trigger.click();const dialog=page.getByRole('dialog',{name:'Xác nhận: Hủy phần đơn'});
      await expect(dialog).toBeVisible();await expect(dialog.getByRole('button',{name:'Quay lại',exact:true})).toBeFocused();
      await expectDialogCTA(dialog,'Hủy phần đơn');
      const bounds=await dialog.boundingBox();expect(bounds!.x).toBeGreaterThanOrEqual(0);expect(bounds!.x+bounds!.width).toBeLessThanOrEqual(width+1);
      await page.keyboard.press('Escape');await expect(dialog).toHaveCount(0);await expect(trigger).toBeFocused();
      await trigger.click();await expect(dialog).toBeVisible();await page.mouse.click(3,3);await expect(dialog).toHaveCount(0);expect(writes).toHaveLength(0);
    }
    await page.locator('#seller-part-'+order.id).getByRole('button',{name:'Hủy phần đơn',exact:true}).click();
    const dialog=page.getByRole('dialog',{name:'Xác nhận: Hủy phần đơn'});
    await dialog.getByRole('button',{name:'Hủy phần đơn',exact:true}).click();
    await expect(dialog).toHaveCount(0);expect(writes).toEqual([{path:'/api/seller/orders/'+order.id,body:{status:'cancelled',expectedStatus:'pending'}}]);
  });

  test('desktop stock save keeps the operator’s place in a long table', async ({ page }, info) => {
    test.skip((info.project.use.viewport?.width ?? 1440) < 1024, 'Desktop interaction');
    const writes = await sellerFixture(page, 'ACTIVE', 40);
    await page.goto(sellerUrl());
    const rows = page.locator('.seller-product-row');
    await expect(rows).toHaveCount(43);
    const filter = version==='v1' ? page.getByRole('button', { name: /^Trạng thái sản phẩm:/ }) : page.getByRole('combobox', { name: 'Trạng thái sản phẩm' });
    const readFilter = () => version==='v1' ? filter.getAttribute('aria-label') : filter.inputValue();
    const originalFilter = await readFilter();

    const saveStock = async (row: ReturnType<typeof page.locator>) => {
      const button = row.getByRole('button', { name: 'Điều chỉnh tồn', exact: true });
      await button.click();
      const dialog = page.getByRole('dialog', { name: 'Điều chỉnh tồn' });
      await dialog.getByLabel('Số lượng thay đổi').fill('3');
      await dialog.getByLabel('Lý do').fill('Nhập thêm');
      await dialog.getByRole('button', { name: 'Xác nhận cập nhật tồn' }).click();
      await expect(dialog).toHaveCount(0);
    };
    const row = rows.filter({ has: page.getByText(product.name, { exact: true }) });
    const trigger = row.getByRole('button', { name: 'Điều chỉnh tồn', exact: true });
    await trigger.scrollIntoViewIfNeeded();
    const before = await trigger.boundingBox();
    await saveStock(row);
    await expect(row).toContainText('9 khả dụng');
    await expect(trigger).toBeFocused();
    await expect(trigger).toBeInViewport({ ratio: 1 });
    expect(Math.abs((await trigger.boundingBox())!.y - before!.y)).toBeLessThan(2);
    expect(await readFilter()).toEqual(originalFilter);
    expect(writes.map(write => write.path)).toEqual(['/api/seller/products/sku-04990/stock']);

    if(version==='v1'){await filter.click();await page.getByRole('option',{name:'Hết hàng',exact:true}).click();}
    else await filter.selectOption({ label: 'Hết hàng' });
    const soldOutFilter = await readFilter();
    const soldOut = rows.filter({ has: page.getByText('Red Bull Extra 250 ml', { exact: true }) });
    await saveStock(soldOut);
    await expect(soldOut).toHaveCount(0);
    expect(await readFilter()).toEqual(soldOutFilter);
    await expect(filter).toBeFocused();
    await expect(filter).toBeInViewport({ ratio: 1 });
    expect(writes.map(write => write.path)).toEqual([
      '/api/seller/products/sku-04990/stock', '/api/seller/products/sku-07617/stock',
    ]);
  });

  test('mobile retains the inline editor and the original overflow actions', async ({ page }, info) => {
    test.skip((info.project.use.viewport?.width ?? 1440) > 610, 'Mobile regression');
    await sellerFixture(page);
    await page.goto(sellerUrl());
    await expect(page.getByRole('heading', { name: 'Hồ sơ gian hàng' })).toBeVisible();
    await page.locator('.seller-workspace-tabs').getByRole('button', { name: 'Sản phẩm' }).click();
    const row = page.locator('.seller-product-row').filter({ has: page.getByText(product.name, { exact: true }) });
    await row.getByLabel('Thao tác ' + product.name).click();
    await expect(row.getByRole('button', { name: 'Điều chỉnh tồn' })).toBeVisible();
    await row.getByRole('button', { name: 'Sửa', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Sửa sản phẩm' })).toBeVisible();
    await expect(page.locator('dialog.seller-desktop-editor, dialog.v3-seller-editor-surface')).toHaveCount(0);
  });

  test('desktop keeps a shop awaiting approval on its profile', async ({ page }, info) => {
    test.skip((info.project.use.viewport?.width ?? 1440) < 1024, 'Desktop interaction');
    await sellerFixture(page, 'PENDING');
    await page.goto(sellerUrl());
    await expect(page.getByRole('heading', { name: 'Hồ sơ gian hàng' })).toBeVisible();
  });
});

test('V1 seller import preview/commit keep the exact waiting CTA and block duplicate requests',async({page})=>{
 await page.setViewportSize({width:1440,height:900});
 const writes=await sellerFixture(page);
 let releasePreview=()=>{},releaseCommit=()=>{};
 const previewGate=new Promise<void>(r=>releasePreview=r),commitGate=new Promise<void>(r=>releaseCommit=r);
 let previews=0,commits=0;
 await page.route('**/api/seller/products/import/preview',async route=>{
  previews++;await previewGate;return route.fulfill({json:{reviewToken:'qa-review',rows:[{row:1,productId:'',action:'create',fields:{name:'Bánh thử',category:'drinks',unit:'Gói',price:12000,oldPrice:null}}]}});
 });
 await page.route('**/api/seller/products/import/commit',async route=>{commits++;await commitGate;return route.fallback();});
 await page.goto((process.env.DOP_SELLER_V1_ORIGIN??'')+'/my-store?ui=v1');
 await page.locator('.seller-workspace-tabs').getByRole('button',{name:'Sản phẩm'}).click();
 const importTrigger=page.getByRole('button',{name:'Nhập nhanh',exact:true});
 await importTrigger.click();
 const paste=page.locator('#seller-import-paste');
 await paste.fill('Mã hệ thống (để trống khi tạo mới)\tTên sản phẩm\tDanh mục\tĐơn vị\tGiá bán (VND)\tGiá gốc (VND)\tThương hiệu\tMô tả\n\tBánh thử\tĐồ uống\tGói\t12000\t\t\t');
 try{
  const previewButton=page.getByRole('button',{name:'Xem trước',exact:true});const previewSize=await captureButtonSize(previewButton);
  await previewButton.click();await expect.poll(()=>previews).toBe(1);
  const waiting=page.getByRole('button',{name:'Đang kiểm tra…',exact:true});
  await expect(waiting).toHaveAttribute('aria-busy','true');await expect(waiting).toBeDisabled();
  await expectButtonSize(waiting,previewSize);
  await waiting.evaluate(el=>(el as HTMLButtonElement).click());expect(previews).toBe(1);
 }finally{releasePreview();}
 const commit=page.getByRole('button',{name:'Xác nhận lưu nháp',exact:true});
 try{
  const commitSize=await captureButtonSize(commit);await commit.click();await expect.poll(()=>commits).toBe(1);
  const waiting=page.getByRole('button',{name:'Đang lưu…',exact:true});
  await expect(waiting).toHaveAttribute('aria-busy','true');await expect(waiting).toBeDisabled();
  await expectButtonSize(waiting,commitSize);
  await waiting.evaluate(el=>(el as HTMLButtonElement).click());expect(commits).toBe(1);
 }finally{releaseCommit();}
 await expect(page.getByText('Đã lưu sản phẩm nháp.',{exact:true})).toBeVisible();
 expect(writes.filter(row=>row.path==='/api/seller/products/import/commit')).toHaveLength(1);
});
