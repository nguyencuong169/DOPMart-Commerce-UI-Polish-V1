"""Browser QA for the dual Storefront preview, with a disposable API and database."""
import json
import os
import uuid
from pathlib import Path
from urllib.parse import parse_qs, urlsplit
from urllib.request import Request, urlopen

from playwright.sync_api import sync_playwright, expect

assert os.environ.get("DOP_STOREFRONT_DESIGN_FIXTURE") == "1"
origin = "http://127.0.0.1:5178"
api = "http://127.0.0.1:3000/api"
shots = Path(os.environ.get("STOREFRONT_DESIGN_SHOTS", "/tmp/dop-storefront-stage-shots"))
shots.mkdir(parents=True, exist_ok=True)

def request(path, method="GET", data=None, token=None):
    headers = {"Content-Type": "application/json"}
    if token:
        headers["Authorization"] = "Bearer " + token
    with urlopen(Request(api + path, json.dumps(data).encode() if data is not None else None,
                         headers, method=method), timeout=12) as response:
        return json.load(response)

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ["CHROME"],
                                args=["--no-sandbox","--disable-dev-shm-usage","--disable-gpu"])
    for width, height, customer in [(1440, 900, True), (390, 844, False)]:
        context = browser.new_context(viewport={"width":width,"height":height}, reduced_motion="reduce")
        if customer:
            profile = {"email": uuid.uuid4().hex + "@example.test",
                       "name": "QA Đổi giao diện", "password": "fixture-" + uuid.uuid4().hex}
            request("/customer/register", "POST", profile)
            token = request("/customer/login", "POST", profile)["token"]
            request("/commerce/cart/sku-07617", "PUT", {"unitId":"unit-07617-can","quantity":2}, token)
            context.add_init_script("localStorage.setItem('dop_customer_access_token',"+
                                    json.dumps(token)+")")
        page = context.new_page()
        issues = []
        css = []
        page.on("pageerror", lambda e: issues.append(str(e)))
        page.on("response", lambda r: css.append((urlsplit(r.url).path, r.status))
                if r.request.resource_type == "stylesheet" else None)

        def version(number):
            expect(page.locator("html")).to_have_attribute("data-storefront-design", number)
            expect(page.locator(".footer-design-switch")).to_contain_text("Giao diện " + number.upper())
            assert page.locator("html").evaluate(
                "e=>!!getComputedStyle(e).getPropertyValue('--v2-stage-yellow').trim()"
            ) == (number == "v2")
            styles = page.locator('link[rel="stylesheet"]').evaluate_all("arr=>arr.map(e=>new URL(e.href).pathname)")
            prefix = "/assets-v2/" if number == "v2" else "/assets/"
            assert styles and css and all(path.startswith(prefix) and status < 400 for path, status in css), css
            assert all(path.startswith(prefix) for path in styles), styles
            assert page.evaluate("()=>document.documentElement.scrollWidth<=innerWidth+2")

        def go(path, number):
            css.clear()
            response = page.goto(origin + path, wait_until="domcontentloaded")
            assert response.ok and response.headers.get("cache-control") == "no-store"
            version(number)

        def switch(number):
            link = page.get_by_role("link", name="Chuyển sang " + number.upper(), exact=True)
            css.clear()
            with page.expect_navigation(wait_until="domcontentloaded"):
                link.click()
            version(number)

        start = "/products?category=drinks#catalog-view"
        go(start, "v1")
        expect(page.locator(".footer-design-switch").get_by_role("link")).to_have_text(["Chuyển sang V3"])
        go("/products?category=drinks&ui=v2#catalog-view", "v2")
        assert urlsplit(page.url).path == "/products"
        assert urlsplit(page.url).fragment == "catalog-view"
        assert parse_qs(urlsplit(page.url).query) == {"category":["drinks"], "ui":["v2"]}
        go("/", "v2")  # persisted preference, without requiring the query
        expect(page.locator(".v2-stage-home")).to_be_visible()
        if not customer:
            page.locator(".v2-mood-copy").get_by_role("button", name="Thêm vào giỏ", exact=False).click()
            expect(page.get_by_text("Đã thêm", exact=False).first).to_be_visible(timeout=10000)
        go("/cart", "v2")
        row=page.locator(".cart25-row")
        expect(row).to_have_count(1, timeout=12000)
        expect(row).to_contain_text("Red Bull Extra")
        expect(row).to_contain_text("Lon 250ml", ignore_case=True)
        expect(row).to_contain_text("22.400" if customer else "11.200")
        if customer:
            checkbox=row.get_by_role("checkbox")
            checkbox.uncheck()
            expect(page.get_by_role("link",name="Chuyển sang V1")).to_have_count(0)
            expect(page.locator(".footer-design-switch")).to_contain_text("Giỏ đang chọn một phần")
            checkbox.check()
        footer=page.locator(".site-footer")
        footer.screenshot(path=shots/f"DOP-Mart-V2-Doi-giao-dien-{width}.png",animations="disabled")
        switch("v1")
        expect(page.locator(".cart25-row")).to_have_count(1)
        expect(page.locator(".cart25-row")).to_contain_text("22.400" if customer else "11.200")
        go("/cart?ui=invalid", "v1")  # invalid value never overrides a real choice
        go("/cart?ui=v2", "v2")
        if customer:
            go("/checkout", "v2")
            expect(page.locator("#checkout-view")).to_be_visible()
            expect(page.get_by_role("link",name="Chuyển sang V1")).to_have_count(0)
            expect(page.locator(".footer-design-switch")).to_contain_text("Hoàn tất thanh toán")
            # No checkout write is needed for this test.
            assert request("/commerce/cart", token=token)[0]["quantity"] == 2
        assert not issues, issues
        print(f"PASS dual {width}: route + filters + hash, cookie, CSS, {'account cart/checkout guard' if customer else 'guest cart'}")
        context.close()

    def group_browser(name):
        profile = {"email": uuid.uuid4().hex + "@example.test", "name": name,
                   "password": "fixture-" + uuid.uuid4().hex}
        request("/customer/register", "POST", profile)
        token = request("/customer/login", "POST", profile)["token"]
        context = browser.new_context(viewport={"width":390,"height":844}, has_touch=True, reduced_motion="reduce")
        context.add_init_script("localStorage.setItem('dop_customer_access_token',"+json.dumps(token)+")")
        return token, context, context.new_page()

    owner, owner_context, host = group_browser("Trưởng nhóm thử nghiệm")
    peer, peer_context, guest = group_browser("Thành viên thử nghiệm")
    group = request("/commerce/group-orders", "POST", {"name":"QA đổi giao diện nhóm","durationMinutes":30}, owner)
    room = "/group-order/" + group["inviteCode"]
    group_api = "/commerce/group-orders/" + group["id"]
    request("/commerce/group-orders/join", "POST", {"inviteCode":group["inviteCode"]}, peer)
    request(group_api+"/items/sku-07617", "PUT", {"unitId":"unit-07617-can","quantity":5}, owner)
    host.goto(origin+room+"?ui=v2", wait_until="domcontentloaded")
    expect(host.locator(".gs-stage-room")).to_be_visible()
    footer = host.locator(".footer-design-switch")
    to_v1 = footer.get_by_role("link", name="Chuyển sang V1", exact=True)
    expect(to_v1).to_be_visible()
    for token in (owner, peer):
        request(group_api+"/ready", "POST", {}, token)

    host.goto(origin+room+"?ui=v2", wait_until="domcontentloaded")
    form = host.locator("#group-delivery")
    for label,value in [("Người nhận","Trưởng nhóm thử nghiệm"),("Số điện thoại","0900000000"),
                        ("Địa chỉ giao hàng","Điểm nhận nháp, tầng 5")]:
        form.get_by_label(label,exact=True).fill(value)
    form.get_by_text("Mã ưu đãi",exact=True).first.click()
    voucher = form.get_by_label("Mã ưu đãi",exact=True)
    voucher.fill("DOP10")
    expect(to_v1).to_have_count(0)
    expect(footer).to_contain_text("Hoàn tất thanh toán nhóm")
    host.get_by_role("button",name="Kiểm tra tổng tiền",exact=True).click()
    cod = host.get_by_role("button",name="Xác nhận đặt hàng (COD)",exact=True)
    expect(cod).to_be_enabled()
    expect(to_v1).to_have_count(0)
    expect(footer).to_contain_text("Hoàn tất thanh toán nhóm")
    expect(voucher).to_have_value("DOP10")
    expect(form.get_by_label("Địa chỉ giao hàng",exact=True)).to_have_value("Điểm nhận nháp, tầng 5")
    assert request(group_api, token=owner)["status"] == "LOCKED"

    # The guard also applies when the owner starts in V1, not just in V2.
    v1_host = owner_context.new_page()
    v1_host.goto(origin+room+"?ui=v1", wait_until="domcontentloaded")
    expect(v1_host.locator("#group-delivery")).to_be_visible()
    expect(v1_host.locator(".footer-design-switch")).to_contain_text("Hoàn tất thanh toán nhóm")
    expect(v1_host.locator(".footer-design-switch").get_by_role("link")).to_have_count(0)
    v1_host.close()

    # A locked-room teammate has no local checkout draft to protect.
    guest.goto(origin+room+"?ui=v2", wait_until="domcontentloaded")
    expect(guest.get_by_text("Giỏ hàng đã khóa",exact=True)).to_be_visible()
    with guest.expect_navigation(wait_until="domcontentloaded"):
        guest.locator(".footer-design-switch").get_by_role("link",name="Chuyển sang V1",exact=True).click()
    expect(guest.locator("html")).to_have_attribute("data-storefront-design","v1")
    assert urlsplit(guest.url).path == room

    # On the disposable fixture only: after one order, the same owner may switch.
    with host.expect_response(lambda r:r.request.method=="POST" and r.url.endswith("/checkout")) as placed:
        cod.click()
    assert placed.value.ok
    expect(host.get_by_role("heading",name="Đã đặt đơn nhóm",exact=True)).to_be_visible()
    assert request(group_api,token=owner)["order"]["total"] == 50400
    with host.expect_navigation(wait_until="domcontentloaded"):
        to_v1.click()
    expect(host.locator("html")).to_have_attribute("data-storefront-design","v1")
    expect(host.get_by_role("heading",name="Đã đặt đơn nhóm",exact=True)).to_be_visible()
    assert urlsplit(host.url).path == room
    assert len(request("/commerce/orders",token=owner)) == 1
    print("PASS mobile dual: group owner draft/review protected, safe member and tracking switches, one disposable COD")
    owner_context.close()
    peer_context.close()
    browser.close()
