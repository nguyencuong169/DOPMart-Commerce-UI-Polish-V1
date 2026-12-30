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
  const other = await page.context().newPage();
  try {
    await other.route('**/api/**',route=>route.fulfill({json:[]}));
    await other.route('**/api/products',route=>route.fulfill({json:products}));
    await other.route('**/api/categories',route=>route.fulfill({json:[]}));
    await other.goto('/?ui=v1');
    const otherMood=other.locator('.home-mood');
    await expect(otherMood.getByText(/Có lần thêm 2 món chưa được xác nhận đầy đủ/)).toBeVisible();
    await expect(otherMood.getByRole('button',{name:'Thêm 2 món'})).toHaveCount(0);
  } finally { await other.close(); }
  await page.reload();
  await expect(mood.getByText(/Có lần thêm 2 món chưa được xác nhận đầy đủ/)).toBeVisible();
  await expect(mood.getByRole('button',{name:'Thêm 2 món'})).toHaveCount(0);
  await expect(mood.getByRole('link',{name:'Kiểm tra giỏ',exact:true})).toBeVisible();
  const before = await page.evaluate(()=>JSON.parse(localStorage.getItem('dop_remote_guest_cart')||'[]'));
  await mood.getByRole('button',{name:'Đã xem giỏ, chọn lại'}).click();
  await expect(mood.getByRole('button',{name:'Thêm 2 món'})).toBeVisible();
  expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('dop_remote_guest_cart')||'[]'))).toEqual(before);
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
      await mood.getByRole('button',{name:'Giữ lần thử cũ, chọn cho giỏ khác'}).click();
      await expect(mood.locator('.mood-destination')).toHaveText('Giỏ cá nhân');
      await expect(mood.getByRole('button',{name:'Thêm 2 món'})).toBeVisible();
      await expect.poll(()=>page.evaluate(()=>Object.keys(localStorage).some(key=>key.includes('dop.home-mood.v1:')&&key.includes(':deferred:')))).toBe(true);
      await page.getByRole('button',{name:'Mua nhóm',exact:true}).click();
      await expect(mood.getByRole('button',{name:'Thêm 2 món'})).toHaveCount(0);
      await expect(mood.getByRole('link',{name:'Kiểm tra giỏ',exact:true})).toHaveAttribute('href',/group-order\/lunch/);
      expect(groupWrites).toHaveLength(1);
      expect(personalWrites).toBe(0);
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

test('R3-01 Mood failed preflight can retry a fresh read without replaying a mutation',async({page})=>{
  await page.addInitScript(()=>localStorage.setItem('dop_customer_access_token','fixture-preflight'));
  let fail=false,reads=0,writes=0;
  await page.route('**/api/**',route=>{
    const path=new URL(route.request().url()).pathname;
    if(path==='/api/commerce/cart' && route.request().method()==='GET'){
      reads++;return fail?route.fulfill({status:503,json:{}}):route.fulfill({json:[]});
    }
    if(path.startsWith('/api/commerce/cart')&&route.request().method()!=='GET')writes++;
    return route.fulfill({json:path==='/api/products'?products:path.endsWith('/profile')?{id:'preflight',name:'QA',email:'qa@example.test'}:[]});
  });
  await page.goto('/?ui=v1');
  const mood=page.locator('.home-mood'),add=mood.getByRole('button',{name:'Thêm 2 món'});
  await expect(add).toBeEnabled();
  const initial=reads;fail=true;
  await add.click();
  await expect(mood.getByText(/Giá, tồn kho hoặc giỏ hàng đã thay đổi/)).toBeVisible();
  await expect(mood.getByRole('button',{name:'Thử lại',exact:true})).toBeEnabled();
  expect(writes).toBe(0);
  await expect.poll(()=>reads).toBeGreaterThan(initial);
  expect(await page.evaluate(()=>Object.keys(localStorage).filter(key=>key.startsWith('dop.home-mood.v1:')))).toEqual([]);
  fail=false;
  await mood.getByRole('button',{name:'Thử lại',exact:true}).click();
  await expect(add).toBeEnabled();
  expect(writes).toBe(0);
});

test('R3-02 archived Mood review resolved in one tab refreshes the same group in the other tab',async({page,context})=>{
  const key='dop.home-mood.v1:'+JSON.stringify('customer:review-member')+':deferred:'+JSON.stringify('review-room');
  const journal={id:'fixture-old-attempt',destination:'review-room',picks:[{productId:'mood-milk',unitId:'single'},{productId:'mood-snack',unitId:''}],confirmed:1,uncertain:true};
  await context.addInitScript(({key,journal})=>{
    if(!localStorage.getItem('qa-review-mood-init')){
      localStorage.setItem('qa-review-mood-init','1');
      localStorage.setItem('dop_customer_access_token','fixture-review-member');
      localStorage.setItem('dop_group_shopping_v1',JSON.stringify({code:'review-room',mode:'group',target:'review-room'}));
      localStorage.setItem(key,JSON.stringify(journal));
    }
    const original=window.fetch.bind(window);
    window.fetch=(input,options)=>{
      if(!new URL(input instanceof Request?input.url:String(input),location.href).pathname.endsWith('/events'))return original(input,options);
      return Promise.resolve(new Response(new ReadableStream<Uint8Array>({start(){}}),{headers:{'Content-Type':'text/event-stream'}}));
    };
  },{key,journal});
  let writes=0;const reads=new Map<string,number>();
  const install=async(tab:typeof page,id:string)=>{
    await tab.route('**/api/**',route=>{
      const path=new URL(route.request().url()).pathname;
      if(route.request().method()!=='GET'&&path.includes('/commerce/'))writes++;
      if(path.endsWith('/invite/review-room')){
        reads.set(id,(reads.get(id)??0)+1);
        return route.fulfill({json:{id:'review-group',inviteCode:'review-room',name:'Review nhóm',status:'OPEN',revision:1,
          expiresAt:new Date(Date.now()+120000).toISOString(),ownerId:'host',owner:{id:'host',name:'Host'},isOwner:false,isMember:true,
          members:[{id:'review-member',customerId:'review-member',isMe:true,customer:{id:'review-member',name:'QA'},items:[],readyAt:null}],items:[],total:0,itemCount:0}});
      }
      return route.fulfill({json:path==='/api/products'?products:path.endsWith('/profile')?{id:'review-member',name:'QA',email:'qa@example.test'}:[]});
    });
    await tab.emulateMedia({reducedMotion:'reduce'});
  };
  const other=await context.newPage();
  try{
    await install(page,'a');await install(other,'b');
    await page.goto('/?ui=v1');await other.goto('/?ui=v1');
    const mood=(tab:typeof page)=>tab.locator('.home-mood');
    const review=(tab:typeof page)=>mood(tab).getByRole('button',{name:'Đã xem giỏ, chọn lại'});
    await expect(review(page)).toBeVisible();await expect(review(other)).toBeVisible();
    const before=reads.get('b')??0;
    // A storage event belonging to a different owner must not resolve this room.
    await other.evaluate(()=>window.dispatchEvent(new StorageEvent('storage',{
      key:'dop.home-mood.v1:'+JSON.stringify('customer:another-owner')+':deferred:'+JSON.stringify('review-room'),newValue:null})));
    await expect(review(other)).toBeVisible();
    // A delayed removal event is not proof if the journal is present again.
    await other.evaluate(async key=>{
      window.dispatchEvent(new StorageEvent('storage',{key,newValue:null}));
      await navigator.locks.request('dop.home-mood.v1:'+JSON.stringify('customer:review-member'),()=>{});
    },key);
    await expect(review(other)).toBeVisible();
    expect(await other.evaluate(key=>localStorage.getItem(key),key)).not.toBeNull();
    // Use the rendered review button's DOM click in this two-tab fixture.
    // Bringing a background tab to foreground can detach the control while
    // its group snapshot revalidates; do not accidentally click it twice.
    await review(page).evaluate(el=>(el as HTMLButtonElement).click());
    await expect(mood(page).getByRole('button',{name:'Thêm 2 món'})).toBeEnabled();
    // The StorageEvent can arrive before tab A releases its lock. B queues a
    // read-only reconciliation and unlocks without another user click or PUT.
    await expect(mood(other).getByRole('button',{name:'Thêm 2 món'})).toBeEnabled();
    await expect.poll(()=>reads.get('b')??0).toBeGreaterThan(before);
    expect(writes).toBe(0);
    expect(await other.evaluate(key=>localStorage.getItem(key),key)).toBeNull();
  }finally{await other.close();}
});

test('H9-04 confirmed canonical default alias merge does not strand the second Mood item',async({page})=>{
  const milk={...products[0],price:10500,unit:'Hộp 180ml',units:[{...products[0].units![1],isDefault:true}]};
  const snack=products[1];
  const row=(p:Product,quantity:number,unitId='')=>({productId:p.id,quantity,unitId,unitMultiplier:1,unitPrice:p.price,availableUnitStock:10,product:{...p,active:true}});
  let cart=[row(milk,1,'')];const writes:{id:string;quantity:number;unitId:string;expectedQuantity:number}[]=[];
  await page.addInitScript(()=>localStorage.setItem('dop_customer_access_token','fixture-alias'));
  await page.route('**/api/**',route=>{
    const path=new URL(route.request().url()).pathname;
    if(path==='/api/products')return route.fulfill({json:[milk,snack]});
    if(path==='/api/commerce/cart')return route.fulfill({json:cart});
    if(path.includes('/commerce/cart/')&&route.request().method()==='PUT'){
      const id=decodeURIComponent(path.split('/').at(-1)!),body=route.request().postDataJSON();
      writes.push({id,...body});
      if(id===milk.id){
        // The server folds only the extra empty-unit alias into a successful
        // canonical default-unit PUT (CommerceController.set).
        const aliases=cart.filter(i=>i.productId===id&&!i.unitId).reduce((sum,i)=>sum+i.quantity,0);
        cart=cart.filter(i=>i.productId!==id);cart.push(row(milk,body.quantity+aliases,'single'));
      }else{cart=cart.filter(i=>i.productId!==id);cart.push(row(snack,body.quantity));}
      return route.fulfill({json:{ok:true}});
    }
    return route.fulfill({json:path.endsWith('/profile')?{id:'alias-owner',name:'QA',email:'qa@example.test'}:path.endsWith('/notifications')?{items:[],unreadCount:0}:[]});
  });
  await page.goto('/?ui=v1');
  const mood=page.locator('.home-mood'),button=mood.getByRole('button',{name:'Thêm 2 món'});
  await expect(button).toBeEnabled();await button.click();
  await expect(mood.getByText('Đã thêm 2 món vào giỏ.',{exact:true})).toBeVisible();
  expect(writes).toEqual([{id:milk.id,quantity:1,unitId:'single',expectedQuantity:0},{id:snack.id,quantity:1,unitId:'',expectedQuantity:0}]);
  expect(cart.map(({productId,quantity,unitId})=>({productId,quantity,unitId}))).toEqual([{productId:milk.id,quantity:2,unitId:'single'},{productId:snack.id,quantity:1,unitId:''}]);
});

{
const base:Product={id:'qa19-drink',name:'Nước QA19',price:10000,oldPrice:null,category:'drinks',badge:'',isNew:true,isFeatured:false,desc:'',unit:'Lon',brand:'DOP',origin:'',shelfLife:'',calories:'',sugar:'',sodium:'',protein:'',inventory:{quantity:20,availableQuantity:20},imagePath:null};
const drink={...base,units:[],active:true};
const snack={...base,id:'qa19-snack',name:'Snack QA19',category:'snacks',unit:'Gói',price:12000,units:[],active:true};
const unrelated={...snack,id:'qa19-unrelated',name:'Kẹo QA19',category:'candy',price:1000};
for(const group of [false,true])for(const scenario of [...['price','removed','unchanged'],...(group?['disabled','renamed','stock-zero']:[])])test((['disabled','renamed','stock-zero'].includes(scenario)?'H20':'H19')+' completed '+(group?'group':'personal')+' Mood reflects independently changed basket '+scenario,async({page})=>{
 await page.addInitScript(group=>{
  localStorage.setItem('dop_customer_access_token','qa19-owner');
  if(group)localStorage.setItem('dop_group_shopping_v1',JSON.stringify({code:'qa19',mode:'group',target:'qa19'}));
  const original=window.fetch.bind(window);
  window.fetch=(input,opts)=>{
   if(!new URL(input instanceof Request?input.url:String(input),location.href).pathname.endsWith(group?'/group-orders/qa19-group/events':'/commerce/notifications/events'))return original(input,opts);
   return Promise.resolve(new Response(new ReadableStream<Uint8Array>({start(c){(window as any).qa19Sync=()=>c.enqueue(new TextEncoder().encode('data: '+JSON.stringify({kind:group?'sync':'customer-cart'})+'\n\n'));}}),{headers:{'Content-Type':'text/event-stream'}}));
  };
 },group);
 let changed=false,cartReads=0,writes=0,nextRevision=0;
 const qty=new Map<string,number>();
 const current=(id:string)=>id===drink.id?{...drink,price:changed&&scenario==='price'?45000:10000,active:!(changed&&scenario==='disabled'),name:changed&&scenario==='renamed'?'Nước QA19 mới':drink.name,inventory:changed&&scenario==='stock-zero'?{quantity:0,availableQuantity:0}:drink.inventory}:id===snack.id?snack:unrelated;
 const cart=()=>[...qty].map(([id,quantity])=>({id,productId:id,unitId:'',unitName:current(id).unit,unitMultiplier:1,unitPrice:current(id).price,availableUnitStock:current(id).inventory!.availableQuantity,quantity,product:current(id)}));
 await page.route('**/api/**',async r=>{
  const path=new URL(r.request().url()).pathname;
  const method=r.request().method();
  if(path==='/api/products')return r.fulfill({json:[group&&['disabled','renamed','stock-zero'].includes(scenario)?drink:current(drink.id),snack,unrelated]});
  if(path==='/api/categories')return r.fulfill({json:[{id:'drinks',name:'Đồ uống'},{id:'snacks',name:'Snack'}]});
  if(path.endsWith('/profile'))return r.fulfill({json:{id:'qa19-owner',name:'QA',email:'qa@example.test'}});
  if(path.endsWith('/cart')){if(!group)cartReads++;return r.fulfill({json:group?[]:cart()});}
  const room=()=>({id:'qa19-group',inviteCode:'qa19',name:'Nhóm QA',status:'OPEN',revision:writes+(changed?1:0)+nextRevision,expiresAt:new Date(Date.now()+180000).toISOString(),isOwner:true,isMember:true,members:[{id:'qa19-member',customerId:'qa19-owner',isMe:true,customer:{id:'qa19-owner',name:'QA'},items:cart(),readyAt:null}],items:cart(),total:cart().reduce((sum,row)=>sum+row.quantity*row.unitPrice,0),itemCount:cart().length});
  if(path.endsWith('/invite/qa19')){cartReads++;return r.fulfill({json:room()});}
  if(method==='PUT'&&(path.includes('/commerce/cart/')||path.includes('/group-orders/qa19-group/items/'))){writes++; const id=decodeURIComponent(path.split('/').at(-1)!);qty.set(id,r.request().postDataJSON().quantity);return r.fulfill({json:group?room():{ok:true}});}
  return r.fulfill({json:[]});
 });
 await page.setViewportSize({width:390,height:844});await page.emulateMedia({reducedMotion:'reduce'});await page.goto('/?ui=v1');
 const mood=page.locator('#home-mood');
 await expect(mood.getByRole('button',{name:'Thêm 2 món'})).toBeEnabled();await mood.getByRole('button',{name:'Thêm 2 món'}).click();
 await expect(mood.getByText('Đã thêm 2 món vào giỏ.',{exact:true})).toBeVisible();
 await expect(mood.locator('.mood-total')).toHaveText('22.000đ');expect(writes).toBe(2);
 await expect.poll(()=>page.evaluate(()=>typeof (window as any).qa19Sync)).toBe('function');
 const initial=cartReads;
 changed=true;if(scenario==='removed')qty.delete(drink.id);
 if(scenario==='unchanged')qty.set(unrelated.id,1);
 await page.evaluate(()=>(window as any).qa19Sync());await expect.poll(()=>cartReads).toBeGreaterThan(initial);await page.waitForTimeout(1000);

 expect(writes).toBe(2);
 // Historical acknowledgement is valid; an unlabeled current estimate is not.
 if(scenario==='unchanged'){
   await expect(mood.locator('.mood-total')).toHaveText('22.000đ');
   await expect(mood.getByRole('link',{name:'Mở giỏ'})).toBeVisible();
   await expect(mood.locator('.mood-remaining')).toContainText('8.000đ');
   // The same destination can change unrelated items without invalidating the
   // historical successful pair; a subsequent relevant change must do so.
   const nextReads=cartReads;
   qty.delete(drink.id);nextRevision++;
   await page.evaluate(()=>(window as any).qa19Sync());
   await expect.poll(()=>cartReads).toBeGreaterThan(nextReads);
   await expect(mood.locator('.mood-total')).toHaveText('—');
   await expect(mood.getByRole('link',{name:'Kiểm tra giỏ'})).toBeVisible();
 }else{
   await expect(mood.locator('.mood-total')).toHaveText('—');
   await expect(mood.locator('.mood-notice')).toContainText('Đã thêm 2 món trước đó');
   await expect(mood.getByRole('progressbar')).toHaveCount(0);
   await expect(mood.getByRole('link',{name:'Kiểm tra giỏ'})).toBeVisible();
   await mood.getByRole('button',{name:'Chọn lại gợi ý'}).click();
   expect(writes).toBe(2); // explicit reselection does not replay the completed add
 }
 expect(writes).toBe(2);
 expect(await page.evaluate(()=>Object.keys(localStorage).filter(key=>key.startsWith('dop.home-mood.v1:')))).toEqual([]);
});

}
test('H19 completed guest Mood estimate changes after fresh catalogue',async({page})=>{
 const drink:Product={id:'qa19-drink',name:'Nước QA19',price:10000,oldPrice:null,category:'drinks',badge:'',isNew:true,isFeatured:false,desc:'',unit:'Lon',brand:'DOP',origin:'',shelfLife:'',calories:'',sugar:'',sodium:'',protein:'',inventory:{quantity:20,availableQuantity:20},imagePath:null,units:[]};
 const snack={...drink,id:'qa19-snack',name:'Snack QA19',category:'snacks',unit:'Gói',price:12000};
 let changed=false,reads=0;
 await page.route('**/api/**',r=>{
  const path=new URL(r.request().url()).pathname;
  if(path==='/api/products'){reads++;return r.fulfill({json:[{...drink,price:changed?45000:10000},snack]});}
  if(path==='/api/categories')return r.fulfill({json:[{id:'drinks',name:'Đồ uống'},{id:'snacks',name:'Snack'}]});
  return r.fulfill({json:[]});
 });
 await page.setViewportSize({width:390,height:844});await page.emulateMedia({reducedMotion:'reduce'});await page.goto('/?ui=v1');
 const mood=page.locator('#home-mood');
 await expect(mood.getByRole('button',{name:'Thêm 2 món'})).toBeEnabled();await mood.getByRole('button',{name:'Thêm 2 món'}).click();
 await expect(mood.getByText('Đã thêm 2 món vào giỏ.',{exact:true})).toBeVisible();await expect(mood.locator('.mood-total')).toHaveText('22.000đ');
 const before=reads;changed=true;await page.evaluate(()=>window.dispatchEvent(new Event('online')));
 await expect.poll(()=>reads).toBeGreaterThan(before);
 await page.waitForTimeout(1000);

 await expect(mood.locator('.mood-total')).toHaveText('—');
 await expect(mood.locator('.mood-notice')).toContainText('Đã thêm 2 món trước đó');
});
