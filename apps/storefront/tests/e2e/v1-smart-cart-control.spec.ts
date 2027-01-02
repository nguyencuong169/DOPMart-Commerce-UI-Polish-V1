import {expect,test} from '@playwright/test';
import {mockVisualApi,semanticColor} from './visualFixture';
import {fileURLToPath} from 'node:url';
const id='smart-milk';
const box='uploads/products/sku-07156/box.webp',pack='uploads/products/sku-07156/packshot.webp';
const units=[{id:'box',productId:id,name:'Hộp 180ml',multiplier:1,price:10500,oldPrice:null,imagePath:box,isDefault:false,sortOrder:0},{id:'pack',productId:id,name:'Lốc 4 hộp',multiplier:4,price:40300,oldPrice:null,imagePath:pack,isDefault:true,sortOrder:1}];
const milk={id,name:'TH true MILK',category:'drinks',brand:'TH true MILK',unit:'Lốc 4 hộp',price:40300,active:true,imagePath:pack,inventory:{quantity:6,availableQuantity:6},units};
for(const width of [320,390,430,1440])test('V1 exact smart cart states and stock '+width,async({page},testInfo)=>{
 await page.setViewportSize({width,height:844});await page.emulateMedia({reducedMotion:'reduce'});await mockVisualApi(page);
 await page.route('**/api/products',r=>r.fulfill({json:[milk]}));
 for(const path of [box,pack])await page.route('**/'+path+'*',r=>r.fulfill({path:fileURLToPath(new URL('../../../api/'+path,import.meta.url))}));
 await page.goto('/products?ui=v1');
 const card=page.locator('#catalog-results .commerce-product-card').first(),rail=card.locator('.product-bottom'),art=card.locator('.product-media img'),price=rail.locator('.price-now');
 const add=rail.locator('.cart-add-btn'),summary=rail.locator('.card-unit-summary'),inline=rail.locator('.card-qty-stepper');
 const picker=card.getByRole('dialog',{name:/Chọn quy cách/});const single=picker.locator('.card-unit-option').filter({hasText:'Hộp 180ml'}).first(),large=picker.locator('.card-unit-option').filter({hasText:'Lốc 4 hộp'});
 const count=async()=>JSON.parse(await page.evaluate(()=>localStorage.getItem('dop_remote_guest_cart')||'[]'));
 const geometry=async()=>{const a=(await card.boundingBox())!,b=(await rail.boundingBox())!;return {h:a.height,rail:b.y};};
 await expect(art).toHaveAttribute('src',/box\.webp/);await expect(price).toHaveText('10.500đ');await expect(add).toBeVisible();
 await semanticColor(add,'background-color','--cta-primary-bg');
 const disabledColor=await add.evaluate(el=>{
   const probe=document.createElement('span');
   probe.style.backgroundColor='var(--cta-disabled-bg)';
   el.parentElement!.append(probe);
   const color=getComputedStyle(probe).backgroundColor;
   probe.remove();
   return color;
 });
 const first=await geometry(),a=(await add.boundingBox())!,r=(await rail.boundingBox())!,p0=(await price.boundingBox())!;
 expect(a.x+a.width/2).toBeGreaterThan(r.x+r.width/2);expect(a.height).toBeGreaterThanOrEqual(44);
 const disk=await add.evaluate(e=>{const c=getComputedStyle(e);return e.getBoundingClientRect().width-parseFloat(c.paddingInlineStart)-parseFloat(c.paddingInlineEnd)});
 expect(disk).toBeCloseTo(width<=359?34:width<768?36:40,0);
 const narrow=await card.evaluate(el=>parseFloat(getComputedStyle(el).width)-parseFloat(getComputedStyle(el).paddingLeft)-parseFloat(getComputedStyle(el).paddingRight)-2<164);
 if(narrow){
  // Even the empty multi-unit card reserves the same second-row slot.
  expect(p0.y+p0.height).toBeLessThanOrEqual(a.y);
 }else{
  expect(Math.abs(a.y+a.height/2-p0.y-p0.height/2)).toBeLessThanOrEqual(2);
  expect(p0.x+p0.width).toBeLessThanOrEqual(a.x+1);
 }
 await add.click();await expect(picker).toBeVisible();await expect(large.locator('img')).toHaveAttribute('src',/packshot\.webp/);
 const popup=await picker.boundingBox(),row=await large.boundingBox(),image=await large.locator('.card-unit-art').boundingBox(),action=await large.locator('.cart-add-btn').boundingBox();
 expect(popup!.x).toBeGreaterThanOrEqual(0);expect(popup!.x+popup!.width).toBeLessThanOrEqual(width);
 expect(image!.height).toBeGreaterThanOrEqual(width>=768?64:width>=360?72:60);
 await expect(large.locator('img')).not.toHaveAttribute('srcset',/./);
 await expect(large.locator('img')).toHaveAttribute('data-loaded','true');
 expect(Math.abs(image!.y+image!.height/2-action!.y-action!.height/2)).toBeLessThanOrEqual(2);
 expect(row!.height).toBeLessThan(100);
 if(width>=768){expect(popup!.width).toBeGreaterThanOrEqual(304);expect(popup!.width).toBeLessThanOrEqual(320);}
 else {expect(popup!.x).toBeLessThanOrEqual(1);expect(Math.abs(popup!.width-width)).toBeLessThanOrEqual(1);}
 await semanticColor(large.locator('.cart-add-btn'),'background-color','--cta-primary-bg');
 const beforeRowHeight=row!.height;
 await large.getByRole('button',{name:/Thêm Lốc/}).click();await expect(large.locator('output')).toHaveText('1');
 const plusButton=large.locator('.card-qty-btn--plus');
 await expect.poll(()=>plusButton.evaluate(e=>getComputedStyle(e,'::before').backgroundColor)).toBe(disabledColor);
 await expect(plusButton).toHaveCSS('opacity','1');
 await expect(plusButton).toBeDisabled();
 await expect(large.locator('.card-unit-in-cart')).toBeVisible();
 await semanticColor(summary,'background-color','--cta-primary-bg');
 // Stock 6, one pack consumes 4; hover of blocked plus must not imply an enabled CTA.
 if(width>=768){await expect(plusButton).toBeDisabled();await plusButton.hover();await expect.poll(()=>plusButton.evaluate(e=>getComputedStyle(e,'::before').backgroundColor)).toBe(disabledColor);}
 const minus=(await large.locator('.card-qty-btn').first().boundingBox())!,plus=(await large.locator('.card-qty-btn--plus').boundingBox())!,number=(await large.locator('output').boundingBox())!;
 expect(minus.width).toBeGreaterThanOrEqual(44);expect(plus.width).toBeGreaterThanOrEqual(44);
 expect(plus.x-minus.x-minus.width).toBeGreaterThanOrEqual(36);
 expect(number.x).toBeGreaterThanOrEqual(minus.x+minus.width-1);
 expect(number.x+number.width).toBeLessThanOrEqual(plus.x+1);
 expect(await picker.locator('.card-unit-list').evaluate(e=>e.scrollWidth<=e.clientWidth+1)).toBe(true);
 expect(Math.abs((await large.boundingBox())!.height-beforeRowHeight)).toBeLessThanOrEqual(1);
 await expect(picker).toBeVisible();await expect(summary).toHaveText('1 lốc 4');
 await single.getByRole('button',{name:/Thêm Hộp/}).click();await expect(single.locator('output')).toHaveText('1');await single.locator('.card-qty-btn--plus').click();await expect(single.locator('output')).toHaveText('2');
 await expect(summary).toHaveText('2 hộp · 1 lốc 4');await expect(single.locator('.card-qty-btn--plus')).toBeDisabled();await expect(large.locator('.card-qty-btn--plus')).toBeDisabled();
 await expect.poll(count).toEqual(expect.arrayContaining([expect.objectContaining({unitId:'box',qty:2}),expect.objectContaining({unitId:'pack',qty:1})]));
 if(process.env.SMART_SHOTS)await page.screenshot({path:testInfo.outputPath('picker.png'),animations:'disabled'});
 await page.keyboard.press('Escape');await expect(picker).toHaveCount(0);await expect(summary).toBeFocused();await expect(price).toHaveText('10.500đ');await expect(art).toHaveAttribute('src',/box\.webp/);
 expect(Math.abs((await geometry()).h-first.h)).toBeLessThanOrEqual(1);
 expect(Math.abs((await summary.boundingBox())!.y-a.y)).toBeLessThanOrEqual(1);
 if(process.env.SMART_SHOTS)await page.screenshot({path:testInfo.outputPath('mixed.png'),animations:'disabled'});
 await summary.click();await large.locator('.card-qty-btn').first().click();await expect(large.getByRole('button',{name:/Thêm Lốc/})).toBeVisible();await expect(single.locator('output')).toHaveText('2');await page.keyboard.press('Escape');
 await expect(inline.locator('output')).toHaveText('2');await inline.locator('.card-qty-btn').first().click();await inline.locator('.card-qty-btn').first().click();await expect(add).toBeVisible();await expect.poll(count).toEqual([]);expect(Math.abs((await geometry()).h-first.h)).toBeLessThanOrEqual(1);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
});

test('V1 smart cart summarizes more than two variants without losing each identity',async({page})=>{
 await page.setViewportSize({width:320,height:844});await page.emulateMedia({reducedMotion:'reduce'});await mockVisualApi(page);
 const tray={...units[1],id:'tray',name:'Thùng 8 hộp',multiplier:8,price:75000,isDefault:false};
 const all=[...units,tray];await page.route('**/api/products',r=>r.fulfill({json:[{...milk,units:all,inventory:{quantity:30}}]}));
 await page.addInitScript((all)=>localStorage.setItem('dop_remote_guest_cart',JSON.stringify(all.map(u=>({id:u.productId+':'+u.id,productId:u.productId,unitId:u.id,qty:1,stock:30,unitPrice:u.price,unitName:u.name,unitMultiplier:u.multiplier,checked:true})))),all);
 await page.goto('/products?ui=v1');
 const card=page.locator('#catalog-results .commerce-product-card').first(),summary=card.locator('.card-unit-summary');
 await expect(summary).toHaveText('1 hộp · 1 lốc 4 · +1');await expect(summary).toHaveAccessibleName(/1 Hộp 180ml · 1 Lốc 4 hộp · 1 Thùng 8 hộp/);
 await summary.click();await expect(card.getByRole('dialog',{name:/Chọn quy cách/}).locator('.card-unit-option output')).toHaveCount(3);
});

// Same production component and genuine repository packshots, an isolated API fixture.
test('V1 six-wide catalog, five-wide combo and compact exact-unit card previews',async({page},testInfo)=>{
 await page.setViewportSize({width:1440,height:1000}); await page.emulateMedia({reducedMotion:'reduce'});await mockVisualApi(page);
 const art=(sku:string,file:string)=>'uploads/products/'+sku+'/'+file;
 const samples=[
  {id:'bull',name:'Red Bull Extra',category:'drinks',unit:'Lon 250ml',price:12500,oldPrice:15000,imagePath:art('sku-07617','can.webp')},
  {id:'ponnie',name:'Xúc xích tiệt trùng Ponnie heo',category:'snacks',unit:'Gói 4 cây x 70g',price:40000,oldPrice:null,imagePath:art('sku-75708','packshot.webp')},
  {id:'snack',name:'Snack khoai tây',category:'snacks',unit:'Gói 60g',price:15000,oldPrice:null,imagePath:art('sku-12255','packshot.webp')},
  {id:'milk2',name:'TH true MILK',category:'drinks',unit:'Hộp 110ml',price:6500,oldPrice:null,imagePath:art('sku-00058','box.webp')},
  {id:'red',name:'Red Bull',category:'drinks',unit:'Lon 250ml',price:12500,oldPrice:null,imagePath:art('sku-04990','can.webp')},
 ].map((p,i)=>({...p,brand:'DOP',active:true,isNew:i===1,inventory:{quantity:i<2?3:20,availableQuantity:i<2?3:20},units:[{id:'unit-'+p.id,productId:p.id,name:p.unit,multiplier:1,price:p.price,oldPrice:p.oldPrice,imagePath:p.imagePath,isDefault:true,sortOrder:0}]}));
 const fullMilk={...milk,name:'TH true MILK Hilo tự nhiên',inventory:{quantity:24,availableQuantity:24}};
 const combos=Array.from({length:6},(_,i)=>({id:'combo:preview-'+i,name:'Combo giờ nghỉ '+(i+1),category:'combo',price:25000,oldPrice:30000,brand:'DOP',active:true,unit:'Combo',imagePath:null,inventory:{quantity:8,availableQuantity:8},comboItems:[{productId:'red',qty:1},{productId:'snack',qty:1},...(i%2?[{productId:'ponnie',qty:1}]:[])]}));
 const ordinary=[fullMilk,...samples],all=[...ordinary,...combos];
 await page.route('**/api/products',r=>r.fulfill({json:ordinary}));
 await page.route('**/api/products/*',r=>r.fulfill({json:all.find(p=>p.id===decodeURIComponent(new URL(r.request().url()).pathname.split('/').at(-1)!))??all[0]}));
 await page.route('**/api/categories',r=>r.fulfill({json:[{id:'drinks',name:'Đồ uống'},{id:'snacks',name:'Snack'},{id:'noodles',name:'Mì & Ăn liền'},{id:'candy',name:'Bánh kẹo'},{id:'dry',name:'Đồ khô'},{id:'combo',name:'Combo'},{id:'sale',name:'Ưu đãi'}]}));
 await page.route('**/uploads/products/**',r=>r.fulfill({path:fileURLToPath(new URL('../../../api/'+new URL(r.request().url()).pathname.slice(1),import.meta.url))}));
 await page.goto('/products?ui=v1');
 const grid=page.locator('#catalog-results .commerce-adaptive-grid').first(), cards=grid.locator('.commerce-product-card');
 await expect(cards).toHaveCount(6);
 const categories=page.locator('.v1-catalog-categories');
 await expect(categories.getByRole('button')).toHaveText(['Tất cả','Đồ uống','Snack','Mì & Ăn liền','Bánh kẹo','Đồ khô','Combo']);
 await expect(cards.locator('.v1-seller-chip')).toHaveCount(0);
 await expect(cards.locator('.product-title').first()).toHaveAttribute('aria-description','Gian hàng: DOP Mart');
 for(const card of await cards.all()){
  const title=card.locator('.product-title'),visual=card.locator('.commerce-card-visual'),media=card.locator('.product-media');
  await expect(title).toHaveCSS('white-space','nowrap');
  await expect(title).toHaveCSS('text-overflow','ellipsis');
  expect(await visual.evaluate(e=>getComputedStyle(e).backgroundColor)).toBe(await media.evaluate(e=>getComputedStyle(e).backgroundColor));
 }
 const row=async()=>grid.evaluate(el=>{const cards=[...el.querySelectorAll('.commerce-product-card')];const first=cards[0]!.getBoundingClientRect();return {count:cards.filter(c=>Math.abs(c.getBoundingClientRect().top-first.top)<2).length,width:el.getBoundingClientRect().width};});
 expect((await row()).count).toBe(6);
 const multi=cards.filter({hasText:fullMilk.name}),low=cards.filter({has:page.locator('.product-title',{hasText:/^Red Bull Extra$/})}).first();
 const stage=low.locator('.product-media'),stock=low.locator('.commerce-stock-quantity');
 await expect(stock).toHaveText('Sắp hết · còn 3');
 const assertStockLane=async()=>{
   const label=(await stock.boundingBox())!,media=(await stage.boundingBox())!;
   const floor=await stage.evaluate(e=>{const f=getComputedStyle(e,'::after');return parseFloat(f.top)+parseFloat(f.height)/2;});
   expect(label.x).toBeGreaterThanOrEqual(media.x);
   expect(label.y+label.height).toBeLessThanOrEqual(media.y+media.height+1);
   expect(label.y).toBeGreaterThanOrEqual(media.y+floor-1);
   expect(await low.locator('.product-bottom .commerce-stock-quantity').count()).toBe(0);
   for(const card of await cards.filter({has:page.locator('.card-stock-on-stage')}).all()){
     const bounds=await card.evaluate(e=>{
       const media=e.querySelector('.product-media')!,label=e.querySelector('.card-stock-on-stage')!,img=media.querySelector('img')!;
       const f=getComputedStyle(media,'::after'),r=media.getBoundingClientRect(),b=img.getBoundingClientRect(),c=getComputedStyle(img);
       const side=Math.min(b.width,b.height)/parseFloat(c.scale);
       const foot=b.bottom-side*parseFloat(c.getPropertyValue('--photo-foot'));
       const bag=c.filter.match(/drop-shadow\(.*?([-\d.]+)px\s+([-\d.]+)px\s+([-\d.]+)px/);
       const floorBottom=f.display==='none'?foot+(bag?Number(bag[2])+Number(bag[3]):0):r.top+parseFloat(f.top)+parseFloat(f.height)/2;
       return {label:label.getBoundingClientRect().top,floorBottom};
     });
     expect(bounds.label).toBeGreaterThanOrEqual(bounds.floorBottom-2);
   }
 };
 await expect(cards.locator('.product-media img[data-loaded]')).toHaveCount(6);
 await assertStockLane();
 const spec=multi.locator('.card-unit-trigger'),copy=multi.locator('.commerce-card-copy');
 await expect(spec).toBeVisible();expect(Math.abs((await spec.boundingBox())!.x-(await copy.boundingBox())!.x)).toBeLessThan(10);
 await expect(cards.locator('.product-media img[data-loaded]')).toHaveCount(6);
 for(const card of await cards.all()){
  const info=await card.evaluate(el=>{
   const rect=(s:string)=>el.querySelector(s)?.getBoundingClientRect();
   const tile=rect('.commerce-card-visual')!,head=rect('.product-top')!,media=rect('.product-media')!,heart=rect('.wish-btn')!,img=rect('.product-img')!,price=rect('.price-now')!,old=rect('.price-was'),action=rect('.product-bottom .cart-add-btn')!;
   return {head:head.height,media:media.height,stage:tile.height,heart:heart.height,priceDelta:Math.abs(((old?.top??price.top)+price.bottom)/2-action.y-action.height/2),heartEnd:heart.bottom,imgStart:img.top,oldAbove:!old||old.bottom<=price.top+1};
  });
  expect(info.head).toBeLessThanOrEqual(32);
  expect(info.heart).toBeGreaterThanOrEqual(44);
  expect(info.imgStart).toBeGreaterThanOrEqual(info.heartEnd-1);
  expect(info.priceDelta).toBeLessThanOrEqual(2);
  expect(info.oldAbove).toBe(true);
 }
 await page.evaluate(()=>window.scrollTo(0,0));
 await page.screenshot({path:testInfo.outputPath('catalog-desktop.png'),animations:'disabled'});
 const height=(await multi.boundingBox())!.height;
 const oldAdd=(await multi.locator('.product-bottom .cart-add-btn').boundingBox())!;
 const price=(await multi.locator('.product-bottom .price-now').boundingBox())!;
 expect(price.x+price.width).toBeLessThan(oldAdd.x);
 expect(price.y+price.height/2).toBeGreaterThan(oldAdd.y);
 expect(price.y+price.height/2).toBeLessThan(oldAdd.y+oldAdd.height);
 await multi.locator('.product-bottom .cart-add-btn').click();
 const picker=multi.getByRole('dialog',{name:/Chọn quy cách/});
 await expect(picker).toBeVisible();await picker.locator('.card-unit-option').first().getByRole('button',{name:/Thêm Hộp/}).click();
 await expect(picker.locator('.card-unit-option').first().locator('output')).toHaveText('1');
 await expect(picker.locator('.card-unit-art img[data-loaded]')).toHaveCount(2);
 await page.screenshot({path:testInfo.outputPath('picker-desktop.png'),animations:'disabled'});
 await page.keyboard.press('Escape');
 await expect(multi.locator('.product-bottom .card-qty-stepper')).toBeVisible();
 const plus=(await multi.locator('.product-bottom .card-qty-btn--plus').boundingBox())!;
 expect(Math.abs(oldAdd.x+oldAdd.width-plus.x-plus.width)).toBeLessThanOrEqual(1);
 expect(Math.abs((await multi.boundingBox())!.height-height)).toBeLessThanOrEqual(1);
 if(await page.locator('#toast button[aria-label="Đóng thông báo"]').isVisible())await page.locator('#toast button[aria-label="Đóng thông báo"]').click();
 await page.mouse.move(12,100);
 await page.screenshot({path:testInfo.outputPath('selected-desktop.png'),animations:'disabled'});
 await low.locator('.product-bottom .cart-add-btn').click();
 const discountedStepper=low.locator('.product-bottom .card-qty-stepper');
 await expect(discountedStepper).toBeVisible();
 const d=(await discountedStepper.boundingBox())!,oldD=(await low.locator('.price-was').boundingBox())!,newD=(await low.locator('.price-now').boundingBox())!;
 expect(Math.abs(d.y+d.height/2-(oldD.y+newD.y+newD.height)/2)).toBeLessThanOrEqual(2);
 await page.evaluate(()=>scrollTo(0,0));
 if(await page.locator('#toast button[aria-label="Đóng thông báo"]').isVisible())await page.locator('#toast button[aria-label="Đóng thông báo"]').click();
 await page.screenshot({path:testInfo.outputPath('discount-desktop-selected.png'),animations:'disabled'});
 await discountedStepper.locator('.card-qty-btn').first().click();
 await expect(low.locator('.product-bottom .cart-add-btn')).toBeVisible();
 const regularBg=await stage.evaluate(e=>getComputedStyle(e).backgroundColor);
 await page.route('**/api/products',r=>r.fulfill({json:all}));
 await page.goto('/combos?ui=v1');
 const comboGrid=page.locator('#catalog-results .commerce-adaptive-grid').first();
 const comboCards=comboGrid.locator('.commerce-combo-card');await expect(comboCards).toHaveCount(6);
 expect(await comboCards.evaluateAll(es=>es.filter(e=>Math.abs(e.getBoundingClientRect().top-es[0]!.getBoundingClientRect().top)<2).length)).toBe(5);
 const comboStage=comboCards.first().locator('.product-media');
 const comboBg=await comboStage.evaluate(e=>getComputedStyle(e).backgroundColor);
 expect(comboBg).toBe(regularBg);
 await page.locator('#catalog-results').scrollIntoViewIfNeeded();
 await page.screenshot({path:testInfo.outputPath('combo-desktop.png'),animations:'disabled'});
 await page.goto('/product?id='+encodeURIComponent(combos[0]!.id)+'&ui=v1');
 const related=page.locator('.pdp25-related .commerce-combo-card .product-media').first();
 await expect(related).toBeAttached();await related.scrollIntoViewIfNeeded();
 expect(await related.evaluate(e=>getComputedStyle(e).backgroundColor)).toBe(comboBg);
 await page.screenshot({path:testInfo.outputPath('combo-related-desktop.png'),animations:'disabled'});
 await page.route('**/api/products',r=>r.fulfill({json:ordinary}));
 await page.setViewportSize({width:390,height:844});await page.goto('/products?ui=v1');
 await expect(multi.locator('.product-bottom .card-qty-stepper')).toBeVisible();
 const mobileOld=(await low.locator('.price-was').boundingBox())!,mobilePrice=(await low.locator('.price-now').boundingBox())!;
 expect(mobileOld.y+mobileOld.height).toBeLessThanOrEqual(mobilePrice.y+1);
 await page.evaluate(()=>scrollTo(0,0));
 await expect(cards.locator('.product-media img[data-loaded]')).toHaveCount(6);
 await cards.locator('.product-media img').evaluateAll(async imgs=>{await Promise.all(imgs.map(img=>(img as HTMLImageElement).decode()));});
 await assertStockLane();
 const mobileAdd=(await low.locator('.product-bottom .cart-add-btn').boundingBox())!;
 const mobileSelected=(await multi.locator('.product-bottom .card-qty-stepper').boundingBox())!;
 const mobileSelectedPrice=(await multi.locator('.price-now').boundingBox())!;
 expect(Math.abs((mobileOld.y+mobilePrice.y+mobilePrice.height)/2-mobileAdd.y-mobileAdd.height/2)).toBeLessThanOrEqual(2);
 expect(Math.abs(mobileSelectedPrice.y+mobileSelectedPrice.height/2-mobileSelected.y-mobileSelected.height/2)).toBeLessThanOrEqual(2);
 await page.screenshot({path:testInfo.outputPath('catalog-mobile.png'),animations:'disabled',fullPage:true});
 // A low-stock SKU stays readable with an active stepper as well as an empty cart.
 await low.locator('.product-bottom .cart-add-btn').click();
 const lowStepper=low.locator('.product-bottom .card-qty-stepper');
 await expect(lowStepper).toBeVisible();
 const active=(await lowStepper.boundingBox())!,activePrice=(await low.locator('.price-now').boundingBox())!,activeOld=(await low.locator('.price-was').boundingBox())!;
 expect(Math.abs(active.y+active.height/2-(activeOld.y+activePrice.y+activePrice.height)/2)).toBeLessThanOrEqual(2);
 await assertStockLane();
 await page.evaluate(()=>scrollTo(0,0));
 if(await page.locator('#toast button[aria-label="Đóng thông báo"]').isVisible())await page.locator('#toast button[aria-label="Đóng thông báo"]').click();
 await page.screenshot({path:testInfo.outputPath('stock-mobile-selected.png'),animations:'disabled'});
 await lowStepper.locator('.card-qty-btn').first().click();
 await expect(low.locator('.product-bottom .cart-add-btn')).toBeVisible();
 await spec.click();await expect(picker).toBeVisible();
 await expect(picker.locator('.card-unit-art img[data-loaded]')).toHaveCount(2);
 await picker.locator('.card-unit-art img').evaluateAll(async imgs=>{await Promise.all(imgs.map(img=>(img as HTMLImageElement).decode()));await new Promise<void>(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve())));});
 await page.screenshot({path:testInfo.outputPath('picker-mobile.png'),animations:'disabled'});
});

// An outside press must not accidentally change another card's basket quantity.
for (const width of [390,1440]) test('V1 exact unit picker dismisses before another card can add '+width, async({page})=>{
 await page.setViewportSize({width,height:900});await page.emulateMedia({reducedMotion:'reduce'});await mockVisualApi(page);
 const others=Array.from({length:5},(_,i)=>({...milk,id:'other-'+i,name:'Red Bull '+i,price:12500,unit:'Lon',units:[],inventory:{quantity:20,availableQuantity:20}}));
 await page.route('**/api/products',r=>r.fulfill({json:[milk,...others]}));
 for(const path of [box,pack])await page.route('**/'+path+'*',r=>r.fulfill({path:fileURLToPath(new URL('../../../api/'+path,import.meta.url))}));
 await page.goto('/products?ui=v1');
 const cards=page.locator('#catalog-results .commerce-product-card');
 const first=cards.filter({hasText:milk.name});
 const opener=first.locator('.product-bottom .cart-add-btn');
 await expect(opener).toBeVisible();await opener.scrollIntoViewIfNeeded();
 await opener.click();
 const picker=first.getByRole('dialog',{name:/Chọn quy cách/});
 await expect(picker).toBeVisible();
 const p=(await picker.boundingBox())!;
 let target=-1,point={x:0,y:0};
 for(const [index,other] of others.entries()){
  const b=await cards.filter({hasText:other.name}).locator('.product-bottom .cart-add-btn').boundingBox();
  if(!b)continue;
  const x=b.x+b.width/2,y=b.y+b.height/2;
  if(y>130&&y<800&&(x<p.x||x>p.x+p.width||y<p.y||y>p.y+p.height)){target=index;point={x,y};break;}
 }
 expect(target).toBeGreaterThanOrEqual(0);
 const other=others[target]!,next=cards.filter({hasText:other.name}).locator('.product-bottom .cart-add-btn');
 await page.mouse.click(point.x,point.y);
 await expect(picker).toHaveCount(0);
 await expect(opener).toBeFocused();
 const count=async()=>JSON.parse(await page.evaluate(()=>localStorage.getItem('dop_remote_guest_cart')||'[]'));
 expect(await count()).toEqual([]);
 await next.click();
 await expect.poll(count).toEqual([expect.objectContaining({productId:other.id,qty:1})]);
});

// A customer can quick-add identical artwork from two sellers without conflating
// line identities. Hide seller decoration on the card but retain context in AT
// and in the basket/guest fulfillment guard.
test('V1 mixed seller quick add preserves exact pack and guest restriction', async({page})=>{
 await page.setViewportSize({width:390,height:844});await page.emulateMedia({reducedMotion:'reduce'});await mockVisualApi(page);
 const partner={id:'booth-qa',name:'Gian hàng đồng nghiệp QA',status:'ACTIVE',isOpenNow:true,availability:'open',selfFulfilled:true,voucherEligible:false};
 const offer={...milk,id:'booth-milk',partnerStoreId:partner.id,partnerStore:partner,inventory:{quantity:24,availableQuantity:24},
  units:units.map(u=>({...u,id:'booth-'+u.id,productId:'booth-milk'}))};
 let quotes=0,orders=0;
 await page.route('**/api/products',r=>r.fulfill({json:[milk,offer]}));
 await page.route('**/api/partner-stores',r=>r.fulfill({json:[partner]}));
 await page.route('**/api/commerce/guest/quote',r=>{quotes++;return r.fulfill({json:{}});});
 await page.route('**/api/commerce/guest/checkout',r=>{orders++;return r.fulfill({json:{}});});
 for(const path of [box,pack])await page.route('**/'+path+'*',r=>r.fulfill({path:fileURLToPath(new URL('../../../api/'+path,import.meta.url))}));
 await page.goto('/products?ui=v1');
 const cards=page.locator('#catalog-results .commerce-product-card');
 const own=cards.filter({has:page.locator('.product-title[aria-description="Gian hàng: DOP Mart"]')});
 const booth=cards.filter({has:page.locator('.product-title[aria-description="Gian hàng: '+partner.name+'"]')});
 await expect(cards).toHaveCount(2);await expect(cards.locator('.v1-seller-chip')).toHaveCount(0);
 await own.locator('.product-bottom .cart-add-btn').click();
 await own.getByRole('dialog').getByRole('button',{name:/Thêm Hộp/}).click();
 await page.keyboard.press('Escape');
 const boothAdd=booth.locator('.product-bottom .cart-add-btn');
 await expect(boothAdd).toHaveAttribute('aria-description','Gian hàng: '+partner.name);
 await boothAdd.click();
 const picker=booth.getByRole('dialog');
 await expect(picker).toHaveAttribute('aria-description','Gian hàng: '+partner.name);
 await picker.getByRole('button',{name:/Thêm Lốc/}).click();await page.keyboard.press('Escape');
 const count=async()=>JSON.parse(await page.evaluate(()=>localStorage.getItem('dop_remote_guest_cart')||'[]'));
 await expect.poll(count).toEqual(expect.arrayContaining([
  expect.objectContaining({productId:milk.id,unitId:'box',qty:1}),
  expect.objectContaining({productId:offer.id,unitId:'booth-pack',qty:1}),
 ]));
 await page.goto('/cart?ui=v1');
 await expect(page.locator('.market-seller-group[data-store-id=""]')).toContainText('DOP Mart');
 const boothGroup=page.locator('.market-seller-group[data-store-id="'+partner.id+'"]');
 await expect(boothGroup).toContainText(partner.name);
 await expect(boothGroup).toContainText('Gian hàng tự giao');
 await expect(boothGroup.locator('xpath=following-sibling::article[1]').locator('.cart25-item-unit-badge')).toHaveText('Lốc 4 hộp');
 await expect(page.locator('.cart25-guest-restricted')).toBeVisible();
 await page.getByRole('button',{name:/^Thanh toán/}).click();
 await expect(page.getByRole('heading',{name:'Món từ gian hàng liên kết'})).toBeVisible();
 await expect(page.getByRole('button',{name:'Xác nhận đặt hàng'})).toHaveCount(0);
 expect(quotes).toBe(0);expect(orders).toBe(0);
});

test('V1 stale catalog unit picker blocks increases but permits removing an existing unit',async({page})=>{
 await mockVisualApi(page);
 let fail=false;
 await page.route('**/api/products',r=>fail?r.fulfill({status:503,json:{message:'Unavailable'}}):r.fulfill({json:[milk]}));
 for(const path of [box,pack])await page.route('**/'+path+'*',r=>r.fulfill({path:fileURLToPath(new URL('../../../api/'+path,import.meta.url))}));
 await page.goto('/products?ui=v1');
 const root=page.locator('#catalog-view'),card=root.locator('.commerce-product-card').first();
 await card.locator('.cart-add-btn').click();
 const picker=card.getByRole('dialog',{name:/Chọn quy cách/});
 const single=picker.locator('.card-unit-option').filter({hasText:'Hộp 180ml'}).first(),large=picker.locator('.card-unit-option').filter({hasText:'Lốc 4 hộp'});
 await single.getByRole('button',{name:/Thêm Hộp/}).click();
 await expect(single.locator('output')).toHaveText('1');
 fail=true;await page.evaluate(()=>window.dispatchEvent(new Event('online')));
 await expect(root.locator('.commerce214-stale')).toHaveAttribute('data-tone','warning');
 await expect(single.locator('.card-qty-btn--plus')).toBeDisabled();
 await expect(large.locator('.cart-add-btn')).toBeDisabled();
 await expect(single.locator('.card-qty-btn').first()).toBeEnabled();
 await single.locator('.card-qty-btn').first().click();
 await expect(single.getByRole('button',{name:/Thêm Hộp/})).toBeDisabled();
 await expect.poll(async()=>JSON.parse(await page.evaluate(()=>localStorage.getItem('dop_remote_guest_cart')||'[]'))).toEqual([]);
 await page.keyboard.press('Escape');
});
