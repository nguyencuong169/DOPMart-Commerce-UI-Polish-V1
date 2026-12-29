// Run only on a disposable DB prepared with db:setup and its local API.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";

assert.equal(process.env.DOP_NOTIFICATIONS_FIXTURE, "1");
const db = new URL(process.env.DATABASE_URL);
assert.equal(db.hostname, "127.0.0.1");
assert.match(db.pathname, /^\/dopmart_qa_/);
const base = new URL(process.env.DOP_NOTIFICATIONS_API);
assert.equal(base.hostname, "127.0.0.1");
const streamBase = new URL(process.env.DOP_NOTIFICATIONS_STREAM_API ?? base);
assert.equal(streamBase.hostname, "127.0.0.1");
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const streams = [];
async function connectInbox(prefix, token) {
  const controller = new AbortController();
  streams.push(controller);
  const response = await fetch(streamBase.href.replace(/\/$/, "") + prefix + "/notifications/events", {
    headers: { Authorization: "Bearer " + token, Accept: "text/event-stream" },
    signal: AbortSignal.any([controller.signal, AbortSignal.timeout(30_000)]),
  });
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type"), /^text\/event-stream/);
  const reader = response.body.getReader(), decoder = new TextDecoder();
  let syncs = 0, pending = "";
  const dashboard = new Map();
  const started = performance.now();
  void (async () => {
    while (true) {
      const part = await reader.read();
      if (part.done) return;
      pending += decoder.decode(part.value, { stream: true }).replace(/\r/g, "");
      const frames = pending.split("\n\n");
      pending = frames.pop() ?? "";
      for (const frame of frames) {
        const data = frame.split("\n").find(line => line.startsWith("data:"));
        if (!data) continue;
        const kind = JSON.parse(data.slice(5)).kind;
        if (kind === "sync") syncs++;
        else if (kind?.startsWith("dashboard-")) dashboard.set(kind,(dashboard.get(kind) ?? 0) + 1);
      }
    }
  })().catch(() => {});
  const ready = async (target) => {
    const waitStart = performance.now();
    while (syncs < target && performance.now() - waitStart < 2_000) await sleep(15);
    assert.ok(syncs >= target, prefix + " stream did not update (fallback polling is not part of this test)");
  };
  await ready(1);
  const dashboardCount = kind => dashboard.get("dashboard-" + kind) ?? 0;
  const dashboardReady = async (kind, target) => {
    const until = performance.now() + 2_000;
    while (dashboardCount(kind) < target && performance.now() < until) await sleep(15);
    assert.ok(dashboardCount(kind) >= target, "Dashboard did not receive " + kind);
  };
  return { ready, count: () => syncs, dashboardCount, dashboardReady, initialMs: Math.round(performance.now() - started) };
}

const accountReport = readFileSync(new URL("../../../TEST_LOGIN_ACCOUNTS.generated.md", import.meta.url), "utf8");
assert.ok(accountReport.includes("DB: " + db.pathname.slice(1) + "."));

async function req(path, { method = "GET", token, body, status = method === "POST" ? 201 : 200 } = {}) {
  const r = await fetch(base.href.replace(/\/$/, "") + path, {
    method, headers: { "Content-Type": "application/json", ...(token ? { Authorization: "Bearer " + token } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const json = await r.json();
  assert.equal(r.status, status, method + " " + path + " " + JSON.stringify(r.ok ? {} : json));
  return json;
}

async function staff(email) {
  const line = accountReport.split("\n").find(line => line.includes("`" + email + "`"));
  assert.ok(line);
  const password = line.split("`")[3];
  return (await req("/auth/login", { method: "POST", body: { email, password } })).accessToken;
}
async function customer(secondSession = false) {
  const body = { name: "QA Thông báo", email: randomUUID() + "@example.test", password: "Fixture-" + randomUUID() };
  await req("/customer/register", { method: "POST", body });
  const login = async () => (await req("/customer/login", { method: "POST", body })).token;
  return secondSession ? [await login(), await login()] : login();
}

const sales = await staff("tu.anh.admin@dopmart.vn");
const secondSales = await staff("hung.cuong.admin@dopmart.vn");
const catalogOnly = await staff("ngoc.anh.admin@dopmart.vn");
const [owner, otherSession] = await customer(true);
assert.notEqual(owner, otherSession);
const member = await customer();
const customerFeed = token => req("/commerce/notifications", { token });
const staffFeed = token => req("/admin/notifications", { token });
const read = (prefix, id, token) => req(prefix + "/notifications/" + id + "/read", { method:"PATCH", token });
const readAll = (prefix, token) => req(prefix + "/notifications/read-all", { method:"POST", token });
const addItem = token => req("/commerce/cart/sku-04990", { method:"PUT", token, body:{unitId:"unit-04990-can",quantity:1} });
const delivery = () => ({ key: randomUUID(), address:"Bàn QA", recipient:"Kiểm thử", phone:"0900000000",payment:"cod" });
const status = (id,status,expectedStatus,want=200) => req("/admin/orders/" + id, { method:"PATCH", token:sales, body:{status,expectedStatus}, status:want });

await req("/commerce/notifications/events", { status:401 });
await req("/admin/notifications/events", { token:catalogOnly, status:403 });
try {
  await req("/commerce/notifications", { status:401 });
  await req("/admin/notifications", { token:owner,status:401 });
  await req("/commerce/notifications", { token:sales,status:401 });
  await req("/admin/notifications", { token:catalogOnly,status:403 });
  await req("/admin/notifications/read-all", { method:"POST",token:catalogOnly,status:403 });

  await readAll("/admin",sales);
  const adminBefore = await staffFeed(secondSales);
  const [ownerStream, memberStream, staff1Stream, staff2Stream] = await Promise.all([
    connectInbox("/commerce", owner),
    connectInbox("/commerce", member),
    connectInbox("/admin", sales),
    connectInbox("/admin", secondSales),
  ]);
  await addItem(owner);
  const quote = await req("/commerce/quote", { method:"POST", token:owner, body:{} });
  const checkout = { ...delivery(), expectedTotal:quote.total,reviewToken:quote.reviewToken };
  await req("/commerce/checkout", { method:"POST",token:owner,body:{...checkout,reviewToken:"stale"},status:409 });
  assert.equal((await customerFeed(owner)).unreadCount,0);
  assert.equal((await staffFeed(sales)).unreadCount,0);
  await sleep(120);
  assert.deepEqual([ownerStream,memberStream,staff1Stream,staff2Stream].map(s => s.count()), [1,1,1,1]);
  for (const stream of [staff1Stream, staff2Stream]) {
    await stream.dashboardReady("resync",1);
    assert.equal(stream.dashboardCount("stock"),0);
    assert.equal(stream.dashboardCount("orders"),0);
  }
  const placedAt = performance.now();
  const order = await req("/commerce/checkout", { method:"POST",token:owner,body:checkout });
  assert.equal((await req("/commerce/checkout", { method:"POST",token:owner,body:checkout })).id,order.id);
  await Promise.all([ownerStream.ready(2),staff1Stream.ready(2),staff2Stream.ready(2)]);
  const deliveredMs = Math.round(performance.now() - placedAt);
  await Promise.all([
    staff1Stream.dashboardReady("orders",1), staff1Stream.dashboardReady("stock",1),
    staff2Stream.dashboardReady("orders",1), staff2Stream.dashboardReady("stock",1),
  ]);
  assert.equal(staff1Stream.dashboardCount("finance"),0);
  assert.equal(ownerStream.dashboardCount("orders"),0);
  assert.equal(ownerStream.dashboardCount("resync"),0);
  await sleep(120);
  assert.deepEqual([ownerStream,memberStream,staff1Stream,staff2Stream].map(s => s.count()), [2,1,2,2]);
  const href = "/orders?order=" + order.id;
  const placed = (await customerFeed(owner)).items.find(i => i.href === href);
  assert.equal(placed.kind,"order_placed");
  assert.equal((await customerFeed(owner)).unreadCount,1);
  assert.equal((await customerFeed(member)).unreadCount,0);
  await read("/commerce",placed.id,member);
  await readAll("/commerce",member);
  assert.equal((await customerFeed(owner)).unreadCount,1,"foreign account cannot clear the owner event");

  const admin = (await staffFeed(sales)).items.filter(i => i.href === href);
  assert.equal(admin.length,1,"retry must not issue another admin notification");
  assert.equal((await staffFeed(secondSales)).unreadCount,adminBefore.unreadCount + 1);
  await Promise.all([read("/admin",admin[0].id,sales),read("/admin",admin[0].id,sales)]);
  assert.ok((await staffFeed(sales)).items.find(i => i.id === admin[0].id).readAt);
  assert.equal((await staffFeed(secondSales)).items.find(i => i.id === admin[0].id).readAt,null);
  await staff1Stream.ready(3);
  await sleep(100);
  assert.equal(staff2Stream.count(), 2, "Another staff account must not see this read receipt");

  await status(order.id,"confirmed","pending");
  await status(order.id,"confirmed","pending",409);
  await status(order.id,"shipping","confirmed");
  await status(order.id,"completed","shipping");
  await Promise.all([
    staff1Stream.dashboardReady("finance",1), staff2Stream.dashboardReady("finance",1),
    staff1Stream.dashboardReady("stock",2), staff2Stream.dashboardReady("stock",2),
  ]);
  assert.deepEqual(
    (await customerFeed(owner)).items.filter(i => i.href === href).map(i => i.kind).sort(),
    ["order_completed","order_confirmed","order_placed","order_shipping"],
  );
  // Start a fresh listener after fulfillment so earlier order events cannot satisfy these waits.
  const otherStream = await connectInbox("/commerce",otherSession);
  assert.equal((await customerFeed(otherSession)).unreadCount,4);
  const memberEvents = memberStream.count();
  await Promise.all([read("/commerce",placed.id,owner),read("/commerce",placed.id,owner)]);
  await otherStream.ready(2);
  const synced = await customerFeed(otherSession);
  assert.equal((await customerFeed(owner)).unreadCount,3);
  assert.equal(synced.unreadCount,3);
  assert.ok(synced.items.find(item => item.id === placed.id).readAt);
  const ownerEvents = ownerStream.count();
  await readAll("/commerce",otherSession);
  await Promise.all([ownerStream.ready(ownerEvents+1),otherStream.ready(3)]);
  assert.equal((await customerFeed(owner)).unreadCount,0);
  await readAll("/commerce",owner);
  await sleep(100);
  assert.equal((await customerFeed(otherSession)).unreadCount,0);
  assert.equal(otherStream.count(),3,"duplicate receipts must not trigger another sync");
  assert.equal(memberStream.count(),memberEvents);
  console.log("PASS two customer sessions: SSE and unread 4 to 3 to 0, duplicate reads and account isolation");

  await addItem(owner);
  const group = await req("/commerce/group-orders", { method:"POST",token:owner,body:{name:"Nhóm kiểm thử thông báo",durationMinutes:30} });
  await req("/commerce/group-orders/join", { method:"POST",token:member,body:{inviteCode:group.inviteCode} });
  const room = "/commerce/group-orders/" + group.id;
  await req(room + "/ready", { method:"POST",token:owner,body:{} });
  await req(room + "/ready", { method:"POST",token:member,body:{} });
  const groupQuote = await req(room + "/quote", { method:"POST",token:owner,body:{} });
  const beforeGroup = memberStream.count();
  const shared = await req(room + "/checkout", { method:"POST",token:owner,body:{
    ...delivery(),expectedTotal:groupQuote.total,reviewToken:groupQuote.reviewToken,
  } });
  await memberStream.ready(beforeGroup + 1);
  const memberHref = "/group-order/" + group.inviteCode;
  assert.equal((await customerFeed(member)).items.find(i => i.kind === "order_placed").href, memberHref);
  assert.equal((await staffFeed(sales)).items.find(i => i.href === "/orders?order=" + shared.id).title,"Có đơn đặt nhóm mới");
  await status(shared.id,"cancelled","pending");
  const cancellations = (await customerFeed(member)).items.filter(i => i.kind === "order_cancelled");
  assert.equal(cancellations.length,1);
  assert.equal(cancellations[0].href,memberHref);
  assert.ok(!(await customerFeed(member)).items.some(i => i.href === "/orders?order=" + shared.id));
  await readAll("/commerce",member);
  assert.equal((await customerFeed(member)).unreadCount,0);
  assert.equal((await customerFeed(owner)).unreadCount,2);
  console.log("PASS: personal/group checkout, rollback/retry, role/account isolation and scoped SSE receipts; checkout-to-SSE " + deliveredMs + " ms (" + (base.origin === streamBase.origin ? "one API" : "two API instances") + ").");
} finally {
  streams.forEach(controller => controller.abort());
}
