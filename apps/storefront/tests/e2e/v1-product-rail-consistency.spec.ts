import { expect, test, type Page } from '@playwright/test';
import type { Product } from '../../src/types';
import { fileURLToPath } from 'node:url';
import { mockSnackArtwork } from './visualFixture';

const rows:Product[] = Array.from({length:42},(_,i)=>({
  id:'rail-'+i,name:'Món DOP '+i,category:i<18?'snacks':i<24?'drinks':'candy',price:10000,oldPrice:i<6?13000:null,
  badge:'',isNew:i>=6&&i<12,isFeatured:false,homeShelf:i<6?'sale':i<12?'new':i<18?'best':null,
  bestSellerRank:i>=12&&i<18?i-11:null,salesRank:i>=12&&i<18?i-11:null,
  brand:'DOP',desc:'',unit:'Gói 60g',origin:'',shelfLife:'',calories:'',sugar:'',sodium:'',protein:'',
  inventory:{quantity:12,availableQuantity:12},imagePath:'uploads/products/fixture/rail.webp',
  units:[{id:'u-'+i,productId:'rail-'+i,name:'Gói 60g',multiplier:1,price:10000,oldPrice:i<6?13000:null,
    imagePath:'uploads/products/fixture/rail.webp',isDefault:true,sortOrder:0}],
}));

async function setup(page:Page, viewed=rows.slice(18,24), auditedArt=false) {
  let hasCart=false;
  await mockSnackArtwork(page);
  const path='uploads/products/sku-04990/can.webp';
  const withArt=(row:Product)=>auditedArt?{...row,imagePath:path,units:row.units?.map(unit=>({...unit,imagePath:path}))}:row;
  if(auditedArt)await page.route('**/'+path+'*',route=>route.fulfill({path:fileURLToPath(new URL('../../../api/'+path,import.meta.url))}));
  await page.addInitScript((ids)=>{
    localStorage.setItem('dop_customer_access_token','rail-fixture');
    sessionStorage.setItem('dop_v28_discovery',JSON.stringify({viewed:ids,queries:[],owner:'customer:rail-customer'}));
    const original=window.fetch.bind(window);
    window.fetch=(input,init)=>{
      if(!new URL(input instanceof Request?input.url:String(input),location.href).pathname.endsWith('/events')) return original(input,init);
      return Promise.resolve(new Response(new ReadableStream({start(c){c.enqueue(new TextEncoder().encode('data: {"kind":"sync"}\n\n'));}}),{headers:{'Content-Type':'text/event-stream'}}));
    };
  },viewed.map(row=>row.id));
  await page.route('**/api/**', route=>{
    const path=new URL(route.request().url()).pathname;
    let json:unknown=[];
    if(path==='/api/products') json=rows.map(row=>withArt(viewed.find(item=>item.id===row.id)??row));
    else if(path.startsWith('/api/products/')) json=rows.map(withArt).find(row=>row.id===path.split('/').at(-1));
    else if(path==='/api/categories') json=[{id:'snacks',name:'Snack'},{id:'drinks',name:'Đồ uống'},{id:'candy',name:'Bánh kẹo'},{id:'combo',name:'Combo'}];
    else if(path==='/api/commerce/profile') json={id:'rail-customer',name:'Khách kiểm thử',email:'rail@example.test'};
    else if(path==='/api/commerce/wishlist') json=rows.slice(0,8).map(row=>({productId:row.id}));
    else if(path==='/api/commerce/cart'&&hasCart) json=[{id:'line',productId:rows[0].id,unitId:'u-0',
      unitName:'Gói 60g',unitMultiplier:1,unitPrice:10000,quantity:1,availableUnitStock:12,product:withArt(rows[0])}];
    else if(path==='/api/partner-stores') json=[{id:'demo-rail',name:'Gian hàng kiểm thử',tagline:'Món ngon',
      themeTone:'green',status:'ACTIVE',dailyHours:null,availability:'open',isOpenNow:true,
      activeProductCount:8,inStockProductCount:8,availableProductCount:8,previewProducts:rows.slice(24,30).map(withArt)}];
    return route.fulfill({json});
  });
  await page.route('**/uploads/products/fixture/**',route=>route.fulfill({contentType:'image/svg+xml',
    body:'<svg xmlns="http://www.w3.org/2000/svg" width="60" height="90"><rect width="60" height="90"/></svg>'}));
  await page.emulateMedia({reducedMotion:'reduce'});
  return ()=>{hasCart=true;};
}

async function measure(page:Page, selector:string, auditedArt=false) {
  const grid=page.locator(selector).first();
  await expect(grid.locator('.commerce-product-card:visible').first()).toBeVisible();
  if(auditedArt){
    const stage=grid.locator('.commerce-product-card:visible .product-media:has(img[data-photo-calibrated])').first();
    await expect(async()=>{
      await stage.scrollIntoViewIfNeeded({timeout:2000});
      const img=stage.locator('img[data-photo-calibrated][data-loaded]');
      await expect(img).toBeVisible({timeout:2000});
      await expect(img).toHaveCSS('filter','none',{timeout:2000});
      expect(await stage.evaluate(el=>getComputedStyle(el,'::after').display),selector).toBe('block');
    }).toPass({timeout:10000});
  }
  return grid.evaluate(el=>{
    const styles=getComputedStyle(el), bounds=el.getBoundingClientRect();
    const cards=[...el.querySelectorAll<HTMLElement>('.commerce-product-card')].filter(c=>c.getBoundingClientRect().width>0);
    const first=cards[0].getBoundingClientRect(), media=cards[0].querySelector('.product-media')!.getBoundingClientRect();
    const row=cards.filter(c=>{const r=c.getBoundingClientRect();return Math.abs(r.top-first.top)<2&&r.right<=bounds.right+3;});
    return {rail:bounds.width,outerRail:el.closest(".pm1-list")?.clientWidth??bounds.width,width:first.width,media:media.height,gap:parseFloat(styles.columnGap),
      firstRow:row.length,priceSize:getComputedStyle(cards[0].querySelector('.price-now')!).fontSize,
      photoPadding:getComputedStyle(cards[0].querySelector('.product-media')!).padding,
      cardPadding:getComputedStyle(cards[0]).padding,
      total:cards.length,scrollWidth:document.documentElement.scrollWidth,viewport:innerWidth};
  });
}

test('V1 full product shelves retain common media and rail-based six-slot density',async({page})=>{
  test.setTimeout(120_000);
  const fillCart=await setup(page,undefined,true);
  for(const width of [1280,1366,1440,1920,390]){
    await page.setViewportSize({width,height:900});
    await page.goto('/products');
    const ref=await measure(page,'#catalog-results .commerce-adaptive-grid',true);
    expect(ref.firstRow).toBe(width>=1440&&ref.rail>=1280?6:width>=1280?5:2);
    let lastPath='/products';
    for(const [path,selector,min] of [
      ['/','#new-shelf .commerce-adaptive-grid',4],
      ['/','#sale-shelf .commerce-adaptive-grid',4],
      ['/','#best-shelf .commerce-adaptive-grid',4],
      ['/','#personal-shelf .commerce-adaptive-grid',4],
      ['/','#storefront-view .commerce28-home-recent .commerce-adaptive-grid',4],
      ['/deals','#deals-hot-grid',6],
      ['/product?id=rail-0','.pdp211-related-carousel',5],
      ['/product?id=rail-0','#pdp-view [data-discovery="recent"] .commerce-adaptive-grid',4],
      ['/cart','#cart-view [data-discovery="suggested"] .commerce-adaptive-grid',8],
      ['/account?tab=overview','#account-view .customer26-grid.commerce-adaptive-grid',4],
      ['/account?tab=wishlist','#account-view .v1-wish-listing .commerce-adaptive-grid',8],
      ['/partner-stores','.market-v1 .pm1-cards',4],
    ] as const){
      if(path!==lastPath){await page.goto(path,{waitUntil:'domcontentloaded'});lastPath=path;}
      const g=await measure(page,selector,true);
      expect(g.total,selector).toBeGreaterThanOrEqual(Math.min(min,width===390?4:min));
      expect(g.scrollWidth,selector).toBeLessThanOrEqual(g.viewport);
      expect(['14px','16px'],selector).toContain(g.priceSize);
      expect(g.photoPadding,selector).toBe(ref.photoPadding);
      expect(g.cardPadding,selector).toBe(ref.cardPadding);
      if(width>=1280){
        const available=selector.includes('pm1-cards')?g.outerRail:g.rail;
        const slots=width>=1440&&available>=1280?6:available>=1000?5:available>=810?4:available>=520?3:2;
        const expected=selector.includes('pm1-cards')?slots-1:slots;
        expect(g.firstRow,selector+' @ '+width).toBe(Math.min(expected,g.total));
        if(available>=1000){
          expect(g.gap,selector).toBe(16);
          expect(Math.abs(g.media-ref.media),selector).toBeLessThan(2);
          // Track width excludes the scrollbar/padding (carousel uses a 2px inset).
          expect(Math.abs(g.width-(g.rail-(expected-1)*g.gap)/expected),selector).toBeLessThan(4);
        }
        if(width===1440 && ['#new-shelf .commerce-adaptive-grid','#sale-shelf .commerce-adaptive-grid','.market-v1 .pm1-cards'].includes(selector)){
          await page.locator(selector).first().screenshot({path:test.info().outputPath(selector.includes('new-shelf')?'home-new-1440.png':selector.includes('sale-shelf')?'home-deals-1440.png':'market-1440.png')});
        }
      }
    }
  }
  fillCart();
  await page.setViewportSize({width:1920,height:900});
  await page.goto('/cart');
  const cross=await measure(page,'.cart-cross-sell-carousel',true);
  expect(cross.firstRow).toBe(6);
  expect(cross.gap).toBe(16);
  expect(cross.total).toBeGreaterThan(6);
});

test('V1 recent home shelf keeps desktop rows and one swipeable phone rail',async({page})=>{
  await setup(page);
  await page.goto('/');
  const selector='.commerce28-home-recent .commerce28-grid';
  for(const [width,firstRow,total] of [[1440,6,6],[1280,5,5],[1279,4,4],[768,3,6],[390,2,6]]){
    await page.setViewportSize({width,height:900});
    await page.locator(selector).evaluate(el=>el.scrollLeft=0);
    await expect.poll(()=>measure(page,selector),{message:String(width)}).toMatchObject({firstRow,total});
  }
  const rail=page.locator(selector);
  expect(await rail.evaluate(el=>{
    const cards=[...el.querySelectorAll('.product-card')].map(c=>c.getBoundingClientRect());
    return el.scrollWidth>el.clientWidth && cards.every(card=>Math.abs(card.top-cards[0]!.top)<2);
  })).toBe(true);
  await rail.evaluate(el=>el.scrollLeft=el.scrollWidth);
  await expect.poll(()=>rail.evaluate(el=>Math.abs(el.scrollWidth-el.clientWidth-el.scrollLeft)<=2)).toBe(true);
  await page.getByRole('button',{name:'Xóa lịch sử xem'}).click();
  await expect(page.locator(selector)).toHaveCount(0);
});

test('V1 short recent home row stays centered with a combo',async({page})=>{
  const viewed=rows.slice(18,21);
  viewed[0]={...viewed[0],category:'combo'};
  await setup(page,viewed);
  await page.setViewportSize({width:1440,height:900});
  await page.goto('/');
  const grid=page.locator('.commerce28-home-recent .commerce28-grid');
  const cards=grid.locator('.product-card:visible');
  await expect(cards).toHaveCount(3);
  const rail=await grid.boundingBox(), first=await cards.first().boundingBox(), last=await cards.last().boundingBox();
  expect(Math.abs(first!.x-rail!.x-(rail!.x+rail!.width-last!.x-last!.width))).toBeLessThan(2);
});


test('V1 home recommendations exclude actual contextual cards without changing editorial or recent shelves',async({page})=>{
  await setup(page);
  await page.setViewportSize({width:1440,height:900});
  await page.goto('/?ui=v1');
  const market=page.locator('#home-market-community');
  await market.scrollIntoViewIfNeeded();
  await expect(market.locator('.product-card:visible')).toHaveCount(6);
  const personal=page.locator('#personal-shelf .product-card:visible');
  await expect(personal).toHaveCount(6);
  const read=()=>page.evaluate(()=>{
    const ids=(selector:string)=>[...document.querySelectorAll<HTMLElement>(selector+' .product-card')].flatMap(c=>{
      const a=c.querySelector<HTMLAnchorElement>('a.product-title');const id=a&&new URL(a.href).searchParams.get('id');
      return id?[id]:[];
    });
    const contextual=['#home-mood','#group-order-banner','#home-market-community','#new-shelf','#sale-shelf','#best-shelf'].flatMap(ids);
    return {contextual,market:ids('#home-market-community'),personal:ids('#personal-shelf'),recent:ids('.commerce28-home-recent')};
  });
  await expect.poll(async()=>{const x=await read();return x.personal.filter(id=>x.contextual.includes(id));}).toEqual([]);
  const before=await read();
  expect(new Set(before.personal).size).toBe(before.personal.length);
  expect(before.recent).toEqual(rows.slice(18,24).map(row=>row.id));
  expect(before.market).toHaveLength(6);
  // Filter changes propagate actual displayed IDs and never re-introduce repeats.
  await market.getByRole('button',{name:'Ưu đãi',exact:true}).click();
  await expect(market.locator('.product-card')).toHaveCount(0);
  await expect.poll(async()=>{const x=await read();return x.personal.filter(id=>x.contextual.includes(id));}).toEqual([]);
  await market.getByRole('button',{name:'Mới nhất',exact:true}).click();
  await expect(market.locator('.product-card:visible')).toHaveCount(6);
  await expect.poll(async()=>{const x=await read();return x.personal.filter(id=>x.contextual.includes(id));}).toEqual([]);
});

test('V1 account suggestions, wishlist and recent history fill their actual shared rail',async({page})=>{
  await setup(page,undefined,true);
  for(const width of [390,768,1024,1280,1366,1440,1920]){
    await page.setViewportSize({width,height:900});
    await page.goto('/account?tab=overview');
    const suggested='#account-view .customer26-grid.commerce-adaptive-grid';
    const history='#account-view [data-discovery="recent"] .commerce-adaptive-grid';
    await expect(page.locator(suggested+' .commerce-product-card')).toHaveCount(6);
    await expect(page.locator(history+' .commerce-product-card')).toHaveCount(6);
    const a=await measure(page,suggested),b=await measure(page,history);
    const slots=width>=1440&&a.rail>=1280?6:width>=1280&&a.rail>=1000?5:width>=960&&a.rail>=810?4:width>=768&&a.rail>=520?3:2;
    expect(a.firstRow).toBe(slots);
    expect(b.firstRow).toBe(slots);
    expect(Math.abs(a.rail-b.rail)).toBeLessThan(2);
    expect(Math.abs(a.width-b.width)).toBeLessThan(2);
    await page.goto('/account?tab=wishlist');
    const saved='#account-view .v1-wish-listing .commerce-adaptive-grid';
    const c=await measure(page,saved);
    expect(c.total).toBe(8);
    expect(c.firstRow).toBe(slots);
    expect(Math.abs(a.width-c.width)).toBeLessThan(2);
    expect(c.scrollWidth).toBeLessThanOrEqual(c.viewport);
  }
});

test('V1 group suggestions retain regular carousel slots with extra unseen items reachable',async({page})=>{
  await setup(page,undefined,true);
  await page.goto('/');
  const selector='#group-order-banner .group-picks--v1';
  for(const width of [390,768,1024,1280,1366,1440,1920]){
    await page.setViewportSize({width,height:900});
    const rail=page.locator(selector);
    await expect(rail.locator('.commerce-product-card')).toHaveCount(6);
    await rail.evaluate(el=>el.scrollLeft=0);
    await expect.poll(async()=>{
      const m=await measure(page,selector);
      const slots=width>=1440&&m.rail>=1280?6:width>=1280&&m.rail>=1000?5:width>=960&&m.rail>=810?4:width>=768&&m.rail>=520?3:2;
      return {fits:m.firstRow===slots,cardWidth:Math.abs(m.width-(m.rail-(slots-1)*m.gap)/slots)<5,overflow:m.scrollWidth<=m.viewport};
    }).toEqual({fits:true,cardWidth:true,overflow:true});
    if(width===1920){
      await rail.evaluate(el=>el.scrollLeft=el.scrollWidth);
      await expect.poll(()=>rail.evaluate(el=>Math.abs(el.scrollWidth-el.clientWidth-el.scrollLeft)<=2)).toBe(true);
    }
  }
});

test('V1 combo-only related carousel and saved combo grid reserve one slot',async({page})=>{
  await setup(page);
  const combos=Array.from({length:8},(_,i):Product=>({
    ...rows[i]!,id:'combo:rail-bundle-'+i,name:'Combo Rail '+i,category:'combo',price:15000,oldPrice:20000,
    units:undefined,comboItems:[{productId:'rail-0',qty:1},{productId:'rail-1',qty:1}],
  }));
  await page.route('**/api/products',route=>route.fulfill({json:[...rows,...combos]}));
  await page.route('**/api/products/combo%3Arail-bundle-0',route=>route.fulfill({json:combos[0]}));
  await page.route('**/api/products/combo:rail-bundle-0',route=>route.fulfill({json:combos[0]}));
  await page.route('**/api/combos',route=>route.fulfill({json:combos.map(c=>({id:c.id.slice(6),name:c.name,comboPrice:c.price,isActive:true,status:'active',items:c.comboItems}))}));
  await page.route('**/api/commerce/wishlist',route=>route.fulfill({json:combos.map(c=>({productId:c.id}))}));
  for(const width of [390,1280,1440,1920]){
    await page.setViewportSize({width,height:900});
    await page.goto('/product?id='+encodeURIComponent(combos[0]!.id));
    const related='.pdp211-related-carousel';
    await expect(page.locator(related+' .commerce-combo-card').first()).toBeVisible();
    const a=await measure(page,related);
    const base=width>=1440&&a.rail>=1280?6:width>=1280&&a.rail>=1000?5:width>=960&&a.rail>=810?4:width>=768&&a.rail>=520?3:2;
    expect(a.firstRow).toBe(Math.max(1,base-1));
    await page.goto('/account?tab=wishlist');
    const saved='#account-view .v1-wish-listing .commerce-adaptive-grid';
    const b=await measure(page,saved);
    const wishBase=width>=1440&&b.rail>=1280?6:width>=1280&&b.rail>=1000?5:width>=960&&b.rail>=810?4:width>=768&&b.rail>=520?3:2;
    expect(b.firstRow).toBe(Math.max(1,wishBase-1));
    expect(b.total).toBe(8);
  }
});

test('V1 account and Deals loading previews reserve six regular card slots',async({page})=>{
  await setup(page);
  await page.setViewportSize({width:1920,height:900});
  for(const [path,selector] of [
    ['/account?tab=overview','#account-view .customer26-grid.commerce-adaptive-grid'],
    ['/account?tab=wishlist','#account-view .v1-wish-listing .commerce-adaptive-grid'],
    ['/deals','#deals-hot-grid'],
  ] as const){
    let release!:()=>void;
    const hold=new Promise<void>(r=>release=r);
    const handler=async(route:import('@playwright/test').Route)=>{await hold;await route.fulfill({json:rows});};
    await page.route('**/api/products',handler);
    try{
      await page.goto(path,{waitUntil:'domcontentloaded'});
      await expect(page.locator(selector+' .commerce27-card-skeleton')).toHaveCount(6);
      await expect(page.locator(selector+' .commerce27-card-skeleton:visible')).toHaveCount(6);
    }finally{
      release();
      await page.unroute('**/api/products',handler);
    }
    await expect(page.locator(selector+' .commerce27-card-skeleton')).toHaveCount(0);
    await expect(page.locator(selector+' .commerce-product-card').first()).toBeVisible();
  }
});
