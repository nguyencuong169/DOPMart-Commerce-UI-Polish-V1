import { expect, test, type Page } from '@playwright/test';
import { resolve } from 'node:path';
import type { Product } from '../../src/types';

const single = (id:string,name:string,price:number,oldPrice:number,category:string):Product => ({
  id,name,price,oldPrice,category,badge:'',isNew:false,isFeatured:false,desc:'',unit:'Gói',brand:'DOP',
  origin:'',shelfLife:'',calories:'',sugar:'',sodium:'',protein:'',inventory:{quantity:20},
  imagePath:'uploads/products/'+id+'/packshot.webp',
});
const pilot = [
  single('sku-64384','Đậu phộng Pinattsu da cá BBQ cay',10200,12100,'snacks'),
  single('sku-23732','Đậu phộng Pinattsu da cá vị cốt dừa',10200,12100,'snacks'),
  single('sku-52719','Mì ly Vifon lẩu thái tôm',9800,11600,'noodles'),
];
const campaign = [
  {...single('sku-04990','Red Bull',10000,15000,'drinks'),imagePath:'uploads/products/sku-04990/can.webp'},
  single('sku-21761','Lay’s Wavy thăn bò Texas',14000,22000,'snacks'), ...pilot,
];
const combo:Product={...campaign[0],id:'combo:deal',category:'combo',name:'Red Bull & Lay’s',imagePath:null,price:24000,oldPrice:37000,
  comboItems:[{productId:campaign[0].id,qty:1},{productId:campaign[1].id,qty:1}]};
const offers = [
 {code:'GIONRUM20',kind:'percent', value:20,minimum:79000},
 {code:'VANPHONG30K',kind:'fixed', value:30000,minimum:89000},
 {code:'FREESHIP15K',kind:'shipping', value:15000,minimum:99000},
 {code:'SAU25',kind:'percent',value:25,minimum:0},
].map((v,i)=>({...v,startsAt:null,endsAt:null,status:i===3?'expired':'available',saved:i===1,ownUses:0}));
async function fixture(page:Page, rows:Product[], options:{voucherError?:boolean; offers?:typeof offers; group?:boolean; paused?:boolean; reject?:boolean}={}) {
  let failed=options.voucherError;
  const writes:{path:string;quantity:number}[]=[];
  const items:{productId:string;unitId:string;quantity:number;product:Product}[]=[];
  if(options.group) await page.addInitScript(()=>{
    localStorage.setItem('dop_customer_access_token','fixture-member');
    localStorage.setItem('dop_group_shopping_v1',JSON.stringify({code:'studio',mode:'group',target:'studio'}));
    const native=window.fetch.bind(window);
    window.fetch=(input,init)=>{
      if(!new URL(input instanceof Request?input.url:String(input),location.href).pathname.endsWith('/events'))return native(input,init);
      return Promise.resolve(new Response(new ReadableStream({start(c){c.enqueue(new TextEncoder().encode('data: {"kind":"sync"}\n\n'));}}),{headers:{'Content-Type':'text/event-stream'}}));
    };
  });
  await page.route('**/api/**',async route=>{
    const req=route.request(), path=new URL(req.url()).pathname.replace(/^\/api/,'');
    const snap=()=>({id:'studio-group',inviteCode:'studio',name:'Nhóm Studio',status:'OPEN',revision:writes.length,expiresAt:new Date(Date.now()+120000).toISOString(),isOwner:false,isMember:true,
      members:[{id:'member',customerId:'member',isMe:true,customer:{id:'member',name:'Demo'},readyAt:options.paused?'2026-12-23T12:00:00Z':null,items}],items,total:0,itemCount:items.length});
    let json:unknown=[];
    if(path==='/products')json=rows;
    if(path==='/categories')json=[{id:'drinks',name:'Đồ uống'},{id:'snacks',name:'Ăn vặt'},{id:'noodles',name:'Mì & thực phẩm'},{id:'combo',name:'Combo'}];
    if(path==='/commerce/voucher-catalog'){
      if(failed){failed=false;return route.fulfill({status:503,json:{message:'Fixture error'}});}
      json={offers:options.offers??[]};
    }
    if(path==='/commerce/profile')json={id:'member',name:'Demo',email:'demo@example.test'};
    if(path==='/commerce/group-orders/invite/studio')json=snap();
    if(path.startsWith('/commerce/group-orders/studio-group/items/') && req.method()==='PUT'){
      const id=decodeURIComponent(path.split('/').at(-1)!);
      const {quantity,unitId}=req.postDataJSON();
      writes.push({path,quantity});
      if(options.reject)return route.fulfill({status:409,json:{message:'Hết hàng'}});
      items.push({productId:id,unitId,quantity,product:rows.find(p=>p.id===id)!});
      json=snap();
    }
    if(path.startsWith('/commerce/cart/') && req.method()==='PUT') writes.push({path,quantity:req.postDataJSON().quantity});
    await route.fulfill({json});
  });
  await page.route('**/uploads/products/**',route=>route.fulfill({path:resolve(import.meta.dirname,'../../../api',new URL(route.request().url()).pathname.slice(1))}));
  await page.emulateMedia({reducedMotion:'reduce'});
  return writes;
}
const noOverflow=(page:Page)=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1);
test('campaign: spotlight, actual prices, voucher states, filter, sort and guest cart',async({page},info)=>{
  await fixture(page,[...campaign,combo],{offers});
  await page.goto('/deals?ui=v3');
  const hero=page.locator('.v3-deal-spotlight'), wallet=page.locator('#deals-vouchers');
  await expect(hero.getByText('Red Bull & Lay’s')).toBeVisible();
  await expect(hero.locator('img[data-loaded]')).toHaveCount(2);
  await expect(hero.locator('.v3-deal-spotlight-discount')).toHaveText('−35%');
  await expect(wallet.locator('.v2-deals-ticket')).toHaveCount(3);
  await expect(wallet.getByRole('button',{name:'Đã lưu VANPHONG30K'})).toBeDisabled();
  if(process.env.CAPTURE_DEAL_STUDIO) await page.screenshot({path:'/tmp/deal-campaign-'+info.project.name+'.png',fullPage:true});
  await wallet.getByRole('button',{name:/Xem thêm mã/}).click();
  await expect(wallet.locator('.v2-deals-ticket')).toHaveCount(4);
  await expect(wallet.getByText('Đã hết hạn',{exact:true})).toBeVisible();
  await wallet.getByRole('button',{name:/Thu gọn/}).click();
  await hero.getByRole('button',{name:'Thêm combo'}).click();
  await expect.poll(()=>page.evaluate(()=>JSON.parse(localStorage.getItem('dop_remote_guest_cart')||'[]').find((p:{productId:string})=>p.productId==='combo:deal')?.qty)).toBe(1);
  await page.locator('.v3-deals-filter-bar .dop-select-trigger').click();
  await page.getByRole('option',{name:'Giá thấp đến cao'}).click();
  await expect(page.locator('#deals-hot-grid .product-title').first()).toHaveText('Mì ly Vifon lẩu thái tôm');
  await page.getByRole('button',{name:'Mì & thực phẩm',exact:true}).click();
  await expect(page.locator('#deals-hot-grid .commerce-product-card')).toHaveCount(1);
  expect(await noOverflow(page)).toBe(true);
  await wallet.getByRole('button',{name:'Lưu mã GIONRUM20'}).click();
  await expect(page).toHaveURL(/login.*redirect=.*deals/);
});
test('clean pilot, empty voucher, and retry',async({page},info)=>{
  await fixture(page,pilot,{voucherError:true});
  await page.goto('/deals?ui=v3');
  const hero=page.locator('.v3-deal-spotlight'), wallet=page.locator('#deals-vouchers');
  await expect(hero.getByText('Đậu phộng Pinattsu da cá BBQ cay')).toBeVisible();
  await expect(hero.locator('img[data-loaded]')).toHaveCount(1);
  await expect(wallet.getByText('Chưa tải được mã ưu đãi.')).toBeVisible();
  await wallet.getByRole('button',{name:'Thử lại'}).click();
  await expect(wallet.getByText('Hiện chưa có voucher.')).toBeVisible();
  if(process.env.CAPTURE_DEAL_STUDIO) await page.screenshot({path:'/tmp/deal-pilot-'+info.project.name+'.png',fullPage:true});
  await wallet.getByRole('link',{name:'Xem sản phẩm giảm giá'}).click();
  await expect(page).toHaveURL(/#deals-hot-shelf$/);
  await expect(page.locator('#deals-hot-grid .commerce-product-card')).toHaveCount(3);
  expect(await noOverflow(page)).toBe(true);
});
test('no discounts: no synthetic hero and catalog fallback',async({page})=>{
  await fixture(page,pilot.map(p=>({...p,oldPrice:null})));
  await page.goto('/deals?ui=v3');
  await expect(page.locator('.v3-deal-spotlight')).toHaveCount(0);
  await expect(page.getByRole('button',{name:'Khám phá sản phẩm'})).toBeVisible();
  await page.getByRole('button',{name:'Khám phá sản phẩm'}).click();
  await expect(page).toHaveURL(/products/);
});
for(const paused of [false,true])test('spotlight respects '+(paused?'paused':'active')+' group shopping',async({page})=>{
  const writes=await fixture(page,[...campaign,combo],{group:true,paused});
  await page.goto('/deals?ui=v3');
  const buy=page.locator('.v3-deal-spotlight-buy');
  await expect(buy).toHaveText('Thêm vào giỏ nhóm');
  if(paused){await expect(buy).toBeDisabled();expect(writes).toEqual([]);}
  else{
    await expect(buy).toBeEnabled();
    await buy.click();
    await expect.poll(()=>writes).toEqual([{path:'/commerce/group-orders/studio-group/items/combo%3Adeal',quantity:1}]);
  }
});
test('group stock rejection does not add to personal basket or report success',async({page})=>{
  const writes=await fixture(page,[...campaign,combo],{group:true,reject:true});
  await page.goto('/deals?ui=v3');
  const buy=page.locator('.v3-deal-spotlight-buy');
  await expect(buy).toBeEnabled();
  await buy.click();
  await expect.poll(()=>writes.length).toBe(1);
  await expect(page.getByRole('alert').getByText('Chưa cập nhật được giỏ nhóm. Kiểm tra trạng thái nhóm hoặc tồn kho.')).toBeVisible();
  expect(writes.every(w=>w.path.startsWith('/commerce/group-orders/'))).toBe(true);
});

test('V3 six discounted products keep seller, stock, and purchase rows separate at 320–1440px', async ({page}) => {
  const rows = [...campaign, single('sku-07156','TH true MILK Hilo', 12500, 17000, 'snacks')]
    .map(p=>({...p,inventory:{quantity:2}}));
  await fixture(page,rows);
  for (const width of [320,390,768,1440]) {
    await page.setViewportSize({width,height:900});
    await page.goto('/deals?ui=v3');
    const cards=page.locator('#deals-hot-grid .commerce-product-card:not(.loading)');
    await expect(cards).toHaveCount(6);
    await expect(cards.first().locator('.v2-seller-identity')).toBeVisible();
    const geometry=await cards.evaluateAll(elements=>elements.map(el=>{
      const rect=(s:string)=>el.querySelector(s)?.getBoundingClientRect();
      return { copy:rect('.commerce-card-copy')?.bottom, stock:rect('.commerce-stock-quantity')?.bottom,
        price:rect('.price-col')?.top, priceBottom:rect('.price-col')?.bottom,
        cardBottom:el.getBoundingClientRect().bottom, top:el.getBoundingClientRect().top };
    }));
    for (const card of geometry) {
      expect(card.copy).toBeLessThanOrEqual(card.price!+1);
      expect(card.stock).toBeLessThanOrEqual(card.price!+1);
      expect(card.priceBottom).toBeLessThanOrEqual(card.cardBottom+1);
    }
    expect(await noOverflow(page)).toBe(true);
    if(width===1440) expect(new Set(geometry.map(c=>Math.round(c.top))).size).toBe(1);
  }
});

test('V3 has honest compact homepage sections after an empty response, not on errors or stocked combo',async({page})=>{
  await fixture(page,pilot);
  await page.goto('/?ui=v3');
  await expect(page.locator('.v3-week-quiet')).toBeVisible();
  await expect(page.getByRole('heading',{name:'Chưa có voucher mới'})).toBeVisible();
  await expect(page.locator('.v2-placeholder')).toContainText('Chưa có combo đang bán.');
  await expect(page.locator('.v3-shops-quiet').getByRole('link',{name:'Đăng ký gian hàng'})).toHaveAttribute('href','/my-store');
  await page.goto('/combos?ui=v3');
  await expect(page.locator('#catalog-view')).toHaveAttribute('data-empty-combo','true');
  await expect(page.locator('#catalog-results')).toContainText('Chưa có combo đang bán');
  // The promotion section must return to its full display when eligible offers arrive.
  await fixture(page,[...campaign,combo],{offers});
  await page.goto('/?ui=v3');
  await expect(page.locator('.v2-drop')).toContainText('Giảm 20% món nguyên giá');
  await expect(page.locator('.v2-drop-stub')).toContainText('nguyên giá');
  await expect(page.locator('.v2-drop')).not.toContainText('cả đơn');
  for(const width of [320,390,1440]){
    await page.setViewportSize({width,height:844});
    const stub=page.locator('.v2-drop-stub');
    expect(await stub.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
  }
  await expect(page.locator('.v3-week-quiet')).toHaveCount(0);
  await expect(page.locator('.v3-offer-quiet')).toHaveCount(0);
});
