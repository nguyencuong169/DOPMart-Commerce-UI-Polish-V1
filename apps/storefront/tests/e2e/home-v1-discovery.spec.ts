import { expect, test, type Page } from '@playwright/test';
import type { Product } from '../../src/types';

const product: Product={ id:'private-view',name:'Món đã xem',price:12000,oldPrice:null,category:'snacks',badge:'',
  isNew:true,isFeatured:false,desc:'',unit:'Gói',brand:'DOP',origin:'',shelfLife:'',calories:'',sugar:'',sodium:'',protein:'',
  inventory:{quantity:10},imagePath:null };

async function install(page:Page, waitForA?:Promise<void>) {
  await page.route('**/api/**',async route=>{
    const path=new URL(route.request().url()).pathname;
    const auth=route.request().headers()['authorization'];
    if(path==='/api/commerce/profile'){
      if(auth==='Bearer fixture-a'&&waitForA)await waitForA;
      return route.fulfill({json:{id:auth==='Bearer fixture-a'?'owner-a':'owner-b',name:auth==='Bearer fixture-a'?'A':'B',email:'fixture@example.test'}});
    }
    return route.fulfill({json:path==='/api/products'?[product]:path==='/api/categories'?[{id:'snacks',name:'Snack'}]:[]});
  });
  await page.emulateMedia({reducedMotion:'reduce'});
}

test('HOME-01 history remains hidden until owner is verified and cannot leak on a two-tab account change',async({page,context})=>{
  let release!:()=>void;
  const delayedProfile=new Promise<void>(resolve=>{release=resolve});
  await context.addInitScript(()=>{
    if(!localStorage.getItem('dop_customer_access_token'))localStorage.setItem('dop_customer_access_token','fixture-a');
  });
  await page.addInitScript(()=>{
    if(!sessionStorage.getItem('dop_v28_discovery'))sessionStorage.setItem('dop_v28_discovery',
      JSON.stringify({owner:'customer:owner-a',viewed:['private-view'],queries:['private query']}));
  });
  await install(page,delayedProfile);
  const profileRequested=page.waitForRequest(r=>r.url().endsWith('/commerce/profile'));
  await page.goto('/?ui=v1',{waitUntil:'domcontentloaded'});
  try {
    await profileRequested;
    await expect(page.locator('.commerce28-home-recent')).toHaveCount(0);
  } finally { release(); }
  await expect(page.locator('.commerce28-home-recent')).toBeVisible();
  await page.reload();
  await expect(page.locator('.commerce28-home-recent')).toBeVisible();
  const other=await context.newPage();
  await install(other);
  await other.goto('/?ui=v1');
  await expect(other.locator('.commerce28-home-recent')).toHaveCount(0);
  const switched=page.waitForEvent('framenavigated',frame=>frame===page.mainFrame());
  await other.evaluate(()=>localStorage.setItem('dop_customer_access_token','fixture-b'));
  await switched;
  await expect.poll(async()=>{try{return await page.evaluate(()=>JSON.parse(sessionStorage.getItem('dop_v28_discovery')||'{}').owner);}catch{return undefined;}}).toBe('customer:owner-b');
  await expect(page.locator('.commerce28-home-recent')).toHaveCount(0);
  expect(await page.evaluate(()=>JSON.parse(sessionStorage.getItem('dop_v28_discovery')||'{}'))).toMatchObject({owner:'customer:owner-b',viewed:[],queries:[]});
  await other.close();
});

test('HOME-01 clear viewed returns focus to main, retains guest search history and survives reload',async({page})=>{
  await page.addInitScript(()=>{
    if(!sessionStorage.getItem('dop_v28_discovery'))sessionStorage.setItem('dop_v28_discovery',JSON.stringify({owner:'guest',viewed:['private-view'],queries:['snack']}));
  });
  await install(page);
  await page.goto('/?ui=v1');
  const clear=page.getByRole('button',{name:'Xóa lịch sử xem'});
  await expect(clear).toBeVisible();
  await clear.press('Enter');
  await expect(page.locator('.commerce28-home-recent')).toHaveCount(0);
  await expect(page.locator('#storefront-view')).toBeFocused();
  await expect(page.getByText('Đã xóa lịch sử xem.',{exact:true})).toHaveCount(1);
  expect(await page.evaluate(()=>JSON.parse(sessionStorage.getItem('dop_v28_discovery')||'{}'))).toMatchObject({owner:'guest',viewed:[],queries:['snack']});
  await page.reload();
  await expect(page.locator('#new-shelf')).toBeVisible();
  await expect(page.locator('.commerce28-home-recent')).toHaveCount(0);
});

test('HOME-01 guest cart synchronizes exact quantity across two Home tabs and survives reload',async({page,context})=>{
  const other=await context.newPage();
  await install(page); await install(other);
  await page.setViewportSize({width:390,height:844});
  await other.setViewportSize({width:390,height:844});
  await page.goto('/?ui=v1'); await other.goto('/?ui=v1');
  const first=page.locator('#new-shelf .commerce-product-card').first(), second=other.locator('#new-shelf .commerce-product-card').first();
  await expect(first.locator('.cart-add-btn')).toBeEnabled();
  await expect(second.locator('.cart-add-btn')).toBeEnabled();
  await first.locator('.cart-add-btn').click();
  await expect(first.locator('.card-qty-value')).toHaveText('1');
  await expect(second.locator('.card-qty-value')).toHaveText('1');
  await second.locator('.card-qty-btn--plus').click();
  await expect(first.locator('.card-qty-value')).toHaveText('2');
  await page.reload();
  await expect(first.locator('.card-qty-value')).toHaveText('2');
  await other.close();
});

test('HOME-01 signed-in cart and favourite re-read canonical state after SSE signals across tabs',async({page,context})=>{
  let quantity=0,favorite=false;
  await context.addInitScript(()=>{
    localStorage.setItem('dop_customer_access_token','fixture-a');
    const original=window.fetch.bind(window);
    window.fetch=(input,opts)=>{
      if(!new URL(input instanceof Request?input.url:String(input),location.href).pathname.endsWith('/commerce/notifications/events'))return original(input,opts);
      return Promise.resolve(new Response(new ReadableStream<Uint8Array>({
        start(c){(window as Window & {homeSignal?:(kind:string)=>void}).homeSignal=kind=>c.enqueue(new TextEncoder().encode('data: '+JSON.stringify({kind})+'\n\n'));}
      }),{headers:{'Content-Type':'text/event-stream'}}));
    };
  });
  const mock=async (tab:Page)=>{
    await tab.route('**/api/**',route=>{
      const path=new URL(route.request().url()).pathname;
      if(path.endsWith('/commerce/cart/'+product.id)&&route.request().method()==='PUT'){
        const body=route.request().postDataJSON();
        expect(body.expectedQuantity).toBe(quantity);
        quantity=body.quantity;
        return route.fulfill({json:{ok:true}});
      }
      if(path.endsWith('/commerce/wishlist/'+product.id)&&['PUT','DELETE'].includes(route.request().method())){
        favorite=route.request().method()==='PUT';
        return route.fulfill({json:{ok:true}});
      }
      return route.fulfill({json:path==='/api/products'?[{...product,active:true}]:path==='/api/categories'?[{id:'snacks',name:'Snack'}]:
        path.endsWith('/profile')?{id:'owner-a',name:'A',email:'fixture@example.test'}:
        path.endsWith('/commerce/cart')?(quantity?[{productId:product.id,quantity,unitId:'',unitPrice:12000,unitMultiplier:1,availableUnitStock:10,product:{...product,active:true}}]:[]):
        path.endsWith('/commerce/wishlist')?(favorite?[{productId:product.id}]:[]):
        path.endsWith('/notifications')?{items:[],unreadCount:0}:[]});
    });
    await tab.emulateMedia({reducedMotion:'reduce'});
  };
  const other=await context.newPage();
  await mock(page); await mock(other);
  await page.goto('/?ui=v1'); await other.goto('/?ui=v1');
  const card=(tab:Page)=>tab.locator('#new-shelf .commerce-product-card').first();
  await expect(card(page).locator('.cart-add-btn')).toBeEnabled();
  await expect(card(other).locator('.cart-add-btn')).toBeEnabled();
  await expect.poll(()=>other.evaluate(()=>typeof (window as Window & {homeSignal?:()=>void}).homeSignal)).toBe('function');
  await card(page).locator('.cart-add-btn').click();
  await expect(card(page).locator('.card-qty-value')).toHaveText('1');
  await other.evaluate(()=>(window as Window & {homeSignal?:(kind:string)=>void}).homeSignal?.('customer-cart'));
  await expect(card(other).locator('.card-qty-value')).toHaveText('1');
  await card(page).locator('.wish-btn').click();
  await expect(card(page).locator('.wish-btn')).toHaveAttribute('aria-pressed','true');
  await other.evaluate(()=>(window as Window & {homeSignal?:(kind:string)=>void}).homeSignal?.('customer-wishlist'));
  await expect(card(other).locator('.wish-btn')).toHaveAttribute('aria-pressed','true');
  expect(quantity).toBe(1);
  await other.close();
});

for(const direction of ['cart-late','catalog-late'] as const)test('R3-04 Home keeps newer purchase fields: '+direction,async({page})=>{
  const old:Product={...product,id:'qa-observation',name:'Snack giá mới',price:12000,inventory:{quantity:10},
    units:[{id:'single',productId:'qa-observation',name:'Gói',price:12000,oldPrice:null,imagePath:null,multiplier:1,isDefault:true,sortOrder:0}]};
  const newer:Product={...old,price:20000,inventory:{quantity:1},units:[{...old.units![0]!,price:20000}]};
  await page.addInitScript(()=>{
    localStorage.setItem('dop_customer_access_token','fixture-observation');
    const original=window.fetch.bind(window);
    window.fetch=(input,opts)=>{
      if(!new URL(input instanceof Request?input.url:String(input),location.href).pathname.endsWith('/commerce/notifications/events'))return original(input,opts);
      return Promise.resolve(new Response(new ReadableStream<Uint8Array>({start(controller){
        (window as Window & {homeSignal?:()=>void}).homeSignal=()=>controller.enqueue(new TextEncoder().encode('data: {"kind":"customer-cart"}\n\n'));
      }}),{headers:{'Content-Type':'text/event-stream'}}));
    };
  });
  let hold=false,advanced=false,started!:()=>void,release!:()=>void,finished!:()=>void;
  const requestStarted=new Promise<void>(resolve=>{started=resolve});
  const requestRelease=new Promise<void>(resolve=>{release=resolve});
  const requestFinished=new Promise<void>(resolve=>{finished=resolve});
  const cartRow=(p:Product)=>[{productId:p.id,quantity:1,unitId:'single',unitMultiplier:1,
    unitPrice:p.units![0]!.price,availableUnitStock:p.inventory!.quantity,product:{...p,active:true}}];
  let writes=0;
  await page.route('**/api/**',async route=>{
    const path=new URL(route.request().url()).pathname;
    if(route.request().method()!=='GET'&&path.includes('/commerce/cart'))writes++;
    if(path==='/api/products'||path==='/api/commerce/cart'){
      const which=path==='/api/products'?'catalog':'cart';
      const delayed=hold&&direction===which+'-late';
      const p=advanced?newer:old;
      if(delayed){hold=false;started();await requestRelease;}
      await route.fulfill({json:which==='catalog'?[p]:cartRow(p)});
      if(delayed)finished();
      return;
    }
    return route.fulfill({json:path.endsWith('/profile')?{id:'observation-owner',name:'QA',email:'qa@example.test'}:[]});
  });
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto('/?ui=v1');
  const card=page.locator('#new-shelf .commerce-product-card').first();
  await expect(card.locator('.price-now')).toHaveText('12.000đ');
  await expect(card.locator('.card-qty-value')).toHaveText('1');
  await expect.poll(()=>page.evaluate(()=>typeof (window as Window & {homeSignal?:()=>void}).homeSignal)).toBe('function');
  const signal=()=>page.evaluate(()=>(window as Window & {homeSignal?:()=>void}).homeSignal?.());
  const refresh=()=>page.evaluate(()=>window.dispatchEvent(new Event('online')));
  try {
    hold=true;
    if(direction==='cart-late')await signal();else await refresh();
    await requestStarted;
    advanced=true;
    if(direction==='cart-late')await refresh();else await signal();
    // In catalog-late case the data may still show a loading shelf until the
    // held request resolves. Ensure the later cart response was actually sent.
    if(direction==='cart-late')await expect(card.locator('.price-now')).toHaveText('20.000đ');
    else await expect.poll(()=>page.evaluate(()=>performance.getEntriesByType('resource').filter(e=>e.name.endsWith('/api/commerce/cart')).length)).toBeGreaterThanOrEqual(2);
  } finally {release();}
  await requestFinished;
  await expect(card.locator('.price-now')).toHaveText('20.000đ');
  await expect(card.locator('.card-qty-value')).toHaveText('1');
  await expect(card.locator('.card-qty-btn--plus')).toBeDisabled();
  expect(writes).toBe(0);
});

async function signedHomeCartFixture(page:Page) {
  await page.addInitScript(()=>{
    localStorage.setItem('dop_customer_access_token','fixture-cart-home');
    const original=window.fetch.bind(window);
    window.fetch=(input,opts)=>{
      if(!new URL(input instanceof Request?input.url:String(input),location.href).pathname.endsWith('/commerce/notifications/events'))return original(input,opts);
      return Promise.resolve(new Response(new ReadableStream<Uint8Array>({start(controller){
        (window as Window & {homeSignal?:()=>void}).homeSignal=()=>controller.enqueue(new TextEncoder().encode('data: {"kind":"customer-cart"}\n\n'));
      }}),{headers:{'Content-Type':'text/event-stream'}}));
    };
  });
  const current={...product,isNew:true,inventory:{quantity:10,availableQuantity:10},active:true};
  const cartRow=(qty:number)=>({productId:current.id,quantity:qty,unitId:'',unitPrice:current.price,unitMultiplier:1,availableUnitStock:10,product:current});
  const state={rows:[cartRow(1)] as unknown[],reads:0,writes:0,fail:false};
  await page.route('**/api/**',route=>{
    const path=new URL(route.request().url()).pathname;
    if(path==='/api/commerce/cart'){
      state.reads++;return state.fail?route.fulfill({status:503,json:{}}):route.fulfill({json:state.rows});
    }
    if(path.includes('/commerce/cart/')&&route.request().method()==='PUT'){
      state.writes++;const body=route.request().postDataJSON();state.rows=body.quantity?[cartRow(body.quantity)]:[];
      return route.fulfill({json:{ok:true}});
    }
    return route.fulfill({json:path==='/api/products'?[current]:path.endsWith('/profile')?{id:'owner-a',name:'QA',email:'qa@example.test'}:path.endsWith('/notifications')?{items:[],unreadCount:0}:[]});
  });
  return {state,current,cartRow};
}
for(const width of [390,1440])test('H9-01 Home cart refreshes after lost SSE on resume without duplicate writes at '+width,async({page})=>{
  await page.setViewportSize({width,height:900});
  const {state,cartRow}=await signedHomeCartFixture(page);
  await page.goto('/?ui=v1');
  const card=page.locator('#new-shelf .commerce-product-card').first();
  await expect(card.locator('.card-qty-value')).toHaveText('1');
  const before=state.reads;state.rows=[cartRow(3)];
  await page.evaluate(()=>{window.dispatchEvent(new Event('focus'));window.dispatchEvent(new Event('online'));document.dispatchEvent(new Event('visibilitychange'));});
  await expect(card.locator('.card-qty-value')).toHaveText('3');
  expect(state.reads).toBe(before+1);expect(state.writes).toBe(0);
  state.rows=[cartRow(4)];await page.evaluate(()=>(window as Window & {homeSignal?:()=>void}).homeSignal?.());
  await expect(card.locator('.card-qty-value')).toHaveText('4');
  expect(state.writes).toBe(0);
});

for(const width of [390,1440])test('H9-02 cart failure disables Home purchase controls until explicit recovery at '+width,async({page})=>{
  await page.setViewportSize({width,height:900});
  const {state}=await signedHomeCartFixture(page);state.fail=true;state.rows=[];
  await page.goto('/?ui=v1');
  const card=page.locator('#new-shelf .commerce-product-card').first();
  const retry=page.locator('[data-home-cart-status]');
  await expect(retry.getByRole('button',{name:'Thử lại giỏ hàng'})).toBeVisible();
  await expect(card.locator('.cart-add-btn')).toBeDisabled();
  expect(state.writes).toBe(0);
  state.fail=false;await retry.getByRole('button',{name:'Thử lại giỏ hàng'}).click();
  await expect(retry).toHaveCount(0);
  await expect(card.locator('.cart-add-btn')).toBeEnabled();
  await card.locator('.cart-add-btn').click();
  await expect(card.locator('.card-qty-value')).toHaveText('1');
  expect(state.writes).toBe(1);
});

test('H9-03 cart snapshot errors do not overwrite healthy Home cart and catalog',async({page})=>{
  const {state,current,cartRow}=await signedHomeCartFixture(page);
  const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto('/?ui=v1');
  const card=page.locator('#new-shelf .commerce-product-card').first(),retry=page.locator('[data-home-cart-status]');
  await expect(card.locator('.card-qty-value')).toHaveText('1');
  await expect.poll(()=>page.evaluate(()=>typeof (window as Window & {homeSignal?:()=>void}).homeSignal)).toBe('function');
  for(const rows of [[{...cartRow(2),product:{...current,units:[null]}}],[{...cartRow(2),quantity:'2'}],[cartRow(2),cartRow(2)],[cartRow(2),{...cartRow(3),unitId:'bad',product:{...current,units:[null]}}]]){
    state.rows=rows;
    await page.evaluate(()=>(window as Window & {homeSignal?:()=>void}).homeSignal?.());
    await expect(retry).toBeVisible();
    await expect(card.locator('.card-qty-value')).toHaveText('1');
    await expect(card.locator('.card-qty-btn--plus')).toBeDisabled();
    state.rows=[cartRow(1)];await retry.getByRole('button',{name:'Thử lại giỏ hàng'}).click();
    await expect(retry).toHaveCount(0);
    await expect(card.locator('.card-qty-btn--plus')).toBeEnabled();
  }
  state.rows=[];await page.evaluate(()=>(window as Window & {homeSignal?:()=>void}).homeSignal?.());
  await expect(card.locator('.cart-add-btn')).toBeEnabled();
  expect(state.writes).toBe(0);expect(errors).toEqual([]);
});

test('H9-01 Home fallback poll is read-only and stops after leaving Home',async({page})=>{
  await page.clock.install();
  const {state,cartRow}=await signedHomeCartFixture(page);
  await page.goto('/?ui=v1');
  const card=page.locator('#new-shelf .commerce-product-card').first();
  await expect(card.locator('.card-qty-value')).toHaveText('1');
  const initial=state.reads;state.rows=[cartRow(2)];
  await page.clock.fastForward(26_000);
  // Coalescing timer is armed by the interval, so allow its own window.
  await page.clock.runFor(200);
  await expect(card.locator('.card-qty-value')).toHaveText('2');
  expect(state.reads).toBe(initial+1);expect(state.writes).toBe(0);
  await page.locator('#categories-bar').getByRole('button',{name:'Xem tất cả · DOP Catalog'}).click();
  await expect(page).toHaveURL(/\/products/);
  const left=state.reads;await page.clock.fastForward(26_000);await page.clock.runFor(200);
  expect(state.reads).toBe(left);expect(state.writes).toBe(0);
});

for(const width of [390,1440])test('H13 Home Deals excludes unavailable sale units immediately after newer cart observation at '+width,async({page})=>{
  await page.setViewportSize({width,height:900});
  await page.emulateMedia({reducedMotion:'reduce'});
  const deal:Product={...product,id:'deal-h13',name:'Món giảm nhiều',price:6000,oldPrice:12000,homeShelf:'sale',inventory:{quantity:10,availableQuantity:10},
    units:[{id:'pack',productId:'deal-h13',name:'Vỉ',price:6000,oldPrice:12000,imagePath:null,multiplier:2,isDefault:true,sortOrder:0}]};
  const other:Product={...deal,id:'deal-h13-b',name:'Món còn hàng',price:9000,units:[{...deal.units![0]!,id:'single',productId:'deal-h13-b',name:'Gói',price:9000,multiplier:1}]};
  let available=10,cartReads=0,writes=0;
  await page.addInitScript(()=>{
    localStorage.setItem('dop_customer_access_token','fixture-h13-deal');
    const original=window.fetch.bind(window);
    window.fetch=(input,opts)=>{
      if(!new URL(input instanceof Request?input.url:String(input),location.href).pathname.endsWith('/commerce/notifications/events'))return original(input,opts);
      return Promise.resolve(new Response(new ReadableStream<Uint8Array>({start(controller){
        (window as Window & {homeSignal?:()=>void}).homeSignal=()=>controller.enqueue(new TextEncoder().encode('data: {"kind":"customer-cart"}\n\n'));
      }}),{headers:{'Content-Type':'text/event-stream'}}));
    };
  });
  await page.route('**/api/**',route=>{
    const path=new URL(route.request().url()).pathname;
    if(route.request().method()!=='GET'&&path.includes('/commerce/cart'))writes++;
    if(path==='/api/products')return route.fulfill({json:[deal,other]});
    if(path==='/api/commerce/cart'){
      cartReads++;
      return route.fulfill({json:[{productId:deal.id,quantity:1,unitId:'pack',unitMultiplier:2,unitPrice:6000,availableUnitStock:Math.floor(available/2),product:{...deal,active:true,inventory:{quantity:available,availableQuantity:available}}}]});
    }
    return route.fulfill({json:path.endsWith('/profile')?{id:'h13-owner',name:'QA',email:'qa@example.test'}:path.endsWith('/notifications')?{items:[],unreadCount:0}:[]});
  });
  await page.goto('/?ui=v1');
  const headline=page.locator('#sale-shelf .home-band-copy');
  await expect(headline).toContainText('Giảm đến 50% hôm nay');
  await expect.poll(()=>page.evaluate(()=>typeof (window as Window & {homeSignal?:()=>void}).homeSignal)).toBe('function');
  for(const stock of [1,0,4]){
    available=stock;const before=cartReads;
    await page.evaluate(()=>(window as Window & {homeSignal?:()=>void}).homeSignal?.());
    await expect.poll(()=>cartReads).toBeGreaterThan(before);
    await expect(headline).toContainText(stock<2?'Giảm đến 25% hôm nay':'Giảm đến 50% hôm nay');
  }
  expect(writes).toBe(0);
});
