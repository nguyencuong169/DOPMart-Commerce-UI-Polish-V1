import { expect, test } from '@playwright/test';
import { resolve } from 'node:path';
import type { Product } from '../../src/types';

const products: Product[] = [
  { id:'a', name:'Snack A', imagePath:'uploads/products/sku-12255/packshot.webp' },
  { id:'b', name:'Red Bull', imagePath:'uploads/products/sku-04990/can.webp' },
  { id:'c', name:'Milk C', imagePath:'uploads/products/sku-00058/box.webp' },
].map(item => ({
  price:12000, oldPrice:null, category:'snacks', badge:'', isNew:false, isFeatured:false,
  desc:'', unit:'Gói', brand:'DOP', origin:'', shelfLife:'', calories:'', sugar:'', sodium:'',
  protein:'', inventory:{ quantity:30 }, ...item,
}));
for (const count of [2, 3, 4]) {
  products.push({
    ...products[0], id:'combo:'+count, name:'Combo '+count, category:'combo', imagePath:null, oldPrice:30000,
    comboItems:[{ productId:'a', qty:count === 4 ? 2 : 1 }, { productId:'b', qty:1 },
      ...(count >= 3 ? [{ productId:'c', qty:1 }] : [])],
  });
  // V3 removes a featured combo from the list, so always include another of each size.
  products.push({...products[products.length-1], id:'combo:extra-'+count, name:'Combo phụ '+count,
    ...(count === 3 ? { comboItems: [{ productId:'a', qty:2 }, { productId:'b', qty:1 }] } : {}),
  });
}

for (const design of ['v1','v3'] as const) test(design+' combo cards preserve all combo artwork on its design-specific grid on any screen', async ({ page }) => {
  await page.route('**/api/products**', route => route.fulfill({ json:products }));
  await page.route('**/api/categories', route => route.fulfill({ json:[
    { id:'snacks', name:'Snack' },{ id:'combo', name:'Combo' },
  ] }));
  await page.route('**/api/combos', route =>route.fulfill({json:[]}));
  await page.route('**/api/promotions', route =>route.fulfill({json:[]}));
  await page.route('**/uploads/products/**', route => {
    const path = new URL(route.request().url()).pathname;
    return route.fulfill({ path:resolve(import.meta.dirname,'../../../api', path.slice(1)) });
  });
  await page.emulateMedia({ reducedMotion:'reduce' });
  await page.goto('/combos?ui='+design);
  await expect(page.locator('#catalog-view')).toHaveClass(design === 'v3' ? /v2-catalog/ : /v1-catalog-unified/);
  const stageHeights: number[]=[];
  for (const count of [2, 3, 4]) {
    const artwork = page.locator('.product-grid .commerce-product-card .commerce223-combo-art[data-count="'+count+'"]').first();
    await artwork.scrollIntoViewIfNeeded();
    await expect(artwork.locator('img[data-loaded]')).toHaveCount(count);
    const { stage, slots, images } = await artwork.evaluate(el => {
      const box = (node:Element) => {
        const { x,y,width,height }=node.getBoundingClientRect();
        return {x,y,width,height,cx:x+width/2,cy:y+height/2};
      };
      return { stage:box(el), slots:[...el.querySelectorAll('.commerce223-combo-slot')].map(box),
        images:[...el.querySelectorAll('img')].map(img => {
          const s=getComputedStyle(img), b=box(img), scale=parseFloat(s.scale)||1;
          const width=parseFloat(s.getPropertyValue('--photo-width')), edge=parseFloat(s.getPropertyValue('--photo-edge')), foot=parseFloat(s.getPropertyValue('--photo-foot'));
          const side=Math.min(b.width,b.height)/scale;
          const vw=Number.isFinite(width)?side*width:b.width;
          const vh=Number.isFinite(edge)?side*edge:b.height;
          const bottom=b.y+b.height-(Number.isFinite(foot)?side*foot:0);
          return {...b, src:img.src, fit:s.objectFit, visible:{left:b.cx-vw/2,right:b.cx+vw/2,top:bottom-vh,bottom}};
        }) };
    });
    stageHeights.push(await artwork.evaluate(el=>el.closest('.product-media')!.getBoundingClientRect().height));
    if (design === 'v3') {
      const separators = await artwork.locator('.commerce223-combo-slot').evaluateAll(items =>
        items.map(el => {
          const css = getComputedStyle(el, '::before');
          return { visible: css.content === '"+"' && css.display !== 'none', top: css.top, left: css.left };
        }));
      expect(separators.filter(x=>x.visible)).toHaveLength(count === 4 ? 1 : count-1);
      if (count === 4) {
        expect(separators[3].visible).toBe(true);
        expect(separators[3].top).toBe('0px');
        expect(separators[3].left).toBe('0px');
      }
    }
    if (design === 'v3' && count === 3) {
      const colors = await artwork.evaluate(el => {
        const panels = [...el.closest('.commerce-combo-card')!.querySelectorAll(':scope > .v2-combo-columns > i')];
        return panels.map(panel => {
          const rect=panel.getBoundingClientRect();
          return {x:rect.x,y:rect.y,w:rect.width,h:rect.height};
        });
      });
      if (colors.length === 3 && colors[0].w > 0) {
        expect(Math.abs(colors[0].y-colors[1].y)).toBeLessThan(1.1);
        expect(Math.abs(colors[2].y-colors[0].y)).toBeLessThan(1.1);
        expect(Math.abs(colors[2].w-colors[0].w)).toBeLessThan(1.1);
      }
    }
    const close = (a:number,b:number) => expect(Math.abs(a-b)).toBeLessThan(1.1);
    for (const slot of slots) {
      close(slot.width, slots[0].width);
      close(slot.height, slots[0].height);
    }
    close(slots[0].cy, slots[1].cy);
    expect(slots[0].x+slots[0].width).toBeLessThanOrEqual(slots[1].x+1);
    if (count === 3 && design === 'v3') {
      close(slots[2].cy, slots[0].cy);
      close(slots[2].x, slots[1].x+slots[1].width);
      for (let i=0;i<3;i++) close(images[i].cx, slots[i].cx);
    } else if (count === 3) {
      close(slots[2].cx, stage.cx);
      close(images[2].cx, stage.cx);
      expect(slots[2].y).toBeGreaterThanOrEqual(slots[0].y+slots[0].height-1);
    } else if (count === 4) {
      close(slots[2].cy, slots[3].cy);
      close(slots[2].cx, slots[0].cx);
      close(slots[3].cx, slots[1].cx);
      expect(slots[2].y).toBeGreaterThanOrEqual(slots[0].y+slots[0].height-1);
      if (design === 'v3') {
        expect(images[0].src).toBe(images[3].src);
        close(images[0].width, images[3].width);
        close(images[0].height, images[3].height);
        const paint = await artwork.evaluate(el => ({
          panels: Array.from(el.closest('.commerce-combo-card')!.querySelectorAll(':scope > .v2-combo-columns > i')).map(node=>(node as HTMLElement).style.getPropertyValue('--v3-tone-base')),
          slots: Array.from(el.querySelectorAll('.commerce223-combo-slot')).map(node=>(node as HTMLElement).style.getPropertyValue('--v3-tone-base')),
        }));
        expect(paint.panels).toEqual(paint.slots);
        expect(paint.panels[0]).toBe(paint.panels[3]);
        expect(paint.panels[0]).not.toBe(paint.panels[1]);
        expect(paint.panels[0]).not.toBe(paint.panels[2]);
      } else {
        expect(images[0].src).toBe(images[1].src);
        close(images[0].width, images[1].width);
        close(images[0].height, images[1].height);
      }
    }
    images.forEach((image,i) => {
      expect(image.fit).toBe('contain');
      expect(image.width).toBeGreaterThan(0);
      expect(image.height).toBeGreaterThan(0);
      if (design === 'v3') expect((image.visible.bottom-image.visible.top)/slots[i].height).toBeGreaterThan(count===3?.28:count===2?.45:.53);
      expect(image.visible.left).toBeGreaterThanOrEqual(slots[i].x-2);
      expect(image.visible.right).toBeLessThanOrEqual(slots[i].x+slots[i].width+2);
      expect(image.visible.top).toBeGreaterThanOrEqual(slots[i].y-2);
      expect(image.visible.bottom).toBeLessThanOrEqual(slots[i].y+slots[i].height+2);
    });
  }
  expect(Math.max(...stageHeights)-Math.min(...stageHeights)).toBeLessThan(1.1);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
  if(design==='v1'){
    await page.route(url=>decodeURIComponent(url.pathname)==='/api/products/combo:2', route=>route.fulfill({json:products.find(p=>p.id==='combo:2')}));
    await page.goto('/product?id=combo:2&ui=v1');
    const packs=page.locator('#pdp-view .pdp25-stage .combo-has-floor img[data-photo-calibrated][data-loaded]');
    await expect(packs).toHaveCount(2);
    for(const pack of await packs.all()){
      await expect(pack).toHaveCSS('filter',/drop-shadow/);
      expect(await pack.evaluate(el=>getComputedStyle(el.parentElement!,'::after').display)).toBe('none');
    }
  }
  if (design === 'v3') {
    await page.goto('/?ui=v3');
    // The featured Combo uses StageCard in Home, rather than the catalog ProductCard.
    const three = page.locator('.v2-stage-home .v2-card-photos[data-count="3"]').first();
    await three.scrollIntoViewIfNeeded();
    const tri = await three.locator('.v2-card-slot').evaluateAll(items => items.map(el=>el.getBoundingClientRect().toJSON()));
    expect(tri).toHaveLength(3);
    expect(Math.abs(tri[0].y-tri[2].y)).toBeLessThan(1.1);
    expect(Math.abs(tri[1].width-tri[2].width)).toBeLessThan(1.1);
    await expect(page.locator('.v2-stage-card[data-kind="combo"] .v2-seller-identity')).toHaveCount(0);
    const homeArtwork = page.locator('.v2-stage-home .v2-card-photos[data-count="4"]').first();
    await homeArtwork.scrollIntoViewIfNeeded();
    await expect(homeArtwork.locator('img[data-loaded]')).toHaveCount(4);
    const homeSigns = await homeArtwork.locator('.v2-card-slot').evaluateAll(items => items.map(el=>{
      const css = getComputedStyle(el,'::before');
      return { visible:css.content === '"+"' && css.display !== 'none', top:css.top,left:css.left };
    }));
    expect(homeSigns.filter(x=>x.visible)).toHaveLength(1);
    expect(homeSigns[3]).toEqual({visible:true,top:'0px',left:'0px'});

    const quadrants = await homeArtwork.locator('.v2-card-slot').evaluateAll(slots => slots.map(slot => {
      const r=slot.getBoundingClientRect(), p=slot.querySelector('img')!.getBoundingClientRect();
      const img=slot.querySelector('img')!, css=getComputedStyle(img), scale=parseFloat(css.scale)||1;
      const w=p.width/scale*(parseFloat(css.getPropertyValue('--photo-width'))||1);
      const h=p.height/scale*(parseFloat(css.getPropertyValue('--photo-edge'))||1);
      const foot=p.height/scale*(parseFloat(css.getPropertyValue('--photo-foot'))||0);
      const bottom=p.bottom-foot, left=p.x+(p.width-w)/2;
      return { x:r.x, y:r.y, width:r.width, height:r.height,
        contained:left>=r.x-2&&bottom-h>=r.y-2&&left+w<=r.right+2&&bottom<=r.bottom+2 };
    }));
    expect(quadrants.every(slot=>slot.contained)).toBe(true);
    expect(Math.abs(quadrants[0].x-quadrants[2].x)).toBeLessThan(1.1);
    expect(Math.abs(quadrants[1].x-quadrants[3].x)).toBeLessThan(1.1);
    expect(quadrants[2].y).toBeGreaterThan(quadrants[0].y);
  }
});

test('V1 Home and catalog size three and four identical packs at the same larger optical unit', async ({ page }) => {
  const pack = products.find(p => p.id === 'b')!;
  // Combo requires two distinct products. Use the same calibrated photos to
  // isolate optical geometry from differences in physical package size.
  const secondPack = { ...pack, id: 'second-can', name: 'Red Bull khác' };
  const repeated = [3, 4].map(count => ({
    ...pack, id: 'combo:repeated-' + count, name: 'Combo ' + count + ' lon',
    imagePath: null, category: 'combo', price: count * 10000, oldPrice: count * 12000,
    comboItems: [{ productId: pack.id, qty: count - 1 }, { productId: secondPack.id, qty: 1 }],
  }));
  await page.route('**/api/products**', route => route.fulfill({ json: [pack, secondPack, ...repeated] }));
  await page.route('**/api/categories', route => route.fulfill({ json: [
    { id: 'snacks', name: 'Snack' }, { id: 'combo', name: 'Combo' },
  ] }));
  await page.route('**/api/combos', route => route.fulfill({ json: [] }));
  await page.route('**/api/promotions', route => route.fulfill({ json: [] }));
  await page.route('**/api/partner-stores', route => route.fulfill({ json: [] }));
  await page.route('**/uploads/products/**', route => {
    const path = new URL(route.request().url()).pathname;
    return route.fulfill({ path: resolve(import.meta.dirname, '../../../api', path.slice(1)) });
  });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const path of ['/?ui=v1', '/combos?ui=v1']) {
    await page.goto(path);
    const art = page.locator(path.startsWith('/combos') ? '#catalog-view' : '#combo-shelf')
      .locator('.commerce-product-card .commerce223-combo-art');
    const scales: number[] = [];
    for (const count of [3, 4]) {
      const stage = art.and(page.locator('.commerce223-combo-art[data-count="' + count + '"]')).first();
      await stage.scrollIntoViewIfNeeded();
      await expect(stage.locator('img[data-photo-calibrated][data-loaded]')).toHaveCount(count);
      const measurements = await stage.locator('.commerce223-combo-slot').evaluateAll(slots => slots.map(slot => {
        const r = slot.getBoundingClientRect();
        const img = slot.querySelector('img')!;
        const p = img.getBoundingClientRect(), css = getComputedStyle(img);
        const side = Math.min(p.width, p.height) / (parseFloat(css.scale) || 1);
        const visibleWidth = side * parseFloat(css.getPropertyValue('--photo-width'));
        const visibleHeight = side * parseFloat(css.getPropertyValue('--photo-edge'));
        const bottom = p.bottom - side * parseFloat(css.getPropertyValue('--photo-foot'));
        return { side, baseline: Math.min(r.width, r.height),
          fits: p.x + p.width / 2 - visibleWidth / 2 >= r.left - 1 &&
            p.x + p.width / 2 + visibleWidth / 2 <= r.right + 1 &&
            bottom - visibleHeight >= r.top - 1 && bottom <= r.bottom + 1 };
      }));
      expect(measurements.every(p => p.fits)).toBe(true);
      expect(measurements[0].side / measurements[0].baseline).toBeGreaterThan(1.1);
      for (const item of measurements) expect(Math.abs(item.side - measurements[0].side)).toBeLessThan(1.1);
      scales.push(measurements[0].side);
    }
    expect(Math.abs(scales[0] - scales[1])).toBeLessThan(1.1);
  }
});

test('V3 Deals aligns product and combo cards and shows each discounted combo once', async ({ page }) => {
  await page.route('**/api/products**', route => route.fulfill({
    json: products.map(p => p.id === 'combo:4'
      ? { ...p, name: 'Combo giờ nghỉ văn phòng cho đồng nghiệp' }
      : p.category === 'combo' ? p : { ...p, oldPrice: 20000 }),
  }));
  await page.route('**/api/categories', route => route.fulfill({
    json: [{ id:'snacks', name:'Snack' }, { id:'combo', name:'Combo' }],
  }));
  await page.route('**/api/combos', route => route.fulfill({ json:[] }));
  await page.route('**/api/commerce/voucher-catalog', route => route.fulfill({
    json: { offers: ['A', 'B', 'C', 'D'].map((code, i) => ({
      code, kind: 'percent', value: 10, minimum: 50000, startsAt: null,
      endsAt: null, status: 'available', saved: i === 0, ownUses: 0,
    })) },
  }));
  await page.emulateMedia({ reducedMotion:'reduce' });
  await page.goto('/deals?ui=v3');

  const wallet = page.locator('#deals-vouchers');
  await expect(wallet.locator('.v2-deals-ticket')).toHaveCount(3);
  await expect(wallet.getByRole('button', { name: 'Đã lưu A' })).toBeDisabled();
  await wallet.getByRole('button', { name: /Xem thêm mã/ }).click();
  await expect(wallet.locator('.v2-deals-ticket')).toHaveCount(4);
  await wallet.getByRole('button', { name: /Thu gọn/ }).click();
  await expect(wallet.locator('.v2-deals-ticket')).toHaveCount(3);

  const cards = page.locator('#deals-hot-grid > .commerce-product-card');
  const combos = page.locator('.deals-filtered-combos > .commerce-combo-card');
  await expect(cards).toHaveCount(3);
  await expect(combos).toHaveCount(6);
  await expect(combos.locator('.v2-seller-identity')).toHaveCount(0);
  const alternating = combos.filter({has:page.locator('.product-title', {hasText:'Combo phụ 3'})});
  await expect(alternating).toHaveCount(1);
  const alternatingPaint = await alternating.locator('.commerce223-combo-slot').evaluateAll(items =>
    items.map(el => (el as HTMLElement).style.getPropertyValue('--v3-tone-base')));
  expect(alternatingPaint).toHaveLength(3);
  expect(alternatingPaint[0]).toBe(alternatingPaint[2]);
  expect(alternatingPaint[0]).not.toBe(alternatingPaint[1]);
  const comboTitle = combos.first().locator('.product-title');
  expect(await comboTitle.evaluate(el => getComputedStyle(el).clipPath)).toBe('none');
  expect((await comboTitle.boundingBox())!.width).toBeGreaterThan(30);
  await expect(page.locator('#deals-combos-sec')).toHaveCount(0);

  for (const list of [cards, combos]) {
    const sizes = await list.evaluateAll(elements => elements.map(el => ({
      width: el.getBoundingClientRect().width,
      height: el.getBoundingClientRect().height,
      stage: el.querySelector('.product-media')!.getBoundingClientRect().height,
    })));
    for (const size of sizes) {
      expect(Math.abs(size.width - sizes[0].width)).toBeLessThan(1.1);
      expect(Math.abs(size.height - sizes[0].height)).toBeLessThan(1.1);
      expect(Math.abs(size.stage - sizes[0].stage)).toBeLessThan(1.1);
    }
  }

  await page.getByRole('button', { name: 'Combo', exact: true }).click();
  await expect(page.locator('#deals-hot-grid > .commerce-combo-card')).toHaveCount(6);
  await expect(combos).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
});
