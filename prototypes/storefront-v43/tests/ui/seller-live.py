"""Buyer smoke against separately booted disposable DDL/DML + v43. Never use a real DB."""
import json
import os
import re
from pathlib import Path
from urllib.parse import quote
from urllib.request import Request, urlopen
from uuid import uuid4

from playwright.sync_api import expect, sync_playwright

assert os.environ.get("DOP_SELLER_CHECKOUT_FIXTURE") == "1"
assert os.environ.get("DATABASE_URL", "").endswith("@127.0.0.1:55537/dopmart_qa_seller")
API = "http://127.0.0.1:3000/api"
UI = "http://127.0.0.1:5175/"
SELLER = "gian-hang-demo-tu-giao"
NAME = "Quầy Xế Chiều Demo"
DOP = "sku-04990"
DOP_UNIT = "unit-04990-pack"
PARTNER = "demo-seller-poca-68"
PARTNER_UNIT = "demo-seller-poca-68-unit"


def screenshot(page, name):
    if directory := os.environ.get("DOP_V43_SELLER_SHOTS"):
        output = Path(directory)
        output.mkdir(parents=True, exist_ok=True)
        page.screenshot(path=output / (name + ".png"), animations="disabled")


def api(path, method="GET", data=None, token=None):
    req = Request(API + path, method=method, data=json.dumps(data).encode() if data is not None else None,
                  headers={"Content-Type": "application/json", **({"Authorization": "Bearer " + token} if token else {})})
    with urlopen(req, timeout=15) as res:
        return json.load(res)


def account(name):
    data = {"name": name, "email": f"v43-seller-{uuid4().hex}@example.test", "password": uuid4().hex}
    api("/customer/register", "POST", data)
    return api("/customer/login", "POST", data)["token"]


def test_catalog(browser, width, height):
    page = browser.new_page(viewport={"width": width, "height": height}, reduced_motion="reduce")
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(UI + "#san-pham?" + "q=" + quote("poca"))
    seller = page.get_by_role("combobox", name="Bên bán")
    expect(seller).to_be_visible()
    card = page.locator(".shelf-grid .shop-card").filter(has=page.locator(f'.seller-card-chip[title="{NAME}"]'))
    expect(card.locator(".seller-card-chip")).to_have_text(NAME.removeprefix("Quầy "))
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    screenshot(page, f"V43-danh-muc-{width}")
    seller.select_option("dop")
    expect(card).to_have_count(0)
    seller.select_option("partner")
    expect(card).to_be_visible()
    expect(seller).to_be_focused()
    card.locator(".shop-card-link").click()
    expect(page.locator(".detail-seller")).to_contain_text("Bán và giao bởi")
    if width==1440:
        screenshot(page, "V43-chi-tiet-san-pham-1440")
    page.get_by_role("link", name=NAME).click()
    expect(page.locator(".v43-market-stall h2")).to_have_text(NAME)
    if width==1440:
        screenshot(page, "V43-gian-hang-rieng-1440")
    page.reload()
    expect(page.locator(".v43-market-stall h2")).to_have_text(NAME)
    page.get_by_role("link", name="Tất cả gian hàng").click()
    expect(page.get_by_role("searchbox", name="Tìm gian hàng")).to_be_visible()
    assert not errors, errors
    page.close()


def with_buyer(browser, token):
    page = browser.new_page(viewport={"width": 390, "height": 844}, reduced_motion="reduce")
    page.add_init_script(f"localStorage.setItem('dop_customer_access_token', {json.dumps(token)});")
    return page


def expect_one_total(page, amount, group=False, receiving=False):
    if group:
        footer = page.locator("#v43-group-checkout-page .dialog-foot")
        caption = "Tổng đơn nhóm" if receiving else "Tổng thanh toán"
    else:
        footer = page.locator("#drawer .dialog-foot")
        caption = "Tổng cộng"
    expect(footer.get_by_text(caption, exact=True)).to_have_count(1)
    expect(footer.get_by_text(caption, exact=True).locator("..")).to_contain_text(amount)
    expect(page.locator(".v43-seller-breakdown")).to_have_count(0)
    expect(page.get_by_text("Tổng của bên bán", exact=True)).to_have_count(0)


def review_vouchers(page, group=False):
    code = page.locator("#voucher-seller-" + SELLER)
    expect(code).to_be_visible()
    code.fill("XECHIEU2K")
    page.get_by_role("button", name="Áp dụng mã gian hàng").click()
    expect(page.get_by_text("Đang áp dụng: XECHIEU2K", exact=False)).to_be_visible()
    expect_one_total(page, "70.630", group=group)
    if not group:
        expect(page.get_by_role("button", name="Gỡ mã DOP10")).to_be_visible()

def create_test_seller(staff):
    # Give this run its own synthetic owner/account. Parallel DB-demo runs
    # overwrite the generated login report in the monorepo and must not race.
    global SELLER, NAME, PARTNER, PARTNER_UNIT
    seller = account("Chủ quầy thử V43")
    SELLER = "v43-xe-chieu-" + uuid4().hex[:10]
    NAME = "Quầy Xế Chiều V43 QA"
    api("/seller/register", "POST", {"id": SELLER, "name": NAME,
        "operationsContact": "Liên hệ kiểm thử"}, seller)
    api("/admin/partner-stores/" + SELLER + "/status", "PATCH",
        {"status": "ACTIVE", "expectedStatus": "PENDING"}, staff)
    product = api("/seller/products", "POST",
        {"name": "Poca cốt dừa QA", "category": "dry", "active": True,
         "units": [{"name": "Gói 68g", "price": 9000, "multiplier": 1, "isDefault": True}]}, seller)
    PARTNER, PARTNER_UNIT = product["id"], product["units"][0]["id"]
    api("/seller/products/" + PARTNER + "/stock", "POST",
        {"delta": 12, "reason": "Nhập hàng mẫu", "key": uuid4().hex}, seller)
    api("/seller/vouchers", "POST",
        {"code": "XECHIEU2K", "kind": "fixed", "value": 2000, "minimum": 9000, "quantityLimit": 20, "active": True}, seller)
    return seller

def seller_transition(seller, part, previous, next_step):
    api("/seller/orders/" + part["id"], "PATCH", {"status": next_step, "expectedStatus": previous}, seller)


def ship_remaining(seller, parts):
    remaining = next(part for part in parts if part["partnerStoreId"] == SELLER)
    seller_transition(seller, remaining, "pending", "confirmed")
    seller_transition(seller, remaining, "confirmed", "shipping")
    return remaining


def verify_shipping_bell(browser, token, *, order_id=None, invite=None):
    href = "/orders?order=" + order_id if order_id else "/group-order/" + invite
    hash_route = "#don-hang/" + order_id if order_id else "#tham-gia/" + invite
    events = api("/commerce/notifications", token=token)["items"]
    matching = [notice for notice in events if notice["kind"] == "order_fulfillment_shipping"
                and notice["title"] == NAME + " đang giao" and notice["href"] == href]
    assert len(matching) == 1, [(n["kind"], n["href"]) for n in events]
    page = with_buyer(browser, token)
    page.goto(UI + "#trang-chu")
    page.get_by_role("button", name=re.compile("^Thông báo")).click()
    link_label = ("Xem đơn hàng" if order_id else "Vào nhóm") + ": " + NAME + " đang giao"
    # A buyer can have earlier shipments from the same seller. Pick this
    # order's canonical destination, not merely the first title match.
    link = page.locator(f'.notification-action[href="{hash_route}"][aria-label="{link_label}"]')
    expect(link).to_have_count(1)
    link.click()
    page.wait_for_url("**" + hash_route)
    active = page.get_by_role("region", name="Theo dõi theo bên bán")
    expect(active.locator(".v43-seller-group").filter(has_text=NAME)).to_contain_text("Đang giao")
    page.close()

def cancel_dop_part(staff, order_id):
    api("/admin/orders/" + order_id, "PATCH", {"status": "cancelled", "expectedStatus": "pending"}, staff)


def confirm_partial_cancellation(page):
    original = page.get_by_text("Tổng lúc đặt", exact=True).locator("..")
    remaining = page.get_by_text("Tổng phần đơn không hủy", exact=True).locator("..")
    expect(original).to_be_visible(timeout=20000)
    expect(original).to_contain_text("70.630")
    expect(remaining).to_contain_text("7.000")
    groups = page.get_by_role("region", name="Theo dõi theo bên bán")
    dop = groups.locator(".v43-seller-group").filter(has_text="DOP Mart")
    seller = groups.locator(".v43-seller-group").filter(has_text=NAME)
    expect(dop).to_contain_text("Đã hủy")
    expect(dop).to_contain_text("Giá trị trước khi hủy")
    expect(seller).not_to_contain_text("Đã hủy")


def test_personal(browser, token, staff, seller):
    for product, unit in [(DOP, DOP_UNIT), (PARTNER, PARTNER_UNIT)]:
        api("/commerce/cart/" + product, "PUT", {"unitId": unit, "quantity": 1}, token)
    # The same checkout contract works without a UI-version flag.
    q = api("/commerce/quote", "POST", {}, token)
    assert [(p["partnerStoreId"], p["subtotal"]) for p in q["sellerOrders"]] == [(None, 70700), (SELLER, 9000)]
    page = with_buyer(browser, token)
    page.goto(UI + "#gio-hang")
    expect(page.locator(".cart-basket .v43-seller-heading")).to_have_text(["DOP Mart", NAME])
    page.get_by_role("button", name="Tiếp tục", exact=True).click()
    expect_one_total(page, "79.700", receiving=True)
    page.locator('input[name="phone"]').fill("0900123456")
    page.locator('[name="office"]').fill("Tầng 2, văn phòng kiểm thử")
    page.get_by_role("button", name="Đến thanh toán").click()
    field = page.locator("#live-voucher input[name=code]")
    if not field.is_visible():
        page.locator(".payment-voucher summary").first.click()
    field.fill("DOP10")
    page.locator("button[form=live-voucher]").first.click()
    expect(page.get_by_role("button", name="Gỡ mã DOP10")).to_be_visible()
    expect_one_total(page, "72.630")
    review_vouchers(page)
    page.get_by_role("heading", name="Voucher gian hàng").scroll_into_view_if_needed()
    screenshot(page, "V43-thanh-toan-mot-tong-390")
    page.get_by_role("button", name="Xác nhận đặt hàng", exact=True).click()
    expect(page.get_by_role("heading", name="Theo dõi theo bên bán")).to_be_visible()
    order = api("/commerce/orders", token=token)[0]
    assert [(p["partnerStoreId"], p["total"]) for p in order["sellerOrders"]] == [(None, 63630), (SELLER, 7000)]
    assert order["total"] == 70630
    assert not api("/commerce/cart", token=token)
    cancel_dop_part(staff, order["id"])
    confirm_partial_cancellation(page)
    page.reload()
    confirm_partial_cancellation(page)
    remaining = ship_remaining(seller, order["sellerOrders"])
    verify_shipping_bell(browser, token, order_id=order["id"])
    seller_transition(seller, remaining, "shipping", "completed")
    sections = page.get_by_role("region", name="Theo dõi theo bên bán")
    delivered = sections.locator(".v43-seller-group").filter(has_text=NAME)
    expect(delivered).to_contain_text("Đã giao", timeout=20000)
    after = api("/commerce/orders", token=token)[0]
    assert after["status"] == "completed" and after["total"] == 70630
    assert [(p["partnerStoreId"], p["status"]) for p in after["sellerOrders"]] == [(None, "cancelled"), (SELLER, "completed")]
    page.close()


def test_group(browser, token, colleague, staff, seller):
    room = api("/commerce/group-orders", "POST", {"name": "QA hai bên bán V43", "durationMinutes": 30}, token)
    invite = room["inviteCode"]
    path = "/commerce/group-orders/" + room["id"]
    api("/commerce/group-orders/join", "POST", {"inviteCode": invite}, colleague)
    for shopper, product, unit in [(token, PARTNER, PARTNER_UNIT), (colleague, DOP, DOP_UNIT)]:
        api(path + "/items/" + product, "PUT", {"quantity": 1, "unitId": unit}, shopper)
    api(path + "/ready", "POST", {}, colleague)
    api(path + "/ready", "POST", {}, token)
    page = with_buyer(browser, token)
    page.goto(UI + "#dat-nhom/" + invite + "/nhan-hang")
    expect_one_total(page, "79.700", group=True, receiving=True)
    page.locator('#v43-group-delivery input[name="name"]').fill("Trưởng nhóm QA")
    page.locator('#v43-group-delivery input[name="phone"]').fill("0900123456")
    page.locator('#v43-group-delivery [name="office"]').fill("Tầng 2, văn phòng nhóm kiểm thử")
    page.get_by_text("Mã ưu đãi DOP Mart", exact=True).click()
    page.locator("#v43-group-voucher").fill("DOP10")
    page.get_by_role("button", name="Kiểm tra tổng tiền").click()
    expect_one_total(page, "72.630", group=True)
    review_vouchers(page, group=True)
    screenshot(page, "V43-thanh-toan-nhom-mot-tong-390")
    page.get_by_role("button", name="Xác nhận đặt hàng (COD)").click()
    expect(page.get_by_role("heading", name="Theo dõi theo bên bán")).to_be_visible()
    g = api(path, token=token)
    assert g["status"] == "ORDERED", g
    assert g["order"]["total"] == 70630
    assert [(p["partnerStoreId"], p["total"]) for p in g["order"]["sellerOrders"]] == [(None, 63630), (SELLER, 7000)]
    cancel_dop_part(staff, g["order"]["id"])
    confirm_partial_cancellation(page)
    ship_remaining(seller, g["order"]["sellerOrders"])
    verify_shipping_bell(browser, token, order_id=g["order"]["id"])
    verify_shipping_bell(browser, colleague, invite=invite)
    from_other = with_buyer(browser, colleague)
    from_other.goto(UI + "#tham-gia/" + invite)
    confirm_partial_cancellation(from_other)
    from_other.close()
    page.close()


with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get("DOP_BROWSER"), args=["--no-sandbox"])
    for w, h in [(320, 568), (390, 844), (1440, 900)]:
        test_catalog(browser, w, h)
    print("PASS real V43 discovery at 320 / 390 / 1440, merchant exact link, reload and filter focus.")
    token = account("Khách thử V43")
    staff = api("/auth/login","POST",{"email":os.environ["ADMIN_EMAIL"],"password":os.environ["ADMIN_PASSWORD"]})["accessToken"]
    seller = create_test_seller(staff)
    test_personal(browser, token, staff, seller)
    print("PASS real V43 personal mixed COD: one checkout total, scoped vouchers, split receipt and shipping bell.")
    test_group(browser, token, account("Đồng nghiệp thử V43"), staff, seller)
    print("PASS real V43 group mixed COD: one checkout total, live cancellation and precise shipping links for leader/member.")
