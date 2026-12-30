import { expect, test } from '@playwright/test';

for(const version of ['v1','v2','v3']) test(version+': bounded history reaches older orders, filters globally, and opens exact deep links', async ({page})=>{
 const rows=Array.from({length:125},(_,i)=>({
   id:'history-'+String(i+1).padStart(3,'0'),
   checkoutKey:'key-'+(i+1), createdAt:new Date(Date.UTC(2025,0,i+1)).toISOString(),
   status:i===0?'pending':'completed', total:15000,subtotal:15000,recipient:'QA',phone:'0900000000',address:'QA',payment:'cod',
   items:[{productId:'sku',productNameAtSale:i===0?'Sản phẩm đặc biệt':'Sản phẩm khác',quantity:1,unitPrice:15000}]
 }));
 const queries:URLSearchParams[]=[];
 await page.addInitScript(()=>localStorage.setItem('dop_customer_access_token','fixture-history'));
 await page.route('**/api/**',async route=>{
   const u=new URL(route.request().url());
   let json:unknown=[];
   if(u.pathname==='/api/commerce/profile')json={id:'qa',name:'QA',email:'qa@example.test',phone:'0900000000'};
   if(u.pathname==='/api/commerce/orders'){
     queries.push(u.searchParams);
     const id=u.searchParams.get('id'),q=u.searchParams.get('q')?.toLowerCase()??'',status=u.searchParams.get('status')??'all';
     const filtered=rows.filter(r=>(!id||r.id===id)&&(!q||r.id.includes(q)||r.items[0]!.productNameAtSale.toLowerCase().includes(q))&&(status==='all'||(status==='active'?r.status==='pending':r.status===status)));
     if(u.searchParams.get('sort')!=='old')filtered.reverse();
     const n=Number(u.searchParams.get('page')??1),limit=Number(u.searchParams.get('limit')??20);
     const items=filtered.slice((n-1)*limit,n*limit);
     json=u.searchParams.get('meta')==='1'?{items,total:filtered.length,counts:{all:125,pending:1,active:1,completed:124,delivered:124},activeCount:1}:items;
   }
   await route.fulfill({json});
 });
 await page.goto('/orders?ui='+version);
 await expect(page.getByText('Trang 1 / 25',{exact:true})).toBeVisible();
 await expect(page.getByRole('heading',{name:'#history-125'})).toBeVisible();
 if(version==='v1'){
   const card=page.locator('.customer26-order').filter({has:page.getByRole('heading',{name:'#history-125'})});
   await expect(card.locator('time')).toHaveText('07:00 05/05/2025');
   await expect(card.locator('time')).toHaveAttribute('datetime',rows[124]!.createdAt);
   await expect(card.locator('.customer26-status')).toHaveText('Đã giao');
   const note=card.locator('.customer212-order-status-note');
   if(page.viewportSize()!.width<768){
     await expect(note).toBeHidden();
     if(page.viewportSize()!.width===320 && page.viewportSize()!.height===568){
       const dock=await page.locator('.mobile-bnav').boundingBox();
       const action=await card.getByRole('button',{name:'Mua lại',exact:true}).boundingBox();
       expect(action!.y+action!.height).toBeLessThanOrEqual(dock!.y+1);
       expect(action!.height).toBeGreaterThanOrEqual(44);
     }
   }else await expect(note).toBeVisible();
 }
 if(process.env.ORDER_HISTORY_SHOTS) await page.screenshot({path:process.env.ORDER_HISTORY_SHOTS+'/'+version+'-'+page.viewportSize()?.width+'.png',fullPage:true,animations:'disabled'});
 await page.getByRole('button',{name:'Trang sau',exact:true}).click();
 await expect(page.getByRole('heading',{name:'#history-120'})).toBeVisible();
 await page.getByRole(version==='v1'?'searchbox':'textbox',{name:'Tìm theo mã đơn hoặc sản phẩm'}).fill('history-001');
 await expect(page.getByRole('heading',{name:'#history-001'})).toBeVisible();
 if(version==='v1'){
   const active=page.locator('.customer26-order').filter({has:page.getByRole('heading',{name:'#history-001'})});
   await expect(active.locator('.customer216-inline-tracking')).toBeVisible();
 }
 expect(queries.some(q=>q.get('q')==='history-001')).toBeTruthy();
 // A no-match page must retain filters so users can recover without leaving.
 const search=page.getByRole(version==='v1'?'searchbox':'textbox',{name:'Tìm theo mã đơn hoặc sản phẩm'});
 await search.fill('no matching order');
 await expect(page.getByText('Không tìm thấy đơn hàng',{exact:true})).toBeVisible();
 await expect(search).toBeVisible();
 await search.fill('history-001');
 await expect(page.getByRole('heading',{name:'#history-001'})).toBeVisible();
 await page.goto('/orders?ui='+version+'&order=history-002');
 await expect(page.getByRole('heading',{name:'#history-002'})).toBeVisible();
 expect(queries.some(q=>q.get('id')==='history-002')).toBeTruthy();
 expect(queries.every(q=>Number(q.get('limit')??20)<=20)).toBeTruthy();
});

test('V1 late second page cannot replace a newer cancelled-order search',async({page})=>{
 const row=(id:string,status='completed')=>({id,createdAt:'2026-12-24T08:00:00Z',status,total:15000,subtotal:15000,payment:'cod',items:[{productId:'sku',productNameAtSale:'QA',quantity:1,unitPrice:15000}]});
 const response=(items:ReturnType<typeof row>[],total=items.length)=>({items,total,counts:{all:10,completed:9,cancelled:1,active:0,delivered:9},activeCount:0});
 let release!:()=>void, started!:()=>void;
 const delayed=new Promise<void>(resolve=>release=resolve);
 const requested=new Promise<void>(resolve=>started=resolve);
 await page.addInitScript(()=>localStorage.setItem('dop_customer_access_token','fixture-history-race'));
 await page.route('**/api/**',async route=>{
  const u=new URL(route.request().url());
  if(u.pathname==='/api/commerce/profile')return route.fulfill({json:{id:'qa',name:'QA',email:'qa@example.test'}});
  if(u.pathname==='/api/commerce/orders'){
   if(u.searchParams.get('page')==='2'){
    started();await delayed;
    return route.fulfill({json:response([row('late-page')],10)});
   }
   if(u.searchParams.get('q')==='cancelled-target')return route.fulfill({json:response([row('cancelled-target','cancelled')])});
   return route.fulfill({json:response([row('initial-row')],10)});
  }
  return route.fulfill({json:[]});
 });
 await page.goto('/orders?ui=v1');
 await expect(page.getByRole('heading',{name:'#initial-row'})).toBeVisible();
 await page.getByRole('button',{name:'Trang sau',exact:true}).click();
 await requested;
 await page.getByRole('searchbox',{name:'Tìm theo mã đơn hoặc sản phẩm'}).fill('cancelled-target');
 await expect(page.getByRole('heading',{name:'#cancelled-target'})).toBeVisible();
 await expect(page.getByText('Đã hủy',{exact:true}).first()).toBeVisible();
 const cancelled=page.locator('.customer26-order').filter({has:page.getByRole('heading',{name:'#cancelled-target'})});
 const cancelledNote=cancelled.locator('.customer212-order-status-note');
 if(page.viewportSize()!.width<768)await expect(cancelledNote).toBeHidden();
 else await expect(cancelledNote).toBeVisible();
 const lateResponse=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/commerce/orders'&&new URL(r.url()).searchParams.get('page')==='2');
 release();
 await lateResponse;
 await page.evaluate(()=>new Promise<void>(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
 await expect(page.getByRole('heading',{name:'#late-page'})).toHaveCount(0);
 await expect(page.getByRole('heading',{name:'#cancelled-target'})).toBeVisible();
});

for(const width of [320,390,1440])test(`V1 compact order reference keeps full copy, search and deep link at ${width}px`, async({page})=>{
 const id='c0ef5f3d-9e4e-4663-8497-4cc8ea24a51a';
 const otherId='aaabbbcc-dddd-4444-8888-ffffea24a51a';
 const sharedSuffix='ea24a51a';
 const rows=[id,otherId,'history-001'].map((code,i)=>({id:code,createdAt:new Date(Date.UTC(2026,11,24-i,8)).toISOString(),status:'pending',total:100000+i*1000,subtotal:100000+i*1000,payment:'cod',items:[{productId:'sku',productNameAtSale:'QA '+i,quantity:1,unitPrice:100000+i*1000}]}));
 const queries:URLSearchParams[]=[];
 await page.setViewportSize({width,height:width===320?568:900});
 await page.addInitScript(()=>localStorage.setItem('dop_customer_access_token','fixture-history-refs'));
 await page.route('**/api/**',async route=>{
   const u=new URL(route.request().url());
   if(u.pathname==='/api/commerce/profile')return route.fulfill({json:{id:'qa',name:'QA',email:'qa@example.test'}});
   if(u.pathname==='/api/commerce/orders'){
     queries.push(u.searchParams);const exact=u.searchParams.get('id'),query=u.searchParams.get('q')?.toLowerCase()??'';
     const items=rows.filter(r=>(!exact||r.id===exact)&&(!query||r.id.toLowerCase().includes(query)));
     return route.fulfill({json:u.searchParams.get('meta')==='1'?{items,total:items.length,counts:{all:3,pending:3,active:3},activeCount:3}:items});
   }
   return route.fulfill({json:[]});
 });
 await page.goto('/orders?ui=v1');
 const heading=page.getByRole('heading',{name:'#'+id,exact:true});
 await expect(heading).toHaveText('#…'+sharedSuffix);
 await expect(heading).toHaveAttribute('title',id);
 await expect(page.getByRole('heading',{name:'#history-001',exact:true})).toHaveText('#history-001');
 expect(await heading.evaluate(el=>{
   // Heading now includes a decorative icon; measure only the reference text,
   // retaining the exact one-line requirement for the actual code.
   const range=document.createRange();range.selectNodeContents(el.querySelector('.dop-task-heading-label')??el);
   return range.getClientRects().length;
 })).toBe(1);
 const copy=page.getByRole('button',{name:'Sao chép mã đơn '+id,exact:true});
 const box=await copy.boundingBox();
 // Chromium can expose subpixel float roundoff (43.99994 for 44px).
 expect(Math.round(box!.width*100)/100).toBeGreaterThanOrEqual(44);expect(Math.round(box!.height*100)/100).toBeGreaterThanOrEqual(44);
 await page.evaluate(()=>Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:(code:string)=>{sessionStorage.setItem('qa_order_copy',code);return Promise.resolve();}}}));
 await copy.click();
 expect(await page.evaluate(()=>sessionStorage.getItem('qa_order_copy'))).toBe(id);
 await page.evaluate(()=>Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:()=>Promise.reject(new Error('clipboard denied'))}}));
 await copy.click();
 await expect(heading).toHaveText('#'+id);
 await page.evaluate(()=>Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:(code:string)=>{sessionStorage.setItem('qa_order_copy',code);return Promise.resolve();}}}));
 await copy.click();await expect(heading).toHaveText('#…'+sharedSuffix);
 const search=page.getByRole('searchbox',{name:'Tìm theo mã đơn hoặc sản phẩm'});
 await search.fill('#…'+sharedSuffix);
 await expect(page.getByRole('heading',{name:'#history-001',exact:true})).toHaveCount(0);
 await expect(page.getByRole('heading',{name:'#'+otherId,exact:true})).toBeVisible();
 expect(queries.some(q=>q.get('q')===sharedSuffix)).toBeTruthy();
 await search.fill(id);
 await expect(page.getByRole('heading',{name:'#'+otherId,exact:true})).toHaveCount(0);
 expect(queries.some(q=>q.get('q')===id)).toBeTruthy();
 await page.goto('/orders?ui=v1&order='+id);
 await expect(heading).toHaveText('#…'+sharedSuffix);
 await expect(page.getByRole('region',{name:'Chi tiết đơn '+id,exact:true})).toBeVisible();
 expect(queries.some(q=>q.get('id')===id)).toBeTruthy();
 await expect(page.getByRole('heading',{name:'#'+otherId,exact:true})).toHaveCount(0);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBeTruthy();
 if(process.env.ORDER_HISTORY_SHOTS) await page.screenshot({path:process.env.ORDER_HISTORY_SHOTS+'/order-ref-'+width+'.png',fullPage:true,animations:'disabled'});
});
