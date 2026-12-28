import { expect, test, type Locator } from '@playwright/test';
import type { Product } from '../../src/types';

const base = {
  badge:'', isNew:true, isFeatured:false, desc:'', brand:'DOP', origin:'', shelfLife:'',
  calories:'', sugar:'', sodium:'', protein:'', inventory:{quantity:10}, homeShelf:'new',
} as const;
const products: Product[] = [
  {...base, id:'mood-milk',name:'TH true MILK',price:40000,oldPrice:null,category:'drinks',unit:'Lốc 4',
    imagePath:'uploads/products/fixture/milk.webp',
    units:[
      {id:'pack',productId:'mood-milk',name:'Lốc 4',multiplier:4,price:40000,oldPrice:null,imagePath:'uploads/products/fixture/milk-pack.webp',isDefault:true,sortOrder:0},
      {id:'single',productId:'mood-milk',name:'Hộp 180ml',multiplier:1,price:10500,oldPrice:null,imagePath:'uploads/products/fixture/milk-single.webp',isDefault:false,sortOrder:1}
    ]},
  {...base, id:'mood-snack', name:'Snack Poca',price:10200,oldPrice:null,category:'snacks',unit:'Gói',
    imagePath:'uploads/products/fixture/snack.webp'},
];
test.beforeEach(async ({page}) => {
  await page.route('**/api/**',route=>route.fulfill({json:[]}));
  await page.route('**/api/products',route=>route.fulfill({json:products}));
  await page.route('**/api/categories',route=>route.fulfill({json:[{id:'drinks',name:'Đồ uống'},{id:'snacks',name:'Snack'}]}));
  await page.route('**/uploads/products/fixture/**',route=>route.fulfill({
    contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="60" height="100"><rect width="60" height="100"/></svg>'
  }));
  await page.emulateMedia({reducedMotion:'reduce'});
});
async function expectCompactMoodSummary(mood: Locator) {
  const geometry = await mood.evaluate(el => {
    const box = (selector: string) => el.querySelector(selector)!.getBoundingClientRect();
    const center = (r: DOMRect) => r.top + r.height / 2;
    const sameRow = (a: DOMRect, b: DOMRect) => Math.abs(center(a) - center(b)) <= 2;
    const summary = box('.mood-summary');
    const destination = box('.mood-destination'), label = box('.mood-total-label');
    const total = box('.mood-total'), action = el.querySelector('.mood-actions .mood-add')?.getBoundingClientRect();
    const allowance = el.querySelector('.mood-allowance')?.getBoundingClientRect(), meta = box('.mood-meta');
    const notice = el.querySelector('.mood-notice')?.getBoundingClientRect();
    return {
      labelRow: sameRow(destination, label) && destination.right <= label.left + 1,
      actionRow: !action || (sameRow(total, action) && total.right <= action.left + 1 && action.height >= 44),
      fullMeter: !allowance || allowance.width >= summary.width - 26,
      readingOrder: Math.max(total.bottom, action?.bottom ?? total.bottom) <= (allowance ?? notice ?? meta).top + 1 &&
        (!allowance || allowance.bottom <= (notice ?? meta).top + 1) &&
        (!notice || notice.bottom <= meta.top + 1),
      noNoticeOverflow: !notice || (notice.left >= summary.left && notice.right <= summary.right),
    };
  });
  expect(geometry).toEqual({labelRow:true,actionRow:true,fullMeter:true,readingOrder:true,noNoticeOverflow:true});
}

for (const width of [320,390,1440]) {
  test(`DOP Mood purchases exact small units and fits ${width}px`, async ({page}) => {
    await page.setViewportSize({width,height:844});
    await page.goto('/?ui=v1');
    const mood = page.locator('.home-mood');
    await expect(mood.locator('.mood-total')).toContainText(/20[.,]700/);
    await expect(mood.getByText('Hộp 180ml',{exact:true})).toBeVisible();
    expect(await mood.evaluate(el=>el.scrollWidth <= el.clientWidth)).toBe(true);
    if (width < 768) {
      await expect(mood.locator('.mood-sub')).toBeHidden();
      await expect(mood.locator('.mood-pair-label span')).toBeHidden();
      const intents = mood.locator('.mood-intents button');
      for (const button of await intents.all()) {
        await expect(button).toHaveCSS('flex-direction','row');
        expect(await button.evaluate(el => el.getBoundingClientRect().height >= 44 && el.scrollWidth <= el.clientWidth + 1)).toBe(true);
      }
      await expectCompactMoodSummary(mood);
      await mood.getByRole('button',{name:'Bữa phụ',exact:true}).click();
      await expect(mood.locator('.mood-empty')).toBeVisible();
      await expect(mood.getByRole('progressbar')).toHaveCount(0);
      await expect(mood.getByRole('button',{name:'Thêm 2 món'})).toBeDisabled();
      await expectCompactMoodSummary(mood);
      await mood.getByRole('button',{name:'Snack + nước',exact:true}).click();
      await expect(mood.locator('.mood-total')).toContainText(/20[.,]700/);
    } else {
      await expect(mood.locator('.mood-sub')).toBeVisible();
      await expect(mood.locator('.mood-pair-label span')).toBeVisible();
      await expect(mood.locator('.mood-intents button').first()).toHaveCSS('flex-direction','column');
    }
    for(const item of await mood.locator('.mood-item').all()){
      const art=await item.locator('.product-media').boundingBox();
      const image=await item.locator('.product-media img').boundingBox();
      const name=await item.locator('.product-title').boundingBox();
      const price=await item.locator('.price-now').boundingBox();
      if(!art||!image||!name||!price)throw new Error('Missing Mood product art or caption');
      expect(image.y+image.height).toBeLessThanOrEqual(art.y+art.height+1);
      await expect(item).toHaveClass(/commerce-product-card/);
      await expect(item.locator('.cart-add-btn,.card-qty-stepper')).toHaveCount(0);
      if(width>=768) {
        expect(image.y+image.height).toBeLessThanOrEqual(name.y+1);
        expect(name.y+name.height).toBeLessThanOrEqual(price.y+1);
      }
      expect(art.y+art.height).toBeLessThanOrEqual(price.y+1);
    }
    await mood.getByRole('button',{name:'Thêm 2 món'}).click();
    await expect(mood.getByText('Đã thêm 2 món vào giỏ.',{exact:true})).toBeVisible();
    await expect(mood.getByRole('link',{name:'Mở giỏ',exact:true})).toBeVisible();
    if (width < 768) await expectCompactMoodSummary(mood);
    const cart = await page.evaluate(()=>JSON.parse(localStorage.getItem('dop_remote_guest_cart')||'[]'));
    expect(cart).toHaveLength(2);
    expect(cart).toEqual(expect.arrayContaining([
      expect.objectContaining({productId:'mood-milk',unitId:'single',qty:1,unitPrice:10500}),
      expect.objectContaining({productId:'mood-snack',qty:1}),
    ]));
  });
}
test('DOP Mood refuses a stale displayed price before writing the cart', async ({page})=>{
  await page.setViewportSize({width:390,height:844});
  await page.goto('/?ui=v1');
  const mood=page.locator('.home-mood');
  await expect(mood.getByRole('button',{name:'Thêm 2 món'})).toBeEnabled();
  await page.route('**/api/products',route=>route.fulfill({json:[products[0],{...products[1],price:13000}]}));
  await mood.getByRole('button',{name:'Thêm 2 món'}).click();
  await expect(mood.getByText(/Giá, tồn kho hoặc giỏ hàng đã thay đổi/)).toBeVisible();
  expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('dop_remote_guest_cart')||'[]'))).toEqual([]);
  await expect(mood.locator('.mood-total')).toContainText(/23[.,]500/);
  await expectCompactMoodSummary(mood);
});
test('DOP Mood stops after one confirmed addition when the second product is no longer available', async({page})=>{
  await page.setViewportSize({width:320,height:844});
  await page.goto('/?ui=v1');
  const mood=page.locator('.home-mood');
  await expect(mood.getByRole('button',{name:'Thêm 2 món'})).toBeEnabled();
  await page.route('**/api/products',async route=>{
    const stored=await page.evaluate(()=>JSON.parse(localStorage.getItem('dop_remote_guest_cart')||'[]'));
    await route.fulfill({json:stored.length?[products[0],{...products[1],inventory:{quantity:0}}]:products});
  });
  await mood.getByRole('button',{name:'Thêm 2 món'}).click();
  await expect(mood.getByText(/Đã xác nhận thêm 1 món/)).toBeVisible();
  await expect(mood.getByRole('link',{name:'Kiểm tra giỏ',exact:true})).toBeVisible();
  await expect(mood.getByRole('button',{name:'Thêm 2 món'})).toHaveCount(0);
  await expectCompactMoodSummary(mood);
  expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('dop_remote_guest_cart')||'[]'))).toEqual([
    expect.objectContaining({productId:'mood-milk',unitId:'single',qty:1}),
  ]);
});

for (const scenario of ['same-group', 'late-sync', 'second-ack-lost', 'second-dropped', 'switch-personal', 'member-revoked'] as const) {
test(`DOP Mood group destination: ${scenario}`, async ({page})=>{
  if (scenario === 'member-revoked') await page.setViewportSize({width:320,height:844});
  await page.addInitScript(()=>{
    localStorage.setItem('dop_customer_access_token','fixture-member');
    localStorage.setItem('dop_group_shopping_v1',JSON.stringify({code:'lunch',mode:'group',target:'lunch'}));
    const originalFetch=window.fetch.bind(window);
    window.fetch=(input,options)=>{
      const url=input instanceof Request?input.url:String(input);
      if(!new URL(url,location.href).pathname.endsWith('/events'))return originalFetch(input,options);
      return Promise.resolve(new Response(new ReadableStream<Uint8Array>({
        start(controller){
          const send = () => controller.enqueue(new TextEncoder().encode('data: {"kind":"sync"}\n\n'));
          if(new URL(url,location.href).pathname.includes('/group-orders/'))
            (window as Window & { moodSync?: () => void }).moodSync = send;
          send();
        }
      }),{headers:{'Content-Type':'text/event-stream'}}));
    };
  });
  type Item = {id:string;productId:string;unitId:string;quantity:number;product:Product};
  const lines:Item[]=[];
  const groupWrites:{productId:string;unitId:string;quantity:number;expectedQuantity:number}[]=[];
  let personalWrites=0;
  let isMember=true;
  const switchContext = scenario==='switch-personal' || scenario==='member-revoked';
  const uncertainSecond = scenario==='second-ack-lost' || scenario==='second-dropped';
  let delayedReads=0;
  let secondReadStarted!:()=>void, releaseDelayedRead!:()=>void, delayedReadFinished!:()=>void;
  const secondRead = new Promise<void>(resolve=>{secondReadStarted=resolve;});
  const delayedRead = new Promise<void>(resolve=>{releaseDelayedRead=resolve;});
  const finishedRead = new Promise<void>(resolve=>{delayedReadFinished=resolve;});
  let releaseFirst!:()=>void;
  const firstAcknowledgment=new Promise<void>(resolve=>{releaseFirst=resolve;});
  await page.route('**/api/**',async route=>{
    const req=route.request();
    const path=new URL(req.url()).pathname.replace(/^\/api/,'');
    const snapshot=()=>({id:'group-1',inviteCode:'lunch',name:'Nhóm DOP',status:'OPEN',revision:groupWrites.length,
      expiresAt:new Date(Date.now()+120000).toISOString(),ownerId:'host',owner:{id:'host',name:'Trưởng nhóm'},
      isOwner:false,isMember, members:[{id:'member',customerId:'member',isMe:true,customer:{id:'member',name:'Thành viên'},items:lines,readyAt:null}],
      items:lines,total:0,itemCount:lines.length});
    let json:unknown=[];
    let staleRead=false;
    if(path==='/products')json=products;
    else if(path==='/categories')json=[{id:'drinks',name:'Đồ uống'},{id:'snacks',name:'Snack'}];
    else if(path==='/commerce/profile')json={id:'member',name:'Thành viên',email:'test@example.test'};
    else if(path==='/commerce/group-orders/invite/lunch'){
      json=structuredClone(snapshot());
      if(scenario==='late-sync' && groupWrites.length===1){
        delayedReads++;
        if(delayedReads===1){
          // The explicit post-write GET returns while a newer SSE GET is still pending.
          await page.evaluate(()=> (window as Window & { moodSync?: () => void }).moodSync?.());
          await secondRead;
        } else if(delayedReads===2){
          secondReadStarted();
          staleRead=true;
          await delayedRead;
        }
      }
    }
    else if(path.startsWith('/commerce/group-orders/group-1/items/')&&req.method()==='PUT'){
      const productId=path.split('/').at(-1)!;
      const {unitId,quantity,expectedQuantity}=req.postDataJSON();
      groupWrites.push({productId,unitId,quantity,expectedQuantity});
      if(groupWrites.length===2 && scenario==='second-dropped')return route.abort('failed');
      const product=products.find(row=>row.id===productId)!;
      const unit=product.units?.find(row=>row.id===unitId);
      lines.push({id:productId+':'+unitId,productId,unitId,quantity,product:{...product,unit:unit?.name??product.unit,price:unit?.price??product.price}});
      if(groupWrites.length===1&&switchContext)await firstAcknowledgment;
      if(groupWrites.length===2 && scenario==='second-ack-lost')return route.abort('failed');
      json=snapshot();
    } else if(path.startsWith('/commerce/cart')&&req.method()!=='GET')personalWrites++;
    await route.fulfill({json});
    if(staleRead)delayedReadFinished();
  });
  await page.goto('/?ui=v1');
  const mood=page.locator('.home-mood');
  await expect(mood.locator('.mood-destination')).toHaveText('Giỏ nhóm');
  await expect(mood.getByRole('button',{name:'Thêm 2 món'})).toBeEnabled();
  await mood.getByRole('button',{name:'Thêm 2 món'}).click();
  if(switchContext){
    try {
      await expect.poll(()=>groupWrites.length).toBe(1);
      if(scenario==='switch-personal'){
        await page.getByRole('button',{name:'Mua cá nhân',exact:true}).click();
      } else {
        isMember=false;
      }
    } finally { releaseFirst(); }
    await expect(mood.getByText(/Giỏ hàng đã thay đổi/)).toBeVisible();
    expect(groupWrites).toEqual([{productId:'mood-milk',unitId:'single',quantity:1,expectedQuantity:0}]);
    expect(personalWrites).toBe(0);
    if(scenario==='switch-personal'){
      await expect(mood.getByRole('link',{name:'Kiểm tra giỏ',exact:true})).toHaveAttribute('href',/group-order\/lunch/);
      await expect(mood.locator('.mood-destination')).toHaveText('Giỏ nhóm');
    } else {
      await expect(mood.getByRole('link',{name:'Kiểm tra giỏ',exact:true})).toHaveCount(0);
      await expect(mood.getByText(/Không thể mở giỏ ban đầu/)).toBeVisible();
      await expectCompactMoodSummary(mood);
    }
    return;
  }
  try {
    if(uncertainSecond){
      await expect(mood.getByText(/Đã xác nhận thêm 1 món/)).toBeVisible();
      await expect(mood.getByRole('button',{name:'Thêm 2 món'})).toHaveCount(0);
      expect(lines.map(line=>line.productId)).toEqual(scenario==='second-ack-lost'?['mood-milk','mood-snack']:['mood-milk']);
    } else await expect(mood.getByText('Đã thêm 2 món vào giỏ.',{exact:true})).toBeVisible();
  } finally { releaseDelayedRead(); }
  if(scenario==='late-sync'){
    await finishedRead;
    await expect(page.locator('[aria-label="Giỏ nhóm, 2 sản phẩm"]').first()).toBeAttached();
    await expect(page.locator('[aria-label="Giỏ nhóm, 1 sản phẩm"]')).toHaveCount(0);
  }
  expect(groupWrites).toEqual([
    {productId:'mood-milk',unitId:'single',quantity:1,expectedQuantity:0},
    {productId:'mood-snack',unitId:'',quantity:1,expectedQuantity:0},
  ]);
  expect(personalWrites).toBe(0);
  await expect(mood.getByRole('link',{name:uncertainSecond?'Kiểm tra giỏ':'Mở giỏ',exact:true})).toHaveAttribute('href',/group-order\/lunch/);
});
}

test('DOP Mood mobile intent icons, budget and swap keep an honest pair total', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const extra = [
    { ...base, id: 'mood-extra-snack', name: 'Snack khác', price: 23000, oldPrice: null, category: 'snacks', unit: 'Gói',
      imagePath: 'uploads/products/fixture/snack.webp' },
    { ...base, id: 'mood-meal', name: 'Mì ly', price: 16000, oldPrice: null, category: 'noodles', unit: 'Ly',
      imagePath: 'uploads/products/fixture/snack.webp' },
    { ...base, id: 'mood-sweet', name: 'Kẹo', price: 9000, oldPrice: null, category: 'candy', unit: 'Gói',
      imagePath: 'uploads/products/fixture/snack.webp' },
  ];
  await page.route('**/api/products', route => route.fulfill({ json: [...products, ...extra] }));
  await page.goto('/?ui=v1');
  const mood = page.locator('.home-mood');
  const total = mood.locator('.mood-total');
  const budgetMeter = mood.getByRole('progressbar', { name: 'Ngân sách tạm tính' });
  const swap = mood.getByRole('button', { name: 'Đổi món' });
  await expect(total).toHaveText(/20[.,]700/);
  await expect(budgetMeter).toHaveAttribute('aria-valuenow', '20700');
  await expect(swap).toBeDisabled(); // Only one pair fits the initial budget.
  await mood.getByRole('button', { name: 'Bữa phụ', exact: true }).click();
  await expect(total).toHaveText(/26[.,]500/);
  await mood.getByRole('button', { name: 'Đồ ngọt', exact: true }).click();
  await expect(total).toHaveText(/19[.,]500/);
  await mood.getByRole('button', { name: 'Snack + nước', exact: true }).click();
  await expect(total).toHaveText(/20[.,]700/);
  await mood.getByRole('button', { name: /^Ngân sách:/ }).click();
  await mood.getByRole('option', { name: /Tối đa.*50[.,]000/ }).click();
  await expect(budgetMeter).toHaveAttribute('aria-valuemax', '50000');
  await expect(swap).toBeEnabled();
  await swap.click();
  await expect(total).toHaveText(/33[.,]500/);
  await expect(budgetMeter).toHaveAttribute('aria-valuenow', '33500');
  await expect(mood.getByRole('button', { name: 'Snack + nước', exact: true })).toHaveAttribute('aria-pressed', 'true');
  expect(await mood.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('dop_remote_guest_cart') || '[]'))).toEqual([]);
});
