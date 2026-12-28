// Requires an explicit disposable, loopback Nest/PostgreSQL fixture. Never run on live inventory.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import pg from 'pg';
const {Client}=pg;
const root='http://127.0.0.1:3000/api';
assert.equal(new URL(process.env.DATABASE_URL).hostname,'127.0.0.1');
assert.match(new URL(process.env.DATABASE_URL).pathname,/^\/dopmart_qa_[a-z0-9_]+$/);
const db=new Client({connectionString:process.env.DATABASE_URL});
const line=(p,u)=>u?p+':'+u:p;
const review=q=>({expectedTotal:q.total,reviewToken:q.reviewToken});
const person={recipient:'Người nhận kiểm thử',phone:'0900000000',address:'Tầng 5, địa chỉ kiểm thử',payment:'cod'};
async function query(sql,args=[]){return (await db.query(sql,args)).rows;}
async function api(path,{method='GET',token,body,status}={}){
 const response=await fetch(root+path,{method,headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:body===undefined?undefined:JSON.stringify(body)});
 const data=await response.json();
 if(status!==undefined)assert.equal(response.status,status,path+' '+JSON.stringify(data));
 else assert.ok(response.ok,path+' '+JSON.stringify(data));
 return data;
}
async function account(label){
 const u={name:label,email:randomUUID()+'@example.test',password:'fixture-'+randomUUID()};
 const p=await api('/customer/register',{method:'POST',body:u});
 const {token}=await api('/customer/login',{method:'POST',body:u});
 return {id:p.id,token};
}
assert.equal(process.env.DOP_GROUP_PARITY_FIXTURE,'1','Use a fresh, disposable database only');
await db.connect();
try {
 const id='sku-04990',unit='unit-04990-can',pack='unit-04990-pack',path='/admin/inventory/receipts';
 const identity=(await query('select current_database() AS db, inet_server_addr()::text AS addr'))[0];
 assert.equal(identity.db,new URL(process.env.DATABASE_URL).pathname.slice(1));
 assert.match(identity.addr,/^127\.0\.0\.1/);
 const opening=Number(process.env.OPENING||0);
 // Normalize only this disposable demo inventory; no production connection.
 await query('update "Inventory" set quantity=$1,"reservedQuantity"=0 where "productId"=$2',[opening,id]);
 await query('update "Product" set "costPrice"=8000,"costKnown"=true where id=$1',[id]);
 const staff=(await api('/auth/login',{method:'POST',body:{email:process.env.DOP_QA_STAFF_EMAIL,password:process.env.DOP_QA_STAFF_PASSWORD}})).accessToken;
 const a=await account('QA hiệu chỉnh giá vốn');
 const admin=(url,method='GET',body,status)=>api(url,{token:staff,method,body,status});
 async function receipt(n,c){
  const d=await admin(path,'POST',{reference:randomUUID(),supplierName:'QA',items:[{productId:id,quantity:n,unitCost:c}]});
  return admin(path+'/'+d.id+'/confirm','POST',{expected:d});
 }
 let r=await receipt(100,10000);
 if(opening){
  // The prior release stored the exact basis without an explicit provenance flag.
  const basisId='receipt-cost-basis:'+r.items[0].id;
  const [saved]=await query('select action from "AuditLog" where id=$1',[basisId]);
  const basis=JSON.parse(saved.action.slice('STOCK_RECEIPT_COST_BASIS:'.length));delete basis.source;
  await query('update "AuditLog" set action=$1 where id=$2',['STOCK_RECEIPT_COST_BASIS:'+JSON.stringify(basis),basisId]);
 }
 const url=path+'/'+r.id;
 const avg=c=>Math.round((opening*8000+100*c)/(100+opening));
 const state=async()=> (await query('select quantity,"reservedQuantity","costPrice",price from "Inventory" i join "Product" p on p.id=i."productId" where p.id=$1',[id]))[0];
 const item=async oid=>(await query('select id,quantity,"unitMultiplier","unitPrice","unitCostAtSale" from "OrderItem" where "orderId"=$1',[oid]))[0];
 const ledger=()=>query('select "orderItemId","previousCost","correctedCost",amount from "OrderCostAdjustment" order by "createdAt",id');
 const movements=()=>query('select id,delta from "StockMovement" where "productId"=$1 order by id',[id]);
 const change=(oid,status,expected)=>admin('/admin/orders/'+oid,'PATCH',{status},expected);
 async function buy(n,u=unit,complete=true){
  await api('/commerce/cart/'+encodeURIComponent(id),{method:'PUT',token:a.token,body:{unitId:u,quantity:n}});
  const productIds=[line(id,u)],opts={method:'POST',token:a.token};
  const q=await api('/commerce/quote',{...opts,body:{productIds}});
  const o=await api('/commerce/checkout',{...opts,body:{...person,...review(q),key:randomUUID(),productIds}});
  if(complete) for(const status of ['confirmed','shipping','completed'])await change(o.id,status);
  return o.id;
 }
 const fromTime=new Date(Date.now()-86400000).toISOString();
 const toTime=new Date(Date.now()+86400000).toISOString();
 const report=()=>admin('/admin/reports/revenue?'+new URLSearchParams({from:fromTime,to:toTime,format:'workbook-data'}));
 const dashboard=()=>admin('/admin/dashboard?'+new URLSearchParams({from:fromTime,to:toTime,chartFrom:fromTime,chartTo:toTime}));
 const body=(c,mode='INVOICE_CORRECTION')=>({expected:r,supplierName:'QA',reason:'Nhập sai giá',mode,items:[{productId:id,unitCost:c}]});
 const preview=p=>admin(url+'/cost-preview','POST',p);
 const patch=(p,v,status)=>admin(url+'/cost','PATCH',{...p,previewToken:v?.token},status);
 const old=await buy(30),oldItem=await item(old);
 assert.equal(oldItem.unitCostAtSale,avg(10000));
 if(process.env.DOP_RECEIPT_UI_FIXTURE==='1'){
   console.log(JSON.stringify({receiptId:r.id,reference:r.reference,orderId:old}));
 } else {
 const oldReport=await report(),physical=await state(),originalMoves=await movements();
 // Preview is read-only and old clients cannot invoke the invoice mode blindly.
 let p=body(12000),v=await preview(p);
 assert.equal(v.eligible,true,JSON.stringify(v));
 assert.equal(v.items[0].soldQuantity,30);
 assert.equal(v.items[0].stockQuantity,opening+70);
 const delta=30*(avg(12000)-avg(10000));
 assert.equal(v.cogsAdjustment,String(delta));
 assert.equal(v.profitAdjustment,String(-delta));
 assert.equal(v.items[0].inventoryDelta,String((opening+70)*(avg(12000)-avg(10000))));
 assert.deepEqual(await report(),oldReport);assert.deepEqual(await state(),physical);assert.deepEqual(await ledger(),[]);
 await patch(p,null,409);
 await api(url+'/cost-preview',{method:'POST',body:p,status:401});
 if(process.env.DOP_QA_WAREHOUSE_PASSWORD){
  const wh=(await api('/auth/login',{method:'POST',body:{email:'warehouse@demo.example',password:process.env.DOP_QA_WAREHOUSE_PASSWORD}})).accessToken;
  await api(url+'/cost-preview',{method:'POST',token:wh,body:p,status:403});
  await api(url+'/cost',{method:'PATCH',token:wh,body:{...p,previewToken:v.token},status:403});
  await api(url+'/cost-adjustments',{token:wh,status:403});
 }
 // Reservation and stale evidence guards.
 const pending=await buy(1,unit,false);
 const heldPreview=await preview(p);
 assert.equal(heldPreview.eligible,false);assert.match(heldPreview.items[0].blockedReason,/giữ/);
 await patch(p,heldPreview,409);await patch(p,v,409);
 await change(pending,'cancelled');assert.deepEqual(await movements(),originalMoves);
 v=await preview(p);r=await patch(p,v);
 assert.equal((await state()).costPrice,avg(12000));assert.equal((await state()).quantity,opening+70);
 assert.deepEqual(await item(old),oldItem);assert.deepEqual(await movements(),originalMoves);
 let out=await report(),row=out.rows.find(o=>o.id===old),before=oldReport.rows.find(o=>o.id===old);
 assert.equal(row.originalCogs,before.cogs);assert.equal(row.costAdjustment,delta);
 assert.equal(row.cogs,before.cogs+delta);assert.equal(row.grossProfit,before.grossProfit-delta);assert.equal(row.total,before.total);
 assert.equal(out.summary.completedOrderCogs,oldReport.summary.completedOrderCogs+delta);
 assert.equal(out.summary.completedOrderNetProfit,oldReport.summary.completedOrderNetProfit-delta);
 assert.equal(out.summary.completedOrderCostAdjustment,delta);
 const stats=await dashboard();
 for(const [metric,value] of Object.entries(out.summary)) assert.equal(stats[metric],value,metric);
 assert.equal(stats.dailyCompletedOrders.length,out.total);
 assert.equal(stats.dailyCompletedOrders.reduce((sum,row)=>sum+row.netMerchandiseRevenue,0),
   out.summary.completedOrderNetMerchandiseRevenue);
 assert.equal(out.summary.completedOrderNetMerchandiseRevenue,oldReport.summary.completedOrderNetMerchandiseRevenue);
 assert.equal(out.summary.completedOrderOriginalCogs+delta,out.summary.completedOrderCogs);
 console.log('PASS dashboard, daily orders and workbook totals match after invoice correction');
 const csv=await admin('/admin/reports/revenue?'+new URLSearchParams({from:new Date(Date.now()-86400000).toISOString(),to:new Date(Date.now()+86400000).toISOString(),format:'csv'}));
 assert.match(csv.csv,/Điều chỉnh giá vốn/);
 assert.equal((await ledger()).length,1);await patch(p,v,409);
 // Mixed unit sale + repeat/change back; no cumulative drift or duplicate postings.
 const fresh=await buy(2,pack);const freshItem=await item(fresh);
 assert.equal(freshItem.unitCostAtSale,avg(12000)*6);
 let currentReport=await report();
 p=body(9000);v=await preview(p);
 assert.equal(v.eligible,true);assert.equal(v.items[0].soldQuantity,42);
 assert.equal(v.cogsAdjustment,String(42*(avg(9000)-avg(12000))));
 r=await patch(p,v);
 assert.deepEqual(await item(old),oldItem);assert.deepEqual(await item(fresh),freshItem);
 out=await report();assert.equal(out.summary.completedOrderCogs,currentReport.summary.completedOrderCogs+Number(v.cogsAdjustment));
 p=body(12000);v=await preview(p);r=await patch(p,v);
 out=await report();assert.equal(out.summary.completedOrderCogs,currentReport.summary.completedOrderCogs);
 // Current-only changes preserve adjusted historical results.
 p=body(11000,'CURRENT_ONLY');v=await preview(p);
 assert.equal(v.cogsAdjustment,'0');assert.equal(v.profitAdjustment,'0');
 const count=(await ledger()).length,currentMoves=await movements();
 r=await patch(p,v);assert.deepEqual(await report(),out);assert.equal((await ledger()).length,count);assert.deepEqual(await movements(),currentMoves);
 const history=await admin(url+'/cost-adjustments');assert.equal(history.length,count);assert.equal(history[0].reason,'Nhập sai giá');assert.ok(history[0].staffName);
 const audit=await query('select action from "AuditLog" where action like $1',['STOCK_RECEIPT_CORRECT_COST:'+r.id+':%']);
 assert.equal(audit.length,4);
 // Sale posted after preview makes the proposed adjustment stale.
 p=body(13000);v=await preview(p);const newer=await buy(1);await patch(p,v,409);
 v=await preview(p);assert.equal(v.items[0].soldQuantity,43);r=await patch(p,v);
 if(!opening) {
  // The correction puts the original 30 cans below cost. Freight is not profit.
  const lossReport=await report(),loss=lossReport.rows.find(o=>o.id===old);
  assert.equal(loss.cogs,30*13000);
  assert.equal(loss.grossProfit,loss.netMerchandiseRevenue-loss.cogs);
  assert.ok(loss.grossProfit<0);
  assert.equal((await dashboard()).completedOrderNetProfit,
    lossReport.summary.completedOrderNetMerchandiseRevenue-lossReport.summary.completedOrderCogs);
  console.log('PASS corrected sale below cost, gross profit='+loss.grossProfit);
  await buy(29);await buy(28);assert.equal((await state()).quantity,0);
  p=body(12500);v=await preview(p);assert.equal(v.eligible,true);assert.equal(v.items[0].soldQuantity,100);assert.equal(v.items[0].inventoryDelta,'0');
  r=await patch(p,v);assert.equal((await state()).quantity,0);
 }
 // Two independent reviewed writes from the same receipt snapshot cannot both post.
 const competing=[body(12600),body(12700)];
 const previews=await Promise.all(competing.map(preview));
 const responses=await Promise.all(competing.map((payload,i)=>fetch(root+url+'/cost',{
  method:'PATCH',headers:{Authorization:'Bearer '+staff,'Content-Type':'application/json'},
  body:JSON.stringify({...payload,previewToken:previews[i].token})})));
 assert.equal(responses.filter(x=>x.ok).length,1);
 assert.equal(responses.filter(x=>x.status===409).length,1);
 r=await responses.find(x=>x.ok).json();
 const next=await receipt(5,14000);await admin(url+'/cost-preview','POST',body(13500),409);
 // Manual stock-out cannot be attributed to an actual sold order.
 await admin('/admin/inventory/'+id+'/movements','POST',{delta:-1,reason:'Hàng hỏng QA'});
 const uncertain={expected:next,supplierName:'QA',reason:'Đối soát thủ công',mode:'INVOICE_CORRECTION',items:[{productId:id,unitCost:14500}]};
 const uncertainPreview=await admin(path+'/'+next.id+'/cost-preview','POST',uncertain);
 assert.equal(uncertainPreview.eligible,false);assert.match(uncertainPreview.items[0].blockedReason,/ngoài giao hàng/);
 await admin(path+'/'+next.id+'/cost','PATCH',{...uncertain,previewToken:uncertainPreview.token},409);
 // A real combo delivery is reconciled through its component snapshots, not list prices.
 const comboReceipt=await receipt(10,14000);
 const comboId='combo-demo-deadline',comboKey='combo:'+comboId;
 await query('update "Combo" set "dailyHours"=NULL,"startDate"=NULL,"endDate"=NULL where id=$1',[comboId]);
 await api('/commerce/cart/'+encodeURIComponent(comboKey),{method:'PUT',token:a.token,body:{unitId:'',quantity:1}});
 const opts={method:'POST',token:a.token};
 const cq=await api('/commerce/quote',{...opts,body:{productIds:[comboKey]}});
 const co=await api('/commerce/checkout',{...opts,body:{...person,...review(cq),key:randomUUID(),productIds:[comboKey]}});
 for(const status of ['confirmed','shipping','completed'])await change(co.id,status);
 const comboLines=await query('select * from "OrderItem" where "orderId"=$1 order by id',[co.id]);
 const comboSaved=await query('select * from "OrderCombo" where "orderId"=$1',[co.id]);
 const component=comboLines.find(i=>i.productId===id);assert.ok(component);
 const comboPayload={expected:comboReceipt,supplierName:'QA',reason:'Hiệu chỉnh hàng trong combo',mode:'INVOICE_CORRECTION',items:[{productId:id,unitCost:15000}]};
 const comboUrl=path+'/'+comboReceipt.id,comboPreview=await admin(comboUrl+'/cost-preview','POST',comboPayload);
 assert.equal(comboPreview.eligible,true,JSON.stringify(comboPreview));
 assert.equal(comboPreview.items[0].soldQuantity,component.quantity*component.unitMultiplier);
 assert.equal(Number(comboPreview.cogsAdjustment),(comboPreview.items[0].newCost*component.unitMultiplier-component.unitCostAtSale)*component.quantity);
 const comboReportBefore=(await report()).rows.find(o=>o.id===co.id);
 await admin(comboUrl+'/cost','PATCH',{...comboPayload,previewToken:comboPreview.token});
 const comboReportAfter=(await report()).rows.find(o=>o.id===co.id);
 assert.equal(comboReportAfter.cogs,comboReportBefore.cogs+Number(comboPreview.cogsAdjustment));
 assert.equal(comboReportAfter.total,comboReportBefore.total);
 assert.deepEqual(await query('select * from "OrderItem" where "orderId"=$1 order by id',[co.id]),comboLines);
 assert.deepEqual(await query('select * from "OrderCombo" where "orderId"=$1',[co.id]),comboSaved);
 const skuPeriod=new URLSearchParams({from:new Date(Date.now()-86400000).toISOString(),to:new Date(Date.now()+86400000).toISOString(),format:'workbook-data'});
 const sku=await admin('/admin/reports/sku?'+skuPeriod),revenue=await report();
 assert.equal(sku.summary.net,String(revenue.summary.completedOrderNetMerchandiseRevenue));
 assert.equal(sku.summary.cost,String(revenue.summary.completedOrderCogs));
 assert.equal(sku.summary.profit,String(revenue.summary.completedOrderNetProfit));
 const skuRow=sku.rows.find(x=>x.productId===id);assert.ok(skuRow);assert.ok(BigInt(skuRow.quantity)>=30n);
 skuPeriod.delete('format');
 const skuLines=await admin('/admin/reports/sku/'+id+'?'+skuPeriod),comboLine=skuLines.rows.find(x=>x.orderId===co.id);
 assert.ok(comboLine);assert.equal(comboLine.sourceComboId,comboId);assert.equal(comboLine.quantity,String(component.quantity*component.unitMultiplier));
 assert.equal(comboLine.net,String(component.unitPrice*component.quantity));assert.equal(comboLine.adjustments[0].receiptId,comboReceipt.id);
 assert.equal(comboLine.adjustment,comboPreview.cogsAdjustment);
 if(process.env.DOP_QA_WAREHOUSE_PASSWORD){const wh=(await api('/auth/login',{method:'POST',body:{email:'warehouse@demo.example',password:process.env.DOP_QA_WAREHOUSE_PASSWORD}})).accessToken;await api('/admin/reports/sku?'+skuPeriod,{token:wh,status:403});await api('/admin/reports/sku/'+id+'?'+skuPeriod,{token:wh,status:403});}
 console.log('PASS SKU totals match legacy financial report; pack/component quantity, adjustment provenance and permissions');
 console.log('PASS combo component cost correction + immutable offer and order');
 assert.deepEqual(await item(old),oldItem);assert.deepEqual(await item(fresh),freshItem);
 assert.ok(newer);
 // Sell with an unknown cost, leaving all earlier sale snapshots intact.
 await query('update "Product" set "costKnown"=false where id=$1',[id]);
 const unknown=await buy(1),incomplete=await report();
 assert.equal((await item(unknown)).unitCostAtSale,null);
 const missing=incomplete.rows.find(o=>o.id===unknown);
 assert.equal(missing.cogs,null);assert.equal(missing.grossProfit,null);
 for(const summary of [incomplete.summary,await dashboard()]){
  assert.equal(summary.completedOrderCostComplete,false);
  assert.equal(summary.completedOrderCogs,null);
  assert.equal(summary.completedOrderNetProfit,null);
  assert.equal(summary.completedOrderNetMerchandiseRevenue,
    revenue.summary.completedOrderNetMerchandiseRevenue+missing.netMerchandiseRevenue);
 }
 console.log('PASS missing cost preserves revenue and leaves COGS and profit unknown');
 console.log('PASS invoice correction: preview, holds/stale guards, original snapshots, report/CSV, multi-unit, repeated adjustment, current-only, audit, later receipt guard, opening='+opening);
 }
} finally {await db.end();}
