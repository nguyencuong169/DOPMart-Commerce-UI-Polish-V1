"""Exercise cart recovery with disposable accounts and browser-local HTTP failures."""
import json
import os
from pathlib import Path
import re
import uuid
from urllib.request import Request, urlopen
from playwright.sync_api import sync_playwright, expect

assert os.environ.get("DOP_STOREFRONT_DESIGN_FIXTURE") == "1"
BASE = "http://127.0.0.1:5177"
API = "http://127.0.0.1:3000/api"
SKU = "sku-07617"
CAN = "unit-07617-can"
PACK = "unit-07617-pack"
CART = "**/api/commerce/cart"
TOKEN = "dop_customer_access_token"
PATH = "/commerce/cart"

def api(path, method="GET", data=None, token=None):
    headers = {"Content-Type": "application/json"}
    if token:
        headers["Authorization"] = "Bearer " + token
    req = Request(API + path, data=json.dumps(data).encode() if data is not None else None,
                  method=method, headers=headers)
    with urlopen(req, timeout=12) as response:
        return json.load(response)

def account(with_items=False):
    user = {"name": "Cart QA", "email": str(uuid.uuid4()) + "@example.test", "password": uuid.uuid4().hex}
    api("/customer/register", "POST", user)
    token = api("/customer/login", "POST", user)["token"]
    if with_items:
        for unit in (CAN, PACK):
            api(PATH + "/" + SKU, "PUT", {"quantity": 1, "unitId": unit}, token)
    return token, user

def open_page(browser, width, token=None):
    page = browser.new_page(viewport={"width": width, "height": 900 if width >= 1000 else 844},
                            reduced_motion="reduce")
    if token:
        page.add_init_script(
            "if (!sessionStorage.qaAuth) { localStorage.setItem(" + json.dumps(TOKEN) + ","
            + json.dumps(token) + "); sessionStorage.qaAuth = '1'; }"
        )
    return page

def fail(route, status=503):
    route.fulfill(status=status, json={"message": "fixture failure"})

def cart_quantities(token):
    return {row["unitId"]: row["quantity"] for row in api(PATH, token=token)}

def snapshot_dir():
    dest = os.environ.get("DOP_CART_RECOVERY_SHOTS")
    if dest:
        Path(dest).mkdir(parents=True, exist_ok=True)
    return dest

with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=os.environ["CHROME"],
        args=["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu"])
    shots = snapshot_dir()
    for width in (320, 390, 1440):
        token, _ = account(True)
        page = open_page(browser, width, token)
        writes = []
        page.on("request", lambda request: writes.append(request.url) if
                "/api/commerce/cart/" in request.url and request.method != "GET" else None)
        held = []
        page.route(CART, lambda route: held.append(route))
        page.goto(BASE + "/cart", wait_until="domcontentloaded")
        loading = page.get_by_role("heading", name="Đang tải giỏ hàng…")
        error = page.get_by_role("heading", name="Chưa tải được giỏ hàng")
        empty = page.get_by_role("heading", name="Giỏ đang trống")
        expect(loading).to_be_visible()
        expect(empty).to_have_count(0)
        assert len(held) == 1
        fail(held.pop())
        expect(error).to_be_visible()
        expect(empty).to_have_count(0)
        retry = page.get_by_role("button", name="Tải lại giỏ hàng")
        expect(retry).to_be_enabled()
        assert retry.bounding_box()["height"] >= 44
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 2")
        if shots and width in (390, 1440):
            page.screenshot(path=f"{shots}/cart-error-{width}.png")
        retry.click()
        expect(loading).to_be_visible()
        assert len(held) == 1 and held[0].request.method == "GET"
        held.pop().continue_()
        rows = page.locator(".cart25-row")
        expect(rows).to_have_count(2)
        can = rows.filter(has_text="Lon 250ml")
        pack = rows.filter(has_text="Lốc 6 lon")
        assert not writes and cart_quantities(token) == {CAN: 1, PACK: 1}
        can.get_by_role("checkbox").uncheck()
        expect(pack.get_by_role("checkbox")).to_be_checked()
        pack.get_by_role("button", name=re.compile("^Tăng")).click()
        expect(loading).to_be_visible()
        assert len(held) == 1
        fail(held.pop())
        expect(error).to_be_visible()
        expect(rows).to_have_count(2)
        expect(can.get_by_role("checkbox")).not_to_be_checked()
        expect(pack.get_by_role("checkbox")).to_be_checked()
        expect(pack.get_by_role("checkbox")).to_be_disabled()
        expect(page.get_by_role("button", name="Thanh toán · 1 dòng")).to_be_disabled()
        assert len(writes) == 1 and cart_quantities(token) == {CAN: 1, PACK: 2}
        if shots and width in (390, 1440):
            page.screenshot(path=f"{shots}/cart-stale-{width}.png")
        retry.click()
        expect(loading).to_be_visible()
        assert len(held) == 1
        held.pop().continue_()
        expect(error).to_have_count(0)
        expect(can.get_by_role("checkbox")).not_to_be_checked()
        expect(pack.get_by_role("checkbox")).to_be_checked()
        expect(page.get_by_role("button", name="Thanh toán · 1 dòng")).to_be_enabled()
        assert len(writes) == 1 and cart_quantities(token) == {CAN: 1, PACK: 2}
        page.get_by_role("button", name="Thanh toán · 1 dòng").click()
        expect(page.get_by_role("button", name="Kiểm tra đơn hàng")).to_be_enabled()
        assert not api("/commerce/orders", token=token)
        page.close()
        print(f"PASS {width}px: delay, first failure, read-only retry, stale rows, exact selection, fresh quote")

    other_token, other_user = account()
    page = open_page(browser, 390, other_token)
    page.goto(BASE + "/cart")
    expect(page.get_by_role("heading", name="Giỏ đang trống")).to_be_visible()
    assert cart_quantities(other_token) == {}
    page.close()

    page = open_page(browser, 390, token)
    page.route(CART, lambda route: fail(route), times=1)
    page.goto(BASE + "/checkout")
    expect(page.get_by_role("heading", name="Chưa tải được giỏ hàng")).to_be_visible()
    expect(page.get_by_role("heading", name="Chưa có sản phẩm để thanh toán")).to_have_count(0)
    expect(page.get_by_role("button", name="Kiểm tra đơn hàng")).to_have_count(0)
    page.get_by_role("button", name="Tải lại giỏ hàng").click()
    expect(page.get_by_role("button", name="Kiểm tra đơn hàng")).to_be_enabled()
    assert not api("/commerce/orders", token=token)
    page.close()

    page = open_page(browser, 390, token)
    page.goto(BASE + "/cart")
    expect(page.locator(".cart25-row")).to_have_count(2)
    page.route(CART, lambda route: fail(route, 401), times=1)
    page.locator(".cart25-row").filter(has_text="Lốc 6 lon").locator(".cart25-trash").click()
    expect(page.get_by_role("heading", name="Giỏ đang trống")).to_be_visible()
    expect(page.locator(".cart25-row")).to_have_count(0)
    expect(page.get_by_role("button", name="Hoàn tác")).to_have_count(0)
    page.goto(BASE + "/login?redirect=/cart")
    page.locator('input[type="email"]:visible').fill(other_user["email"])
    page.locator('input[type="password"]:visible').fill(other_user["password"])
    page.get_by_role("form", name="Chào mừng trở lại").locator("button[type=submit]").click()
    expect(page).to_have_url(BASE + "/cart")
    expect(page.get_by_role("heading", name="Giỏ đang trống")).to_be_visible()
    expect(page.locator(".cart25-row")).to_have_count(0)
    assert cart_quantities(other_token) == {}
    page.close()

    page = open_page(browser, 390)
    guest_calls = []
    page.route(CART, lambda route: (guest_calls.append(route.request.method), fail(route)))
    page.goto(BASE + "/cart")
    expect(page.get_by_role("heading", name="Giỏ đang trống")).to_be_visible()
    assert not guest_calls
    page.close()
    group = api("/commerce/group-orders", "POST", {"name": "Giỏ nhóm QA", "durationMinutes": 30}, token)
    expected = cart_quantities(token)
    page = open_page(browser, 390, token)
    page.route(CART, lambda route: fail(route))
    page.goto(BASE + "/group-order/" + group["inviteCode"])
    page.get_by_role("link", name="Tiếp tục mua sắm", exact=True).click()
    expect(page.get_by_test_id("group-shopping-mode")).to_have_text("Đang mua cho nhóm")
    page.goto(BASE + "/product?id=" + SKU)
    page.get_by_role("radio", name=re.compile("Lốc 6", re.I)).click()
    with page.expect_response(lambda r: r.request.method == "PUT" and "/group-orders/" in r.url) as response:
        page.get_by_role("button", name="Thêm vào giỏ nhóm", exact=True).click()
    assert response.value.ok and response.value.request.post_data_json["unitId"] == PACK
    assert cart_quantities(token) == expected
    page.close()
    print("PASS real empty, direct checkout retry, account boundary, guest cart and group isolation")
    browser.close()
