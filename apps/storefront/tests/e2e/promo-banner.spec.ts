import { expect, test } from '@playwright/test';
import type { Product } from '../../src/types';

const base = (id: string, name: string, extra: Partial<Product> = {}): Product => ({
  id, name, price: 12000, oldPrice: null, category: 'snacks', badge: '', isNew: true, isFeatured: false, desc: '', unit: 'Gói',
  brand: 'DOP', origin: '', shelfLife: '', calories: '', sugar: '', sodium: '', protein: '',
  inventory: { quantity: 20 }, imagePath: null, ...extra,
});
const combo = (id: string, price: number, oldPrice: number, quantity = 10) =>
  base(`combo:${id}`, `Combo ${id}`, { category: 'combo', isNew: false, price, oldPrice, inventory: { quantity },
    comboItems: [{productId:id+'-part-a',qty:1},{productId:id+'-part-b',qty:1}] });

const products = [
  base('a', 'Snack A'), base('b', 'Snack B'),
  base('sale', 'Snack ưu đãi', { isNew: false, oldPrice: 15000 }),
  combo('nho', 29600, 32210),          // 8%
  combo('deadline', 118700, 139600),   // 14.97%: the card badge shows -14%, so the banner must too
  combo('het-hang', 10000, 20000, 0),  // 50%, sold out: must not drive the headline
];
// Return the same real components and definitions from both endpoints. The V1
// purchase guard deliberately will not advertise savings for an unconfirmed combo.
const comboProducts = products.filter(p=>p.category==='combo');
const comboParts = comboProducts.flatMap(p=>p.comboItems!.map((item,i)=>base(item.productId,'Thành phần '+p.name+' '+(i+1),{price:p.oldPrice!/2,isNew:false,homeShelf:null})));
const comboDefinitions = comboProducts.map(p=>({id:p.id.slice(6),name:p.name,comboPrice:p.price,isActive:true,status:'active',items:p.comboItems}));
// The API returns rows in database order. The easiest code is deliberately not first.
const promotions = [
  { code: 'YEAREND15', kind: 'percent', value: 15, minimum: 200000 },
  { code: 'GIAM20K', kind: 'fixed', value: 20000, minimum: 150000 },
  { code: 'OFFICE12', kind: 'percent', value: 12, minimum: 120000 },
  { code: 'DOP10', kind: 'percent', value: 10, minimum: 50000 },
];

test.beforeEach(async ({ page }) => {
  await page.route('**/api/products', route => route.fulfill({ json: [...products,...comboParts] }));
  await page.route('**/api/categories', route => route.fulfill({ json: [{ id: 'snacks', name: 'Snack' }, { id: 'combo', name: 'Combo' }] }));
  await page.route('**/api/combos', route => route.fulfill({ json: comboDefinitions }));
  await page.route('**/api/promotions', route => route.fulfill({ json: promotions }));
  await page.route('**/api/commerce/prepaid/plans', route => route.fulfill({json:[]}));
  await page.emulateMedia({ reducedMotion: 'reduce' });
});

test('combo header and deals voucher state concrete savings and how the code stacks', async ({ page }) => {
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/');
    const combo = page.locator('#combo-shelf');
    await expect(combo.getByRole('heading', { name: 'DOP Combo' })).toBeVisible();
    await expect(combo.locator('.home-combos-head')).toContainText('Combo ăn vặt, rẻ hơn mua lẻ.');
    // Matches the card badge (rounded down) and ignores the sold-out 50% combo.
    await expect(combo.locator('.home-combos-head')).toContainText('Tiết kiệm đến 14%.');
    await expect(combo.locator('.home-combos-head').getByRole('button', { name: 'Xem tất cả', exact: true })).toBeVisible();
    // The approved compact shelf keeps the catalog action in the heading.
    await expect(combo.getByRole('button', { name: 'Xem tất cả combo' })).toHaveCount(0);

    // Both bands share one head: title, the biggest saving, the shelves' "Xem tất cả" link.
    const deals = page.locator('#sale-shelf .home-band-head');
    await expect(deals.getByRole('heading', { name: 'DOP Deals' })).toBeVisible();
    await expect(deals).toContainText('Giảm đến 20% hôm nay.');
    await expect(deals.getByRole('button', { name: 'Xem tất cả' })).toBeVisible();

    const voucher = page.locator('#home-voucher-break');
    await expect(voucher.getByRole('heading', { name: 'Ưu đãi món nguyên giá' })).toBeVisible();
    // The lowest-minimum percent code is shown even though it is last in the API response.
    await expect(voucher).toContainText('Giảm 10% cho món lẻ nguyên giá từ 50.000đ.');
    await expect(voucher).toContainText('Mỗi đơn 1 mã DOP, không giảm trên combo hoặc món đã giảm.');
    await expect(voucher.locator('.deals-voucher-ticket')).toContainText('DOP10');
    await expect(voucher.getByRole('link', { name: 'Kho mã ưu đãi' })).toHaveAttribute('href', '/deals#deals-vouchers');

    // The old standalone banner is gone, and retired slogans must not come back.
    await expect(page.locator('#promo-banners')).toHaveCount(0);
    for (const text of ['Mua chung', 'Săn deal', 'Khám phá combo', 'Voucher DOP']) {
      await expect(voucher.getByText(text)).toHaveCount(0);
      await expect(combo.locator('.home-combos-head').getByText(text)).toHaveCount(0);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('deals voucher falls back when there is no percent code', async ({ page }) => {
  await page.route('**/api/promotions', route => route.fulfill({ json: [promotions[1]] }));
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  const voucher = page.locator('#home-voucher-break');
  await expect(voucher.getByRole('heading', { name: 'Mã giảm giá tại DOP Mart' })).toBeVisible();
  await expect(voucher).toContainText('Xem các mã giảm giá đang có tại DOP Mart.');
});


test('empty vouchers use a truthful compact strip; a network error is not empty', async ({ page }) => {
  await page.route('**/api/promotions', route => route.fulfill({ json: [] }));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  const band = page.locator('#home-voucher-break');
  await expect(band).toHaveAttribute('data-voucher-status', 'empty');
  await expect(band.getByRole('heading', { name: 'Chưa có mã ưu đãi đang áp dụng' })).toBeVisible();
  await expect(band.getByRole('link', { name: 'Kho mã ưu đãi' })).toHaveCount(1);
  await expect(band.getByRole('link', { name: 'Kho mã ưu đãi' })).toHaveAttribute('href', '/deals#deals-vouchers');
  expect((await band.locator('.reward-foil').boundingBox())!.height).toBeLessThan(280);
  await expect(band.getByRole('link',{name:'Khám phá',exact:true})).toHaveAttribute('href','/prepaid');
  await page.route('**/api/promotions', route => route.fulfill({ status: 503, json: {} }));
  await page.reload();
  await expect(band).toHaveAttribute('data-voucher-status', 'error');
  await expect(band.getByRole('heading', { name: 'Chưa tải được mã ưu đãi' })).toBeVisible();
});

test('deals and combo show one grid of shared cards, with no view switch', async ({ page }) => {
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/');
    await expect(page.locator('#sale-shelf .home-deals-tiles')).toBeVisible();
    await expect(page.locator('#combo-shelf .commerce-combo-grid')).toBeVisible();
    await expect(page.locator('.shelf-view-switch')).toHaveCount(0);
    // Verify the single remaining CTA opens the complete combo catalog.
    const viewAll=page.locator('#combo-shelf .home-combos-head').getByRole('button',{name:'Xem tất cả',exact:true});
    await expect(viewAll).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await viewAll.click();
    await expect(page).toHaveURL(url=>url.pathname==='/products'&&url.searchParams.get('category')==='combo');
  }
});

test('V1 shopping rails use their own responsive columns and home deals preview whole rows', async ({page}) => {
  const saleItems = Array.from({length: 12}, (_, k) =>
    base('sku-qa-sale-'+k, 'Ưu đãi '+k, {homeShelf:'sale', isNew:false, oldPrice:15000}));
  await page.route('**/api/products', route => route.fulfill({ json: [...saleItems, ...products.filter(p=>p.category==='combo')] }));
  for (const width of [320,390,768,1024,1280,1366,1440,1920,2560]) {
    await page.setViewportSize({width,height:900});
    for (const [url, selector, combo] of [
      ['/products','#catalog-results .product-grid',false],
      ['/products?category=combo','#catalog-results .product-grid',true],
      ['/deals','#deals-hot-grid',false],
      ['/','#sale-shelf .home-deals-tiles',false],
    ] as const) {
      await page.goto(url);
      const grid=page.locator(selector).first();
      await expect(grid.locator('.product-card:not(.loading)').first()).toBeVisible();
      const rail=await grid.evaluate(el=>el.closest('.commerce-grid-rail')!.clientWidth);
      const base=width>=1440&&rail>=1280?6:width>=1280&&rail>=1000?5:width>=960&&rail>=810?4:width>=768&&rail>=520?3:2;
      const expected=combo?Math.max(1,base-1):base;
      expect(await grid.evaluate(e=>getComputedStyle(e).gridTemplateColumns.split(' ').length),url+' @ '+width+' rail '+rail).toBe(expected);
      if(url==='/products'){
        const comboGrid=page.locator('#catalog-results .product-grid.commerce-adaptive-grid--combo');
        await expect(comboGrid.locator('.commerce-combo-card')).toHaveCount(3);
        expect(await comboGrid.evaluate(e=>getComputedStyle(e).gridTemplateColumns.split(' ').length)).toBe(Math.max(1,base-1));
        await expect(grid.locator('.commerce-combo-card')).toHaveCount(0);
      }
      if (url==='/') {
        await expect(grid.locator('.product-card:visible')).toHaveCount(expected===2?4:expected===3?6:expected);
        const band=page.locator('#home-voucher-break');
        expect(await band.evaluate(e=>e.clientWidth===e.parentElement?.clientWidth)).toBe(true);
        await grid.scrollIntoViewIfNeeded();
        if ([390,1440,1920].includes(width)) await grid.screenshot({path:test.info().outputPath('home-products-'+width+'.png')});
        if(width>=768) {
          const combos=page.locator('#combo-shelf .commerce-combo-grid');
          const layout=await combos.evaluate(el=>{
            const card=el.querySelector('.product-card')!.getBoundingClientRect();
            return (el.clientWidth+parseFloat(getComputedStyle(el).columnGap))/(card.width+parseFloat(getComputedStyle(el).columnGap));
          });
          expect(Math.abs(layout-Math.max(1,base-1))).toBeLessThan(.1);
        }
      }
      expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
    }
  }
});

test('V1 deals premium artwork fills its own stage without clipping or a separate background box', async ({ page }, testInfo) => {
  for (const width of [320, 390, 768, 1440, 1920, 2560]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/deals');
    const card = page.locator('.deals-hero-card');
    const image = card.locator('.deals-hero-visual img');
    await expect(image).toBeVisible();
    await image.evaluate((img: HTMLImageElement) => img.decode());
    const stage = await card.evaluate(el => {
      const image = el.querySelector<HTMLImageElement>('.deals-hero-visual img')!;
      const visual = image.parentElement!;
      const bounds = (node: Element) => node.getBoundingClientRect().toJSON();
      return {
        card: bounds(el), image: bounds(image), visual: bounds(visual),
        copy: bounds(el.querySelector('.deals-hero-copy')!),
        heading: bounds(el.querySelector('.deals-hero-brand')!),
        actions: bounds(el.querySelector('.deals-hero-actions')!),
        background: getComputedStyle(el).backgroundImage,
        visualBackground: getComputedStyle(visual).backgroundColor,
        ratio: image.naturalWidth / image.naturalHeight,
        fit: getComputedStyle(image).objectFit,
      };
    });
    expect(stage.background, 'continuous banner background at ' + width).toContain('linear-gradient');
    expect(stage.visualBackground).toBe('rgba(0, 0, 0, 0)');
    expect(stage.fit).toBe('contain');
    expect(Math.abs(stage.image.width / stage.image.height - stage.ratio)).toBeLessThan(0.015);
    expect(stage.image.width, "premium scale at " + width).toBeGreaterThanOrEqual(width < 768 ? Math.min(280,width-60) : width < 1280 ? 280 : width < 1920 ? 460 : 540);
    expect(stage.image.left).toBeGreaterThanOrEqual(stage.visual.left - 1);
    expect(stage.image.right).toBeLessThanOrEqual(stage.visual.right + 1);
    expect(stage.image.top).toBeGreaterThanOrEqual(stage.card.top);
    expect(stage.image.bottom).toBeLessThanOrEqual(stage.card.bottom + 1);
    if (width < 768) {
      expect(stage.image.top).toBeGreaterThanOrEqual(stage.heading.bottom-1);
      expect(stage.actions.top).toBeGreaterThanOrEqual(stage.image.bottom-1);
      expect(stage.actions.width).toBeLessThanOrEqual(270);
    }
    else expect(stage.visual.left).toBeGreaterThanOrEqual(stage.copy.right);
    if(width<768){
      await expect(card.getByRole('button',{name:'Xem món giảm giá'})).toBeHidden();
      await expect(card.getByRole('link',{name:'DOP Gift'})).toBeVisible();
    }else await expect(card.getByRole('button', { name: 'Xem món giảm giá' })).toBeVisible();
    await expect(card.getByRole('link', { name: 'Mã ưu đãi' })).toBeVisible();
    if (width === 1920 || width === 390) await card.screenshot({path: testInfo.outputPath('deals-premium-' + width + '.png')});
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

const giftPlans=[
  {id:'plan100',name:'Thẻ 100.000đ',faceValue:100000,price:100000,active:true},
  {id:'plan200',name:'Thẻ 200.000đ',faceValue:200000,price:190000,active:true},
  {id:'plan300',name:'Thẻ 300.000đ',faceValue:300000,price:280000,active:true},
  {id:'plan500',name:'Thẻ 500.000đ',faceValue:500000,price:470000,active:true},
  {id:'plan1000',name:'Thẻ 1.000.000đ',faceValue:1000000,price:950000,active:true},
  {id:'inactive',name:'Thẻ cũ',faceValue:700000,price:100000,active:false},
];
test('Home Reward rainbow carousel shows five real plans and exact buy link at six widths',async({page})=>{
  let state:'ready'|'inactive'|'error'='ready';
  await page.route('**/api/commerce/prepaid/plans',r=>state==='error'?r.fulfill({status:503,json:{}}):r.fulfill({json:state==='inactive'?giftPlans.map(p=>({...p,active:false})):giftPlans}));
  await page.goto('/?ui=v1');
  const band=page.locator('#home-voucher-break'),gift=band.locator('.reward-gift');
  await expect(gift).toHaveAttribute('data-gift-status','ready');
  await expect(gift.locator('.reward-gift-card')).toHaveCount(5);
  await expect(gift.getByRole('button',{name:'Chọn thẻ 100.000đ',exact:true})).toBeVisible();
  await expect(gift.getByRole('button',{name:'Chọn thẻ 700.000đ',exact:true})).toHaveCount(0);
  await expect(gift.locator('.reward-gift-card[data-selected=true] .reward-card-price-num')).toHaveText('280.000đ');
  await expect(gift.locator('.reward-gift-card[data-selected=true] .reward-card-price-label')).toHaveText('Giá bán');
  await expect(band.locator('.reward-kicker')).toHaveText(['DOP Voucher','DOP Gift']);
  await expect(gift.getByRole('link',{name:'Khám phá',exact:true})).toHaveAttribute('href','/prepaid?plan=plan300');
  // Fanned cards intentionally overlap; click an actually exposed part,
  // never bypass hit-testing with force or a programmatic click.
  const chooseVisible=async(name:string)=>{
    const card=gift.getByRole('button',{name,exact:true});
    await card.scrollIntoViewIfNeeded();
    const point=await card.evaluate(el=>{
      const r=el.getBoundingClientRect();
      for(let y=r.top+4;y<Math.min(innerHeight,r.bottom-4);y+=4)for(let x=Math.max(4,r.left+4);x<Math.min(innerWidth,r.right-4);x+=4){
        if(el.contains(document.elementFromPoint(x,y)))return {x,y};
      }
      return null;
    });
    expect(point,'Exposed clickable portion for '+name).not.toBeNull();
    await page.mouse.click(point!.x,point!.y);
    await expect(card).toHaveAttribute('aria-pressed','true');
  };
  for(const width of [320,390,768,1024,1440,1920]){
    await page.setViewportSize({width,height:900});
    await page.evaluate(async()=>{await document.fonts.ready;await new Promise<void>(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve())));});
    await chooseVisible('Chọn thẻ 500.000đ');
    await expect(gift.locator('.reward-gift-card[data-selected=true] .reward-card-price-num')).toHaveText('470.000đ');
    await expect(gift.getByRole('link',{name:'Khám phá',exact:true})).toHaveAttribute('href','/prepaid?plan=plan500');
    await chooseVisible('Chọn thẻ 1.000.000đ');
    await expect(gift.locator('.reward-gift-card[data-selected=true] .reward-card-price-num')).toHaveText('950.000đ');
    await expect(gift.getByRole('button',{pressed:true})).toHaveCount(1);
    await expect(gift.locator('.reward-gift-card[data-selected=true]')).toHaveAttribute('data-slot','0');
    await expect(gift.getByRole('link',{name:'Khám phá',exact:true})).toHaveAttribute('href','/prepaid?plan=plan1000');
    const selected=await gift.evaluate(el=>{
      const box=(selector:string)=>el.querySelector(selector)!.getBoundingClientRect();
      const card=box('.reward-gift-card[data-selected=true]');
      const price=box('.reward-gift-card[data-selected=true] .reward-card-price');
      const stage=el.closest('.reward-stage')!.getBoundingClientRect();
      const band=el.closest('#home-voucher-break')!.getBoundingClientRect();
      const title=box('.reward-gift-title');
      return {cardTop:card.top,stageTop:stage.top,bandTop:band.top,priceInside:price.top>=card.top&&price.bottom<=card.bottom,
        titleClear:card.bottom<=title.top+1||card.top>=title.bottom-1||card.right<=title.left+1||card.left>=title.right-1,card:{x:card.x,y:card.y,w:card.width,h:card.height},title:{x:title.x,y:title.y,w:title.width,h:title.height}};
    });
    expect(selected.priceInside,'Gift price fits '+width).toBeTruthy();
    expect(selected.titleClear,'Gift selected card does not obscure heading '+width+' '+JSON.stringify(selected)).toBeTruthy();
    if(width>=1001){
      expect(selected.cardTop,'Gift stands above stage '+width).toBeLessThan(selected.stageTop);
      expect(selected.cardTop,'Gift does not cover prior block '+width).toBeGreaterThanOrEqual(selected.bandTop);
    }
    const bounds=await band.evaluate(root=>{
      const r=root.getBoundingClientRect();
      const visible=(el:Element)=>el.getBoundingClientRect().height>0&&getComputedStyle(el).visibility!=='hidden'&&getComputedStyle(el).display!=='none';
      const controls=[...root.querySelectorAll('button,a')].filter(visible).map(el=>el.getBoundingClientRect());
      const cards=[...root.querySelectorAll('.reward-gift-card')];
      const policy=root.querySelector('.reward-voucher-description')!;
      return {fits:controls.every(x=>x.left>=r.left-2&&x.right<=r.right+2&&x.height>=44&&x.width>=44),page:document.documentElement.scrollWidth<=innerWidth,
        cards:cards.length,visibleCards:cards.filter(visible).length,policyVisible:policy.scrollHeight<=policy.clientHeight+1};
    });
    expect(bounds.fits&&bounds.page,'reward controls at '+width+' '+JSON.stringify(bounds)).toBe(true);
    expect(bounds.cards,'all real plans remain available '+width).toBe(5);
    expect(bounds.visibleCards,'master fan spotlight count '+width).toBe(width<768?3:5);
    expect(bounds.policyVisible,'billing restrictions must not be visually clipped '+width).toBe(true);
  }
  await gift.getByRole('link',{name:'Khám phá',exact:true}).click();
  await expect(page).toHaveURL(/\/prepaid\?plan=plan1000/);
  await expect(page.locator('.prepaid-v1-hero-chips button[data-denomination=amethyst]')).toHaveAttribute('aria-pressed','true');
  await page.goto('/?ui=v1');
  await expect(gift).toHaveAttribute('data-gift-status','ready');
  state='inactive';await page.evaluate(()=>window.dispatchEvent(new Event('online')));
  await expect(gift).toHaveAttribute('data-gift-status','empty');
  await expect(gift).not.toContainText('950.000đ');
  await expect(gift.locator('.reward-gift-card')).toHaveCount(0);
  await expect(gift.getByRole('link',{name:'Khám phá',exact:true})).toHaveAttribute('href','/prepaid');
  state='error';await page.evaluate(()=>window.dispatchEvent(new Event('online')));
  await expect(gift).toHaveAttribute('data-gift-status','error');
  await expect(gift).not.toContainText('950.000đ');
});

for(const lostResponse of [false,true]) test('Home Reward voucher saves via shared wallet without fake guest save; lost response '+lostResponse,async({page})=>{
  let writes=0,saved=false;
  await page.route('**/api/commerce/**',r=>{
    const path=new URL(r.request().url()).pathname;
    if(path.endsWith('/saved-vouchers/DOP10')&&r.request().method()==='PUT'){writes++;saved=true;return lostResponse?r.fulfill({status:503,json:{}}):r.fulfill({json:{ok:true}});}
    if(path.endsWith('/saved-vouchers'))return r.fulfill({json:saved?[{promotionCode:'DOP10'}]:[]});
    if(path.endsWith('/voucher-catalog'))return r.fulfill({json:{offers:[{...promotions[3],status:'available',endsAt:null,saved}]}});
    if(path.endsWith('/profile'))return r.fulfill({json:{id:'reward-qa',name:'QA',email:'qa@example.test'}});
    if(path.endsWith('/notifications'))return r.fulfill({json:{items:[],unreadCount:0}});
    if(path.endsWith('/prepaid/plans'))return r.fulfill({json:giftPlans});
    return r.fulfill({json:[]});
  });
  await page.goto('/?ui=v1');
  const band=page.locator('#home-voucher-break');
  await band.getByRole('button',{name:'Lưu mã DOP10'}).click();
  await expect(page).toHaveURL(/login/);expect(writes).toBe(0);
  await page.addInitScript(()=>localStorage.setItem('dop_customer_access_token','reward-fixture'));
  await page.goto('/?ui=v1');
  await band.getByRole('button',{name:'Lưu mã DOP10'}).click();
  await expect.poll(()=>writes).toBe(1);
  await expect(band.getByRole('button',{name:'Sử dụng DOP10'})).toBeVisible();
  await page.reload();
  await expect(band.getByRole('button',{name:'Sử dụng DOP10'})).toBeVisible();
  expect(writes).toBe(1);
});

for(const width of [390,1440])test('Home Reward GSAP save keeps CTA geometry and locks a slow request '+width,async({page},testInfo)=>{
  await page.setViewportSize({width,height:900});await page.emulateMedia({reducedMotion:'no-preference'});
  await page.addInitScript(()=>localStorage.setItem('dop_customer_access_token','reward-fixture'));
  let writes=0,saved=false,release!:()=>void;
  const gate=new Promise<void>(r=>release=r);
  await page.route('**/api/commerce/**',async route=>{
    const path=new URL(route.request().url()).pathname;
    if(path.endsWith('/saved-vouchers/DOP10')&&route.request().method()==='PUT'){writes++;await gate;saved=true;return route.fulfill({json:{ok:true}});}
    if(path.endsWith('/saved-vouchers'))return route.fulfill({json:saved?[{promotionCode:'DOP10'}]:[]});
    if(path.endsWith('/voucher-catalog'))return route.fulfill({json:{offers:[{...promotions[3],status:'available',endsAt:null,saved}]}});
    if(path.endsWith('/profile'))return route.fulfill({json:{id:'reward-qa',name:'QA',email:'qa@example.test'}});
    if(path.endsWith('/notifications'))return route.fulfill({json:{items:[],unreadCount:0}});
    if(path.endsWith('/prepaid/plans'))return route.fulfill({json:giftPlans});
    return route.fulfill({json:[]});
  });
  await page.goto('/?ui=v1');const button=page.locator('#home-voucher-break .reward-save');
  await expect(button).toBeEnabled();await button.scrollIntoViewIfNeeded();await page.evaluate(()=>document.fonts.ready);
  // Measure the same visual hover state before/after the async transition.
  // The approved desktop foil has an independent 1.5% hover-scale.
  await button.hover();
  await expect.poll(()=>button.locator('xpath=ancestor::*[contains(concat(" ",normalize-space(@class)," ")," reward-foil ")][1]').evaluate(el=>el.getAnimations().every(a=>a.playState==='finished'))).toBe(true);
  const widthBefore=(await button.boundingBox())!.width;
  await page.screenshot({path:testInfo.outputPath('home-reward-before-'+width+'.png')});
  try{
    await button.click();await expect(button).toHaveAttribute('data-phase','pending');await expect(button).toBeDisabled();
    await expect.poll(()=>writes).toBe(1);await button.evaluate(el=>{(el as HTMLButtonElement).click();(el as HTMLButtonElement).click()});
    expect(writes).toBe(1);expect(Math.abs((await button.boundingBox())!.width-widthBefore)).toBeLessThanOrEqual(1);
    await page.screenshot({path:testInfo.outputPath('home-reward-pending-'+width+'.png')});
  }finally{release()}
  await expect(button).toHaveAttribute('data-phase','success');await expect(button).toBeDisabled();
  await page.screenshot({path:testInfo.outputPath('home-reward-success-'+width+'.png')});
  await expect(button).toHaveAttribute('data-phase','next');await expect(button).toBeEnabled();
  await expect.poll(()=>button.locator('.dop-action-copy').evaluate((el:HTMLElement)=>el.style.transform||el.style.opacity||el.style.visibility)).toBe('');
  expect(Math.abs((await button.boundingBox())!.width-widthBefore)).toBeLessThanOrEqual(1);expect(writes).toBe(1);
  await page.screenshot({path:testInfo.outputPath('home-reward-next-'+width+'.png')});
});

// Test the actual V1 homepage, not a manufactured rewards/points fixture.
for(const width of [390,1440]) test('Home Reward ScrollTrigger reveals once with stable card geometry '+width,async({page})=>{
  await page.setViewportSize({width,height:900});
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.route('**/api/commerce/prepaid/plans',r=>r.fulfill({json:giftPlans}));
  await page.goto('/?ui=v1');
  const stage=page.locator('.reward-stage');
  await expect(stage.locator('.reward-gift')).toHaveAttribute('data-gift-status','ready');
  await expect(stage).toHaveAttribute('data-reward-motion','armed');
  await page.evaluate(()=>document.fonts.ready);
  const scrollToStage=async(ratio:number)=>stage.evaluate((el,ratio)=>{
    const y=el.getBoundingClientRect().top+scrollY;
    scrollTo({top:Math.max(0,y-innerHeight*ratio),behavior:'instant'});
  },ratio);
  await scrollToStage(.90);
  await page.evaluate(()=>new Promise<void>(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))));
  await expect(stage).toHaveAttribute('data-reward-motion','armed');
  const sample=page.evaluate(()=>new Promise<Array<{time:number,opacity:number,cardOpacity:number,outerInline:string,ctaOpacity:number}>>(resolve=>{
    const frames:Array<{time:number,opacity:number,cardOpacity:number,outerInline:string,ctaOpacity:number}>=[];
    const start=performance.now();
    let observed=false;
    const read=(time:number)=>{
      const stage=document.querySelector<HTMLElement>('.reward-stage');
      if(stage?.dataset.rewardMotion==='playing'){
        observed=true;
        const header=stage.querySelector('[data-reward-reveal=heading]')!,face=stage.querySelector('.reward-gift-reveal')!,outer=stage.querySelector<HTMLElement>('.reward-gift-card')!;
        const cta=stage.querySelector('.reward-buy-link')!;
        frames.push({time,opacity:Number(getComputedStyle(header).opacity),cardOpacity:Number(getComputedStyle(face).opacity),outerInline:outer.style.transform,ctaOpacity:Number(getComputedStyle(cta).opacity)});
      }else if(observed){resolve(frames);return;}
      if(time-start>2500){resolve(frames);return;}
      requestAnimationFrame(read);
    };
    requestAnimationFrame(read);
  }));
  await scrollToStage(.70);
  const frames=await sample;
  expect(frames.length).toBeGreaterThan(5);
  expect(frames.some(f=>f.opacity<.9)).toBe(true);
  expect(frames.some(f=>f.cardOpacity<.9)).toBe(true);
  expect(frames.every(f=>!f.outerInline&&f.ctaOpacity===1)).toBe(true);
  await expect(stage).toHaveAttribute('data-reward-motion','settled');
  const owned=await stage.evaluate(async el=>{
    const paths=performance.getEntriesByType('resource').map(e=>e.name);
    const triggerPath=paths.find(p=>/ScrollTrigger[^/]*\.js(?:\?|$)/.test(p));
    const gsapPath=paths.find(p=>/\/gsap(?:-[^/]+)?\.js(?:\?|$)/.test(p));
    if(!triggerPath||!gsapPath)throw new Error('Expected runtime motion chunks');
    const {ScrollTrigger}=await import(/* @vite-ignore */ triggerPath);
    const {gsap}=await import(/* @vite-ignore */ gsapPath);
    return {triggers:ScrollTrigger.getAll().filter((t:{vars:{id?:string}})=>t.vars.id==='home-rewards-stage').length,
      tweens:gsap.globalTimeline.getChildren(true,true,false).filter((t:{targets?:()=>Element[]})=>t.targets?.().some(n=>n instanceof Element&&el.contains(n))).length};
  });
  expect(owned).toEqual({triggers:0,tweens:0});
  const geometry=await stage.evaluate(el=>{
    const targets=[...el.querySelectorAll<HTMLElement>('[data-reward-reveal],[data-reward-accent]')];
    return {clean:targets.every(n=>!n.hasAttribute('style')&&getComputedStyle(n).willChange==='auto'),
      ornaments:el.querySelectorAll('.reward-sheen,.reward-sparkle').length,
      numeric:getComputedStyle(el.querySelector('.reward-voucher-description')!).fontVariantNumeric};
  });
  expect(geometry).toEqual({clean:true,ornaments:0,numeric:'tabular-nums'});
  await scrollToStage(1.3);
  await scrollToStage(.60);
  await expect(stage).toHaveAttribute('data-reward-motion','settled');
  expect(await stage.locator('.reward-gift-reveal').first().evaluate(el=>getComputedStyle(el).opacity)).toBe('1');
  const stats={frames:frames.length,durationMs:Math.round(frames.at(-1)!.time-frames[0].time),maxGapMs:Math.round(Math.max(...frames.slice(1).map((f,i)=>f.time-frames[i].time)))};
  console.log('home reward motion',width,JSON.stringify(stats));
});

test('Home Reward ignores a stale cached scroll boundary after an upstream layout shift',async({page})=>{
  await page.setViewportSize({width:1440,height:900});
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.route('**/api/commerce/prepaid/plans',r=>r.fulfill({json:giftPlans}));
  await page.goto('/?ui=v1');
  const stage=page.locator('.reward-stage');
  await expect(stage.locator('.reward-gift')).toHaveAttribute('data-gift-status','ready');
  await expect(stage).toHaveAttribute('data-reward-motion','armed');
  await page.evaluate(()=>document.fonts.ready);
  const stale=await stage.evaluate(async el=>{
    const url=performance.getEntriesByType('resource').map(e=>e.name).find(name=>/ScrollTrigger[^/]*\.js(?:\?|$)/.test(name));
    if(!url)throw new Error('Expected ScrollTrigger chunk');
    const {ScrollTrigger}=await import(/* @vite-ignore */ url);
    const trigger=ScrollTrigger.getById('home-rewards-stage');
    if(!trigger)throw new Error('Expected armed trigger');
    trigger.refresh();
    const oldStart=trigger.start;
    // Reproduce a late upstream section changing position before the next
    // ResizeObserver/RAF refresh. Make the cached trigger update synchronously.
    const spacer=document.createElement('div');
    spacer.setAttribute('data-qa-reward-layout-shift','');
    spacer.style.height='240px';
    const section=el.closest('#home-voucher-break')!;
    section.before(spacer);
    scrollTo({top:oldStart+12,behavior:'instant'});
    const top=el.getBoundingClientRect().top;
    trigger.update();
    return {top,limit:innerHeight*.8,state:(el as HTMLElement).dataset.rewardMotion};
  });
  expect(stale.top).toBeGreaterThan(stale.limit+50);
  expect(stale.state).toBe('armed');
  await page.evaluate(()=>new Promise<void>(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))));
  await expect(stage).toHaveAttribute('data-reward-motion','armed');
  await stage.evaluate(el=>scrollTo({top:el.getBoundingClientRect().top+scrollY-innerHeight*.70,behavior:'instant'}));
  await expect(stage).toHaveAttribute('data-reward-motion','playing');
  await expect(stage).toHaveAttribute('data-reward-motion','settled');
  expect(await stage.locator('[data-reward-reveal]').evaluateAll(els=>els.every(el=>getComputedStyle(el).opacity==='1'))).toBe(true);
});

for(const width of [390,1440]) test('Home Reward live reduced motion settles a running timeline and does not replay '+width,async({page})=>{
  await page.setViewportSize({width,height:900});
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.route('**/api/commerce/prepaid/plans',r=>r.fulfill({json:giftPlans}));
  await page.goto('/?ui=v1');const stage=page.locator('.reward-stage');
  await expect(stage).toHaveAttribute('data-reward-motion','armed');
  await stage.evaluate(el=>scrollTo({top:el.getBoundingClientRect().top+scrollY-innerHeight*.55,behavior:'instant'}));
  await expect(stage).toHaveAttribute('data-reward-motion','playing');
  await page.emulateMedia({reducedMotion:'reduce'});
  await expect(stage).toHaveAttribute('data-reward-motion','settled');
  const samples=await stage.evaluate(async el=>{
    const values:boolean[]=[];
    for(let i=0;i<6;i++){
      values.push([...el.querySelectorAll<HTMLElement>('[data-reward-reveal]')].every(n=>getComputedStyle(n).transform==='none'&&getComputedStyle(n).opacity==='1'));
      await new Promise<void>(r=>requestAnimationFrame(()=>r()));
    }return values;
  });
  expect(samples).toEqual(Array(6).fill(true));
  await page.emulateMedia({reducedMotion:'no-preference'});
  await stage.evaluate(el=>{const y=el.getBoundingClientRect().top+scrollY;scrollTo({top:y-innerHeight*1.3,behavior:'instant'});});
  await stage.evaluate(el=>scrollTo({top:el.getBoundingClientRect().top+scrollY-innerHeight*.55,behavior:'instant'}));
  await expect(stage).toHaveAttribute('data-reward-motion','settled');
  expect(await stage.locator('[data-reward-reveal]').evaluateAll(els=>
    els.every(el=>!(el as HTMLElement).style.transform&&!(el as HTMLElement).style.opacity&&getComputedStyle(el).opacity==='1'))).toBe(true);
});

test('Home Reward late catalogue remains truthful and does not replay the intro',async({page})=>{
  await page.setViewportSize({width:390,height:844});
  await page.emulateMedia({reducedMotion:'no-preference'});
  let release!:()=>void;const gate=new Promise<void>(r=>release=r);
  await page.route('**/api/commerce/prepaid/plans',async r=>{await gate;await r.fulfill({json:giftPlans});});
  await page.goto('/?ui=v1');const stage=page.locator('.reward-stage');
  try{
    await expect(stage).toHaveAttribute('data-reward-motion','armed');
    await expect(stage.locator('.reward-gift')).toHaveAttribute('data-gift-status','loading');
    await stage.evaluate(el=>scrollTo({top:el.getBoundingClientRect().top+scrollY-innerHeight*.65,behavior:'instant'}));
    await expect(stage).toHaveAttribute('data-reward-motion','settled');
    await expect(stage.locator('.reward-gift-card')).toHaveCount(0);
  }finally{release();}
  await expect(stage.locator('.reward-gift')).toHaveAttribute('data-gift-status','ready');
  await expect(stage.locator('.reward-gift-reveal')).toHaveCount(5);
  expect(await stage.locator('.reward-gift-reveal').evaluateAll(els=>els.every(el=>getComputedStyle(el).opacity==='1'&&getComputedStyle(el).transform==='none'))).toBe(true);
  await expect(stage).toHaveAttribute('data-reward-motion','settled');
  await expect(stage.locator('.reward-buy-link')).toHaveAttribute('href','/prepaid?plan=plan300');
});

test('Home Reward keyboard focus makes the offscreen stage immediately actionable',async({page})=>{
  await page.setViewportSize({width:390,height:844});
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.route('**/api/commerce/prepaid/plans',r=>r.fulfill({json:giftPlans}));
  await page.goto('/?ui=v1'); const stage=page.locator('.reward-stage');
  await expect(stage).toHaveAttribute('data-reward-motion','armed');
  const card=stage.getByRole('button',{name:'Chọn thẻ 500.000đ',exact:true});
  await card.focus();
  await expect(stage).toHaveAttribute('data-reward-motion','settled');
  await expect(card).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(card).toHaveAttribute('aria-pressed','true');
  await expect(stage.locator('.reward-buy-link')).toHaveAttribute('href','/prepaid?plan=plan500');
});

test('Home Reward ScrollTrigger is removed on route exit and re-created on a fresh visit',async({page})=>{
  await page.setViewportSize({width:1440,height:900});
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.route('**/api/commerce/prepaid/plans',r=>r.fulfill({json:giftPlans}));
  await page.goto('/?ui=v1');const stage=page.locator('.reward-stage');
  await expect(stage).toHaveAttribute('data-reward-motion','armed');
  const count=()=>page.evaluate(async()=>{
    const path=performance.getEntriesByType('resource').map(e=>e.name).find(name=>/ScrollTrigger[^/]*\.js(?:\?|$)/.test(name));
    if(!path)throw new Error('ScrollTrigger chunk was not loaded');
    const {ScrollTrigger}=await import(/* @vite-ignore */ path);
    return ScrollTrigger.getAll().filter((trigger:{vars:{id?:string}})=>trigger.vars.id==='home-rewards-stage').length;
  });
  expect(await count()).toBe(1);
  await page.getByRole('link',{name:'Sản phẩm',exact:true}).first().click();
  await expect(page).toHaveURL(/\/products/);
  await expect(stage).toHaveCount(0);
  expect(await count()).toBe(0);
  await page.goBack();
  await expect(stage).toHaveAttribute('data-reward-motion','armed');
  expect(await count()).toBe(1);
  await stage.evaluate(el=>scrollTo({top:el.getBoundingClientRect().top+scrollY-innerHeight*.6,behavior:'instant'}));
  await expect(stage).toHaveAttribute('data-reward-motion','playing');
  await page.getByRole('link',{name:'Sản phẩm',exact:true}).first().click();
  await expect(stage).toHaveCount(0);
  expect(await count()).toBe(0);
});

test('Home Reward failed motion chunk remains fully usable without hidden content',async({page})=>{
  await page.setViewportSize({width:390,height:844});
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.route('**/api/commerce/prepaid/plans',r=>r.fulfill({json:giftPlans}));
  await page.route(/ScrollTrigger[^/]*\.js(?:\?|$)/,r=>r.abort('failed'));
  await page.goto('/?ui=v1');const stage=page.locator('.reward-stage');
  await expect(stage).toHaveAttribute('data-reward-motion','settled');
  await expect(stage.locator('.reward-gift')).toHaveAttribute('data-gift-status','ready');
  const card=stage.getByRole('button',{name:'Chọn thẻ 500.000đ',exact:true});
  await card.focus();await page.keyboard.press('Enter');
  await expect(card).toHaveAttribute('aria-pressed','true');
  await expect(stage.locator('.reward-buy-link')).toHaveAttribute('href','/prepaid?plan=plan500');
  expect(await stage.locator('.reward-gift-reveal').evaluateAll(els=>els.every(el=>getComputedStyle(el).opacity==='1'))).toBe(true);
});
