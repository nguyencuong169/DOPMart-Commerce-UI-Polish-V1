"""Smoke test three isolated browser sessions against a disposable group API.

Set DOP_QA_STAFF_EMAIL/PASSWORD for disposable staff, CHROME for Chromium.
Defaults: storefront 127.0.0.1:5173, API 127.0.0.1:3000/api. Never run on production.
Test seeds users/orders and changes stock through the real order lifecycle.
"""
import json
import os
import re
import time
import uuid
from pathlib import Path
from urllib.error import HTTPError
from urllib.parse import urlparse
from urllib.request import Request, urlopen

from playwright.sync_api import expect, sync_playwright

front = os.getenv("GROUP_QA_FRONT", "http://127.0.0.1:5173").rstrip("/")
prefix = os.getenv("GROUP_QA_PREFIX", "")
assert prefix in ("", "/live")
api = os.getenv("GROUP_QA_API", "http://127.0.0.1:3000/api").rstrip("/")
assert all(urlparse(url).hostname in ("localhost", "127.0.0.1", "::1") for url in (front, api)), "Disposable loopback targets only"
shots = Path(os.getenv("GROUP_QA_SHOTS", "/tmp/dop-group-shots"))
shots.mkdir(parents=True, exist_ok=True)
width = int(os.getenv("GROUP_QA_WIDTH", "390"))
height = int(os.getenv("GROUP_QA_HEIGHT", "844"))
run = uuid.uuid4().hex[:8]
password = uuid.uuid4().hex
group_name = "Bữa xế thử nghiệm"
latencies = []


def request(path, token=None, method="GET", data=None, error=None):
    headers = {"Content-Type": "application/json"}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    req = Request(api + path, data=json.dumps(data).encode() if data is not None else None,
                  headers=headers, method=method)
    try:
        with urlopen(req, timeout=12) as response:
            assert error is None, f"Expected {error} at {path}"
            return json.load(response)
    except HTTPError as exc:
        if error is not None:
            assert exc.code == error, (path, exc.code, error)
            return
        raise AssertionError(f"{method} {path}: HTTP {exc.code}: {exc.read().decode()[:240]}") from None


def capture(locator, filename):
    locator=locator.page.locator("main.group-studio")
    expect(locator).to_be_visible()
    assert locator.page.evaluate("document.documentElement.scrollWidth <= innerWidth+1")
    locator.page.evaluate("document.fonts.ready")
    locator.evaluate("el => el.scrollIntoView({block:'start', inline:'nearest', behavior:'instant'})")
    locator.screenshot(path=str(shots / (filename + ".png")), animations="disabled")


def join(page, url, email, owner=False):
    page.goto(url)
    if not owner:
        expect(page).to_have_url(re.compile(r"/login\?"))
        page.locator("#auth-contact").fill(email)
        page.locator("#auth-pass").fill(password)
        page.locator(".commerce-auth-submit").click()
        expect(page).to_have_url(url)
        page.get_by_role("button", name="Tham gia nhóm", exact=True).click()
    expect(page.get_by_test_id("group-cart-panel")).to_contain_text("Đồng bộ trực tiếp", timeout=12000)


def add(page, product_index):
    page.get_by_role("button", name=re.compile("^Chọn sản phẩm:")).click()
    option = page.get_by_role("option").nth(product_index)
    name = option.inner_text().split(" · ")[0]
    option.click()
    page.get_by_role("button", name="Thêm món", exact=True).click()
    return name


def ready(page, last=False):
    button = page.get_by_role("button", name="Chốt phần của tôi", exact=True)
    button.click()
    page.get_by_role("button", name="Xác nhận chốt", exact=True).click()
    expect(button).to_have_count(0)
    if last:
        expect(page.locator(".group-order-state")).to_have_text("Đã chốt nhóm")


def synced(page, selector, text, start):
    expect(page.locator(selector)).to_contain_text(text, timeout=3500)
    latencies.append(round((time.perf_counter() - start) * 1000))


emails = [f"qa-{run}-{i}@example.test" for i in range(3)]
for name, email in zip(["Nguyệt (trưởng nhóm)", "Minh", "Linh"], emails):
    request("/customer/register", method="POST", data={"name": name, "email": email, "password": password})
owner_token = request("/customer/login", method="POST", data={"email": emails[0], "password": password})["token"]
staff_token = request("/auth/login", method="POST", data={
    "email": os.environ["DOP_QA_STAFF_EMAIL"], "password": os.environ["DOP_QA_STAFF_PASSWORD"]
})["accessToken"]
group = request("/commerce/group-orders", owner_token, "POST", {"name": group_name})
group_path = f"/commerce/group-orders/{group['id']}"
room_url = front + prefix + "/group-order/" + group["inviteCode"]

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.getenv("CHROME"), args=["--no-sandbox", "--disable-dev-shm-usage"])
    contexts = [browser.new_context(viewport={"width":width,"height":height}, is_mobile=width<800, has_touch=width<800,
                                    reduced_motion="reduce") for _ in range(3)]
    host, minh, linh = [ctx.new_page() for ctx in contexts]
    errors = []
    for page in (host, minh, linh):
        page.on("pageerror", lambda exc: errors.append(str(exc)))
        page.set_default_timeout(10000)
    host.add_init_script(script=f"localStorage.setItem('dop_customer_access_token',{json.dumps(owner_token)})")
    join(host, room_url, emails[0], owner=True)
    join(minh, room_url, emails[1])
    join(linh, room_url, emails[2])
    for page in (host, minh, linh):
        expect(page.get_by_test_id("group-cart-panel")).to_contain_text("0/3 đã chốt")
    capture(host.get_by_test_id("group-cart-panel"), "01-room-host")
    capture(minh.get_by_test_id("group-cart-panel"), "01-room-member")

    minh_token = minh.evaluate("localStorage.getItem('dop_customer_access_token')")
    personal_before = request("/commerce/cart", minh_token)
    minh.goto(front + prefix + "/group-orders")
    continue_group = minh.get_by_role("link", name="Tiếp tục mua nhóm", exact=True)
    expect(continue_group).to_be_visible()
    continue_group.focus()
    expect(continue_group).to_be_focused()
    continue_group.press("Enter")
    expect(minh).to_have_url(room_url)
    expect(minh.get_by_role("heading", name="Chọn món", exact=True)).to_be_visible()
    first = add(minh, 1)
    expect(minh.get_by_test_id("group-cart-panel")).to_contain_text(first)
    assert request("/commerce/cart", minh_token) == personal_before
    print("Group history reload and keyboard continuation: the shared cart changed, not the personal cart.")
    start = time.perf_counter()
    for observer in (host, linh):
        synced(observer, "[data-testid=group-cart-panel]", first, start)
    second = add(linh, 2)
    start = time.perf_counter()
    for observer in (host, minh):
        synced(observer, "[data-testid=group-cart-panel]", second, start)
    expect(host.get_by_test_id("group-cart-panel")).to_contain_text("2 sản phẩm")
    capture(host.get_by_test_id("group-cart-panel"), "02-added-host")
    capture(linh.get_by_test_id("group-cart-panel"), "02-added-member")

    ready(minh)
    ready(linh)
    expect(host.get_by_test_id("group-cart-panel")).to_contain_text("2/3 đã chốt")
    expect(host.get_by_role("button", name="Kiểm tra tổng tiền")).to_have_count(0)
    capture(host.get_by_test_id("group-cart-panel"), "03-ready-host")
    capture(minh.get_by_test_id("group-cart-panel"), "03-ready-member")

    ready(host, last=True)
    for observer in (minh, linh):
        expect(observer.locator(".group-order-state")).to_have_text("Đã chốt nhóm", timeout=3500)
        expect(observer.get_by_role("button", name=re.compile("Xác nhận đặt hàng"))).to_have_count(0)
    guest_token = linh.evaluate("localStorage.getItem('dop_customer_access_token')")
    request(group_path+"/quote", guest_token, "POST", {}, error=401)
    request(group_path+"/checkout", guest_token, "POST", {
        "key":"member-denied", "recipient":"Thử", "phone":"0900000000", "address":"Lễ tân thử", "payment":"cod",
    }, error=401)
    checkout = host.locator(".group-order-checkout")
    assert not linh.get_by_test_id("group-payment-panel").count()
    checkout.get_by_label("Người nhận").fill("Nguyệt thử")
    checkout.get_by_label("Số điện thoại").fill("0900000000")
    checkout.get_by_label("Địa chỉ giao hàng").fill("Lễ tân tầng 5 (dữ liệu thử)")
    to_payment=host.get_by_role("button", name="Kiểm tra tổng tiền", exact=True)
    cta=to_payment.bounding_box()
    capture(checkout, "04-delivery-host")
    capture(linh.get_by_role("heading", name="Giỏ hàng đã khóa"), "04-delivery-member")
    to_payment.click()
    payment=host.get_by_test_id("group-payment-panel")
    expect(payment).to_be_visible()
    expect(host.get_by_text("Tổng thanh toán (COD)", exact=True)).to_be_visible()
    pay=host.get_by_role("button", name="Xác nhận đặt hàng (COD)", exact=True)
    assert all(abs(cta[k]-pay.bounding_box()[k])<=2 for k in ("x","y","width"))
    if width>=901:
        assert abs(payment.bounding_box()["x"]-pay.bounding_box()["x"])<=2
        assert host.get_by_test_id("group-cart-panel").bounding_box()["x"] < payment.bounding_box()["x"]

    host.get_by_role("button",name="Sửa thông tin nhận hàng",exact=True).click()
    expect(checkout.get_by_label("Địa chỉ giao hàng")).to_have_value("Lễ tân tầng 5 (dữ liệu thử)")
    to_payment.click()
    expect(payment).to_be_visible()
    capture(payment, "05-payment-host")
    capture(linh.get_by_role("heading", name="Giỏ hàng đã khóa"), "05-payment-member")
    host.get_by_role("button", name="Xác nhận đặt hàng (COD)").click()
    start = time.perf_counter()
    for observer in (minh, linh):
        synced(observer, "[data-testid=group-order-status]", "Chờ duyệt", start)
    placed = request(group_path, owner_token)
    order_id = placed["orderId"]
    assert placed["status"] == "ORDERED" and order_id
    for observer in (minh, linh):
        expect(observer.get_by_text("Mã đơn: " + order_id, exact=True)).to_be_visible()
    capture(host.get_by_test_id("group-order-status").locator(".."), "06-placed-host")
    capture(minh.get_by_test_id("group-order-status").locator(".."), "06-placed-member")

    for server_status, public_label in [("confirmed", "Đã xác nhận"), ("shipping", "Đang giao"), ("completed", "Đã giao")]:
        request("/admin/orders/" + order_id, staff_token, "PATCH", {"status": server_status})
        start = time.perf_counter()
        for observer in (minh, linh, host):
            synced(observer, "[data-testid=group-order-status]", public_label, start)
        if server_status in ("confirmed", "shipping"):
            stage = "07-confirmed" if server_status == "confirmed" else "08-shipping"
            capture(host.get_by_test_id("group-order-status").locator(".."), stage + "-host")
            capture(linh.get_by_test_id("group-order-status").locator(".."), stage + "-member")
    for page in (host, minh, linh):
        expect(page.get_by_test_id("group-cart-panel")).to_have_count(0)
        expect(page.get_by_text("Mã đơn: " + order_id, exact=True)).to_be_visible()
        assert page.evaluate("localStorage.getItem('dop_group_shopping_v1')") is None
    capture(linh.get_by_test_id("group-order-status").locator(".."), "09-finished-member")
    host.get_by_role("link", name="Lịch sử đơn nhóm", exact=True).click()
    history=host.locator(".group-history-page")
    expect(history.get_by_role("heading",name="Lịch sử đơn nhóm")).to_be_visible()
    expect(history.get_by_role("link",name=re.compile(group_name))).to_contain_text("Đã giao")
    expect(history.get_by_role("link",name="Xem nhóm",exact=False)).to_have_count(0)
    capture(history,"09-finished-host")
    host.goto(front + prefix + "/orders")
    expect(host.get_by_text("Đơn nhóm · "+group_name, exact=True)).to_be_visible()
    rows = request("/commerce/orders", owner_token)
    assert sum(order["id"] == order_id for order in rows) == 1
    assert all(o["id"] != order_id for o in request("/commerce/orders",guest_token))
    assert all(g["id"] != group["id"] for g in request("/commerce/group-orders",guest_token))
    assert not errors, errors
    print(f"PASS 3 browser sessions: authenticated invite, shared edits, freeze, host-only COD, SSE fulfillment, archive and owner-only histories; viewport {width}x{height}, observer max {max(latencies)} ms.")
