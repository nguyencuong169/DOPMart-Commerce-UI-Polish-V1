"""Browser regression: changed voucher never creates a COD at an unreviewed price."""
import json
import os
import re
import uuid
from urllib.error import HTTPError
from urllib.request import Request, urlopen

from playwright.sync_api import expect, sync_playwright

assert os.getenv("DOP_REVENUE_QA_FIXTURE") == "1", "Use the disposable PostgreSQL fixture only"
API = "http://127.0.0.1:3000/api"
SKU = "sku-07617"


def api(path, method="GET", body=None, token=None, status=None):
    headers = {"Content-Type": "application/json"}
    if token:
        headers["Authorization"] = "Bearer " + token
    try:
        with urlopen(Request(API + path, headers=headers, method=method,
                             data=json.dumps(body).encode() if body is not None else None), timeout=12) as response:
            assert status is None or response.status == status, (path, response.status)
            return json.load(response)
    except HTTPError as error:
        data = json.load(error)
        assert error.code == status, (path, error.code, data)
        return data


staff = api("/auth/login", "POST", {
    "email": os.environ["DOP_QA_STAFF_EMAIL"],
    "password": os.environ["DOP_QA_STAFF_PASSWORD"],
})["accessToken"]


def set_voucher(code, value):
    api("/admin/promotions/" + code, "PUT", {
        "kind": "fixed", "value": value, "minimum": 0, "quantityLimit": 1, "active": True,
    }, staff)


def money(n):
    return f"{n:,}".replace(",", ".")


def run(browser, v43):
    name = "Khách thử V43" if v43 else "Khách thử Storefront"
    email = uuid.uuid4().hex + "@example.test"
    user = {"name": name, "email": email, "password": "fixture-" + uuid.uuid4().hex}
    api("/customer/register", "POST", user)
    token = api("/customer/login", "POST", user)["token"]
    api("/commerce/cart/" + SKU, "PUT", {"quantity": 1}, token)
    code = "QAPRICE" + uuid.uuid4().hex[:8].upper()
    set_voucher(code, 2_000)
    first = api("/commerce/quote", "POST", {"code": code}, token)
    assert first["total"] == 9_200
    viewport = {"width": 390, "height": 844} if v43 else {"width": 1440, "height": 900}
    page = browser.new_page(viewport=viewport, has_touch=v43, timezone_id="Asia/Ho_Chi_Minh")
    page.add_init_script("localStorage.setItem('dop_customer_access_token'," + json.dumps(token) + ")")
    page.set_default_timeout(12000)
    if v43:
        page.goto("http://127.0.0.1:5175/#gio-hang")
        box = page.locator("#drawer[open]")
        box.get_by_role("button", name="Tiếp tục", exact=True).click()
        box.get_by_label("Người nhận", exact=True).fill(name)
        box.get_by_label("Điện thoại", exact=True).fill("0900000000")
        box.get_by_label("Điểm nhận tại văn phòng", exact=True).fill("Tầng 5, bàn lễ tân")
        box.get_by_role("button", name="Đến thanh toán", exact=True).click()
        box.get_by_role("button", name="Áp dụng " + code, exact=True).click()
        total = box.locator(".price-row.grand")
    else:
        page.goto("http://127.0.0.1:5173/checkout")
        box = page.locator("#checkout-view")
        expect(page).to_have_url(re.compile("/checkout$"))
        box.locator("#chk-name").fill(name)
        box.locator("#chk-phone").fill("0900000000")
        box.locator("#chk-street").fill("Tầng 5, bàn lễ tân")
        box.locator("#checkout-voucher").fill(code)
        box.get_by_role("button", name="Áp dụng", exact=True).click()
        total = box.locator(".purchase-rail-amount")
    expect(total).to_contain_text(money(first["total"]))
    set_voucher(code, 1_000)
    confirm = box.get_by_role("button", name="Xác nhận đặt hàng", exact=True)
    with page.expect_response(lambda r: r.url.endswith("/commerce/checkout") and r.request.method == "POST") as attempt:
        confirm.click()
    assert attempt.value.status == 409, attempt.value.text()
    assert attempt.value.request.post_data_json["expectedTotal"] == first["total"]
    assert attempt.value.request.post_data_json["reviewToken"]
    assert api("/commerce/orders", token=token) == []
    assert api("/commerce/cart", token=token)[0]["quantity"] == 1
    after = api("/commerce/quote", "POST", {"code": code}, token)
    expect(total).to_contain_text(money(after["total"]))
    expect(box.get_by_text(re.compile("Đơn chưa được tạo"))).to_be_visible()
    assert api("/commerce/orders", token=token) == [], "Refreshed quote must not auto-submit"
    with page.expect_response(lambda r: r.url.endswith("/commerce/checkout") and r.request.method == "POST") as submitted:
        confirm.click()
    assert submitted.value.ok, submitted.value.text()
    [order] = api("/commerce/orders", token=token)
    assert order["total"] == after["total"] == 10_200
    assert order["promotionCode"] == code
    repeat = api("/commerce/checkout", "POST", submitted.value.request.post_data_json, token)
    assert repeat["id"] == order["id"]
    assert len(api("/commerce/orders", token=token)) == 1
    page.close()
    print(f"PASS {name}: {first['total']} → 409/no order → reviewed {after['total']} → one order, replay safe.")


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ["CHROME"], args=["--no-sandbox", "--disable-dev-shm-usage"])
    for surface in (True, False):
        run(browser, surface)
    browser.close()
