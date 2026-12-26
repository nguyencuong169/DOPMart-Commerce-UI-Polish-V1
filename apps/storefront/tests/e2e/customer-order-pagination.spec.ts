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
 if(process.env.ORDER_HISTORY_SHOTS) await page.screenshot({path:process.env.ORDER_HISTORY_SHOTS+'/'+version+'-'+page.viewportSize()?.width+'.png',fullPage:true,animations:'disabled'});
 await page.getByRole('button',{name:'Trang sau',exact:true}).click();
 await expect(page.getByRole('heading',{name:'#history-120'})).toBeVisible();
 await page.getByRole('textbox',{name:'Tìm theo mã đơn hoặc sản phẩm'}).fill('history-001');
 await expect(page.getByRole('heading',{name:'#history-001'})).toBeVisible();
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
