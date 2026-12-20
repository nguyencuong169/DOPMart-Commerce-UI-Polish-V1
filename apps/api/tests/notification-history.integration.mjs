// Run against a dedicated disposable PostgreSQL database and its local API.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { PrismaClient } from "@prisma/client";

assert.equal(process.env.DOP_NOTIFICATIONS_FIXTURE, "1");
const database = new URL(process.env.DATABASE_URL);
assert.equal(database.hostname, "127.0.0.1");
assert.match(database.pathname, /^\/dopmart_qa_/);
const api = new URL(process.env.DOP_NOTIFICATIONS_API);
assert.equal(api.hostname, "127.0.0.1");

async function req(path, token, { method = "GET", body, status = 200 } = {}) {
  const res = await fetch(api.href.replace(/\/$/, "") + path, {
    method,
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: "Bearer " + token } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  assert.equal(res.status, status, method + " " + path);
  return res.json();
}

const db = new PrismaClient();
const email = () => randomUUID() + "@example.test";
const emails = [email(), email()];
async function account(email) {
  const body = { name: "QA lịch sử thông báo", email, password: "Fixture-" + randomUUID() };
  await req("/customer/register", null, { method: "POST", body, status: 201 });
  const { token } = await req("/customer/login", null, { method: "POST", body, status: 201 });
  const { id } = await req("/commerce/profile", token);
  return { token, id };
}

try {
  const owner = await account(emails[0]);
  const member = await account(emails[1]);
  const notices = id => ({ customerId: id, title: "QA fixture", body: "Dữ liệu thử" });
  const sameTime = new Date("2026-12-19T10:00:00Z");
  await db.customerNotification.createMany({ data: [
    ...Array.from({length: 50}, (_, i) => ({
      ...notices(member.id), kind: i === 0 ? "announcement_news" : i === 1 ? "announcement_promotions" : "order_completed",
      href: i > 1 ? "/orders?order=fixture" : i === 1 ? "/deals" : null,
      createdAt: sameTime, readAt: sameTime,
    })),
    { ...notices(member.id), kind: "order_placed", href: "/group-order/FIXTURE-ROOM", createdAt: new Date(+sameTime - 1) },
    { ...notices(owner.id), kind: "order_placed", href: "/orders?order=fixture-owner", createdAt: sameTime },
  ] });
  const root = "/commerce/notifications";
  const path = root + "/history";
  await req(path, null, { status: 401 });
  await req(path + "?kind=invalid", member.token, { status: 400 });
  const legacy = await req(root, member.token);
  assert.equal(legacy.items.length, 50);
  assert.equal(legacy.unreadCount, 1);
  assert.equal(legacy.items.filter(x => !x.readAt).length, 0);
  assert.equal(Object.hasOwn(legacy, "nextCursor"), false);

  const unread = await req(path + "?kind=unread", member.token);
  assert.equal(unread.items.length, 1);
  const old = unread.items[0];
  assert.equal(old.href, "/group-order/FIXTURE-ROOM");
  assert.equal(unread.nextCursor, null);
  assert.equal((await req(path + "?kind=group", member.token)).items[0].id, old.id);
  assert.equal((await req(path + "?kind=news", member.token)).items[0].kind, "announcement_news");
  assert.equal((await req(path + "?kind=promotions", member.token)).items[0].href, "/deals");
  const orders = await req(path + "?kind=order", member.token);
  assert.equal(orders.items.length, 20);
  const moreOrders = await req(path + "?kind=order&before=" + orders.nextCursor, member.token);
  assert.equal(moreOrders.items.length, 20);
  assert.ok(moreOrders.items.every(item => item.href === "/orders?order=fixture"));
  assert.equal((await req(path + "?kind=order", owner.token)).items[0].href, "/orders?order=fixture-owner");
  await req(path + "?before=" + old.id, owner.token, { status: 400 });

  const seen = [];
  let next = path;
  while (next) {
    const page = await req(next, member.token);
    seen.push(...page.items.map(n => n.id));
    assert.ok(seen.length <= 51, "No repeated or extra rows across pages");
    next = page.nextCursor ? path + "?before=" + page.nextCursor : null;
  }
  assert.equal(seen.length, 51);
  assert.equal(new Set(seen).size, 51, "Timestamp ties must not omit or duplicate rows");
  assert.equal(seen.at(-1), old.id);
  await req(root + "/" + old.id + "/read", member.token, { method: "PATCH" });
  assert.equal((await req(path + "?kind=unread", member.token)).unreadCount, 0);
  assert.equal((await req(path + "?kind=unread", member.token)).items.length, 0);
  assert.equal((await req(root, owner.token)).unreadCount, 1);

  await req(root + "/read-all", owner.token, { method: "POST", status: 201 });
  assert.equal((await req(path + "?kind=unread", owner.token)).unreadCount, 0);
  if (process.env.DOP_NOTIFICATION_DUAL_PREVIEW) {
    const preview = new URL(process.env.DOP_NOTIFICATION_DUAL_PREVIEW);
    assert.equal(preview.hostname, "127.0.0.1");
    const { chromium } = await import("playwright");
    const browser = await chromium.launch({ executablePath: process.env.CHROME });
    try {
      for (const width of [390, 1440]) {
        await db.customerNotification.update({ where: { id: old.id }, data: { readAt: null } });
        const context = await browser.newContext({ viewport: { width, height: 900 } });
        const page = await context.newPage();
        await page.addInitScript(token => localStorage.setItem("dop_customer_access_token", token), member.token);
        const jsErrors = [];
        page.on("pageerror", e => jsErrors.push(e.message));
        const accountPath = preview.origin + "/account?tab=notifications";
        await page.goto(accountPath + "&ui=v2");
        const inbox = page.getByRole("region", { name: "Tất cả thông báo" });
        const unreadFilter = inbox.getByRole("button", { name: "Chưa đọc", exact: true });
        await unreadFilter.waitFor();
        await inbox.getByRole("button", { name: "Trang sau" }).click();
        await inbox.getByText("Trang 2", { exact: true }).waitFor();
        await inbox.locator(".notification-row").first().waitFor();
        assert.equal(await inbox.locator(".notification-row").count(), 20);
        await inbox.getByRole("button", { name: "Trang trước" }).click();
        await inbox.getByText("Trang 1", { exact: true }).waitFor();
        await unreadFilter.click();
        const groupLink = inbox.getByRole("link", { name: /^Vào nhóm:/ });
        await groupLink.waitFor();
        assert.equal(await groupLink.getAttribute("href"), "/group-order/FIXTURE-ROOM");
        assert.equal(await inbox.locator(".notification-row").count(), 1);
        const badge = page.getByRole("button", { name: "Thông báo, 1 chưa đọc", exact: true }).filter({ visible: true }).first();
        await badge.waitFor();
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 2));
        await inbox.getByRole("button", { name: /^Đánh dấu đã đọc:/ }).click();
        await inbox.getByText("Không còn thông báo chưa đọc", { exact: true }).waitFor();
        await badge.waitFor({ state: "hidden" });
        assert.equal((await req(root, member.token)).unreadCount, 0);
        await page.goto(accountPath + "&ui=v1");
        await page.locator("#account-view").waitFor();
        assert.equal(await inbox.count(), 0);
        assert.equal(await page.locator("html").getAttribute("data-storefront-design"), "v1");
        assert.deepEqual(jsErrors, []);
        await context.close();
        console.log("PASS Chromium " + width + "px: V2 pagination, old unread, shared room link and bell receipt; no expanded inbox in V1");
      }
    } finally {
      await browser.close();
    }
  }
  console.log("PASS: 51-row history, pagination ties, type filters, account isolation, destinations, receipts and unchanged legacy bell");
} finally {
  await db.customer.deleteMany({ where: { email: { in: emails } } });
  await db.$disconnect();
}
