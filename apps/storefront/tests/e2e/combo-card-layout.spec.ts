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
  products.push({...products[products.length-1], id:'combo:extra-'+count, name:'Combo phụ '+count});
}

for (const design of ['v1','v3'] as const) test(design+' combo cards preserve the complete split, triangle and four-corner artwork on any screen', async ({ page }) => {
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
        expect(colors[2].y).toBeGreaterThanOrEqual(colors[0].y+colors[0].h-1);
        expect(Math.abs(colors[2].w-colors[0].w-colors[1].w)).toBeLessThan(1.1);
      }
    }
    const close = (a:number,b:number) => expect(Math.abs(a-b)).toBeLessThan(1.1);
    for (const slot of slots) {
      if (design !== 'v3' || count !== 3 || slot !== slots[2]) close(slot.width, slots[0].width);
      close(slot.height, slots[0].height);
    }
    close(slots[0].cy, slots[1].cy);
    expect(slots[0].x+slots[0].width).toBeLessThanOrEqual(slots[1].x+1);
    if (count === 3) {
      close(slots[2].cx, stage.cx);
      close(images[2].cx, stage.cx);
      expect(slots[2].y).toBeGreaterThanOrEqual(slots[0].y+slots[0].height-1);
    } else if (count === 4) {
      close(slots[2].cy, slots[3].cy);
      close(slots[2].cx, slots[0].cx);
      close(slots[3].cx, slots[1].cx);
      expect(slots[2].y).toBeGreaterThanOrEqual(slots[0].y+slots[0].height-1);
      expect(images[0].src).toBe(images[1].src);
      close(images[0].width, images[1].width);
      close(images[0].height, images[1].height);
    }
    images.forEach((image,i) => {
      expect(image.fit).toBe('contain');
      expect(image.width).toBeGreaterThan(0);
      expect(image.height).toBeGreaterThan(0);
      if (design === 'v3') expect((image.visible.bottom-image.visible.top)/slots[i].height).toBeGreaterThan(count===2?.45:.53);
      expect(image.visible.left).toBeGreaterThanOrEqual(slots[i].x-2);
      expect(image.visible.right).toBeLessThanOrEqual(slots[i].x+slots[i].width+2);
      expect(image.visible.top).toBeGreaterThanOrEqual(slots[i].y-2);
      expect(image.visible.bottom).toBeLessThanOrEqual(slots[i].y+slots[i].height+2);
    });
  }
  expect(Math.max(...stageHeights)-Math.min(...stageHeights)).toBeLessThan(1.1);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
  if (design === 'v3') {
    await page.goto('/?ui=v3');
    // The featured Combo uses StageCard in Home, rather than the catalog ProductCard.
    const homeArtwork = page.locator('.v2-stage-home .v2-card-photos[data-count="4"]').first();
    await homeArtwork.scrollIntoViewIfNeeded();
    await expect(homeArtwork.locator('img[data-loaded]')).toHaveCount(4);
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
