import { expect, test, type Locator } from '@playwright/test';
import type { Product } from '../../src/types';

const item = (id: string, name: string, extra: Partial<Product> = {}): Product => ({
  id, name, price: 12000, oldPrice: null, category: 'snacks',
  badge: '', isNew: false, isFeatured: false, desc: '', unit: 'Gói',
  brand: 'DOP', origin: '', shelfLife: '', calories: '', sugar: '', sodium: '', protein: '',
  inventory: {quantity: 20, availableQuantity: 20}, imagePath: 'uploads/products/fixture/snack.webp', ...extra,
});
const group = [
  item('group-a','Snack',{category:'snacks'}),
  item('group-b','Nước',{category:'drinks',price:19000}),
  item('group-c','Hạt',{category:'dry',price:125000,oldPrice:150000,homeShelf:null,inventory:{quantity:3,availableQuantity:3}}),
];
function stallProducts(shop: string) {
  return Array.from({length:3},(_,i)=>{
    const id=shop+'-'+i, name=i===2?'Snack khoai tây đặc biệt làm từ nguyên liệu hảo hạng':'Món '+i;
    return item(id,name,{
      partnerStoreId:shop, homeShelf:'new', isNew:true,
      createdAt: '2026-12-2'+(6-i)+'T12:00:00Z',
      price:i===2?125000:12000,oldPrice:i===2?150000:null,
      inventory:{quantity:i===2?3:20,availableQuantity:i===2?3:20},
      units:[{id:id+'-single',productId:id,name:'Gói',multiplier:1,price:i===2?125000:12000,oldPrice:i===2?150000:null,
        imagePath:'uploads/products/fixture/snack.webp',isDefault:true,sortOrder:0}],
    });
  });
}
const a=stallProducts('shop-a'), b=stallProducts('shop-b');
const stores=[a,b].map((offers,i)=>({id:'shop-'+(i?'b':'a'),name:'Gian hàng '+(i+1),status:'ACTIVE',
  isOpenNow:true,availability:'open',activeProductCount:3,inStockProductCount:3,availableProductCount:3,previewProducts:offers}));
const products=[
  item('fresh-ordinary','Sữa',{homeShelf:'new',isNew:true,createdAt:'2026-12-28T13:00:00Z'}),
  // Preserve a distinct set of four editorial products after the market preview loads.
  ...a.map((p,i)=>({...p,id:'fresh-dop-'+i,partnerStoreId:undefined,
    units:p.units?.map(u=>({...u,id:'fresh-dop-'+i+'-single',productId:'fresh-dop-'+i}))})),
  ...group,...a,...b,
];

async function geometry(rail: Locator) {
  return rail.evaluate(el=>{
    const view=el.getBoundingClientRect();
    const cards=[...el.querySelectorAll<HTMLElement>(':scope > .commerce-product-card')].map(card=>{
      const rect=card.getBoundingClientRect();
      const bottom=card.querySelector('.product-bottom')!.getBoundingClientRect();
      const price=card.querySelector('.price-now')!.getBoundingClientRect();
      const oldPrice=card.querySelector('.price-was')?.getBoundingClientRect();
      const action=card.querySelector('.cart-add-btn,.card-qty-stepper')!.getBoundingClientRect();
      return {h:rect.height,y:rect.top,end:rect.bottom,bottom:bottom.y,price:((oldPrice?.top??price.top)+price.bottom)/2,action:action.y,wide:card.querySelector('.product-bottom')?.classList.contains('card-wide-price')??false,
        touch:action.height,visible:rect.width>0 && rect.left>=view.left-2 && rect.right<=view.right+2,
        unclipped:rect.top>=view.top-1 && rect.bottom<=view.bottom+1};
    });
    return {cards,railHeight:view.height};
  });
}
function equal(a: number,b: number) {return Math.abs(a-b)<=2;}
function rowAligned(a: Awaited<ReturnType<typeof geometry>>['cards'][number], b: typeof a) {
  return equal(a.h,b.h)&&equal(a.end,b.end)&&
    // Long exact amounts require a dedicated action row. The visible cards
    // must still align at their outer edges; a one-row price must not be
    // forced to wrap simply to imitate the offscreen card.
    ((a.wide!==b.wide)|| (equal(a.bottom,b.bottom)&&equal(a.price,b.price)&&equal(a.action,b.action)));
}

for(const width of [320,390]) {
  test('V1 Home aligns only each visible card row at '+width+'px',async({page})=>{
    await page.setViewportSize({width,height:850});
    await page.emulateMedia({reducedMotion:'reduce'});
    await page.route('**/api/**',r=>r.fulfill({json:[]}));
    await page.route('**/api/products',r=>r.fulfill({json:products}));
    await page.route('**/api/categories',r=>r.fulfill({json:[{id:'snacks',name:'Snack'},{id:'drinks',name:'Đồ uống'},{id:'dry',name:'Đồ khô'}]}));
    await page.route('**/api/partner-stores',r=>r.fulfill({json:stores}));
    await page.route('**/uploads/products/fixture/**',r=>r.fulfill({
      contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="60" height="100"><rect width="60" height="100"/></svg>'
    }));
    await page.goto('/?ui=v1');
    // Home only removes linked SKU IDs once their lazy market preview is rendered.
    // Measure settled cards, not the provisional pre-preview recommendation set.
    await page.locator('#home-market-community').scrollIntoViewIfNeeded();
    await expect(page.locator('#home-market-community .community-offers > .product-card')).toHaveCount(6);
    const shelf=page.locator('#new-shelf .commerce-shelf-grid');
    await shelf.scrollIntoViewIfNeeded();
    await expect(shelf.locator('.commerce-product-card:visible')).toHaveCount(4);
    await expect.poll(async()=>{
      const row=(await geometry(shelf)).cards.filter(c=>c.h>0);
      return rowAligned(row[0]!,row[1]!)&&rowAligned(row[2]!,row[3]!);
    }).toBe(true);
    for(const [section, selector] of [['#group-order-banner','.group-picks--v1'],['#home-market-community','.community-offers']]){
      await page.locator(section!).scrollIntoViewIfNeeded();
      const rail=page.locator(selector!).first();
      await rail.scrollIntoViewIfNeeded();
      await expect(rail.locator('.commerce-product-card')).toHaveCount(3);
      await expect.poll(async()=>{
        const {cards,railHeight}=await geometry(rail), [first,second,third]=cards;
        return [rowAligned(first!,second!),first!.visible,second!.visible,!third!.visible,
                third!.h>first!.h+8,railHeight<third!.h,first!.unclipped,second!.unclipped];
      }).toEqual([true,true,true,true,true,true,true,true]);
      await rail.evaluate(el=>el.scrollLeft=el.scrollWidth);
      await expect.poll(async()=>{
        const {cards}=await geometry(rail),[first,second,third]=cards;
        return [!first!.visible,second!.visible,third!.visible,rowAligned(second!,third!),
          second!.unclipped,third!.unclipped,second!.touch>=44,third!.touch>=44,first!.h<second!.h-8];
      }).toEqual([true,true,true,true,true,true,true,true,true]);
      await rail.evaluate(el=>el.scrollLeft=0);
      await expect.poll(async()=>{
        const {cards,railHeight}=await geometry(rail);
        return rowAligned(cards[0]!,cards[1]!) && cards[2]!.h>cards[0]!.h+8 && railHeight<cards[2]!.h;
      }).toBe(true);
    }
    await page.setViewportSize({width:1440,height:900});
    await expect.poll(()=>page.locator('.group-picks--v1,.community-offers').evaluateAll(rails=>rails.every(r=>
      !(r as HTMLElement).style.getPropertyValue('--home-visible-rail-height') &&
      [...r.querySelectorAll<HTMLElement>('.commerce-product-card')].every(c=>!c.style.getPropertyValue('--home-visible-card-height'))))).toBe(true);
  });
}
