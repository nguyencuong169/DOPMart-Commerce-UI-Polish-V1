// Real browser financial journey. Mutations go through the UI and API;
// intercepted responses deliberately lose the acknowledgement, never mock success.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {Client} from 'pg';
import {chromium} from 'playwright';
import {expect as playwrightExpect} from '@playwright/test';

assert.equal(process.env.DOP_GUEST_FIXTURE,'1');
const url=new URL(process.env.DATABASE_URL);
assert.equal(url.protocol,'postgresql:');
assert.equal(url.hostname,'127.0.0.1');
assert.match(url.pathname,/^\/dopmart_qa_guest_[a-z0-9_]+$/);
assert.equal(url.search,'');
assert.equal(process.env.DOP_GUEST_API,'http://127.0.0.1:3000/api');
const api=process.env.DOP_GUEST_API, site='http://127.0.0.1:5173', admin='http://127.0.0.1:5174';
const db=new Client({connectionString:url.href});
const expect=playwrightExpect.configure({timeout:15000});
const one=async(sql,params=[]) => (await db.query(sql,params)).rows[0];
const planId='gift-settings-qa-plan', price=280000, face=300000;
const email=()=>randomUUID()+'@example.test';
const purchaseRows=id=>db.query('SELECT * FROM "PrepaidPurchase" WHERE "buyerCustomerId"=$1',[id]).then(r=>r.rows);
const stock=()=>one('SELECT quantity, "reservedQuantity" FROM "Inventory" WHERE "productId"=\'GUEST-QA\'');
const cardRow=id=>one('SELECT * FROM "PrepaidCard" WHERE "purchaseId"=$1',[id]);
const ledger=id=>db.query('SELECT kind,amount,"orderId" FROM "PrepaidEntry" WHERE "cardId"=$1 ORDER BY "createdAt",id',[id]).then(r=>r.rows);
const response=async(page,path,method,action)=>{
  const [r]=await Promise.all([page.waitForResponse(r=>new URL(r.url()).pathname===path&&r.request().method()===method),action()]);
  assert.ok(r.ok(),method+' '+path+' status '+r.status());return r.json();
};
const token=page=>page.evaluate(()=>localStorage.getItem('dop_customer_access_token'));
const get=async(page,path,staff=false)=>{
  const auth=staff?await page.evaluate(()=>localStorage.getItem('dopmart_access')):await token(page);
  const r=await page.request.get(api+path,{headers:{Authorization:'Bearer '+auth}});
  assert.ok(r.ok(),path+' status '+r.status());return r.json();
};
async function register(page,mail,fromLink=false){
  if(!fromLink)await page.goto(site+'/register?ui=v1');
  await page.locator('#auth-name').fill('Khách Gift QA');
  await page.locator('#auth-contact').fill(mail);
  await page.locator('#auth-pass').fill('QA-browser-0101!safe');
  await response(page,'/api/customer/register','POST',()=>page.locator('#login-view .v1-login-card').getByRole('button',{name:'Tạo tài khoản',exact:true}).click());
  await expect.poll(()=>token(page)).toBeTruthy();
  return (await one('SELECT id FROM "Customer" WHERE email=$1',[mail])).id;
}
async function loseOnce(page,path){
  const commits=[];
  await page.route('**'+path,async route=>{
    assert.equal(route.request().method(),'POST');
    const r=await route.fetch();assert.ok(r.ok(),path+' status '+r.status());
    commits.push(await r.json());await route.abort('failed');
  },{times:1});
  return commits;
}
const money=n=>n.toLocaleString('vi-VN')+'đ';
let browser;
await db.connect();
try {
  const marker=await one('SELECT current_database() AS name, (SELECT count(*)::int FROM "Staff" WHERE id=\'qa-staff\' AND email=$1) AS staff',[process.env.DOP_GUEST_STAFF_EMAIL]);
  assert.equal(marker.name,url.pathname.slice(1));assert.equal(marker.staff,1);
  const fixtureProduct=await fetch(api+'/products/GUEST-QA');
  assert.equal(fixtureProduct.status,200);
  assert.equal((await fixtureProduct.json()).id,'GUEST-QA','API must expose the disposable fixture');
  await db.query('INSERT INTO "PrepaidPlan"(id,name,"faceValue",price) VALUES($1,$2,$3,$4) ON CONFLICT(id) DO NOTHING',[planId,'Thẻ QA tài chính 300K',face,price]);
  assert.deepEqual(await one('SELECT "faceValue",price,active FROM "PrepaidPlan" WHERE id=$1',[planId]),{faceValue:face,price,active:true});
  // Dedicated fixture-only voucher, so the UI must switch rather than stack.
  await db.query('INSERT INTO "Promotion"(id,code,kind,value,active) VALUES($1,$2,\'percent\',10,true)',['gift-browser-voucher','GIFTQA10']);
  browser=await chromium.launch({headless:true,executablePath:process.env.DOP_GUEST_CHROMIUM});
  const buyer=await browser.newContext({viewport:{width:1440,height:900},reducedMotion:'reduce'});
  await buyer.grantPermissions(['clipboard-read','clipboard-write'],{origin:site});
  const recipient=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce'});
  const staff=await browser.newPage({viewport:{width:1440,height:900}});
  const p=await buyer.newPage(), q=await recipient.newPage();
  const bid=await register(p,email());
  await staff.goto(admin+'/login');await staff.locator('input[type=email]').fill(process.env.DOP_GUEST_STAFF_EMAIL);
  await staff.locator('input[type=password]').fill(process.env.DOP_GUEST_STAFF_PASSWORD);
  await staff.locator('button[type=submit]').click();await staff.waitForURL(admin+'/');
  const summaryBefore=(await get(staff,'/admin/prepaid',true)).summary;
  const from=new Date(Date.now()-86400000).toISOString(), to=new Date(Date.now()+86400000).toISOString();
  const reportPath='/admin/reports/revenue?from='+encodeURIComponent(from)+'&to='+encodeURIComponent(to);
  const financeBefore=await get(staff,reportPath,true);
  await p.goto(site+'/prepaid?ui=v1&plan='+planId+'&for=gift');
  await expect(p.locator('.prepaid-v1-summary-total b')).toHaveText(money(price));
  await expect(p.getByRole('radio',{name:'Gửi tặng',exact:true})).toBeChecked();
  let writes=0;p.on('request',r=>{if(r.url().endsWith('/commerce/prepaid/purchases')&&r.method()==='POST')writes++});
  const buys=await loseOnce(p,'/api/commerce/prepaid/purchases');
  await p.getByRole('button',{name:/^Tạo yêu cầu/}).click();
  await expect.poll(async()=> (await purchaseRows(bid)).length).toBe(1);
  const [purchase]=await purchaseRows(bid);
  const pending=p.locator('#prepaid-purchase-'+purchase.id);
  await expect(pending).toContainText('Chờ xác nhận thanh toán');
  assert.equal(buys.length,1);assert.equal(writes,1);
  assert.equal(purchase.status,'PENDING');assert.equal(purchase.price,price);assert.equal(purchase.faceValue,face);
  assert.equal(await cardRow(purchase.id),undefined);
  await expect(p.getByRole('button',{name:'Gửi quà',exact:true})).toHaveCount(0);
  await p.reload();await expect(pending).toBeVisible();assert.equal(writes,1);
  console.log('PASS purchase: exact price, one POST despite lost response/reload, no credit before reconciliation');

  await staff.goto(admin+'/prepaid?purchase='+purchase.id);
  const row=staff.locator('#prepaid-admin-purchase-'+purchase.id);
  await row.getByRole('button',{name:'Đối soát',exact:true}).click();
  const dialog=staff.getByRole('dialog',{name:'Xác nhận đã nhận tiền'});
  await expect(dialog).toContainText(/280\.000\s*[đ₫]/);
  const reference=('QA-'+randomUUID()).toUpperCase();
  await dialog.locator('#prepaid-payment-ref').fill(reference);
  await dialog.getByRole('checkbox').check();
  const confirmPath='/api/admin/prepaid/purchases/'+purchase.id+'/confirm';
  const pendingDto=await get(staff,'/admin/prepaid/purchases/'+purchase.id,true);
  await staff.route('**'+confirmPath,route=>route.fulfill({status:200,json:pendingDto}),{times:1});
  await dialog.getByRole('button',{name:'Xác nhận và phát hành'}).click();
  await expect(dialog).toContainText('Yêu cầu vẫn chờ nhận tiền.');
  assert.equal((await purchaseRows(bid))[0].status,'PENDING');
  assert.equal(await cardRow(purchase.id),undefined);
  await expect(dialog.getByRole('checkbox')).not.toBeChecked();
  // A structurally plausible success for another request is not this payment,
  // and a foreign readback must leave the confirm action locked.
  await dialog.getByRole('checkbox').check();
  const foreign={...pendingDto,id:'different-purchase',status:'CONFIRMED',paymentReference:reference,confirmedAt:new Date().toISOString()};
  await staff.route('**'+confirmPath,route=>route.fulfill({status:200,json:foreign}),{times:1});
  const detailPath='/api/admin/prepaid/purchases/'+purchase.id;
  await staff.route('**'+detailPath,route=>route.fulfill({status:200,json:foreign}),{times:1});
  await dialog.getByRole('button',{name:'Xác nhận và phát hành'}).click();
  await expect(dialog.getByRole('button',{name:'Kiểm tra lại trạng thái'})).toBeVisible();
  await expect(dialog.getByRole('button',{name:'Xác nhận và phát hành'})).toBeDisabled();
  assert.equal(await cardRow(purchase.id),undefined);
  await dialog.getByRole('button',{name:'Kiểm tra lại trạng thái'}).click();
  await expect(dialog).toContainText('Yêu cầu vẫn chờ nhận tiền.');
  await expect(dialog.getByRole('checkbox')).not.toBeChecked();
  await dialog.getByRole('checkbox').check();
  const confirmations=await loseOnce(staff,confirmPath);
  await dialog.getByRole('button',{name:'Xác nhận và phát hành'}).click();
  await expect(dialog).toHaveCount(0);
  assert.equal(confirmations.length,1);
  await expect.poll(async()=> (await cardRow(purchase.id))?.balance).toBe(face);
  const issued=await cardRow(purchase.id);assert.equal(issued.ownerCustomerId,null);
  assert.equal((await purchaseRows(bid))[0].paymentReference,reference);
  const release=(await get(staff,'/admin/prepaid',true)).summary;
  assert.equal(release.cashCollected-summaryBefore.cashCollected,price);
  assert.equal(release.faceValueIssued-summaryBefore.faceValueIssued,face);
  await p.bringToFront();await expect(p.getByRole('button',{name:'Gửi quà',exact:true})).toBeVisible();
  await p.getByRole('button',{name:'Gửi quà',exact:true}).click();
  const link=await p.getByLabel('Liên kết nhận quà').inputValue(), code=await p.getByLabel('Mã nhận quà',{exact:true}).inputValue();
  assert.match(link,/\/prepaid#claim=/);assert.ok(link.endsWith(code));assert.notEqual(code,reference);
  assert.ok(!(await staff.locator('body').innerText()).includes(code));
  const share=p.locator('#prepaid-gift-'+purchase.id);
  await share.getByRole('button',{name:'Sao chép mã nhận'}).click();
  await expect(share.getByRole('status')).toContainText('Đã sao chép mã nhận quà');
  assert.equal(await p.evaluate(()=>navigator.clipboard.readText()),code);
  await share.getByRole('button',{name:'Sao chép liên kết'}).click();
  await expect(share.getByRole('status')).toContainText('Đã sao chép liên kết nhận quà');
  assert.equal(await p.evaluate(()=>navigator.clipboard.readText()),link);
  console.log('PASS Admin reconciliation: rejects stale/foreign success, locks foreign readback, one real issuance with lost response, cash vs face value and signed gift link');

  await q.goto(link);await q.getByRole('link',{name:'Tạo tài khoản để nhận thẻ'}).click();
  assert.ok(!q.url().includes(code));
  const rid=await register(q,email(),true);
  await expect(q.getByRole('button',{name:'Nhận thẻ vào tài khoản này'})).toBeEnabled();
  const claims=await loseOnce(q,'/api/commerce/prepaid/claim');
  await q.getByRole('button',{name:'Nhận thẻ vào tài khoản này'}).click();
  await expect.poll(async()=> (await cardRow(purchase.id)).ownerCustomerId).toBe(rid);
  await expect(q.getByText('Thẻ đã được lưu vào tài khoản của bạn.')).toBeVisible();
  assert.equal(claims.length,1);
  // The gift's signed credential cannot be consumed by a second account.
  const denied=await p.request.post(api+'/commerce/prepaid/claim',{headers:{Authorization:'Bearer '+await token(p)},data:{code}});
  assert.ok([400,403,404,409].includes(denied.status()),'already claimed gift must not issue a second card');
  assert.equal((await cardRow(purchase.id)).ownerCustomerId,rid);
  assert.equal((await ledger(issued.id)).filter(l=>l.kind==='ISSUE').length,1);
  assert.equal((await get(p,'/commerce/prepaid')).cards.length,0);
  await q.goto(site+'/account/prepaid?card='+issued.id);
  const owned=q.locator('#prepaid-card-'+issued.id);
  await expect(owned).toContainText(money(face));
  const peer=await recipient.newPage();await peer.goto(site+'/account/prepaid?card='+issued.id);
  await expect(peer.locator('#prepaid-card-'+issued.id)).toContainText(money(face));
  console.log('PASS recipient registration from gift link, lost claim response, correct owner and second tab');

  const initialStock=await stock();
  await q.bringToFront();await q.goto(site+'/product?id=GUEST-QA&ui=v1');
  await q.locator('.pdp25-actions').getByRole('button',{name:'Thêm vào giỏ',exact:true}).click();
  await expect(q.locator('.pdp25-actions').getByRole('group',{name:'Số lượng trong giỏ'}).getByRole('status')).toHaveText('1');
  await q.locator('a[href="/cart"]:visible').first().click();await q.getByRole('button',{name:/^Thanh toán/}).click();
  await expect(q).toHaveURL(/\/checkout/);
  await q.locator('#chk-name').fill('Khách Gift QA');await q.locator('#chk-phone').fill('0900000001');await q.locator('#chk-street').fill('Tầng 14, bàn QA');
  const gift=q.getByRole('radio',{name:'Dùng số dư Thẻ DOP Mart'});
  if(!await gift.isVisible()){await q.locator('#checkout-payment-panel-toggle').click();}
  await expect(gift).toBeChecked();
  await expect(q.locator('.purchase-rail-amount strong')).toHaveText('0đ');
  const cod=q.getByRole('radio',{name:'COD và voucher'});
  await cod.check();
  // The authoritative quote can reveal a voucher recommendation and open
  // the disclosure itself. Wait for that read before toggling its panel.
  await expect(cod).toBeEnabled();
  const voucherToggle=q.locator('#checkout-voucher-panel-toggle'), voucherInput=q.locator('#checkout-voucher');
  await expect(async()=>{
    if(!await voucherInput.isVisible() && await voucherToggle.getAttribute('aria-expanded')==='false')
      await voucherToggle.click();
    await expect(voucherInput).toBeVisible({timeout:1500});
  }).toPass({timeout:10000});
  await voucherInput.fill('GIFTQA10');await voucherInput.press('Enter');
  await expect(q.locator('.purchase-rail-amount strong')).toHaveText('10.800đ');
  await gift.check();await expect(q.locator('.purchase-rail-amount strong')).toHaveText('0đ');
  let orderWrites=0;q.on('request',r=>{if(r.url().endsWith('/commerce/checkout')&&r.method()==='POST')orderWrites++});
  const orders=await loseOnce(q,'/api/commerce/checkout');
  await q.getByRole('button',{name:'Xác nhận đặt hàng',exact:true}).click();
  await expect.poll(()=>orders.length).toBe(1);
  const o=orders[0];assert.equal(o.total,12000);assert.equal(o.prepaidAmount,12000);assert.equal(o.amountDue,0);assert.equal(o.discount,0);
  await q.reload();await expect(q).toHaveURL(/\/orders.*created=1/);assert.equal(orderWrites,1);
  await expect(q.getByRole('region',{name:'Xác nhận đơn hàng'})).toContainText('Không thu COD');
  await q.getByRole('button',{name:'Xem chi tiết đơn',exact:true}).click();
  await expect(q.locator('#order-detail-'+o.id)).toContainText(money(12000));
  await peer.bringToFront();await expect(peer.locator('#prepaid-card-'+issued.id)).toContainText(money(face-12000));
  assert.equal((await cardRow(purchase.id)).balance,face-12000);
  assert.deepEqual((await ledger(issued.id)).filter(l=>l.kind==='DEBIT'&&l.orderId===o.id),[{kind:'DEBIT',amount:-12000,orderId:o.id}]);
  assert.deepEqual(await stock(),{quantity:initialStock.quantity,reservedQuantity:initialStock.reservedQuantity+1});
  console.log('PASS checkout: voucher vs Gift exclusive, zero COD, lost response one order/debit, second tab balance');

  await staff.goto(admin+'/orders?order='+o.id);
  const panel=staff.locator('.pos-right-panel');
  await expect(panel).toContainText('Đã trả bằng thẻ');
  await expect(panel).toContainText(money(12000));
  await expect(panel).toContainText('CÒN THU');
  await panel.getByRole('button',{name:'Hủy đơn',exact:true}).click();
  const cancel=staff.getByRole('dialog').filter({has:staff.locator('.order-confirm-summary')});
  await expect(cancel).toContainText(o.id);
  await response(staff,'/api/admin/orders/'+o.id,'PATCH',()=>cancel.getByRole('button',{name:'Hủy đơn',exact:true}).click());
  await expect.poll(async()=> (await cardRow(purchase.id)).balance).toBe(face);
  await peer.bringToFront();await expect(peer.locator('#prepaid-card-'+issued.id)).toContainText(money(face));
  assert.equal((await one('SELECT status,total,"prepaidAmount" FROM "Order" WHERE id=$1',[o.id])).status,'cancelled');
  const entries=await ledger(issued.id);
  assert.deepEqual(entries.filter(l=>l.kind==='REFUND'&&l.orderId===o.id),[{kind:'REFUND',amount:12000,orderId:o.id}]);
  assert.deepEqual(await stock(),initialStock);
  await peer.locator('#prepaid-card-'+issued.id+' summary').click();
  await expect(peer.locator('#prepaid-card-'+issued.id)).toContainText(/Hoàn|hoàn/);
  const after=(await get(staff,'/admin/prepaid',true)).summary;
  assert.equal(after.cashCollected-summaryBefore.cashCollected,price);
  assert.equal(after.faceValueIssued-summaryBefore.faceValueIssued,face);
  assert.equal(after.unspent-summaryBefore.unspent,face);
  console.log('PASS cancel/refund: one refund, ledger UI and exact balance, Admin cash collected vs face value');
  const financeAfterCancel=await get(staff,reportPath,true);
  assert.equal(financeAfterCancel.summary.completedOrderRevenue,financeBefore.summary.completedOrderRevenue);
  await q.bringToFront();await q.goto(site+'/product?id=GUEST-QA&ui=v1');
  await q.locator('.pdp25-actions').getByRole('button',{name:'Thêm vào giỏ',exact:true}).click();
  await expect(q.locator('.pdp25-actions').getByRole('group',{name:'Số lượng trong giỏ'}).getByRole('status')).toHaveText('1');
  await q.locator('a[href="/cart"]:visible').first().click();await q.getByRole('button',{name:/^Thanh toán/}).click();
  await q.locator('#chk-name').fill('Khách Gift QA');await q.locator('#chk-phone').fill('0900000001');await q.locator('#chk-street').fill('Tầng 14, bàn QA');
  await expect(q.locator('.purchase-rail-amount strong')).toHaveText('0đ');
  const delivered=await response(q,'/api/commerce/checkout','POST',()=>q.getByRole('button',{name:'Xác nhận đặt hàng',exact:true}).click());
  assert.equal(delivered.prepaidAmount,12000);assert.equal(delivered.amountDue,0);
  await staff.bringToFront();await staff.goto(admin+'/orders?order='+delivered.id);
  for(const label of ['Xác nhận đơn','Chuyển sang đang giao','Xác nhận đã giao']){
    const action=panel.getByRole('button',{name:label,exact:true});
    await expect(action).toBeEnabled();
    let commit=action;
    if(label!=='Xác nhận đơn'){
      await action.click();const review=staff.getByRole('dialog').filter({has:staff.locator('.order-confirm-summary')});
      await expect(review).toContainText(delivered.id);commit=review.getByRole('button',{name:label,exact:true});
    }
    await response(staff,'/api/admin/orders/'+delivered.id,'PATCH',()=>commit.click());
    await expect(action).toHaveCount(0);
  }
  assert.equal((await one('SELECT status FROM "Order" WHERE id=$1',[delivered.id])).status,'completed');
  assert.deepEqual(await stock(),{quantity:initialStock.quantity-1,reservedQuantity:initialStock.reservedQuantity});
  const financeAfter=await get(staff,reportPath,true);
  assert.equal(financeAfter.summary.completedOrderRevenue-financeBefore.summary.completedOrderRevenue,12000);
  assert.equal(financeAfter.summary.completedOrders-financeBefore.summary.completedOrders,1);
  const settled=(await get(staff,'/admin/prepaid',true)).summary;
  assert.equal(settled.cashCollected-summaryBefore.cashCollected,price);
  assert.equal(settled.unspent-summaryBefore.unspent,face-12000);
  await peer.bringToFront();await expect(peer.locator('#prepaid-card-'+issued.id)).toContainText(money(face-12000));
  console.log('PASS delivered order: revenue 12,000, COD 0, no double recognition of card sale, remaining balance 288,000');
  // The next checkout starts with a reviewed 288K balance, then another
  // independent basket spends 12K while the final POST is in flight.
  const buyerToken=await token(q);
  const call=async(path,method='GET',data,auth=buyerToken)=>{
    const res=await fetch(api+path,{method,headers:{'Content-Type':'application/json',...(auth?{Authorization:'Bearer '+auth}:{})},...(data===undefined?{}:{body:JSON.stringify(data)})});
    assert.ok(res.ok,method+' '+path+' status '+res.status);return res.json();
  };
  const sellerCredentials={name:'Quầy Gift QA',email:email(),password:'QA-browser-0101!safe'};
  const seller=await call('/customer/register','POST',sellerCredentials,null);
  const sellerToken=(await call('/customer/login','POST',sellerCredentials,null)).token;
  // Only test fixture setup: a real linked shop, a discounted DOP item and
  // a separate regular SKU for the competing authorized purchase.
  await db.query('UPDATE "PartnerStore" SET "ownerCustomerId"=$1 WHERE id=$2',[seller.id,'fixture-partner']);
  await db.query('UPDATE "Product" SET "oldPrice"=15000 WHERE id=$1',['GUEST-OTHER']);
  await db.query(`INSERT INTO "ProductUnit"(id,"productId",name,price,"oldPrice","isDefault")
    VALUES('gift-other-unit','GUEST-OTHER','Lon',12000,15000,true),
          ('gift-partner-unit','GUEST-PARTNER-QA','Lon',12000,NULL,true)
    ON CONFLICT("productId",name) DO UPDATE SET price=EXCLUDED.price,"oldPrice"=EXCLUDED."oldPrice","isDefault"=true`);
  await db.query(`INSERT INTO "Product"(id,name,unit,brand,origin,"shelfLife",calories,sugar,sodium,protein,category,badge,"desc",price,"costKnown","costPrice","imagePath")
    SELECT 'GIFTQA-RACE','Món QA tranh chấp',unit,brand,origin,"shelfLife",calories,sugar,sodium,protein,category,badge,"desc",price,"costKnown","costPrice","imagePath" FROM "Product" WHERE id='GUEST-QA'`);
  await db.query(`INSERT INTO "ProductUnit"(id,"productId",name,price,"isDefault") VALUES('gift-race-unit','GIFTQA-RACE','Lon',12000,true)`);
  await db.query(`INSERT INTO "Inventory"("productId",quantity,"updatedAt") VALUES('GIFTQA-RACE',10,now())`);
  assert.equal((await call('/products/GUEST-PARTNER-QA','GET',undefined,null)).partnerStore.selfFulfilled,true);
  const otherUnit=(await one('SELECT id FROM "ProductUnit" WHERE "productId"=$1 AND name=$2',['GUEST-OTHER','Lon'])).id;
  const partnerUnit=(await one('SELECT id FROM "ProductUnit" WHERE "productId"=$1 AND name=$2',['GUEST-PARTNER-QA','Lon'])).id;
  const items=[['GUEST-QA','guest-unit',25,'Red Bull 250ml'],['GUEST-OTHER',otherUnit,1,'Món chưa chọn'],
    ['GUEST-PARTNER-QA',partnerUnit,1,'Món liên kết'],['GIFTQA-RACE','gift-race-unit',1,'Món QA tranh chấp']];
  for(const [productId,unitId,quantity] of items)await call('/commerce/cart/'+productId,'PUT',{unitId,quantity});
  await q.bringToFront();await q.goto(site+'/cart?ui=v1');
  for(const [,,,name] of items){
    const check=q.getByRole('checkbox',{name:'Chọn '+name,exact:true});
    if(name==='Món QA tranh chấp')await check.uncheck();else await check.check();
  }
  await q.getByRole('button',{name:/^Thanh toán/}).click();
  await q.locator('#chk-name').fill('Khách Gift QA');await q.locator('#chk-phone').fill('0900000001');await q.locator('#chk-street').fill('Tầng 14, bàn QA');
  await expect(q.locator('.purchase-rail-amount strong')).toHaveText('36.000đ');
  const mixedIds=items.slice(0,3).map(([id,unit])=>id+':'+unit);
  const raceIds=['GIFTQA-RACE:gift-race-unit'];
  const original=await call('/commerce/quote','POST',{productIds:mixedIds,usePrepaid:true});
  assert.equal(original.total,324000);assert.equal(original.amountDue,36000);assert.equal(original.prepaid.applied,288000);
  // A selected-only discounted + linked basket may not spend this discounted card.
  const excluded=await call('/commerce/quote','POST',{productIds:mixedIds.slice(1),usePrepaid:true});
  assert.equal(excluded.total,24000);assert.equal(excluded.prepaid.applied,0);assert.equal(excluded.amountDue,24000);
  const competing=await call('/commerce/quote','POST',{productIds:raceIds,usePrepaid:true});
  assert.equal(competing.prepaid.applied,12000);assert.equal(competing.amountDue,0);
  const orderCount=Number((await one('SELECT count(*) AS n FROM "Order" WHERE "customerId"=$1',[rid])).n);
  const initialMixedStock=await stock();
  let competingOrder, rejectedStatus, reviewedBody;
  await q.route('**/api/commerce/checkout',async route=>{
    reviewedBody=route.request().postDataJSON();
    assert.deepEqual(reviewedBody.productIds.slice().sort(),mixedIds.slice().sort());
    assert.equal(reviewedBody.expectedPrepaidAmount,288000);assert.equal(reviewedBody.expectedAmountDue,36000);
    competingOrder=await call('/commerce/checkout','POST',{key:randomUUID(),recipient:'Khách Gift QA',phone:'0900000001',
      address:'Tầng 14, bàn QA',payment:'cod',productIds:raceIds,usePrepaid:true,expectedTotal:competing.total,
      expectedPrepaidAmount:competing.prepaid.applied,expectedAmountDue:competing.amountDue,reviewToken:competing.reviewToken});
    const real=await route.fetch();rejectedStatus=real.status();await route.fulfill({response:real});
  },{times:1});
  const submitMixed=q.getByRole('button',{name:'Xác nhận đặt hàng',exact:true});
  await submitMixed.click();
  await expect(q.locator('#checkout-price-review')).toContainText('36.000đ');
  await expect(q.locator('#checkout-price-review')).toContainText('48.000đ');
  await expect(q.locator('.purchase-rail-amount strong')).toHaveText('48.000đ');
  assert.equal(rejectedStatus,409);assert.ok(competingOrder);
  assert.equal((await cardRow(purchase.id)).balance,276000);
  assert.equal(Number((await one('SELECT count(*) AS n FROM "Order" WHERE "customerId"=$1',[rid])).n),orderCount+1);
  assert.deepEqual(await stock(),initialMixedStock);
  console.log('PASS stale reviewed balance: competing 12K debit, first checkout rejected without order/stock change, UI requires explicit 36K → 48K review');

  await q.getByRole('button',{name:'Đã xem lại tổng tiền',exact:true}).click();
  assert.equal(Number((await one('SELECT count(*) AS n FROM "Order" WHERE "customerId"=$1',[rid])).n),orderCount+1);
  const mixed=await response(q,'/api/commerce/checkout','POST',()=>submitMixed.click());
  assert.equal(mixed.total,324000);assert.equal(mixed.prepaidAmount,276000);assert.equal(mixed.amountDue,48000);assert.equal(mixed.discount,0);
  assert.equal(mixed.sellerOrders.length,2);
  const sellerPart=mixed.sellerOrders.find(row=>row.partnerStoreId==='fixture-partner');
  assert.equal(sellerPart.total,12000);
  const dopPart=await get(staff,'/admin/orders/'+mixed.id,true);
  assert.equal(dopPart.total,312000);assert.equal(dopPart.prepaidAmount,276000);assert.equal(dopPart.amountDue,36000);
  assert.deepEqual((await ledger(issued.id)).filter(l=>l.kind==='DEBIT'&&l.orderId===mixed.id),[{kind:'DEBIT',amount:-276000,orderId:mixed.id}]);
  assert.deepEqual(await stock(),{quantity:initialMixedStock.quantity,reservedQuantity:initialMixedStock.reservedQuantity+25});
  await expect(q).toHaveURL(/orders.*created=1/);
  await expect(q.getByRole('region',{name:'Xác nhận đơn hàng'})).toContainText('48.000đ');
  await peer.bringToFront();
  await expect(peer.locator('.prepaid-wallet-balance strong')).toHaveText('0đ');
  await expect(peer.locator('#prepaid-card-'+issued.id)).toHaveCount(0);
  await peer.getByRole('button',{name:'Kết thúc',exact:true}).click();
  await expect(peer.locator('#prepaid-card-'+issued.id)).toHaveAttribute('data-status','USED');
  assert.equal((await cardRow(purchase.id)).balance,0);
  const walletHistory=await get(q,'/commerce/prepaid/cards/'+issued.id);
  assert.equal(walletHistory.card.balance,0);
  assert.equal(walletHistory.entries.find(entry=>entry.orderId===mixed.id&&entry.kind==='DEBIT').balanceAfter,0);
  console.log('PASS mixed checkout: discounted and seller lines not funded by Gift; split COD 36K DOP + 12K seller, exhausted balance and ledger visible across tabs');

  // A newly opened checkout must not offer Gift once its balance reaches zero.
  await call('/commerce/cart/GUEST-QA','PUT',{unitId:'guest-unit',quantity:1});
  await q.bringToFront();await q.goto(site+'/cart?ui=v1');
  await q.getByRole('checkbox',{name:'Chọn Red Bull 250ml',exact:true}).check();
  await q.getByRole('button',{name:/^Thanh toán/}).click();
  await expect(q.locator('.purchase-rail-amount strong')).toHaveText('12.000đ');
  const paymentToggle=q.locator('#checkout-payment-panel-toggle');
  if(await paymentToggle.getAttribute('aria-expanded')==='false')await paymentToggle.click();
  await expect(q.getByRole('radio',{name:'Dùng số dư Thẻ DOP Mart'})).toHaveCount(0);
  await expect(q.getByText('Thanh toán khi nhận hàng (COD)',{exact:true})).toBeVisible();
  console.log('PASS exhausted card: next checkout offers COD only, no phantom Gift credit');

  // Cancel only DOP's part first, then linked seller; Gift must not refund a
  // seller's COD. Cancel the disjoint competing purchase to restore 288K.
  const staffToken=await staff.evaluate(()=>localStorage.getItem('dopmart_access'));
  await call('/admin/orders/'+mixed.id,'PATCH',{status:'cancelled',expectedStatus:'pending'},staffToken);
  assert.equal((await cardRow(purchase.id)).balance,276000);
  assert.equal((await one('SELECT status FROM "SellerOrder" WHERE id=$1',[sellerPart.id])).status,'pending');
  await call('/seller/orders/'+sellerPart.id,'PATCH',{status:'cancelled',expectedStatus:'pending'},sellerToken);
  assert.equal((await cardRow(purchase.id)).balance,276000);
  await call('/admin/orders/'+competingOrder.id,'PATCH',{status:'cancelled',expectedStatus:'pending'},staffToken);
  assert.equal((await cardRow(purchase.id)).balance,288000);
  assert.deepEqual(await stock(),initialMixedStock);
  const finalEntries=await ledger(issued.id);
  assert.deepEqual(finalEntries.filter(l=>l.kind==='REFUND'&&l.orderId===mixed.id),[{kind:'REFUND',amount:276000,orderId:mixed.id}]);
  assert.deepEqual(finalEntries.filter(l=>l.kind==='REFUND'&&l.orderId===competingOrder.id),[{kind:'REFUND',amount:12000,orderId:competingOrder.id}]);
  await peer.bringToFront();await expect(peer.locator('.prepaid-wallet-balance strong')).toHaveText('288.000đ');
  await peer.getByRole('button',{name:'Khả dụng',exact:true}).click();
  await expect(peer.locator('#prepaid-card-'+issued.id)).toHaveAttribute('data-status','ACTIVE');
  const finalFinance=await get(staff,reportPath,true);
  assert.equal(finalFinance.summary.completedOrderRevenue,financeAfter.summary.completedOrderRevenue);
  console.log('PASS independent cancellation: refund only Gift debit, seller COD excluded, restored active balance, no extra delivered revenue');
  // Admin card control must invalidate checkout eligibility without removing
  // the stored value. Drive both transitions through the established dialog.
  await q.bringToFront();await q.reload();
  const paymentToggleAfter=q.locator('#checkout-payment-panel-toggle');
  if(await paymentToggleAfter.getAttribute('aria-expanded')==='false')await paymentToggleAfter.click();
  const activeGift=q.getByRole('radio',{name:'Dùng số dư Thẻ DOP Mart'});
  await expect(activeGift).toBeEnabled();if(!await activeGift.isChecked())await activeGift.check();
  await expect(q.locator('.purchase-rail-amount strong')).toHaveText('0đ');
  const adminControl=async(label)=>{
    await staff.bringToFront();await staff.goto(admin+'/prepaid');await staff.getByRole('button',{name:'Thẻ đã cấp',exact:true}).click();
    const card=staff.locator('.prepaid-record[data-kind=card]').filter({hasText:issued.id});
    await card.getByRole('button',{name:label,exact:true}).click();
    const control=staff.getByRole('dialog',{name:label+' thẻ?'});
    await control.locator('#control-reason').fill('Kiểm thử thay đổi trạng thái thẻ');
    await response(staff,'/api/admin/prepaid/cards/'+issued.id+'/control','POST',()=>control.getByRole('button',{name:'Xác nhận',exact:true}).click());
    await expect(control).toHaveCount(0);
  };
  const beforeFreeze=await call('/commerce/quote','POST',{productIds:[mixedIds[0]],usePrepaid:true});
  assert.equal(beforeFreeze.prepaid.applied,12000);assert.equal(beforeFreeze.amountDue,0);
  const beforeFreezeCount=Number((await one('SELECT count(*) AS n FROM "Order" WHERE "customerId"=$1',[rid])).n);
  await adminControl('Tạm khóa');
  assert.equal((await cardRow(purchase.id)).suspended,true);assert.equal((await cardRow(purchase.id)).balance,288000);
  await peer.bringToFront();
  await expect(peer.locator('.prepaid-wallet-balance strong')).toHaveText('0đ');
  await expect(peer.locator('#prepaid-card-'+issued.id)).toHaveCount(0);
  await peer.getByRole('button',{name:'Tạm khóa',exact:true}).click();
  await expect(peer.locator('#prepaid-card-'+issued.id)).toHaveAttribute('data-status','SUSPENDED');
  const frozenAttempt=await fetch(api+'/commerce/checkout',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+buyerToken},
    body:JSON.stringify({key:randomUUID(),recipient:'Khách Gift QA',phone:'0900000001',address:'Tầng 14, bàn QA',payment:'cod',
      productIds:[mixedIds[0]],usePrepaid:true,expectedTotal:beforeFreeze.total,expectedPrepaidAmount:beforeFreeze.prepaid.applied,
      expectedAmountDue:beforeFreeze.amountDue,reviewToken:beforeFreeze.reviewToken})});
  assert.equal(frozenAttempt.status,400);assert.equal((await frozenAttempt.json()).code,'PREPAID_NO_ELIGIBLE');
  assert.equal(Number((await one('SELECT count(*) AS n FROM "Order" WHERE "customerId"=$1',[rid])).n),beforeFreezeCount);
  assert.equal((await ledger(issued.id)).length,finalEntries.length);
  console.log('PASS frozen card backend: stale checkout rejected with PREPAID_NO_ELIGIBLE, no debit or order created');
  await q.bringToFront();
  await expect(q.locator('.purchase-rail-amount strong')).toHaveText('12.000đ');
  await expect(q.getByRole('button',{name:'Đã xem lại tổng tiền',exact:true})).toBeDisabled();
  await expect(q.locator('#checkout-price-review')).toContainText('12.000đ');
  await adminControl('Mở khóa');
  assert.equal((await cardRow(purchase.id)).suspended,false);assert.equal((await cardRow(purchase.id)).balance,288000);
  await peer.bringToFront();await expect(peer.locator('.prepaid-wallet-balance strong')).toHaveText('288.000đ');
  await expect(peer.locator('#prepaid-card-'+issued.id)).toHaveCount(0);
  await peer.getByRole('button',{name:'Khả dụng',exact:true}).click();
  await expect(peer.locator('#prepaid-card-'+issued.id)).toHaveAttribute('data-status','ACTIVE');
  await q.bringToFront();await expect(q.locator('.purchase-rail-amount strong')).toHaveText('0đ');
  assert.equal((await ledger(issued.id)).length,finalEntries.length);
  const reviewAgain=q.getByRole('button',{name:'Đã xem lại tổng tiền',exact:true});
  await expect(reviewAgain).toBeEnabled();await reviewAgain.click();
  assert.equal(Number((await one('SELECT count(*) AS n FROM "Order" WHERE "customerId"=$1',[rid])).n),beforeFreezeCount);
  console.log('PASS Admin freeze/resume: live wallet/checkout eligibility, explicit changed-price review, no balance or ledger mutation');

  // Selecting COD is deliberate; a later Gift refresh must not switch tender.
  await q.getByRole('radio',{name:'COD và voucher'}).check();
  await expect(q.locator('.purchase-rail-amount strong')).toHaveText('12.000đ');
  await adminControl('Tạm khóa');
  await expect(q.getByRole('radio',{name:'Dùng số dư Thẻ DOP Mart'})).toHaveCount(0);
  await adminControl('Mở khóa');
  await expect(q.getByRole('radio',{name:'COD và voucher'})).toBeChecked();
  await expect(q.getByRole('radio',{name:'Dùng số dư Thẻ DOP Mart'})).not.toBeChecked();
  await expect(q.locator('.purchase-rail-amount strong')).toHaveText('12.000đ');
  console.log('PASS Gift events with COD selected: eligibility refreshed, explicit tender preserved without auto-switch');

  // Hold an actual pre-freeze quote and deliver it after the later quote.
  let oldQuote, releaseOld, oldFinished;
  const oldGate=new Promise(resolve=>{releaseOld=resolve;});
  const oldDone=new Promise(resolve=>{oldFinished=resolve;});
  await q.route('**/api/commerce/quote',async route=>{
    if(!route.request().postDataJSON().usePrepaid || oldQuote) return route.continue();
    const res=await route.fetch();assert.ok(res.ok());oldQuote=await res.json();
    try {await oldGate;await route.fulfill({response:res});}catch { /* obsolete browser request was cancelled */ }
    finally {oldFinished();}
  });
  await q.getByRole('radio',{name:'Dùng số dư Thẻ DOP Mart'}).check();
  await expect.poll(()=>oldQuote?.amountDue).toBe(0);
  await adminControl('Tạm khóa');
  // New, committed-state quote must win even while the stale response is held.
  await expect(q.locator('.purchase-rail-amount strong')).toHaveText('12.000đ');
  releaseOld();await oldDone;await q.unroute('**/api/commerce/quote');
  await expect(q.locator('.purchase-rail-amount strong')).toHaveText('12.000đ');
  await expect(q.getByRole('button',{name:/^(Xác nhận đặt hàng|Đã xem lại tổng tiền)$/})).toBeDisabled();
  await adminControl('Mở khóa');
  await expect(q.locator('.purchase-rail-amount strong')).toHaveText('0đ');
  console.log('PASS delayed real quote: stale 0đ cannot override the later frozen quote');

  // Offline control change: no write is replayed, the reconnect read rechecks eligibility.
  if(await q.getByRole('button',{name:'Đã xem lại tổng tiền',exact:true}).isVisible())await q.getByRole('button',{name:'Đã xem lại tổng tiền',exact:true}).click();
  const deliveryButton=q.getByRole('button',{name:'Bổ sung thông tin',exact:true});
  if(await deliveryButton.isVisible())await deliveryButton.click();
  await q.locator('#chk-name').fill('Khách Gift QA');await q.locator('#chk-phone').fill('0900000001');await q.locator('#chk-street').fill('Tầng 14, bàn QA');
  await expect(q.getByRole('button',{name:'Xác nhận đặt hàng',exact:true})).toBeEnabled();
  await recipient.setOffline(true);
  await expect(q.getByRole('button',{name:'Xác nhận đặt hàng',exact:true})).toBeDisabled();
  await adminControl('Tạm khóa');
  await recipient.setOffline(false);
  await expect(q.locator('.purchase-rail-amount strong')).toHaveText('12.000đ');
  await expect(q.locator('#checkout-price-review')).toContainText('12.000đ');
  assert.equal(Number((await one('SELECT count(*) AS n FROM "Order" WHERE "customerId"=$1',[rid])).n),beforeFreezeCount);
  assert.equal((await ledger(issued.id)).length,finalEntries.length);
  await adminControl('Mở khóa');
  await expect(q.locator('.purchase-rail-amount strong')).toHaveText('0đ');
  console.log('PASS offline freeze/reconnect: authoritative quote, changed-price review and zero replay/debits');
  // A Gift event while an actual committed checkout reply is lost must
  // reconcile the existing key, not generate or retry another mutation.
  if(await q.getByRole('button',{name:'Đã xem lại tổng tiền',exact:true}).isVisible())await q.getByRole('button',{name:'Đã xem lại tổng tiền',exact:true}).click();
  await expect(q.getByRole('button',{name:'Xác nhận đặt hàng',exact:true})).toBeEnabled();
  let committed, releaseCheckout;
  const checkoutGate=new Promise(resolve=>{releaseCheckout=resolve;});
  const writesBefore=orderWrites;
  await q.route('**/api/commerce/checkout',async route=>{
    const res=await route.fetch();assert.ok(res.ok());committed=await res.json();
    await checkoutGate;await route.abort('failed');
  },{times:1});
  await q.getByRole('button',{name:'Xác nhận đặt hàng',exact:true}).click();
  await expect.poll(()=>!!committed).toBe(true);
  assert.equal(committed.prepaidAmount,12000);
  await adminControl('Tạm khóa');releaseCheckout();
  // Automatic readback or the existing explicit recovery action are both safe.
  const checkOld=q.getByRole('button',{name:'Kiểm tra đơn hàng',exact:true});
  await expect.poll(async()=>q.url().includes('/orders')||await checkOld.isVisible()).toBe(true);
  if(await checkOld.isVisible())await checkOld.click();
  await expect(q).toHaveURL(/orders.*created=1/);
  assert.equal(orderWrites,writesBefore+1);
  assert.equal(Number((await one('SELECT count(*) AS n FROM "Order" WHERE "customerId"=$1',[rid])).n),beforeFreezeCount+1);
  assert.deepEqual((await ledger(issued.id)).filter(l=>l.kind==='DEBIT'&&l.orderId===committed.id),[{kind:'DEBIT',amount:-12000,orderId:committed.id}]);
  await adminControl('Mở khóa');
  await call('/admin/orders/'+committed.id,'PATCH',{status:'cancelled',expectedStatus:'pending'},staffToken);
  assert.equal((await cardRow(purchase.id)).balance,288000);
  console.log('PASS uncertain checkout response + freeze: reconcile one original order/key/debit, no repeat POST, exact refund');


} finally {await browser?.close();await db.end();}
