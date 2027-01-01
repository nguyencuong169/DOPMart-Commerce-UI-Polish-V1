import {expect,test,type Page,type Locator} from '@playwright/test';
import { mockVisualApi, product, semanticColor } from './visualFixture';

async function fixture(page:Page){
  await page.addInitScript(()=>localStorage.setItem('dop_customer_access_token','visual-system-fixture'));
  await page.emulateMedia({reducedMotion:'reduce'});
  await mockVisualApi(page);
}
async function titleRole(title:Locator,size:number,weight=700){
  await expect(title).toBeVisible();
  await expect(title).toHaveCSS('font-size',size+'px');
  await expect(title).toHaveCSS('font-weight',String(weight));
  await expect(title).toHaveCSS('font-family',/Be Vietnam Pro/);
}
async function card(surface:Locator,inset=false){
  await expect(surface).toBeVisible();
  await expect(surface).toHaveCSS('background-color','rgb(255, 255, 255)');
  expect(await surface.evaluate((e,inset)=>{const s=getComputedStyle(e);return parseFloat(s.borderTopLeftRadius)>=15&&(inset?s.boxShadow.includes('inset'):parseFloat(s.borderTopWidth)>0)},inset)).toBe(true);
}
// Outer mobile surfaces are continuous; the card contract still applies to
// functional inner cards and to the desktop/tablet workspaces.
async function continuousSurface(surface:Locator,width:number){
  await expect(surface).toBeVisible();
  await expect(surface).toHaveCSS('background-color','rgb(255, 255, 255)');
  await expect(surface).toHaveCSS('border-top-left-radius','0px');
  await expect(surface).toHaveCSS('border-left-width','0px');
  await expect.poll(async()=>{
    const b=await surface.boundingBox();
    return !!b && Math.abs(b.x)<=1 && Math.abs(b.width-width)<=1;
  }).toBe(true);
}
async function alignedSurface(page: Page, selector: string, width: number, inset = false) {
  const surface = page.locator(selector);
  await expect(surface).toBeVisible();
  const {left, right, available, padding} = await surface.evaluate(el => {
    const rect = el.getBoundingClientRect();
    const style = getComputedStyle(el);
    return {left: rect.left, right: rect.right, available: document.body.clientWidth,
      padding: [style.paddingLeft, style.paddingRight]};
  });
  // Use the layout width, excluding any reserved desktop scrollbar.
  const edge = width < 768 ? 0 : Math.max(0, (available - 1920) / 2) + Math.min(56, width * .03);
  expect(Math.abs(left - edge), selector + ' left').toBeLessThanOrEqual(1);
  expect(Math.abs(available - right - edge), selector + ' right').toBeLessThanOrEqual(1);
  if (inset) expect(padding, selector).toEqual(Array(2).fill(width < 768 ? '12px' : '16px'));
}

async function searchRow(field: Locator, action: Locator) {
  await expect(field).toBeVisible();
  await expect(action).toBeVisible();
  const a = (await field.boundingBox())!, b = (await action.boundingBox())!;
  expect(a.width).toBeGreaterThan(140);
  expect(Math.min(a.height, b.height, b.width)).toBeGreaterThanOrEqual(44);
  expect(Math.abs(a.y + a.height / 2 - b.y - b.height / 2)).toBeLessThanOrEqual(1);
  expect(b.x - a.x - a.width).toBeGreaterThanOrEqual(0);
  expect(b.x - a.x - a.width).toBeLessThanOrEqual(12);
}

for(const width of [320,390,767,768,1024,1366,1440,1920,2560]){
  test('V1 task-card and typography roles '+width,async({page})=>{
    await page.setViewportSize({width,height:900});
    await fixture(page);
    const h1=width<360?20:width<768?24:28;
    const panel=width<768?18:20;
    const enter=async(url:string)=>{await page.goto(url+(url.includes('?')?'&':'?')+'ui=v1');await expect(page.locator('html')).toHaveAttribute('data-storefront-design','v1');};
    const noOverflow=async()=>expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
    await enter('/products');
    await titleRole(page.locator('.v1-catalog-toolbar h1'),h1);
    if(width<768)await continuousSurface(page.locator('.v1-catalog-panel'),width);
    else await card(page.locator('.v1-catalog-panel'));
    await alignedSurface(page, '.v1-catalog-panel', width, true);
    await noOverflow();
    if(width<768){
      for(const trigger of await page.locator('.commerce-product-card .card-unit-trigger').all()){
        expect((await trigger.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      }
    }
    await enter('/deals');
    if(width<768)await continuousSurface(page.locator('#deals-hot-shelf > .container'),width);
    else await card(page.locator('#deals-hot-shelf > .container'));
    await alignedSurface(page, '#deals-hot-shelf > .container', width, true);
    await noOverflow();
    await enter('/rao-vat');
    await titleRole(page.locator('.cf-masthead h1'),h1);
    await card(page.locator('.cf-main'),true);
    await expect(page.locator('.cf-search')).toHaveCSS('min-block-size', '44px');
    await noOverflow();
    await enter('/partner-stores');
    await titleRole(page.locator('.market-v1-hero h1'),h1);
    if(width<768){
      await continuousSurface(page.locator('.partner-market'),width);
      await card(page.locator('.pm1-row').first());
    }else await card(page.locator('.partner-market'));
    await alignedSurface(page, '.market-v1-hero', width);
    await alignedSurface(page, '.partner-market', width, true);
    await noOverflow();
    await enter('/my-store');
    await titleRole(page.locator('.seller-mast h1'),h1);
    if(width<768)await continuousSurface(page.locator('.seller-console'),width);
    else await card(page.locator('.seller-console'));
    // The default active section may differ on narrow and wide layouts.
    await page.locator('.seller-workspace-tabs').getByRole('button',{name:/Sản phẩm/}).click();
    await titleRole(page.locator('.seller-product-toolbar h2'),panel,800);
    await alignedSurface(page, '.customer26-layout', width);
    await searchRow(page.locator('.seller-search-field'), page.locator('#seller-stock-filter'));
    await noOverflow();
    await enter('/account?tab=wishlist');
    await card(page.locator('.v1-wish-listing'));
    await alignedSurface(page, '.customer26-layout', width);
    await searchRow(page.locator('.v1-wish-search-actions .customer26-search'), page.locator('.v1-wish-search-actions button.purchase-btn').first());
    await noOverflow();
    // The empty history intentionally hides the search and filter controls.
    await page.route('**/api/commerce/orders*', route => route.fulfill({json: {
      items: [{id:'layout-order', createdAt:'2026-12-24T08:00:00Z', status:'completed',
        subtotal:product.price, total:product.price, payment:'cod',
        items:[{productId:product.id, productNameAtSale:product.name, quantity:1, unitPrice:product.price}]}],
      total:1, counts:{all:1, completed:1, delivered:1}, activeCount:0,
    }}));
    await enter('/orders');
    await alignedSurface(page, '.customer26-layout', width);
    await card(page.locator('.customer26-order').first());
    const nextControl = width < 768 ? '.orders-status-select' : '.customer26-search-row';
    await searchRow(page.locator('.customer26-search'), page.locator(nextControl+' .dop-select-trigger'));
    await noOverflow();
    await enter('/account?tab=profile');
    await card(page.locator('.customer26-profile-panel'));
    if(width<768){
      await page.getByRole('button',{name:'Chỉnh sửa hồ sơ',exact:true}).click();
      await expect(page.getByRole('dialog',{name:'Chỉnh sửa hồ sơ'})).toBeVisible();
    }
    const save=page.getByRole('button',{name:'Lưu thay đổi'});
    await expect(save).toHaveCSS('border-top-left-radius','10px');
    await expect(save).toHaveCSS('font-weight','700');
    await noOverflow();
    await enter('/prepaid');
    await titleRole(page.locator('.prepaid-hero h1'),h1);
    await titleRole(page.locator('#prepaid-plans-title'),panel,800);
    const giftHero=page.locator('.prepaid-hero'), giftFrame=page.locator('.prepaid-v1-task-frame');
    await expect(page.locator('#prepaid-view')).toHaveAttribute('data-v1-showroom','true');
    if(width<768){
      await continuousSurface(giftHero,width);
      await continuousSurface(giftFrame,width);
    }else{
      // The approved showroom joins the header and workspace into one card.
      // Assert both outer corners and the seam, rather than forcing an inner radius.
      await card(giftHero);
      await expect(giftHero).toHaveCSS('border-bottom-left-radius','0px');
      await expect(giftFrame).toHaveCSS('background-color','rgb(255, 255, 255)');
      await expect(giftFrame).toHaveCSS('border-top-left-radius','0px');
      expect(await giftFrame.evaluate(e=>parseFloat(getComputedStyle(e).borderBottomLeftRadius))).toBeGreaterThanOrEqual(15);
      await expect(giftFrame).toHaveCSS('border-top-width','0px');
      await expect.poll(async()=>Math.abs((await giftHero.boundingBox())!.y+(await giftHero.boundingBox())!.height-(await giftFrame.boundingBox())!.y)).toBeLessThanOrEqual(1);
    }
    await alignedSurface(page, '.prepaid-hero', width);
    await alignedSurface(page, '.prepaid-v1-task-frame', width);
    await noOverflow();
    await enter('/product?id='+product.id);
    await titleRole(page.locator('.pdp25-info h1'),h1);
    if(width<768)await continuousSurface(page.locator('.pdp25-info'),width);
    else await card(page.locator('.pdp25-hero'));
    await alignedSurface(page, '.pdp25-hero', width);
    await noOverflow();
  });
}


for(const width of [390,1366]){
  test('V1 primary and selected filter use distinct semantic roles '+width,async({page})=>{
    await page.setViewportSize({width,height:900});await fixture(page);
    await page.goto('/account?tab=vouchers&ui=v1');
    const active=page.locator('.v1-wallet-tabs button[aria-pressed=true]');
    await semanticColor(active,'background-color','--selection-bg');
    await semanticColor(active,'border-top-color','--selection-border');
    await expect(active).not.toHaveClass(/purchase-btn-primary/);
    await page.locator('.v1-wallet-tabs button').last().click();
    await semanticColor(active,'background-color','--selection-bg');
    await page.goto('/rao-vat?ui=v1');
    const create=page.locator('.cf-btn--solid').filter({hasText:'Đăng bài'}).first();
    await semanticColor(create,'background-color','--cta-primary-bg');
    if(width>=768){
      await page.goto('/partner-stores?ui=v1');
      await semanticColor(page.locator('.v2-booth-filters button[aria-pressed=true]'),'background-color','--selection-bg');
    }
    await page.goto('/prepaid?ui=v1');
    const prepaidTab=page.locator('.prepaid-v1-task-tabs button[aria-pressed=true]');
    await semanticColor(prepaidTab,'background-color','--selection-bg');
    await semanticColor(prepaidTab,'color','--selection-text');
    await page.goto('/my-store?ui=v1');
    const sellerTab=page.locator('.seller-workspace-tabs button[aria-pressed=true]');
    await semanticColor(sellerTab,'background-color','--selection-bg');
    await semanticColor(sellerTab,'color','--selection-text');
    await page.goto('/account?tab=profile&ui=v1');
    if(width<768){
      const edit=page.getByRole('button',{name:'Chỉnh sửa hồ sơ',exact:true});
      await expect(edit).toBeVisible();
      await edit.click();
      await expect(page.getByRole('dialog',{name:'Chỉnh sửa hồ sơ'})).toBeVisible();
    }
    await semanticColor(page.getByRole('button',{name:'Lưu thay đổi'}),'background-color','--cta-primary-bg');
  });
  test('V1 auth submit and recovery search use the canonical CTA '+width,async({page})=>{
    await page.setViewportSize({width,height:900});await page.emulateMedia({reducedMotion:'reduce'});await mockVisualApi(page);
    await page.goto('/login?ui=v1');
    await semanticColor(page.locator('.commerce-auth-submit'),'background-color','--cta-primary-bg');
    await page.goto('/register?ui=v1');
    await semanticColor(page.locator('.commerce-auth-submit'),'background-color','--cta-primary-bg');
    await page.goto('/missing-design-system-check?ui=v1');
    // The default illustration has a separate search CTA and quiet recovery links.
    const search=page.locator('#not-found-view .v1-not-found-submit');
    await expect(search).toBeVisible();
    await page.locator('#v1-not-found-input').fill('sữa');
    await semanticColor(search,'background-color','--cta-primary-bg');
  });
}

// Each account task owns its title; no extra masthead card.
for(const width of [390,768,1366,1920]){
  test('V1 account titles belong to the task card '+width,async({page})=>{
    await page.setViewportSize({width,height:900});await fixture(page);
    const routes=[['wishlist','Danh sách đã lưu'],['vouchers','Kho mã ưu đãi'],['addresses','Địa chỉ nhận hàng'],['profile','Hồ sơ của bạn'],['payments','Thanh toán'],['notifications','Tùy chọn nhận tin'],['orders','Đơn hàng của tôi']];
    for(const [tab,title] of routes){
      await page.goto(tab==='orders'?'/orders?ui=v1':'/account?tab='+tab+'&ui=v1');
      const content=page.locator('.customer26-content');
      await expect(content.locator('.purchase-page-header')).toHaveCount(0);
      const settings=['addresses','profile','payments','notifications'].includes(tab);
      const heading=content.getByRole('heading',{level:1,name:settings?'Hồ sơ & cài đặt':title,exact:true});
      await titleRole(heading,width<768?24:28);
      if(settings){
        await expect(content.getByRole('heading',{level:2,name:title,exact:true})).toBeVisible();
        await expect(content.locator('.v1-settings-item')).toHaveCount(4);
      }else await expect.poll(()=>heading.evaluate(e=>e.closest('.purchase-panel')===e.closest('.customer26-content')?.firstElementChild)).toBe(true);
      expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
    }
  });
}
test('V1 desktop account navigation brand roles and contrast',async({page})=>{
  await page.setViewportSize({width:1366,height:900});await fixture(page);
  await page.goto('/account?tab=profile&ui=v1');
  const sidebar=page.locator('aside.customer26-sidebar');
  const selected=sidebar.locator('a[aria-current="page"]');
  const normal=sidebar.getByRole('link',{name:'Thẻ trả trước'});
  await semanticColor(sidebar,'background-color','--cta-primary-bg');
  await semanticColor(normal,'color','--text-on-brand');
  await semanticColor(selected,'background-color','--bg-surface');
  await semanticColor(selected,'color','--cta-secondary-text');
  await normal.hover();
  await semanticColor(normal,'background-color','--cta-primary-hover');
  await semanticColor(normal,'color','--text-on-brand');
  await selected.hover();
  await semanticColor(selected,'background-color','--cta-secondary-hover');
  await semanticColor(selected,'color','--cta-secondary-text');
  await normal.focus();
  await page.keyboard.press('Tab');
  await expect(selected).toBeFocused();
  await expect(selected).toHaveCSS('outline-style','solid');
  await selected.click();
  await expect(sidebar.getByRole('link',{name:'Hồ sơ & cài đặt'})).toHaveAttribute('aria-current','page');
  await expect(page.getByRole('heading',{level:1,name:'Hồ sơ & cài đặt'})).toBeVisible();
  await expect(page.getByRole('heading',{level:2,name:'Địa chỉ nhận hàng'})).toBeVisible();
});

// Match the page-entry rhythm without changing compact breadcrumbs in
// drawers or the authored homepage/auth artwork.
for (const width of [768,1440]) {
  test('V1 desktop breadcrumb entry and card gap '+width, async ({page}) => {
    await page.setViewportSize({width,height:900});
    await fixture(page);
    const routes = [
      ['/products','.v1-catalog-panel'],
      ['/cart','.cart-main-card'],
      ['/group-orders','.v1-group-workspace'],
      ['/account?tab=wishlist','.customer26-layout'],
      ['/orders','.customer26-layout'],
      ['/my-store','.customer26-layout'],
    ];
    for (const [route,workspace] of routes) {
      await page.goto(route+(route.includes('?')?'&':'?')+'ui=v1');
      const crumb=page.locator('.storefront-content .breadcrumb-trail:not(.breadcrumb-trail--compact)').first();
      await expect(crumb).toBeVisible();
      await expect(page.locator(workspace).first()).toBeVisible();
      const gap=await crumb.evaluate((el,selector)=>{
        const root=el.closest('.storefront-content')!;
        const pageRoot=[...root.children].find(e=>e.contains(el))!;
        const c=el.getBoundingClientRect(),w=root.querySelector(selector)!.getBoundingClientRect();
        return [c.top-pageRoot.getBoundingClientRect().top,w.top-c.bottom];
      },workspace);
      expect(Math.abs(gap[0]-8),route+' entry').toBeLessThanOrEqual(1);
      expect(Math.abs(gap[1]-8),route+' card').toBeLessThanOrEqual(1);
    }
  });
}

for (const width of [320,390]) {
  test('V1 short member checkout uses continuous mobile paper '+width,async({page})=>{
    await page.setViewportSize({width,height:640});
    await fixture(page);
    await page.goto('/checkout?ui=v1');
    const empty=page.locator('#checkout-view.checkout-v1 .purchase-empty');
    await expect(empty).toBeVisible();
    const main=page.locator('#checkout-view.checkout-v1');
    await semanticColor(main,'background-color','--bg-surface');
    await expect.poll(async()=>empty.evaluate(el=>{
      const b=el.getBoundingClientRect(),m=el.closest('#checkout-view')!.getBoundingClientRect();
      return Math.abs(m.bottom-b.bottom);
    })).toBeLessThanOrEqual(1);
    const action=empty.getByRole('link',{name:'Về giỏ hàng'});
    await action.scrollIntoViewIfNeeded();
    await expect(action).toBeInViewport();
    const a=(await action.boundingBox())!,dock=(await page.locator('.mobile-bnav').boundingBox())!;
    expect(a.y+a.height).toBeLessThanOrEqual(dock.y+1);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
  });
}

test('V1 mobile settings keeps compact neutral title, selected accordion and accessible editing',async({page})=>{
  await page.setViewportSize({width:390,height:900});await fixture(page);
  await page.goto('/account?tab=profile&ui=v1');
  await expect(page.locator('.v1-settings-workspace-heading h1')).toBeVisible();
  await expect(page.locator('.v1-settings-workspace-heading p')).toBeHidden();
  const profile=page.locator('#account-settings-profile > summary');
  await semanticColor(profile,'background-color','--selection-bg');
  await semanticColor(profile.locator('.dop-task-heading-icon'),'color','--text-secondary');
  const addresses=page.locator('#account-settings-addresses > summary');
  await addresses.click();
  await semanticColor(addresses,'background-color','--selection-bg');
  await page.setViewportSize({width:1440,height:900});
  await expect(page.locator('.v1-settings-workspace-heading p')).toBeVisible();
});
