import { expect, test, type Page } from '@playwright/test';
import type { Product } from '../../src/types';

const products:Product[] = Array.from({length:17},(_,i)=>({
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
      path==='/api/commerce/profile'?{name:'Khách kiểm thử',email:'preview@example.test'}:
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

test('homepage combo shelf, six wide catalog columns and a balanced masthead on all slides', async ({page})=>{
  await installFixture(page);
  for(const width of [960,1024,1200,1440,1920]){
    await page.setViewportSize({width,height:900});
    await page.goto('/');
    await expect(page.locator('#combo-shelf .commerce-combo-card')).toHaveCount(5);
    // Home lists combos in one column, two from 1200px so wide rows do not leave a gap.
    expect(await page.locator('#combo-shelf .home-combo-list').evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(' ').length)).toBe(width >= 1200 ? 2 : 1);
    for(let i=0;i<3;i++){
      await page.locator('.campaign-tab').nth(i).click();
      await expect(page.locator('.campaign-tab').nth(i)).toHaveAttribute('aria-pressed','true');
      await expect(page.locator('.campaign-pack')).toBeVisible();
      const bounds=await page.evaluate(()=>{
        const get=(s:string)=>document.querySelector(s)!.getBoundingClientRect();
        const masthead=get('.header-inner'),copy=get('.campaign-copy'),art=get('.campaign-art'),nav=get('.commerce-primary-nav'),search=get('.commerce-search'),actions=get('.header-actions');
        return { left:Math.abs(masthead.left-copy.left),right:Math.abs(masthead.right-art.right),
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
  await expect(grid.locator('.product-card')).toHaveCount(12);
  expect(await grid.evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(' ').length)).toBe(6);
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
    await expect(panel.locator('.commerce28-search-product').first()).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(panel).toHaveCount(0);
    if(width<768) {
      const toggle=page.getByRole('button',{name:'Mở tìm kiếm sản phẩm'});
      await expect(toggle).toBeFocused();await toggle.click();
    }
    await input.click();
    await input.fill('zzzznotfoundxyz');
    await expect(panel.getByText('Chưa tìm thấy sản phẩm')).toBeVisible();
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
      const trail=page.getByRole('navigation',{name:'Đường dẫn'});
      await expect(trail).toBeVisible();
      await expect(trail.getByRole('listitem')).toHaveText([...expected]);
      await expect(trail.locator('[aria-current="page"]')).toHaveText(expected.at(-1)!);
      expect(await noDocumentOverflow(page)).toBe(true);
    }
  }
  await page.goto('/');
  await expect(page.locator('main #about-dop')).toHaveCount(0);
  await page.getByRole('navigation',{name:'Điều hướng chính'}).getByRole('link',{name:'Về DOP Mart'}).click();
  await expect(page.locator('footer#about-dop')).toBeInViewport();
});

test('desktop icon actions preserve both carts and leave usable width for search',async({page})=>{
  await installFixture(page,true);
  for(const width of [960,1024,1280,1366,1440,1882,2048]){
    await page.setViewportSize({width,height:900});
    await page.goto('/');
    const group=page.getByRole('link',{name:'Giỏ nhóm, 2 sản phẩm'});
    const personal=page.getByRole('link',{name:'Giỏ cá nhân, 3 sản phẩm'});
    await expect(group).toHaveAttribute('href','/group-order/demo-room');
    await expect(personal).toHaveAttribute('href','/cart');
    await expect(group.locator('.badge-dot')).toBeVisible();
    await expect(personal.locator('.badge-dot')).toBeVisible();
    await expect(page.locator('.header-actions .cart-link-label').first()).toBeHidden();
    await page.locator('#hdr-account-btn').hover();
    expect(await page.locator('#hdr-account-btn').evaluate(el=>getComputedStyle(el,'::after').visibility)).toBe('visible');
    const sizes=await page.locator('.header-inner').evaluate(el=>{
      const form=el.querySelector('form')!.getBoundingClientRect();
      const buttons=Array.from(el.querySelectorAll('.header-actions .icon-btn'));
      return {form:form.width,gap:buttons[0]!.getBoundingClientRect().left-form.right,
        buttons:buttons.map(button=>[button.getBoundingClientRect().width,button.getBoundingClientRect().height])};
    });
    expect(sizes.form).toBeGreaterThanOrEqual(width>=1280?240:165);
    expect(sizes.gap).toBeGreaterThanOrEqual(0);
    expect(sizes.buttons).toEqual(Array.from({length:5},()=>[44,44]));
    const input=page.getByRole('searchbox',{name:'Tìm sản phẩm'});
    await input.fill('Red Bull');
    await expect(page.locator('.commerce28-search-results')).toContainText('Red Bull 250 ml');
    await input.press('Escape');
    await input.press('Enter');
    await expect(page).toHaveURL(/\/products\?q=Red\+Bull$/);
    expect(await noDocumentOverflow(page)).toBe(true);
  }
});
