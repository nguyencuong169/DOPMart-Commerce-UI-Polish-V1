// Run only with the disposable demo fixture; creates and fulfills real checkout orders.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import pg from 'pg';

const url = new URL(process.env.DATABASE_URL ?? 'https://invalid.example');
assert.equal(process.env.DOP_SELLER_CHECKOUT_FIXTURE, '1');
assert.equal(url.hostname, '127.0.0.1');
assert.equal(url.pathname, '/dopmart_qa_seller_stats');
const db = new pg.Client(url.href);
await db.connect();
try {
  const marker = await db.query("SELECT obj_description(to_regnamespace('public'),'pg_namespace') AS marker");
  assert.equal(marker.rows[0].marker, 'DOP Mart disposable demo database');
  assert.equal((await fetch('http://127.0.0.1:3000/api/health')).ok, true);
  const api = async (path, token, method = 'GET', data, expected) => {
    const response = await fetch('http://127.0.0.1:3000/api' + path, {
      method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
      ...(data ? { body: JSON.stringify(data) } : {}),
    });
    const json = await response.json();
    if (expected) assert.equal(response.status, expected, JSON.stringify(json));
    else assert.ok(response.ok, JSON.stringify(json));
    return json;
  };
  const account = async name => {
    const data = { name, email: randomUUID() + '@example.test', password: 'Only-QA-' + randomUUID() };
    await api('/customer/register', null, 'POST', data);
    return (await api('/customer/login', null, 'POST', data)).token;
  };
  const [owner, buyer, other] = await Promise.all(['Chủ quầy báo cáo', 'Khách mua QA', 'Chủ quầy khác'].map(account));
  const staff = (await api('/auth/login', null, 'POST', { email:process.env.ADMIN_EMAIL, password:process.env.ADMIN_PASSWORD })).accessToken;
  const store = 'qa-thong-ke';
  await api('/seller/register', owner, 'POST', { id:store, name:'Quầy đối chiếu thống kê', operationsContact:'QA' });
  await api('/seller/statistics', owner, 'GET', undefined, 403);
  await api('/seller/statistics', null, 'GET', undefined, 401);
  await api('/seller/statistics', staff, 'GET', undefined, 401);
  await api('/seller/statistics', buyer, 'GET', undefined, 404);
  await api('/admin/partner-stores/'+store+'/status', staff, 'PATCH', { status:'ACTIVE', expectedStatus:'PENDING' });
  await api('/seller/register', other, 'POST', { id:'qa-thong-ke-2', name:'Quầy độc lập', operationsContact:'QA' });
  await api('/admin/partner-stores/qa-thong-ke-2/status', staff, 'PATCH', { status:'ACTIVE', expectedStatus:'PENDING' });
  await api('/seller/statistics?page=-1', owner, 'GET', undefined, 400);
  await api('/seller/statistics?period=raw', owner, 'GET', undefined, 400);
  const product = await api('/seller/products', owner, 'POST', {
    name:'Hộp mẫu báo cáo', category:'drinks', unit:'Hộp', price:6000, active:true,
    units:[{ name:'Hộp', multiplier:1, price:6000, isDefault:true },{ name:'Lốc', multiplier:4, price:20000, isDefault:false }],
  });
  await api('/seller/products/'+product.id+'/stock', owner, 'POST', { delta:40, reason:'Nhập thử', key:randomUUID() });
  await api('/seller/vouchers', owner, 'POST', { code:'QUAY2K', kind:'fixed', value:2000, minimum:20000, quantityLimit:1, active:true });
  const setCart = (id, unitId, quantity) => api('/commerce/cart/'+id, buyer, 'PUT', { unitId, quantity });
  const checkout = async (multiple,n,{coupon=false,mixed=false}={}) => {
    await setCart(product.id,product.units.find(u=>u.multiplier===multiple).id,n);
    if (mixed) await setCart('sku-04990','unit-04990-pack',1);
    const quoteOptions = coupon ? { sellerVoucherCodes:{[store]:'QUAY2K'} } : {};
    const quote = await api('/commerce/quote',buyer,'POST',quoteOptions);
    const placed = await api('/commerce/checkout',buyer,'POST',{
      ...quoteOptions, recipient:'Khách thử', phone:'0900000000', address:'Địa chỉ thử', payment:'cod',
      expectedTotal:quote.total, reviewToken:quote.reviewToken, key:randomUUID(),
    });
    return placed.sellerOrders.find(x=>x.partnerStoreId===store).id;
  };
  const move = (id,status,expectedStatus) => api('/seller/orders/'+id,owner,'PATCH',{status,expectedStatus});
  const settle = async id => {
    for(const [next,prev] of [['confirmed','pending'],['shipping','confirmed'],['completed','shipping']]) await move(id,next,prev);
  };
  const complete = await checkout(4,2,{coupon:true,mixed:true});
  await settle(complete);
  await move(await checkout(1,3),'cancelled','pending');
  const pending = await checkout(1,1);
  const historical = await checkout(1,2);
  await settle(historical);
  // Date boundary fixture: only this disposable row is shifted back.
  await db.query(`UPDATE "SellerOrder" SET "completedAt" =
    (date_trunc('day', NOW() AT TIME ZONE 'Asia/Ho_Chi_Minh') - interval '1 minute') AT TIME ZONE 'Asia/Ho_Chi_Minh'
    WHERE id=$1`,[historical]);
  await api('/seller/products/'+product.id,owner,'PATCH',{price:6500});
  const expected = { completedOrders:1, baseUnits:8, netMerchandiseRevenue:38000 };
  const today=await api('/seller/statistics?period=today',owner);
  assert.deepEqual(today.totals,expected);
  assert.equal(today.totalProducts,1);
  assert.deepEqual(today.products,[{ productId:product.id, name:'Hộp mẫu báo cáo', baseUnits:8, units:[{name:'Lốc',multiplier:4,quantity:2}] }]);
  assert.deepEqual((await api('/seller/statistics?period=week',owner)).totals,{completedOrders:2,baseUnits:10,netMerchandiseRevenue:50000});
  assert.deepEqual((await api('/seller/statistics?period=week&page=2',owner)).products,[]);
  const otherReport = await api('/seller/statistics?period=week&storeId='+store,other);
  assert.deepEqual(otherReport.totals,{completedOrders:0,baseUnits:0,netMerchandiseRevenue:0});
  assert.deepEqual(otherReport.products,[]);
  const admin=await api('/admin/partner-stores/revenue?period=today',staff);
  const {partnerStoreId:_,name:__,...actual}=admin.rows.find(row=>row.partnerStoreId===store);
  assert.deepEqual(actual,expected);
  const staffDetails='/admin/partner-stores/revenue/'+store+'/products?period=today';
  assert.deepEqual((await api(staffDetails,staff)).products,today.products);
  await api(staffDetails,other,'GET',undefined,401);
  // A quote is not a reservation. Pausing blocks new purchases, not existing fulfillment.
  await setCart(product.id,product.units.find(u=>u.multiplier===1).id,1);
  const quote=await api('/commerce/quote',buyer,'POST',{});
  const stock=async()=> (await db.query(
    'SELECT quantity, "reservedQuantity" FROM "Inventory" WHERE "productId"=$1',[product.id]
  )).rows[0];
  const held=await stock();
  assert.deepEqual(held,{quantity:30,reservedQuantity:1});
  const changeStatus=(expectedStatus,status)=>api('/admin/partner-stores/'+store+'/status',
    staff,'PATCH',{expectedStatus,status});
  await changeStatus('ACTIVE','PAUSED');
  await api('/commerce/checkout',buyer,'POST',{
    recipient:'Khách thử', phone:'0900000000', address:'Địa chỉ thử', payment:'cod',
    expectedTotal:quote.total, reviewToken:quote.reviewToken, key:randomUUID(),
  },409);
  assert.deepEqual(await stock(),held);
  await move(pending,'cancelled','pending');
  assert.deepEqual(await stock(),{quantity:30,reservedQuantity:0});
  assert.deepEqual((await api('/seller/statistics?period=today',owner)).totals,expected);
  await changeStatus('PAUSED','ACTIVE');
  assert.equal((await api('/commerce/quote',buyer,'POST',{})).total,quote.total);
  assert.deepEqual((await api(staffDetails,staff)).products,today.products);
  console.log('PASS paused store blocks stale checkout, existing cancellation releases one unit, revenue unchanged after reopening');
  if (process.env.DOP_STATS_BROWSER_FIXTURE) {
    const dir=process.env.DOP_STATS_BROWSER_FIXTURE;
    assert.ok(dir.startsWith('/tmp/dop-seller-qa.') && fs.statSync(dir).isDirectory());
    fs.writeFileSync(dir+'/statistics-qa.json', JSON.stringify({owner,other,store}), {mode:0o600});
  }
  console.log('PASS seller + admin stats: SQL snapshots, 2 packs × 4, voucher net, today/week, completed only, owner isolation');
} finally { await db.end(); }
