import { expect, test, type Page } from '@playwright/test';
import type { Product } from '../../src/types';

const products:Product[] = Array.from({length:25},(_,i)=>({
  id:'product-'+i, name:i===0?'Red Bull 250 ml':`Món ăn văn phòng ${i}`, price:15000, oldPrice:null,
  category:'snacks', badge:'', isNew:i===1, isFeatured:false, desc:'', unit:'Gói',
  brand:'DOP', origin:'', shelfLife:'', calories:'', sugar:'', sodium:'', protein:'',
  inventory:{quantity:20},
}));
const combos=Array.from({length:7},(_,i)=>({
  ...products[0], id:'combo:'+i, name:'Combo '+i, category:'combo',
  comboItems:[{productId:products[0]!.id,qty:1},{productId:products[1]!.id,qty:1}],
}));
async function installFixture(page:Page, withGroup = false) {
  await page.addInitScript((activeGroup) => {
    localStorage.setItem('dop_customer_access_token','mock-browser-test');
    if(activeGroup)localStorage.setItem('dop_group_shopping_v1',JSON.stringify({code:'demo-room',mode:'personal'}));
  }, withGroup);
  await page.route('**/api/**', async route => {
    const path=new URL(route.request().url()).pathname;
    const id=path.startsWith('/api/products/')?decodeURIComponent(path.slice(14)):undefined;
    const result=id?[...combos,...products].find(p=>p.id===id):
      path==='/api/commerce/profile'?{id:'member',name:'Khách kiểm thử',email:'preview@example.test'}:
      withGroup&&path==='/api/commerce/notifications'?{items:[],unreadCount:12}:
      withGroup&&path==='/api/commerce/cart'?[{productId:'product-0',quantity:3,product:{...products[0],active:true}}]:
      withGroup&&path==='/api/commerce/wishlist'?[{productId:'product-1'}]:
      withGroup&&path==='/api/commerce/group-orders/invite/demo-room'?{
        id:'fixture-group',inviteCode:'demo-room',name:'Nhóm kiểm thử',status:'OPEN',
        expiresAt:new Date(Date.now()+60000).toISOString(),isMember:true,
        members:[{isMe:true,items:[{productId:'product-0',quantity:2}]}],
      }:
      path==='/api/products'?[...combos,...products]:path==='/api/categories'?
        [{id:'snacks',name:'Snack'},{id:'combo',name:'Combo'}]:[];
    await route.fulfill({ status:result?200:404, json:result??{} });
  });
  await page.emulateMedia({reducedMotion:'reduce'});
}
const noDocumentOverflow = (page:Page)=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth);

test('homepage combo shelf, five wide catalog columns and a balanced masthead on all slides', async ({page})=>{
  await installFixture(page);
  for(const width of [960,1024,1200,1440,1920]){
    await page.setViewportSize({width,height:900});
    await page.goto('/');
    await expect(page.locator('#combo-shelf .commerce-combo-card')).toHaveCount(5);
    // Home shows combos in the shared adaptive grid, with no horizontal overflow.
    await expect(page.locator('#combo-shelf .commerce-combo-grid')).toBeVisible();
    expect(await noDocumentOverflow(page)).toBe(true);
    for(let i=0;i<3;i++){
      await page.locator('.campaign-tab').nth(i).click();
      await expect(page.locator('.campaign-tab').nth(i)).toHaveAttribute('aria-pressed','true');
      await expect(page.locator('.campaign-pack')).toBeVisible();
      const bounds=await page.evaluate(()=>{
        const get=(s:string)=>document.querySelector(s)!.getBoundingClientRect();
        const masthead=get('.header-inner'),copy=get('.campaign-copy'),art=get('.campaign-art'),nav=get('.commerce-primary-nav'),search=get('.commerce-search'),actions=get('.header-actions');
        // V1 copy stays on the masthead rail, but the approved larger artwork
        // aligns to the outer hero grid rail instead of the narrower menu.
        const banner=document.querySelector('.campaign-banner')!;
        const outerRight=banner.getBoundingClientRect().right-parseFloat(getComputedStyle(banner).paddingRight);
        return { left:Math.abs(masthead.left-copy.left),right:Math.abs(outerRight-art.right),
          gap:art.left-copy.right, navOverlap:nav.right-search.left, searchOverlap:search.right-actions.left,
          width:search.width };
      });
      expect(bounds.left).toBeLessThan(2);
      expect(bounds.right).toBeLessThan(2);
      expect(bounds.gap).toBeGreaterThanOrEqual(10);
      expect(bounds.navOverlap).toBeLessThanOrEqual(0);
      expect(bounds.searchOverlap).toBeLessThanOrEqual(0);
      expect(bounds.width).toBeLessThanOrEqual(320);
    }
    expect(await noDocumentOverflow(page)).toBe(true);
  }
  await page.goto('/products');
  const grid=page.locator('.catalog213-results > .product-grid');
  await expect(grid.locator('.product-card')).toHaveCount(24);
  expect(await grid.evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(' ').length)).toBe(5);
  await expect(page.getByRole('button',{name:'Trang 2'})).toBeVisible();
});

test('search opens without catalog shortcuts, and Escape and result navigation work at each breakpoint',async({page})=>{
  await installFixture(page);
  for(const width of [320,390,768,1440]){
    await page.setViewportSize({width,height:900});
    await page.goto('/');
    if(width<768)await page.getByRole('button',{name:'Mở tìm kiếm sản phẩm'}).click();
    const input=page.getByRole('searchbox',{name:'Tìm sản phẩm'});
    await input.click();
    const panel=page.locator('.commerce28-search-results');
    await expect(panel).toBeVisible();
    await expect(panel.getByRole('group',{name:'Danh mục tìm kiếm'})).toHaveCount(0);
    await input.fill('red bull');
    await expect(panel.getByText('Red Bull 250 ml')).toBeVisible();
    await input.press('ArrowDown');
    await expect(panel.getByRole('button',{name:/Red Bull 250 ml/}).first()).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(panel).toHaveCount(0);
    if(width<768) {
      const toggle=page.getByRole('button',{name:'Mở tìm kiếm sản phẩm'});
      await expect(toggle).toBeFocused();await toggle.click();
    }
    await input.click();
    await input.fill('zzzznotfoundxyz');
    await expect(panel.getByText(/Chưa tìm thấy sản phẩm/i)).toBeVisible();
    await input.fill('red bull');
    await panel.getByText('Red Bull 250 ml').click();
    await expect(page).toHaveURL(/\/product\?id=product-0$/);
    expect(await noDocumentOverflow(page)).toBe(true);
  }
});

test('one breadcrumb style for two, three and four levels; About points to the real footer',async({page})=>{
  await installFixture(page);
  for(const width of [320,375,768,1440]){
    await page.setViewportSize({width,height:900});
    for(const [path,expected] of [
      ['/products',['Trang chủ','Sản phẩm']],
      ['/products?category=snacks',['Trang chủ','Sản phẩm','Snack']],
      ['/product?id=product-0',['Trang chủ','Sản phẩm','Snack','Red Bull 250 ml']],
    ] as const){
      await page.goto(path);
      const trail=page.locator('.breadcrumb-trail');
      if(width<768) await expect(trail).toBeHidden();
      else await expect(trail).toBeVisible();
      await expect(trail.locator('li')).toHaveText([...expected]);
      await expect(trail.locator('[aria-current="page"]')).toHaveText(expected.at(-1)!);
      expect(await noDocumentOverflow(page)).toBe(true);
    }
  }
  await page.goto('/');
  await expect(page.locator('main #about-dop')).toHaveCount(0);
  const footer=page.locator('footer#about-dop');
  await footer.scrollIntoViewIfNeeded();
  await expect(footer.getByRole('heading',{name:'Quầy DOP Mart',exact:true})).toBeAttached();
  await expect(footer.getByText('Giao tận bàn miễn phí',{exact:true})).toBeInViewport();
});

for(const width of [960,1024,1280,1366,1440,1882,2048]){
  test(`desktop SaaS header fits both carts, unread bell and search, and closes dropdowns correctly at ${width}`,async({page})=>{
    await installFixture(page,true);
    await page.setViewportSize({width,height:900});
    await page.goto('/');
    test.skip(await page.locator('html').getAttribute('data-storefront-design') === 'v2', 'V2 keeps the legacy header');
    const header=page.locator('.saas-header');
    const group=header.getByRole('link',{name:'Giỏ nhóm, 2 sản phẩm'});
    const personal=header.getByRole('link',{name:'Giỏ cá nhân, 3 sản phẩm'});
    const community=header.getByRole('button',{name:/^Cộng đồng(?: DOP)?$/});
    const bell=header.getByRole('button',{name:'Thông báo, 12 chưa đọc'});
    const account=header.locator('#hdr-account-btn');
    const input=header.getByRole('searchbox',{name:'Tìm sản phẩm'});

    await expect(group).toHaveAttribute('href','/group-order/demo-room');
    await expect(personal).toHaveAttribute('href','/cart');
    await expect(group.locator('.badge-dot')).toBeVisible();
    await expect(personal.locator('.badge-dot')).toBeVisible();
    await expect(bell).toBeVisible();
    if (await page.locator('html').getAttribute('data-storefront-design') === 'v1') {
      await expect(page.locator('.top-strip')).toHaveCount(0);
      await expect(header.locator('.cart-link-label')).toHaveCount(0);
      await expect(header.locator('.saas-cart-divider')).toHaveCount(0);
      for (const slide of [0, 1, 2]) {
        await page.locator('.campaign-tab').nth(slide).click();
        await expect(page.locator('.storefront-layout')).toHaveAttribute('data-header-mode', 'campaign');
        await page.mouse.move(width - 1, 899);
        for (const control of [group, personal, bell]) {
          await expect(control).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
          await expect(control).toHaveCSS('border-top-width', '0px');
          await expect(control).toHaveCSS('color', 'rgb(255, 255, 255)');
          const bounds = (await control.boundingBox())!;
          expect(bounds.width).toBeGreaterThanOrEqual(44);
          expect(bounds.height).toBeGreaterThanOrEqual(44);
        }
      }
      await page.evaluate(() => window.scrollTo({ top: 500, behavior: 'instant' }));
      await expect(page.locator('.storefront-layout')).toHaveAttribute('data-header-mode', 'standard');
      for (const control of [group, personal, bell]) {
        await expect(control).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
        await expect(control).toHaveCSS('border-top-width', '0px');
      }
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
      await expect(page.locator('.storefront-layout')).toHaveAttribute('data-header-mode', 'campaign');
    }
    await input.fill('Red Bull');
    await expect(page.locator('.commerce28-search-results')).toContainText('Red Bull 250 ml');
    const clear=header.getByRole('button',{name:'Xóa tìm kiếm'});
    const submit=header.getByRole('button',{name:'Tìm',exact:true});
    const edge=await page.evaluate(()=>document.body.clientWidth);
    for(const control of [group,personal,community,bell,account,input,clear,submit]){
      const box=await control.boundingBox();
      expect(box).not.toBeNull();
      expect(box!.x).toBeGreaterThanOrEqual(0);
      expect(box!.x+box!.width).toBeLessThanOrEqual(edge);
    }
    const clearBox=(await clear.boundingBox())!;
    const submitBox=(await submit.boundingBox())!;
    expect(clearBox.x+clearBox.width).toBeLessThanOrEqual(submitBox.x);
    const inputTextWidth=await input.evaluate(el=>{
      const css=getComputedStyle(el);
      return el.getBoundingClientRect().width - parseFloat(css.paddingInlineStart) - parseFloat(css.paddingInlineEnd)
        - parseFloat(css.borderInlineStartWidth) - parseFloat(css.borderInlineEndWidth);
    });
    expect(inputTextWidth).toBeGreaterThanOrEqual(60);

    if(width===960){
      await input.press('Escape');
      await community.focus();
      await page.keyboard.press('Enter');
      const links=header.locator('#storefront-community-links');
      await expect(links.getByRole('link',{name:/Đặt hàng nhóm/})).toBeVisible();
      await page.keyboard.press('Tab');
      await expect(links.getByRole('link').first()).toBeFocused();
      await page.keyboard.press('Escape');
      await expect(community).toBeFocused();
      await expect(links).toBeHidden();
      await bell.click();
      await expect(bell).toHaveAttribute('aria-expanded','true');
      await account.click();
      await expect(bell).toHaveAttribute('aria-expanded','false');
      const wishlist=header.locator('#storefront-account-links').getByRole('link',{name:/Yêu thích/});
      await expect(wishlist).toHaveAttribute('href','/account?tab=wishlist');
      await input.click();
      await expect(wishlist).toBeHidden();
    }
    await input.press('Escape');
    await input.press('Enter');
    await expect(page).toHaveURL(/\/products\?q=Red\+Bull$/);
    expect(await noDocumentOverflow(page)).toBe(true);
  });
}

test('V1 mobile keeps notifications in the masthead and both carts in the dock', async ({page}) => {
  await installFixture(page, true);
  for (const width of [320,390,430]) {
    await page.setViewportSize({width,height:844});
    await page.goto('/');
    test.skip(await page.locator('html').getAttribute('data-storefront-design') !== 'v1', 'V1 icon header');
    const header=page.locator('.commerce-header');
    const dock=page.locator('.mobile-bnav');
    const bell=header.getByRole('button',{name:'Thông báo, 12 chưa đọc'});
    await expect(bell).toBeVisible();
    await expect(page.locator('.top-strip')).toHaveCount(0);
    await expect(header.locator('#hdr-cart-btn')).toBeHidden();
    await expect(header.locator('#hdr-group-cart-btn')).toBeHidden();
    await expect(dock.getByRole('link',{name:'Giỏ cá nhân, 3 sản phẩm'})).toHaveAttribute('href','/cart');
    await expect(dock.getByRole('link',{name:'Giỏ nhóm, 2 sản phẩm'})).toHaveAttribute('href','/group-order/demo-room');
    await expect(bell).toHaveCSS('background-color','rgba(0, 0, 0, 0)');
    await expect(bell).toHaveCSS('border-top-width','0px');
    await expect(bell).toHaveCSS('color','rgb(255, 255, 255)');
    const bounds=(await bell.boundingBox())!;
    expect(bounds.width).toBeGreaterThanOrEqual(44);
    expect(bounds.height).toBeGreaterThanOrEqual(44);
    await bell.click();
    await expect(bell).toHaveAttribute('aria-expanded','true');
    await page.getByRole('button',{name:'Đóng thông báo'}).click();
    await expect(bell).toHaveAttribute('aria-expanded','false');
    expect(await noDocumentOverflow(page)).toBe(true);
  }
});
