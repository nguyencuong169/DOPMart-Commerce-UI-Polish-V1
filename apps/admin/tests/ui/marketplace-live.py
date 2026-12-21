"""Local-only cross-version buyer/operations integration. Requires disposable db:setup.
Set DOP_MARKETPLACE_ADMIN_FIXTURE=1, DATABASE_URL, DOP_MARKETPLACE_API/DOP_MARKETPLACE_ADMIN,
DOP_MARKETPLACE_V1/V3/V43, DOP_BROWSER, ADMIN_EMAIL/PASSWORD and DOP_MARKETPLACE_OWNER_PASSWORD.
"""
import json
import os
import re
import secrets
import subprocess
from datetime import datetime, timedelta, timezone
from urllib.parse import urlencode, urlparse
from uuid import uuid4
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

assert os.environ.get("DOP_MARKETPLACE_ADMIN_FIXTURE") == "1"
DB = urlparse(os.environ["DATABASE_URL"])
assert DB.hostname == "127.0.0.1" and DB.path.startswith("/dopmart_qa_")
API = os.environ["DOP_MARKETPLACE_API"].rstrip("/")
ADMIN = os.environ["DOP_MARKETPLACE_ADMIN"].rstrip("/")
UI = {version: os.environ[f"DOP_MARKETPLACE_{version}"].rstrip("/") for version in ("V1", "V3", "V43")}
assert all(urlparse(url).hostname in ("127.0.0.1", "localhost") for url in [API, ADMIN, *UI.values()])
SELLER = "gian-hang-demo-tu-giao"
STORE_NAME = "Quầy Xế Chiều Demo"
PARTNER_SKU = "demo-seller-poca-68"
PARTNER_UNIT = "demo-seller-poca-68-unit"
DOP_SKU = "sku-04990"
DOP_UNIT = "unit-04990-pack"
QUOTE_AMOUNT = 70630
RECEIPT_AMOUNT = 63630

with sync_playwright() as p:
    http = p.request.new_context(base_url=API + "/")
    browser = p.chromium.launch(executable_path=os.environ["DOP_BROWSER"], args=["--no-sandbox"])

    def api(path, method="GET", data=None, token=None, expected=None):
        response = http.fetch(path.lstrip("/"), method=method, data=data,
                              headers={"Authorization":"Bearer " + token} if token else {})
        assert (response.ok if expected is None else response.status == expected), (path, response.status, response.text())
        return response.json()

    def buyer_account(version):
        data = {"name": "Khách thử " + version, "email": uuid4().hex + "@example.test", "password": "qa-" + uuid4().hex}
        api("/customer/register", "POST", data)
        return api("/customer/login", "POST", data)["token"]

    def buy(version, token, mixed):
        for sku,unit in ([(DOP_SKU, DOP_UNIT)] if mixed else []) + [(PARTNER_SKU, PARTNER_UNIT)]:
            api("/commerce/cart/" + sku, "PUT", {"unitId":unit, "quantity":1}, token)
        page = browser.new_page(viewport={"width":390,"height":880}, reduced_motion="reduce")
        page.add_init_script(f"localStorage.setItem('dop_customer_access_token', {json.dumps(token)});")
        try:
            if version == "V43":
                page.goto(UI[version]+"/#gio-hang")
                page.get_by_role("button",name="Tiếp tục",exact=True).click()
                page.locator('input[name="phone"]').fill("0900000000")
                page.locator('[name="office"]').fill("Bàn QA Admin")
                page.get_by_role("button", name="Đến thanh toán").click()
                if mixed:
                    field=page.locator("#live-voucher input[name=code]")
                    if not field.is_visible():
                        page.locator(".payment-voucher summary").first.click()
                    field.fill("DOP10")
                    page.locator("button[form=live-voucher]").first.click()
                    expect(page.get_by_role("button",name="Gỡ mã DOP10")).to_be_visible()
                page.locator("#voucher-seller-"+SELLER).fill("XECHIEU2K")
                page.get_by_role("button",name="Áp dụng mã gian hàng").click()
                expect(page.get_by_text("Đang áp dụng: XECHIEU2K",exact=False)).to_be_visible()
                page.get_by_role("button",name="Xác nhận đặt hàng",exact=True).click()
                expect(page.get_by_role("heading",name="Theo dõi theo bên bán")).to_be_visible()
            else:
                page.goto(UI[version]+"/checkout")
                expect(page.locator("html")).to_have_attribute("data-storefront-design",version.lower())
                if mixed:
                    field=page.locator("#checkout-voucher")
                    field.fill("DOP10")
                    field.press("Enter")
                page.locator("#v1-voucher-"+SELLER).fill("XECHIEU2K")
                page.get_by_role("button",name="Kiểm tra voucher gian hàng").click()
                expect(page.get_by_role("status").filter(has_text="Đã áp dụng").last).to_be_visible()
                expect(page.get_by_text("70.630đ" if mixed else "7.000đ",exact=True).first).to_be_visible()
                page.locator("#chk-name").fill("Khách thử "+version)
                page.locator("#chk-phone").fill("0900000000")
                page.locator("#chk-street").fill("Bàn QA Admin")
                review=page.get_by_role("button",name="Kiểm tra đơn hàng")
                if review.is_visible():
                    review.click()
                    expect(page.get_by_role("heading",name="Kiểm tra đơn hàng")).to_be_visible()
                page.get_by_role("button",name="Xác nhận đặt hàng").click()
                expect(page).to_have_url(re.compile("/orders"))
            order=api("/commerce/orders",token=token)[0]
            assert len(order["sellerOrders"]) == (2 if mixed else 1)
            assert order["total"] == (QUOTE_AMOUNT if mixed else 7000), order
            return order
        finally:
            page.close()

    # A one-shot session created in the marked fixture also proves which database the API uses.
    probe=secrets.token_urlsafe(32)
    proof=r"""
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { Client } from 'pg';
import { readFileSync } from 'node:fs';
const db=new Client(process.env.DATABASE_URL);
const {token,remove}=JSON.parse(readFileSync(0,'utf8'));
const hash=createHash('sha256').update(token).digest('hex');
await db.connect();
try {
  const {rows:[fixture]}=await db.query("SELECT current_database() AS name, obj_description(to_regnamespace('public'),'pg_namespace') AS marker");
  assert.match(fixture.name,/^dopmart_qa_[a-z0-9_]+$/); assert.equal(fixture.marker,'DOP Mart disposable demo database');
  if(remove) await db.query('DELETE FROM "CustomerSession" WHERE hash=$1',[hash]);
  else {
    const {rows:[seed]}=await db.query('SELECT id FROM "Customer" ORDER BY id LIMIT 1');
    assert.ok(seed);
    await db.query('INSERT INTO "CustomerSession"(hash,"customerId","expiresAt") VALUES($1,$2,$3::timestamptz AT TIME ZONE \'UTC\')',
      [hash,seed.id,new Date(Date.now()+30000).toISOString()]);
    process.stdout.write(seed.id);
  }
} finally { await db.end(); }
"""
    def fixture_probe(remove):
        result=subprocess.run(["node","--input-type=module","-e",proof], input=json.dumps({"token":probe,"remove":remove}),
                              text=True,check=True,capture_output=True,cwd=Path(__file__).resolve().parents[4])
        return result.stdout
    fixture_id=fixture_probe(False)
    try:
        assert api("/commerce/profile",token=probe)["id"]==fixture_id, "API must be connected to the disposable database"
    finally:
        fixture_probe(True)
    assert api("/health") == {"status":"ok", "database":"connected"}
    assert api("/products/"+PARTNER_SKU)["partnerStore"]["id"] == SELLER
    assert api("/products/"+PARTNER_SKU)["partnerStore"]["selfFulfilled"]
    credentials={"email":os.environ["ADMIN_EMAIL"],"password":os.environ["ADMIN_PASSWORD"]}
    staff=api("/auth/login","POST",credentials)["accessToken"]
    owner=api("/customer/login","POST",{"email":"customer03@dopmart.vn",
              "password":os.environ["DOP_MARKETPLACE_OWNER_PASSWORD"]})["token"]
    admin=browser.new_page(viewport={"width":1440,"height":900}, reduced_motion="reduce")
    admin.add_init_script("""
      window.print = () => { window.__lastReceipt = document.querySelector('#order-receipt-print-root')?.textContent || ''; }
    """)
    admin.goto(ADMIN+"/login")
    admin.locator("#email").fill(credentials["email"])
    admin.locator("#password").fill(credentials["password"])
    admin.locator("#submitBtn").click()
    admin.wait_for_url(ADMIN+"/")
    admin.goto(ADMIN+"/orders")
    bell=admin.locator(".notification-trigger")
    expect(bell).to_be_visible()
    initial=api("/admin/notifications",token=staff)
    assert initial["unreadCount"] >= 0
    window = urlencode({
      "from":(datetime.now(timezone.utc)-timedelta(hours=1)).isoformat(),
      "to":(datetime.now(timezone.utc)+timedelta(hours=1)).isoformat(),
      "format":"workbook-data",
    })
    def partner_status(part, prev, step):
        return api("/seller/orders/"+part,"PATCH",{"status":step,"expectedStatus":prev},owner)

    def check_staff_feed(id, expected):
        notices=api("/admin/notifications",token=staff)["items"]
        assert len([n for n in notices if n["href"]=="/orders?order="+id]) == expected, (id,notices)
        return [n for n in notices if n["href"]=="/orders?order="+id]

    def check_partner_notice(order):
        id=order["id"]
        ref="Mã đơn #…"+id[-8:]+"."
        if bell.get_attribute("aria-expanded") != "true":
            bell.click()
        row=admin.locator(".notification-item").filter(has_text=ref)
        expect(row).to_have_count(1,timeout=15000)
        expect(row).to_contain_text("Gian hàng liên kết có đơn mới")
        expect(row).to_contain_text("DOP Mart chỉ theo dõi")
        expect(row.get_by_role("link")).to_have_count(0)
        notices=[n for n in api("/admin/notifications",token=staff)["items"] if (n["body"] or "").endswith(ref)]
        assert len(notices)==1 and notices[0]["kind"]=="partner_order_placed" and notices[0]["href"] is None

    def check_owner_feed(order):
        part=next(part for part in order["sellerOrders"] if part["partnerStoreId"]==SELLER)
        found=[n for n in api("/commerce/notifications",token=owner)["items"]
                 if n["kind"]=="seller_order_placed" and n["href"]=="/my-store?order="+part["id"]]
        assert len(found)==1 and "Bàn QA Admin" not in found[0]["body"]
    def use_admin_order(version, order):
        id=order["id"]
        # A fresh order appears in the live admin bell without navigating/reloading the page.
        if not bell.get_attribute("aria-expanded") == "true":
            bell.click()
        exact_link=admin.locator(f'.notification-item a[href="/orders?order={id}"]')
        expect(exact_link).to_have_count(1,timeout=15000)
        expect(exact_link.locator("../..")).not_to_contain_text(STORE_NAME)
        exact_link.click()
        drawer=admin.get_by_role("dialog",name="Đơn "+id,exact=True)
        expect(drawer.get_by_test_id("dop-order-partial")).to_be_visible()
        expect(drawer.locator(".r80-title")).to_contain_text("PHẦN DOP MART")
        expect(drawer.locator(".r80-grand-total")).to_contain_text("63.630")
        expect(drawer.locator(".r80-item-product")).to_have_count(1)
        expect(drawer.locator(".r80-item-product")).to_contain_text(re.compile("Red Bull",re.I))
        expect(drawer).not_to_contain_text(STORE_NAME)
        expect(drawer).not_to_contain_text("70.630")
        expect(drawer).not_to_contain_text("XECHIEU2K")
        for step, label, confirmation in (
          ("confirmed","Xác nhận đơn",None),
          ("shipping","Chuyển sang đang giao","Chuyển phần DOP Mart sang đang giao?"),
          ("completed","Xác nhận đã giao","Xác nhận đã giao phần DOP Mart?"),
        ):
            drawer.get_by_role("button",name=label,exact=True).click()
            if confirmation:
                dlg=admin.get_by_role("dialog",name=confirmation)
                expect(dlg.get_by_text("Phần DOP Mart xử lý",exact=True)).to_be_visible()
                if step=="shipping":
                    dlg.get_by_role("button",name="Quay lại").click()
                    expect(dlg).to_have_count(0)
                    assert api("/admin/orders/"+id,token=staff)["status"] == "confirmed"
                    drawer.get_by_role("button",name=label,exact=True).click()
                dlg.get_by_role("button",name=label,exact=True).click()
            expect(drawer.get_by_role("status").filter(has_text="Đã cập nhật phần DOP Mart")).to_be_visible()
            assert api("/admin/orders/"+id,token=staff)["status"]==step
        drawer.get_by_role("button",name="In biên lai 80mm").click()
        admin.wait_for_function("window.__lastReceipt?.includes('PHẦN DOP MART')")
        paper=admin.evaluate("window.__lastReceipt")
        assert "63.630" in paper and "70.630" not in paper and STORE_NAME not in paper
        if shots := os.environ.get("DOP_MARKETPLACE_ADMIN_SCREENSHOTS"):
            folder=Path(shots)
            folder.mkdir(parents=True,exist_ok=True)
            admin.screenshot(path=folder/("Admin-pham-vi-"+version+".png"))
            drawer.locator(".r80-grand-total").scroll_into_view_if_needed()
            admin.screenshot(path=folder/("Admin-bien-lai-"+version+".png"))
        drawer.get_by_role("button",name="Đóng chi tiết đơn").click()

    for version in UI:
        token=buyer_account(version)
        customer=api("/commerce/profile",token=token)
        revenue_before=api("/admin/partner-stores/revenue?period=today",token=staff)
        baseline=next(row for row in revenue_before["rows"] if row["partnerStoreId"]==SELLER)
        admin.set_viewport_size({"width":390 if version=="V43" else 1440,"height":900})
        mixed=buy(version,token,mixed=True)
        seller_only=buy(version,token,mixed=False)
        assert len(check_staff_feed(mixed["id"],1))==1
        check_staff_feed(seller_only["id"],0)
        check_partner_notice(seller_only)
        check_owner_feed(mixed)
        check_owner_feed(seller_only)
        mixed_scope=api("/admin/orders/"+mixed["id"],token=staff)
        assert mixed_scope["total"]==RECEIPT_AMOUNT and mixed_scope["partialFulfillment"] is True
        assert [item["productId"] for item in mixed_scope["items"]]==[DOP_SKU]
        api("/admin/orders/"+seller_only["id"],token=staff,expected=404)
        api("/admin/orders/"+seller_only["id"],"PATCH",{"status":"confirmed","expectedStatus":"pending"},staff,404)
        # Same scope in general and Customer views.
        work=api("/admin/orders/worklist?scope=backlog&q="+seller_only["id"],token=staff)
        assert work["total"]==0
        work=api("/admin/orders/worklist?scope=backlog&q="+mixed["id"],token=staff)
        assert [(row["id"],row["total"]) for row in work["rows"]]==[(mixed["id"],RECEIPT_AMOUNT)]
        cust=api("/admin/customers/"+customer["id"]+"/orders",token=staff)
        assert cust["total"]==1 and [(row["id"],row["total"]) for row in cust["rows"]]==[(mixed["id"],RECEIPT_AMOUNT)]
        finder=api("/admin/customers/worklist?q="+customer["id"],token=staff)
        assert finder["rows"][0]["orderCount"]==1
        use_admin_order(version,mixed)
        buyer_after=next(row for row in api("/commerce/orders", token=token) if row["id"]==mixed["id"])
        assert {part["partnerStoreId"]:part["status"] for part in buyer_after["sellerOrders"]}=={None:"completed",SELLER:"pending"}
        cust=api("/admin/customers/"+customer["id"]+"/orders",token=staff)
        assert cust["rows"][0]["status"]=="completed",cust
        for order in (mixed,seller_only):
            part=next(part for part in order["sellerOrders"] if part["partnerStoreId"]==SELLER)
            for prev,step in [("pending","confirmed"),("confirmed","shipping"),("shipping","completed")]:
                partner_status(part["id"],prev,step)
        check_staff_feed(mixed["id"],1)
        check_staff_feed(seller_only["id"],0)
        check_partner_notice(seller_only)
        report=api("/admin/reports/revenue?"+window,token=staff)
        assert next(row for row in report["rows"] if row["id"]==mixed["id"])["total"]==RECEIPT_AMOUNT
        assert seller_only["id"] not in [row["id"] for row in report["rows"]]
        latest=api("/admin/partner-stores/revenue?period=today",token=staff)
        seller_totals=next(row for row in latest["rows"] if row["partnerStoreId"]==SELLER)
        assert seller_totals["netMerchandiseRevenue"]==baseline["netMerchandiseRevenue"]+14000
        assert seller_totals["completedOrders"]==baseline["completedOrders"]+2
        print(version,"PASS real mixed and seller-only browser checkouts → Admin bell, sliced receipt, status, print, customer scope, independent revenues",flush=True)
    browser.close()
