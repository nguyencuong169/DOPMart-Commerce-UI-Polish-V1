import {test, expect} from '@playwright/test';
import {resolve} from 'node:path';
const common={active:true,category:'noodles',brand:'DOP',isNew:false,isFeatured:false,oldPrice:null,desc:'',inventory:{quantity:20,availableQuantity:20}};
const noodle={...common,id:'sku-51138',name:'Mì ly Handy Hảo Hảo',price:17100,unit:'Ly 67g',imagePath:'uploads/products/sku-51138/packshot.webp',units:[]};
const sausage={...common,id:'sku-75708',name:'Xúc xích Ponnie',price:33300,unit:'Gói 4 cây',imagePath:'uploads/products/sku-75708/packshot.webp',units:[]};
const combo={...common,id:'combo:cuu-doi',category:'combo',name:'Combo cứu đói',price:47776,oldPrice:50400,unit:'gói',comboItems:[{productId:noodle.id,qty:1},{productId:sausage.id,qty:1}]};
const origins=[['v1',process.env.DOP_COMBO_V1_ORIGIN??''],['v3',process.env.DOP_COMBO_V3_ORIGIN??''],...(process.env.DOP_COMBO_V43_ORIGIN?[['v43',process.env.DOP_COMBO_V43_ORIGIN]]:[])];
for(const [version,origin] of origins)for(const width of [1440,390,320])test(version+' combo retail peek '+width,async({browser},testInfo)=>{
 const context=await browser.newContext({viewport:{width,height:900},hasTouch:width<500,isMobile:width<500,reducedMotion:'reduce'});
 const page=await context.newPage();
 await page.route('**/uploads/products/**',async route=>{
  const path=new URL(route.request().url()).pathname;
  const override=process.env.DOP_COMBO_OPAQUE_FIXTURE;
  const file=path.includes('sku-75708')&&override?override:resolve(import.meta.dirname,'../../../api',path.slice(1));
  await route.fulfill({path:file,headers:{'access-control-allow-origin':'*'}});
 });
 await page.route(url=>url.pathname.startsWith('/api/'),async route=>{
  const p=new URL(route.request().url()).pathname;
  await route.fulfill({json:p==='/api/products'?[noodle,sausage,combo]:p==='/api/categories'?[{id:'noodles',name:'Mì và xúc xích'}]:[],headers:{'access-control-allow-origin':'*'}});
 });
 page.on('pageerror',error=>console.log(version+' page error: '+error.message));
 await page.goto((origin||testInfo.project.use.baseURL||'http://127.0.0.1:4173')+(version==='v43'?'/#combo':'/?ui='+version));
 const first=page.locator('[data-pack-retail="17100"]').first();
 await expect(first).toBeVisible({timeout:30000});
 // Inspect loaded declarations, including rules hidden by another design's selectors.
 const designs=await page.evaluate(()=>{
  const rules=[...document.styleSheets].flatMap(sheet=>[...sheet.cssRules]);
  const markers={v1:'--v1-task-inset',v3:'--v3-type-caption',v43:'--mart'};
  return Object.entries(markers).filter(([,property])=>rules.some(rule=>
   rule instanceof CSSStyleRule && rule.style.getPropertyValue(property)
  )).map(([design])=>design);
 });
 expect(designs).toEqual([version]);
 const card=first.locator('xpath=ancestor::article[1]');
 const second=card.locator('[data-pack-retail="33300"]').first();
 await expect(second).toBeVisible();
 await card.scrollIntoViewIfNeeded();
 if(version==='v1'){
  await expect(page.locator('#combo-shelf')).toHaveAttribute('data-single-combo','true');
  await expect(page.locator('#combo-shelf .home-combo-more')).toHaveCount(0);
  const title=card.locator('.product-title');
  // V1 now retains titles on mobile combos (only standard single-SKU cards hide them).
  await expect(title).toHaveText(combo.name);
  expect(await title.evaluate(el=>el.getBoundingClientRect().height>10 && getComputedStyle(el).clipPath==='none')).toBeTruthy();
  if(width<768)await expect(title).toHaveCSS('white-space','nowrap');
  // A visible retail slot alone does not prove its image has decoded.
  // Wait for both exact packshots; otherwise a screenshot can show a blank cell.
  for(const [slot,product] of [[first,noodle],[second,sausage]] as const){
   const photo=slot.locator('img');
   await expect(photo).toBeVisible();
   await expect(photo).toHaveAttribute('data-loaded','true');
   await expect.poll(()=>photo.evaluate(async el=>{
    const img=el as HTMLImageElement;
    if(!img.complete || !img.naturalWidth || !img.naturalHeight)return false;
    await img.decode();
    const box=img.getBoundingClientRect(),style=getComputedStyle(img);
    return box.width>0 && box.height>0 && style.visibility==='visible' && Number(style.opacity)>0;
   })).toBe(true);
   expect(await photo.evaluate(el=>new URL((el as HTMLImageElement).currentSrc).pathname)).toBe('/'+product.imagePath);
  }
  await page.locator('#combo-shelf').screenshot({path:testInfo.outputPath('section.png')});
 }
 if(process.env.DOP_COMBO_OPAQUE_FIXTURE)await expect(card.locator('[data-combo-matte]')).toHaveCount(1,{timeout:10000});
 await expect(card.locator('.combo-pack-price:visible')).toHaveCount(0);
 await card.screenshot({path:testInfo.outputPath('card.png')});
 const before=page.url();
 if(width>500)await first.hover();else await first.tap();
 const tag1=first.locator('.combo-pack-price'),tag2=second.locator('.combo-pack-price');
 await expect(tag1).toBeVisible();
 await expect(tag1).toContainText('17.100đ');
 await expect(tag2).toBeHidden();
 expect(page.url()).toBe(before);
 await card.screenshot({path:testInfo.outputPath('noodle-price.png')});
 if(width>500)await second.hover();else await second.tap();
 await expect(tag2).toBeVisible();
 await expect(tag2).toContainText('33.300đ');
 await expect(tag2.locator('.combo-pack-amount')).toBeVisible();
 expect(await tag2.locator('.combo-pack-amount').evaluate(el=>{const b=el.getBoundingClientRect();return b.height>=13 && b.width>35 && getComputedStyle(el).clipPath==='none'})).toBeTruthy();
 if(version==='v43' && width>500){
   const controls=card.locator('.card-controls');
   await expect(controls).toBeVisible();
   const priceBox=await card.locator(':scope > .price-line').boundingBox(), controlBox=await controls.boundingBox();
   expect(controlBox!.y-priceBox!.y-priceBox!.height).toBeGreaterThanOrEqual(4);
   const cardBox=await card.boundingBox();
   expect(controlBox!.y+controlBox!.height).toBeLessThanOrEqual(cardBox!.y+cardBox!.height+1);
 }
 if(version==='v3')await expect(card.locator('.v2-card-saving')).toHaveCount(0);
 if(version==='v43'){const name=card.locator('.seller-card-copy > strong'); expect(await name.evaluate(el=>el.getBoundingClientRect().height>12 && getComputedStyle(el).clipPath==='none')).toBeTruthy();}
 await expect(tag1).toBeHidden();
 expect(page.url()).toBe(before);
 expect(await tag2.evaluate(el=>{const p=el.getBoundingClientRect(),c=el.closest('article')!.getBoundingClientRect();return p.top>=c.top-1 && p.bottom<=c.bottom+1 && p.left>=c.left-1 && p.right<=c.right+1 && el.scrollWidth<=el.clientWidth+1})).toBeTruthy();
 await card.screenshot({path:testInfo.outputPath('sausage-price.png')});
 // Desktop clicking the photo and a second touch on the same pack still open the combo.
 if(width>500)await second.click();else await second.tap();
 await expect.poll(()=>page.url()).not.toBe(before);
 await context.close();
});

// The same SKU can occupy two different visual cells. V3 deliberately
// reorders the cells; V43 separates default artwork IDs from purchase IDs.
for(const [version,origin] of origins)test(version+' repeated pack keeps its own default unit after visual arrangement',async({page},testInfo)=>{
 await page.setViewportSize({width:1440,height:900});
 const redBull={...common,id:'sku-04990',category:'drinks',name:'Red Bull',price:70700,unit:'Lốc 6 lon',imagePath:'uploads/products/sku-04990/pack.webp',
 units:[{id:'single',name:'Lon',price:12500,multiplier:1,imagePath:'uploads/products/sku-04990/can.webp'},{id:'pack',name:'Lốc 6 lon',price:70700,multiplier:6,isDefault:true,imagePath:'uploads/products/sku-04990/pack.webp'}]};
 const snack={...common,id:'sku-12255',category:'snacks',name:'Snack đỏ',price:9300,unit:'Gói',imagePath:'uploads/products/sku-12255/packshot.webp',units:[]};
 const repeat={...combo,id:'combo:repeat',name:'Combo kiểm giá theo món',price:140000,oldPrice:150700,comboItems:[{productId:redBull.id,qty:2},{productId:snack.id,qty:1}]};
 await page.route('**/uploads/products/**',route=>route.fulfill({path:resolve(import.meta.dirname,'../../../api',new URL(route.request().url()).pathname.slice(1)),headers:{'access-control-allow-origin':'*'}}));
 await page.route(url=>url.pathname.startsWith('/api/'),route=>{
  const p=new URL(route.request().url()).pathname;
  return route.fulfill({json:p==='/api/products'?[redBull,snack,repeat]:p==='/api/categories'?[{id:'drinks',name:'Nước'},{id:'snacks',name:'Snack'}]:[],headers:{'access-control-allow-origin':'*'}});
 });
 await page.goto((origin||testInfo.project.use.baseURL||'http://127.0.0.1:4173')+(version==='v43'?'/#combo':'/?ui='+version));
 const first=page.locator('[data-pack-retail="70700"]').first();
 await expect(first).toBeVisible({timeout:30000});
 const card=first.locator('xpath=ancestor::article[1]'),slots=card.locator('[data-pack-retail]');
 await expect(slots).toHaveCount(3);
 const values=await slots.evaluateAll(el=>el.map(x=>x.getAttribute('data-pack-retail')));
 expect(values).toEqual(version==='v3'?['70700','9300','70700']:['70700','70700','9300']);
 for(const slot of await slots.all()){
  await slot.hover();
  const tag=slot.locator('.combo-pack-price');
  await expect(tag).toBeVisible();
  await expect(card.locator('.combo-pack-price:visible')).toHaveCount(1);
  if(await slot.getAttribute('data-pack-retail')==='70700'){
   await expect(tag).toContainText('70.700đ');
   await expect(tag).toContainText('Lốc 6 lon');
   await expect(tag).not.toContainText('141.400đ');
  }else await expect(tag).toContainText('9.300đ');
 }
});

test('V1 combo catalog detail navigation keeps exact 2, 3 and 4-pack artwork and Back destination',async({page})=>{
 const trio={...combo,id:'combo:three',name:'QA Combo 3',comboItems:[{productId:noodle.id,qty:2},{productId:sausage.id,qty:1}]};
 const four={...combo,id:'combo:four',name:'QA Combo 4',comboItems:[{productId:noodle.id,qty:2},{productId:sausage.id,qty:2}]};
 const all=[noodle,sausage,combo,trio,four];
 await page.route('**/uploads/products/**',route=>route.fulfill({path:resolve(import.meta.dirname,'../../../api',new URL(route.request().url()).pathname.slice(1))}));
 await page.route('**/api/**',route=>{
  const path=new URL(route.request().url()).pathname;
  const id=path.startsWith('/api/products/')?decodeURIComponent(path.slice('/api/products/'.length)):null;
  return route.fulfill({json:path==='/api/products'?all:path==='/api/categories'?[{id:'noodles',name:'Mì và xúc xích'}]:id?all.find(item=>item.id===id):[]});
 });
 await page.goto('/products?category=combo&ui=v1');
 const cards=page.locator('#catalog-view .product-card');
 await expect(cards).toHaveCount(3);
 const ids=await cards.locator('a.product-title').evaluateAll(links=>links.map(link=>new URL((link as HTMLAnchorElement).href).searchParams.get('id')));
 const expected=new Map([[combo.id,{name:combo.name,count:2}],[trio.id,{name:trio.name,count:3}],[four.id,{name:four.name,count:4}]]);
 const assertCurrent=async(id:string|null)=>{
  const item=id&&expected.get(id);if(!item)throw Error('Unexpected combo '+id);
  await expect(page.locator('#pdp-view h1')).toHaveText(item.name);
  await expect(page.locator('.pdp25-stage .commerce223-combo-slot')).toHaveCount(item.count);
  if(page.viewportSize()!.width<768) await expect(page.locator('.pdp25-mobile-add svg')).toBeVisible();
  await page.getByRole('button',{name:'Phóng to ảnh sản phẩm'}).click();
  const zoom=page.getByRole('dialog',{name:'Ảnh sản phẩm phóng to'});
  await expect(zoom.locator('.commerce223-combo-slot')).toHaveCount(item.count);
  await zoom.getByRole('button',{name:'Đóng ảnh'}).click();
  await expect(zoom).not.toBeVisible();

 };
 await cards.first().locator('a.product-media').click();
 await assertCurrent(ids[0]!);
 const originalViewport=page.viewportSize()!;
 for(const width of [320,359,360,390]){
  await page.setViewportSize({width,height:844});
  const icon=page.locator('.pdp25-mobile-add svg');
  await expect(icon).toBeVisible();
  expect((await icon.boundingBox())!.width).toBeGreaterThanOrEqual(16);
 }
 await page.setViewportSize(originalViewport);
 await page.getByRole('link',{name:'Combo tiếp theo'}).click();await assertCurrent(ids[1]!);
 await page.getByRole('link',{name:'Combo tiếp theo'}).click();await assertCurrent(ids[2]!);
 await page.getByRole('link',{name:'Combo trước'}).click();await assertCurrent(ids[1]!);
 // Back traverses the actual combo history, never a regular SKU.
 for(const id of [ids[2],ids[1],ids[0]]){await page.goBack();await assertCurrent(id!);}
 await page.goBack();await expect(page).toHaveURL(/\/products\?category=combo/);
 await expect(cards.first()).toBeVisible();
});

test('V1 single combo catalog centers one normal grid cell and pair artwork is centered on desktop', async ({page})=>{
 const trio={...combo,id:'combo:second',name:'QA Combo 2',comboItems:[{productId:noodle.id,qty:2},{productId:sausage.id,qty:1}]};
 let all=[noodle,sausage,combo,trio];
 await page.route('**/uploads/products/**',route=>route.fulfill({path:resolve(import.meta.dirname,'../../../api',new URL(route.request().url()).pathname.slice(1))}));
 await page.route('**/api/**',route=>{
  const path=new URL(route.request().url()).pathname;
  const id=path.startsWith('/api/products/')?decodeURIComponent(path.slice('/api/products/'.length)):null;
  return route.fulfill({json:path==='/api/products'?all:path==='/api/categories'?[{id:'noodles',name:'Mì và xúc xích'}]:id?all.find(item=>item.id===id):[]});
 });
 for(const width of [768,1024,1366,1920]){
  await page.setViewportSize({width,height:900});
  all=[noodle,sausage,combo,trio];await page.goto('/products?category=combo&ui=v1');
  const grid=page.locator('#catalog-view .product-grid.commerce-adaptive-grid--combo');
  const cards=grid.locator('.commerce-combo-card');
  await expect(cards).toHaveCount(2);
  const normal=(await cards.first().boundingBox())!.width;
  all=[noodle,sausage,combo];await page.reload();
  await expect(cards).toHaveCount(1);
  const g=(await grid.boundingBox())!,c=(await cards.first().boundingBox())!;
  expect(Math.abs(c.width-normal),String(width)).toBeLessThanOrEqual(2);
  expect(Math.abs(c.x+c.width/2-g.x-g.width/2),String(width)).toBeLessThanOrEqual(2);
 }
 await page.goto('/product?id='+encodeURIComponent(combo.id)+'&ui=v1');
 const stage=page.locator('.pdp25-stage .commerce223-combo-art[data-count="2"]');
 await expect(stage).toBeVisible();
 for(const img of await stage.locator('img').all())await expect(img).toHaveCSS('object-position','50% 50%');
 await page.getByRole('button',{name:'Phóng to ảnh sản phẩm'}).click();
 const zoom=page.getByRole('dialog',{name:'Ảnh sản phẩm phóng to'});
 await expect(zoom.locator('.commerce223-combo-slot')).toHaveCount(2);
});
