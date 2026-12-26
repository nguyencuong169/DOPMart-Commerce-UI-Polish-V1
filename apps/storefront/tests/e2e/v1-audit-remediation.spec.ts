import { expect, test, type Page, type Locator } from '@playwright/test';
import type { Product } from '../../src/types';

const product: Product = {
  id: 'sku-75708', name: 'Xúc xích heo Ponnie', unit: 'Gói 4 cây x 70g',
  category: 'noodles', brand: 'Ponnie', price: 33300, oldPrice: 38300,
  badge: '', isNew: false, isFeatured: true, desc: '', origin: 'Việt Nam',
  shelfLife: '', calories: '', sugar: '', sodium: '', protein: '',
  inventory: { quantity: 20 }, imagePath: null,
};
const profile = { id: 'qa-mobile', name: 'Nguyễn Minh Anh', email: 'qa@example.test', phone: '0900000000' };
const store = {
  id: 'qa-store', name: 'Gian hàng thử nghiệm', tagline: 'Đồ ăn nhà làm', description: '',
  ownerName: 'Nguyễn Minh Anh', contactInfo: '', themeTone: 'green', status: 'ACTIVE',
  dailyHours: null, sortOrder: 0, availability: 'open', isOpenNow: true,
  activeProductCount: 1, inStockProductCount: 1, availableProductCount: 1, previewProducts: [product],
};
async function fixture(page: Page) {
  await page.addInitScript(() => localStorage.setItem('dop_customer_access_token', 'qa-v1-mobile'));
  await page.route('**/api/**', async route => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith('/invite/missing')) return route.fulfill({ status: 404, json: { message: 'Not found' } });
    const json = path === '/api/products' ? [product]
      : path === '/api/products/'+product.id ? product
      : path === '/api/categories' ? [{id:'noodles',name:'Mì & xúc xích'}]
      : path === '/api/commerce/profile' ? profile
      : path === '/api/commerce/cart' ? [{productId:product.id, quantity:1, unitPrice:product.price, unitName:product.unit, availableUnitStock:20, product}]
      : path === '/api/partner-stores' ? [store]
      : path === '/api/seller' ? { store, products:[product], vouchers:[] }
      : path === '/api/commerce/wishlist' ? [{productId:product.id}] : [];
    await route.fulfill({ json });
  });
  await page.emulateMedia({ reducedMotion:'reduce' });
}
async function inside(page: Page, el: Locator) {
  const box = await el.boundingBox(); expect(box).not.toBeNull();
  expect(box!.x).toBeGreaterThanOrEqual(0);
  expect(box!.x + box!.width).toBeLessThanOrEqual(page.viewportSize()!.width + 1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
  return box!;
}

async function shot(page:Page,name:string) {
  await page.evaluate(()=>document.fonts.ready);
  await page.screenshot({path:test.info().outputPath(name+'.png'),animations:'disabled'});
}
for(const width of [320,390,1440]) {
  test('V1 market shows exactly one status label '+width,async({page})=>{
    await page.setViewportSize({width,height:844});await fixture(page);
    await page.goto('/partner-stores?ui=v1');
    if(width<768) {
      const filter=page.getByRole('button',{name:/^Lọc trạng thái gian hàng:/});
      await expect(filter).toBeVisible(); await shot(page,'market');
      const rect=await inside(page,filter);
      expect(rect.height).toBeGreaterThanOrEqual(44);
      expect(rect.width).toBeGreaterThanOrEqual(44);
      await expect(filter.locator('.v1-mobile-toolbar-symbol')).toBeVisible();
      await expect(filter.locator('span')).toBeHidden();
      await filter.click();
      const options=page.getByRole('listbox',{name:'Lọc trạng thái gian hàng'});
      await expect(options.getByRole('option')).toHaveCount(3);
      await options.getByRole('option',{name:/Chưa nhận đơn/}).click();
      await expect(filter).toHaveAttribute('aria-label',/Chưa nhận đơn/);
      await expect(filter).toBeFocused();
    } else {
      const filters=page.getByRole('group',{name:'Lọc trạng thái gian hàng'}).getByRole('button');
      await expect(filters).toHaveCount(3);await shot(page,'market');
      for(const button of (await filters.all()).slice(1)){
        await expect(button.locator(':is(.v1-market-filter-full,.v1-market-filter-short):visible')).toHaveCount(1);
        const rect=await inside(page,button);expect(rect.height).toBeGreaterThanOrEqual(44);
      }
      await filters.last().click();await expect(filters.last()).toHaveAttribute('aria-pressed','true');
    }
  });
  test('V1 missing invite uses readable panel '+width,async({page})=>{
    await page.setViewportSize({width,height:844});await fixture(page);
    await page.goto('/group-order/missing?ui=v1');
    const error=page.locator('.gs-v1-load-failure');await expect(error.getByRole('alert')).toBeVisible();
    await shot(page,'group');
    expect(await error.evaluate(el=>parseFloat(getComputedStyle(el).paddingInlineStart))).toBeGreaterThanOrEqual(12);
    await expect(error.getByRole('link',{name:'Về Nhóm của tôi'})).toBeVisible();
    await error.getByRole('link',{name:'Về Nhóm của tôi'}).click();await expect(page).toHaveURL(/group-orders/);
  });
}
for(const width of [320,390]) {
  test('V1 auth CTA follows fields on phones '+width,async({page})=>{
    await page.setViewportSize({width,height:900});await page.route('**/api/**',r=>r.fulfill({json:[]}));
    for(const mode of ['login','register']){
      await page.goto('/'+mode+'?ui=v1');
      const form=page.locator('.v1-login-card'),submit=form.locator('.commerce-auth-submit'),hint=form.locator('.v1-pass-hint-row');
      await expect(submit).toBeVisible();await shot(page,mode);
      const h=await hint.boundingBox(),a=await submit.boundingBox();
      expect(a!.y-h!.y-h!.height).toBeLessThanOrEqual(32);expect(a!.height).toBeGreaterThanOrEqual(44);
      await inside(page,submit);
    }
  });
  test('V1 mobile feed post action is docked without covering feed '+width,async({page})=>{
    await page.setViewportSize({width,height:844});await fixture(page);
    const now=Date.now();
    const entries=Array.from({length:8},(_,i)=>({id:'qa-'+i,author:'Đồng nghiệp '+i,title:'Món đồ văn phòng '+i,type:'Cần bán',body:'Có thể xem tại văn phòng.',contact:'Nhắn mình',detail:'250.000đ',created:now-i*60000,until:now+86400000,own:false,ended:false,expired:false,version:1,likeCount:0,commentCount:0,liked:false,reaction:null,reactions:{heart:0,haha:0,wow:0,sad:0},images:[]}));
    await page.route('**/api/commerce/classifieds**',r=>r.fulfill({json:{entries,mine:[],hiddenCount:0}}));
    await page.goto('/rao-vat?ui=v1');
    const post=page.getByRole('button',{name:'Đăng bài',exact:true}).first();await expect(post).toBeVisible();
    await shot(page,'feed');
    await expect(post).not.toHaveCSS('position','fixed');const box=await inside(page,post);expect(box.height).toBeGreaterThanOrEqual(44);
    await post.click();await expect(page.locator('.cf-composer[data-open=true]')).toBeVisible();
  });
}

for(const width of [390,1440]) {
  test('V1 cart products precede secondary group entry '+width,async({page})=>{
    await page.setViewportSize({width,height:844});await fixture(page);await page.goto('/cart?ui=v1');
    const group=page.locator('#cart-group-order'),items=page.locator('.cart25-items');
    await expect(items).toBeVisible();await expect(group).toBeVisible();await shot(page,'cart');
    expect(await items.evaluate(e=>Boolean(e.compareDocumentPosition(document.querySelector('#cart-group-order')!) & Node.DOCUMENT_POSITION_FOLLOWING))).toBe(true);
    await expect(group.getByRole('button',{name:'Tạo nhóm',exact:true})).toBeEnabled();
    await group.getByRole('button',{name:'Nhập mã mời'}).click();await expect(group.getByLabel('Mã mời hoặc link nhóm')).toBeFocused();
  });
  test('V1 confirmed empty history keeps refresh and shopping without redundant filters '+width,async({page})=>{
    await page.setViewportSize({width,height:844});await fixture(page);await page.goto('/orders?ui=v1');
    await expect(page.getByText('Bạn chưa có đơn hàng',{exact:true})).toBeVisible();await shot(page,'orders');
    await expect(page.getByRole('button',{name:/^Lọc trạng thái đơn:/})).toHaveCount(0);
    await expect(page.getByLabel('Tìm theo mã đơn hoặc sản phẩm')).toHaveCount(0);
    await expect(page.getByRole('button',{name:'Làm mới trạng thái'})).toBeVisible();
    await expect(page.getByRole('link',{name:'Khám phá cửa hàng'})).toBeVisible();
    await page.getByRole('button',{name:'Làm mới trạng thái'}).click();
    await expect(page.getByText('Bạn chưa có đơn hàng',{exact:true})).toBeVisible();
  });
}
