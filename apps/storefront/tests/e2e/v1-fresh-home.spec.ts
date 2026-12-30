import { expect, test } from '@playwright/test';
import {resolve} from 'node:path';
import type { Product } from '../../src/types';

const products: Product[] = Array.from({length: 12}, (_, index) => ({
  id: 'fresh-'+index, name: 'Sản phẩm '+index, price: 10000, oldPrice: null,
  category: 'snacks', badge: '', isNew: index >= 4, isFeatured: false, desc: '',
  unit: 'Gói 60g', brand: 'DOP', origin: '', shelfLife: '', calories: '', sugar: '',
  sodium: '', protein: '', inventory: {quantity: 4}, imagePath: 'uploads/products/fixture/fresh.webp',
  homeShelf: index < 4 ? 'best' : 'new', bestSellerRank: index < 4 ? index+1 : null, salesRank: null,
}));

test.beforeEach(async ({page}) => {
  await page.route('**/api/products', route => route.fulfill({json: products}));
  await page.route('**/api/categories', route => route.fulfill({json: [{id:'snacks',name:'Snack'}]}));
  await page.route('**/api/**', route => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/products' || path === '/api/categories') return route.fallback();
    return route.fulfill({json: []});
  });
  await page.route('**/uploads/products/fixture/**', route => route.fulfill({
    contentType: 'image/svg+xml',
    body: '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="80"><rect width="40" height="80"/></svg>',
  }));
  await page.emulateMedia({reducedMotion: 'reduce'});
});

for (const width of [320, 390, 768, 1440]) {
  test(`HOME-01 search keeps the thumbnail, details and quick add in one row at ${width}px`, async ({page}) => {
    await page.setViewportSize({width, height: 844});
    await page.route('**/api/products', route => route.fulfill({json: [
      {...products[0], name: 'Lotte Xylitol chanh bạc hà hũ lớn'},
      {...products[1], name: 'Lotte Xylitol Cool', inventory: {quantity: 0}},
    ]}));
    await page.goto('/?ui=v1');
    if (width < 768) await page.getByRole('button', {name: 'Mở tìm kiếm sản phẩm'}).click();
    await page.getByRole('searchbox').fill('lot');
    const popup = page.locator('#commerce28-search-suggestions');
    const rows = popup.locator('.v1-search-result-row');
    await expect(rows).toHaveCount(2);
    await page.evaluate(() => document.fonts.ready);

    const row = rows.filter({hasText: 'chanh bạc hà'});
    const add = row.getByRole('button', {name: /^\+ Thêm/});
    const thumb = await row.locator('.v1-search-thumb').boundingBox();
    const info = await row.locator('.v1-search-info').boundingBox();
    const button = await add.boundingBox();
    if (!thumb || !info || !button) throw new Error('Missing search result content');
    expect(thumb.x + thumb.width).toBeLessThanOrEqual(info.x);
    expect(info.x + info.width).toBeLessThanOrEqual(button.x);
    expect(await row.evaluate(el => el.getBoundingClientRect().height)).toBeLessThanOrEqual(100);
    expect(button.height).toBe(44);
    await expect(popup.getByRole('button', {name: /Xem tất cả kết quả/})).toHaveCSS('height', '44px');
    // Master 2eaa04a keeps F/artwork colors separate from semantic CTA
    // states. Resolve actual computed backgrounds, including color-mix().
    const [actionColor,hoverColor,disabledColor] = await add.evaluate(el => {
      const probe=document.createElement('span');
      el.append(probe);
      const colors=['--cta-primary-bg','--cta-primary-hover','--cta-disabled-bg'].map(token=>{
        probe.style.backgroundColor='var('+token+')';
        return getComputedStyle(probe).backgroundColor;
      });
      probe.remove();
      return colors;
    });
    expect(actionColor).not.toBe(hoverColor);
    await expect(add).toHaveCSS('background-color', actionColor);
    await add.hover();
    await expect(add).toHaveCSS('background-color', hoverColor);
    await expect(add).not.toHaveCSS('box-shadow', 'none');
    await page.mouse.move(0,0);
    await expect(add).toHaveCSS('background-color',actionColor);
    const unavailable=popup.getByRole('button', {name: /Thêm Lotte Xylitol Cool/});
    await expect(unavailable).toBeDisabled();
    await expect(unavailable).toHaveCSS('background-color',disabledColor);
    expect(await popup.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);

    await add.focus(); await page.keyboard.press('Enter');
    await expect(row.locator('.card-qty-value')).toHaveText('1');
    await expect(row.locator('.card-qty-btn--plus')).toBeFocused();
    for(const control of await row.locator('.card-qty-btn').all()) {
      const box=(await control.boundingBox())!;expect(box.height).toBeGreaterThanOrEqual(width<768?44:34);expect(box.width).toBeGreaterThanOrEqual(width<768?44:34);
    }
    await row.getByRole('button',{name:/Tăng số lượng/}).click();
    await expect(row.locator('.card-qty-value')).toHaveText('2');
    await row.getByRole('button',{name:/Giảm số lượng/}).click();
    await expect(row.locator('.card-qty-value')).toHaveText('1');
    await expect(page.locator('[aria-label^="Giỏ hàng, 1"]').first()).toBeAttached();
    await expect(popup).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(popup).toBeHidden();
  });
}

for (const width of [320, 390, 768, 960, 1440]) {
  test(`V1 F search has one crisp focus and full-height submit at ${width}px`, async ({page},testInfo) => {
    await page.setViewportSize({width,height:width<768?844:900});
    await page.goto('/products?ui=v1');
    if(width<768) await page.getByRole('button',{name:'Mở tìm kiếm sản phẩm'}).click();
    const field=page.getByRole('searchbox',{name:'Tìm sản phẩm'});
    await field.click();
    const colors=await field.evaluate(el=>{
      const probe=document.createElement('span');
      probe.style.transition='none';
      el.parentElement!.append(probe);
      const color=(token:string)=>{probe.style.backgroundColor=`var(${token})`;return getComputedStyle(probe).backgroundColor;};
      const result={accent:color('--v1-nav-accent'),hover:color('--v1-nav-action-hover'),paper:color('--commerce-paper')};
      probe.remove();return result;
    });
    await expect(field).toHaveCSS('border-top-color',colors.accent);
    await expect(field).toHaveCSS('outline-color',colors.accent);
    await expect(field).toHaveCSS('box-shadow','none');
    const submit=page.locator('.commerce-search-submit');
    if(width>=768){
      await expect(submit).toBeVisible();
      const f=(await field.boundingBox())!, b=(await submit.boundingBox())!;
      expect(Math.abs(f.y-b.y)).toBeLessThanOrEqual(1);
      expect(Math.abs(f.height-b.height)).toBeLessThanOrEqual(1);
      expect(Math.abs(f.x+f.width-b.x-b.width)).toBeLessThanOrEqual(1);
      expect(b.width).toBeGreaterThanOrEqual(44);
      await expect(submit).toHaveCSS('background-color',colors.accent);
      await submit.hover();
      // CSS color() and oklab() can serialize the same colour differently.
      await expect.poll(()=>submit.evaluate((el,expected)=>{
        const c=document.createElement('canvas');c.width=c.height=1;
        const ctx=c.getContext('2d')!;
        const rgba=(value:string)=>{ctx.clearRect(0,0,1,1);ctx.fillStyle=value;ctx.fillRect(0,0,1,1);return [...ctx.getImageData(0,0,1,1).data];};
        const actual=rgba(getComputedStyle(el).backgroundColor),target=rgba(expected);
        return Math.max(...actual.map((v,i)=>Math.abs(v-target[i]!)));
      },colors.hover)).toBeLessThanOrEqual(1);
      await expect(submit).toHaveCSS('color',colors.paper);
      await field.fill('Sản phẩm 1');
      const clear=page.getByRole('button',{name:'Xóa tìm kiếm'});
      const c=(await clear.boundingBox())!;
      expect(c.x+c.width).toBeLessThanOrEqual(b.x+1);
      await submit.click();
      await expect(page).toHaveURL(/q=S/);
    }else{
      await expect(submit).toBeHidden();
      await expect(field).toHaveCSS('height','40px'); // existing compact mobile field
    }
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  });
}

for(const width of [320,390,1440])test(`V1 search uses the available unit and truthful stock at ${width}px`,async({page},testInfo)=>{
  await page.setViewportSize({width,height:width===320?568:844});
  const can='uploads/products/sku-04990/can.webp', pack='uploads/products/sku-04990/pack.webp';
  const drink={...products[0],id:'sku-04990',name:'Red Bull',category:'drinks',price:70700,unit:'Lốc 6 lon',imagePath:pack,
    units:[{id:'pack',name:'Lốc 6 lon',price:70700,multiplier:6,isDefault:true,imagePath:pack},{id:'can',name:'Lon',price:12500,multiplier:1,oldPrice:14000,imagePath:can}],
    inventory:{quantity:12,availableQuantity:1}};
  const noodle={...products[1],id:'sku-51138',name:'Mì ly Handy Hảo Hảo',price:17100,unit:'Ly 67g',category:'instant',imagePath:'uploads/products/sku-51138/packshot.webp'};
  const closed={...products[2],id:'sku-75708',name:'Xúc xích Ponnie',price:33300,unit:'Gói 4 cây',imagePath:'uploads/products/sku-75708/packshot.webp',partnerStoreId:'seller-qa',partnerStore:{id:'seller-qa',name:'Gian hàng QA',isOpenNow:false,availability:'outside_hours',selfFulfilled:true}};
  const snack={...products[4],id:'sku-12255',name:'Snack Oishi',price:9300,unit:'Gói',imagePath:'uploads/products/sku-12255/packshot.webp'};
  const combo={...products[3],id:'combo:search',name:'Combo cứu đói',category:'combo',unit:'Combo',imagePath:null,price:26400,oldPrice:null,comboItems:[{productId:snack.id,qty:1},{productId:noodle.id,qty:1}]};
  const all=[drink,noodle,closed,snack,combo];
  await page.route('**/api/products',route=>route.fulfill({json:all}));
  await page.route('**/api/products/*',route=>route.fulfill({json:all.find(p=>p.id===decodeURIComponent(new URL(route.request().url()).pathname.split('/').at(-1)!))??{}}));
  await page.route('**/uploads/products/**',route=>route.fulfill({path:resolve(import.meta.dirname,'../../../api',new URL(route.request().url()).pathname.slice(1))}));
  await page.goto('/products?ui=v1');
  if(width<768)await page.getByRole('button',{name:'Mở tìm kiếm sản phẩm'}).click();
  const input=page.getByRole('searchbox',{name:'Tìm sản phẩm'});
  await input.click();
  const popup=page.locator('#commerce28-search-suggestions');
  const hotTitle=await popup.locator('.v1-search-section-title').filter({hasText:/giờ nghỉ/}).textContent();
  const hot=popup.locator('.v1-search-result-row').filter({hasText:'Red Bull'});
  await expect(hot.locator('img[data-loaded]')).toHaveCount(1);
  expect(await hot.locator('img').evaluate(el=>new URL((el as HTMLImageElement).currentSrc).pathname)).toBe('/'+can);
  await expect(popup.locator('.v1-search-result-row').filter({hasText:'Ponnie'})).toHaveCount(0);
  await expect(hot.locator('.v1-search-price')).toHaveText('12.500đ');
  await expect(hot.locator('.v1-search-unit')).toHaveText('Lon');
  await hot.locator('img').evaluate(el=>(el as HTMLImageElement).decode());
  await popup.screenshot({path:testInfo.outputPath('search-suggestions.png')});
  await page.screenshot({path:testInfo.outputPath('search-suggestions-full.png')});
  await hot.getByRole('button',{name:/\+ Thêm Red Bull Lon/}).click();
  await expect.poll(()=>page.evaluate(()=>JSON.parse(localStorage.getItem('dop_remote_guest_cart')||'[]'))).toMatchObject([{productId:drink.id,unitId:'can',unitMultiplier:1,qty:1,unitPrice:12500}]);
  await expect(hot.locator('.card-qty-btn--plus')).toBeDisabled();
  await popup.screenshot({path:testInfo.outputPath('search-quantity.png')});
  await input.fill('red bull');
  const row=popup.locator('.v1-search-result-row').filter({has:page.getByText('Red Bull',{exact:true})});
  await expect(row).toHaveCount(1);
  await expect(row.locator('img[data-loaded]')).toHaveCount(1);
  await row.locator('img').evaluate(el=>(el as HTMLImageElement).decode());
  await popup.screenshot({path:testInfo.outputPath('search.png')});
  expect(hotTitle).toBe('Gợi ý giờ nghỉ');
  await expect(row.locator('.v1-search-price')).toHaveText('12.500đ');
  await expect(row.locator('.v1-search-unit')).toHaveText('Lon');
  expect(await row.locator('img').evaluate(el=>new URL((el as HTMLImageElement).currentSrc).pathname)).toBe('/'+can);
  // The typed results and discovery reuse the same basket and stock limit.
  await expect(row.locator('.card-qty-btn--plus')).toBeDisabled();
  // Catalog transfers the exact advertised unit, including when it is the
  // currently available fallback. A restock must not silently switch to the lốc.
  await row.locator('.v1-search-result-main').click();
  await expect(page).toHaveURL(/product\?id=sku-04990&homeUnit=can$/);
  await expect(page.locator('#pdp-view').getByText('12.500đ',{exact:true}).first()).toBeVisible();
  if(width<768)await page.getByRole('button',{name:'Mở tìm kiếm sản phẩm'}).click();
  await input.fill('ponnie');
  const paused=popup.locator('.v1-search-result-row').filter({hasText:'Xúc xích Ponnie'});
  await expect(paused.getByText('Ngoài giờ mở bán',{exact:true})).toBeVisible();
  await expect(paused.locator('.v1-search-quick-add')).toBeDisabled();
  await input.fill('combo cứu đói');
  const comboRow=popup.locator('.v1-search-result-row').filter({hasText:'Combo cứu đói'});
  await expect(comboRow.locator('.v1-search-badge')).toHaveText('Còn hàng');
  await expect(comboRow.locator('.v1-search-thumb .commerce223-combo-slot img[data-loaded]')).toHaveCount(2);
  await comboRow.locator('img').evaluateAll(imgs=>Promise.all(imgs.map(img=>(img as HTMLImageElement).decode())));
  await popup.screenshot({path:testInfo.outputPath('search-combo.png')});
  expect(await popup.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);
});

for (const surface of ['home','catalog'] as const) for (const width of [390, 1440]) {
  test(`V1 ${surface} keyboard focus follows cart controls at ${width}px`, async ({page}) => {
    await page.setViewportSize({width, height: 844});
    await page.route('**/api/products', route => route.fulfill({
      json: products.map(product => ({...product, inventory: {quantity: 2}})),
    }));
    await page.goto(surface==='home'?'/?ui=v1':'/products?ui=v1');
    const card = page.locator(surface==='home'?'#new-shelf .commerce-product-card':'#catalog-results .commerce-product-card').first();
    const add = card.locator('.cart-add-btn');
    const plus = card.locator('.card-qty-btn--plus');
    const minus = card.locator('.card-qty-btn').first();
    await add.press('Enter');
    await expect(plus).toBeFocused();
    await page.keyboard.press('Space');
    await expect(card.locator('.card-qty-value')).toHaveText('2');
    await expect(plus).toBeDisabled();
    await expect(minus).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(card.locator('.card-qty-value')).toHaveText('1');
    await expect(minus).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(add).toBeFocused();
  });
}

for (const reducedMotion of ['reduce', 'no-preference'] as const) {
  test(`V1 home mobile search accepts immediate Escape with ${reducedMotion}`, async ({page}) => {
    await page.setViewportSize({width: 390, height: 844});
    await page.emulateMedia({reducedMotion});
    await page.goto('/?ui=v1');
    const toggle = page.getByRole('button', {name: 'Mở tìm kiếm sản phẩm'});
    await toggle.press('Enter');
    await expect(page.getByRole('searchbox')).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(toggle).toBeFocused();
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await expect(page.locator('#commerce28-search-suggestions')).toHaveCount(0);
  });
}

test('fresh V1 homepage keeps defaults, names suggestions honestly, and centers four cards', async ({page}) => {
  await page.setViewportSize({width:1440,height:900});
  await page.goto('/?ui=v1');
  const best = page.locator('#best-shelf');
  await expect(best.getByRole('heading', {name:'DOP gợi ý'})).toBeVisible();
  await expect(best.locator('.home-shelf-kicker')).toHaveCount(0);
  const cards = best.locator('.commerce-product-card');
  await expect(cards).toHaveCount(4);
  const padding = await cards.evaluateAll(elements => {
    const rail = elements[0].parentElement!.getBoundingClientRect();
    return {
      left: elements[0].getBoundingClientRect().left - rail.left,
      right: rail.right - elements.at(-1)!.getBoundingClientRect().right,
    };
  });
  expect(padding.left).toBeGreaterThan(20);
  expect(Math.abs(padding.left-padding.right)).toBeLessThan(2);
  await best.getByRole('button', {name: /Xem tất cả/}).click();
  await expect(page).toHaveURL(/\/products(?:\?ui=v1)?$/);
  await expect(page.locator('#catalog-view .commerce-product-card')).toHaveCount(12);
});

test('V1 real ranked and partially filled shelves are distinguished', async ({page}) => {
  await page.route('**/api/products', route => route.fulfill({json: products.map((product,index) =>
    index < 2 ? {...product,salesRank:index+1} : product,
  )}));
  await page.goto('/?ui=v1');
  await expect(page.locator('#best-heading')).toHaveText('DOP gợi ý');
  await expect(page.locator('#best-shelf .home-shelf-kicker')).toHaveText('BÁN CHẠY & GỢI Ý');
  await page.route('**/api/products', route => route.fulfill({json: products.map((product,index) =>
    index < 4 ? {...product,salesRank:index+1} : product,
  )}));
  await page.reload();
  await expect(page.locator('#best-heading')).toHaveText('DOP Best Seller');
  await expect(page.locator('#best-shelf .home-shelf-kicker')).toHaveCount(0);
});

test('V1 empty cart keeps original card widths and centers the trailing suggestions', async ({page}) => {
  await page.setViewportSize({width:1440,height:900});
  await page.goto('/cart?ui=v1');
  const cards = page.locator('#cart-view .commerce28-shelf .commerce-product-card');
  await expect(cards).toHaveCount(8);
  const bounds = await cards.evaluateAll(elements => {
    const rects = elements.map(element=>element.getBoundingClientRect());
    const rail = elements[0].parentElement!.getBoundingClientRect();
    const lastRow = rects.filter(rect=>Math.abs(rect.top-rects.at(-1)!.top)<2);
    return {
      left: lastRow[0].left-rail.left, right: rail.right-lastRow.at(-1)!.right,
      firstWidth: rects[0].width, lastWidth: lastRow[0].width,
      count: lastRow.length,
    };
  });
  expect(bounds.count).toBeLessThan(6);
  expect(bounds.left).toBeGreaterThan(20);
  expect(Math.abs(bounds.left-bounds.right)).toBeLessThan(2);
  expect(Math.abs(bounds.firstWidth-bounds.lastWidth)).toBeLessThan(1);
});

for (const width of [320, 390, 1440]) {
  test(`V1 home showroom keeps the art frame, identity and quick-cart access at ${width}px`, async ({page}) => {
    await page.setViewportSize({width, height: 844});
    await page.goto('/?ui=v1');
    const card = page.locator('#new-shelf .commerce-product-card:not(.commerce-combo-card)').first();
    const art = card.locator('.product-media');
    const image = art.locator('img.product-img');
    const merchant = card.locator('.v1-seller-chip');
    const title = card.locator('.product-title');
    const heart = card.locator('.wish-btn');
    const add = card.locator('.cart-add-btn');
    await expect(card).toBeVisible();
    await expect(image).toHaveCSS('object-fit', 'contain');
    await expect(merchant).toHaveCount(0);
    await expect(title).toHaveAttribute('aria-description','Gian hàng: DOP Mart');
    await expect(title).toHaveAccessibleName(/Sản phẩm/);
    const stage = await art.boundingBox();
    if (!stage) throw new Error('Missing card artwork');
    if (width < 768) {
      // Approved mobile design leaves the packshot unobstructed; favorite
      // remains in Product Detail, not a floating mobile browse-card control.
      await expect(heart).toBeHidden();
      expect(Math.abs(stage.width - stage.height)).toBeLessThan(2);
      await expect(title).toHaveCSS('clip-path', 'inset(50%)');
      await title.focus();
      await expect(art).toHaveCSS('outline-style', 'solid');
    } else {
      // Desktop favorite stays 44px and clears the package. It may overlap
      // the blank cream padding, not the rendered artwork.
      const icon=await heart.boundingBox(), bounds=await card.boundingBox();
      expect(icon).not.toBeNull();
      expect(icon!.width).toBeGreaterThanOrEqual(44);
      expect(icon!.height).toBeGreaterThanOrEqual(44);
      // Object-fit contain keeps the visible pixels centered in the image box.
      // A corner hit target may touch blank padding, never the painted image.
      const artwork=await image.evaluate((el: HTMLImageElement)=>{
        const r=el.getBoundingClientRect(), scale=Math.min(r.width/el.naturalWidth,r.height/el.naturalHeight);
        const w=el.naturalWidth*scale,h=el.naturalHeight*scale;
        return {left:r.left+(r.width-w)/2,right:r.left+(r.width+w)/2,top:r.top+(r.height-h)/2,bottom:r.top+(r.height+h)/2};
      });
      expect(icon!.y+icon!.height<=artwork.top+1 || icon!.x>=artwork.right-1 || icon!.x+icon!.width<=artwork.left+1 || icon!.y>=artwork.bottom-1).toBe(true);
      expect(icon!.x).toBeGreaterThanOrEqual(bounds!.x);
      expect(icon!.x+icon!.width).toBeLessThanOrEqual(bounds!.x+bounds!.width+1);
      expect(stage.height).toBeGreaterThanOrEqual(164);
    }
    const before = await add.boundingBox();
    const beforePrice=await card.locator('.price-now').boundingBox();
    const beforeFrame=(await card.boundingBox())!;
    expect(before?.height).toBeGreaterThanOrEqual(44);
    await add.click();
    await expect(card.locator('.card-qty-stepper')).toBeVisible();
    const minus = card.locator('.card-qty-btn').first();
    const after = await minus.boundingBox();
    if (width < 768) {
      expect(after?.height).toBeGreaterThanOrEqual(44);
      const geometry=await card.locator('.product-bottom').evaluate(el=>{
        const price=el.querySelector('.price-col')!, stepper=el.querySelector('.card-qty-stepper')!;
        const rail=el.getBoundingClientRect(), p=price.getBoundingClientRect(), q=stepper.getBoundingClientRect();
        return {stacked:p.bottom<=q.top+1,inside:q.left>=rail.left-1&&q.right<=rail.right+1,
          fills:Math.abs(q.width-rail.width)<=1, inline:p.right<=q.left+1&&Math.abs((p.top+p.bottom-q.top-q.bottom)/2)<=1};
      });
      expect(geometry.inside).toBe(true);
      if(width===320) expect(geometry.stacked&&geometry.fills).toBe(true);
      else expect(geometry.inline).toBe(true);
      const afterPrice=(await card.locator('.price-now').boundingBox())!;
      const afterFrame=(await card.boundingBox())!;
      expect(Math.abs((afterPrice.y-afterFrame.y)-(beforePrice!.y-beforeFrame.y))).toBeLessThanOrEqual(1);
      if(width===320) expect(after!.y).toBeGreaterThan(afterPrice.y+afterPrice.height);
      else expect(Math.abs((after!.y-afterFrame.y)-(before!.y-beforeFrame.y))).toBeLessThanOrEqual(1);
      const afterStage=(await art.boundingBox())!;
      expect(Math.abs(afterStage.height-stage.height)).toBeLessThan(1);
      expect(Math.abs(afterStage.width-stage.width)).toBeLessThan(1);
      expect((await card.locator('.card-qty-btn--plus').boundingBox())!.height).toBeGreaterThanOrEqual(44);
    }
    await expect(card.locator('.card-qty-value')).toHaveText('1');
    expect(await card.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  });
}

test('V1 mobile home showroom keeps a readable name when artwork is absent', async ({page}) => {
  await page.setViewportSize({width: 390, height: 844});
  await page.route('**/api/products', route => route.fulfill({
    json: products.map(product => ({...product,imagePath: ''})),
  }));
  await page.goto('/?ui=v1');
  const card = page.locator('#new-shelf .commerce-product-card:not(.commerce-combo-card)').first();
  await expect(card.locator('.artwork-empty')).toBeVisible();
  const title = card.locator('.product-title');
  await expect(title).toHaveCSS('clip-path', 'none');
  expect((await title.boundingBox())?.width).toBeGreaterThan(2);
});

test('V1 Homepage favorite target does not obscure real packshot silhouettes', async ({page},testInfo) => {
  const samples=[
    {...products[0],id:'sku-04990',name:'Red Bull',category:'drinks',imagePath:'uploads/products/sku-04990/can.webp'},
    {...products[1],id:'sku-12255',name:'Snack Oishi',imagePath:'uploads/products/sku-12255/packshot.webp'},
    {...products[2],id:'sku-00058',name:'TH true MILK',category:'drinks',imagePath:'uploads/products/sku-00058/box.webp'},
  ].map(p=>({...p,homeShelf:'new' as const,isNew:true}));
  await page.route('**/api/products',route=>route.fulfill({json:samples}));
  await page.route('**/uploads/products/**',route=>route.fulfill({path:resolve(process.cwd(),'../api',new URL(route.request().url()).pathname.slice(1))}));
  await page.setViewportSize({width:1440,height:900});
  await page.goto('/?ui=v1');
  const cards=page.locator('#new-shelf .commerce-product-card');
  await expect(cards).toHaveCount(3);
  for(const card of await cards.all()){
    await card.scrollIntoViewIfNeeded();
    const img=card.locator('img.product-img');
    await expect.poll(()=>img.evaluate((el:HTMLImageElement)=>el.complete && el.naturalWidth>0)).toBe(true);
    const overlap=await card.evaluate(el=>{
      const image=el.querySelector<HTMLImageElement>('img.product-img')!;
      const heart=el.querySelector('.wish-btn')!.getBoundingClientRect();
      const r=image.getBoundingClientRect(), scale=Math.min(r.width/image.naturalWidth,r.height/image.naturalHeight);
      const left=r.left+(r.width-image.naturalWidth*scale)/2,top=r.top+(r.height-image.naturalHeight*scale)/2;
      const x=Math.max(0,Math.floor((heart.left-left)/scale)), y=Math.max(0,Math.floor((heart.top-top)/scale));
      const right=Math.min(image.naturalWidth,Math.ceil((heart.right-left)/scale)), bottom=Math.min(image.naturalHeight,Math.ceil((heart.bottom-top)/scale));
      if(x>=right||y>=bottom)return 0;
      const canvas=document.createElement('canvas');canvas.width=image.naturalWidth;canvas.height=image.naturalHeight;
      const context=canvas.getContext('2d')!;context.drawImage(image,0,0);
      const pixels=context.getImageData(x,y,right-x,bottom-y).data;
      let count=0;for(let i=3;i<pixels.length;i+=4)if(pixels[i]>127)count++;return count;
    });
    expect(overlap).toBe(0);
  }
  await page.locator('#new-shelf').screenshot({path:testInfo.outputPath('homepage-real-art-desktop.png'),animations:'disabled'});
  await page.setViewportSize({width:390,height:844});
  await page.locator('#new-shelf').screenshot({path:testInfo.outputPath('homepage-real-art-mobile.png'),animations:'disabled'});
});
