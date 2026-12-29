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
 await page.getByRole('textbox',{name:'Tìm theo mã đơn hoặc sản phẩm'}).fill('history-001');
 await expect(page.getByRole('heading',{name:'#history-001'})).toBeVisible();
 if(version==='v1'){
   const active=page.locator('.customer26-order').filter({has:page.getByRole('heading',{name:'#history-001'})});
   await expect(active.locator('.customer216-inline-tracking')).toBeVisible();
 }
 expect(queries.some(q=>q.get('q')==='history-001')).toBeTruthy();
 // A no-match page must retain filters so users can recover without leaving.
 const search=page.getByRole('textbox',{name:'Tìm theo mã đơn hoặc sản phẩm'});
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
 await page.getByRole('textbox',{name:'Tìm theo mã đơn hoặc sản phẩm'}).fill('cancelled-target');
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
