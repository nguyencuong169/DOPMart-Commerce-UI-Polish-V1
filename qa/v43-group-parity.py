"""Cross-app group QA. Creates accounts and COD fixture orders; never use a shop DB."""
import json
import os
import re
import uuid
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import Request, urlopen

from playwright.sync_api import expect, sync_playwright

assert os.environ.get("DOP_GROUP_PARITY_FIXTURE") == "1", "Run only on an isolated PostgreSQL fixture"
API = "http://127.0.0.1:3000/api"
OFFICIAL, V43 = "http://127.0.0.1:5173", "http://127.0.0.1:5175"
SKU, PACK = "sku-00362", "unit-00362-pack"
run = uuid.uuid4().hex[:10]
shots = Path(os.environ.get("GROUP_PARITY_SHOTS", "/tmp/dop-group-parity-shots"))
shots.mkdir(parents=True, exist_ok=True)


def api(path, token=None, method="GET", body=None, status=200):
    headers = {"Content-Type": "application/json"}
    if token:
        headers["Authorization"] = "Bearer " + token
    try:
        with urlopen(Request(API + path, headers=headers, method=method,
                             data=json.dumps(body).encode() if body is not None else None), timeout=12) as result:
            assert result.status == status or (status == 200 and result.status == 201)
            return json.load(result)
    except HTTPError as error:
        assert error.code == status, (path, error.code, error.read().decode()[:400])


def register(label, token=False):
    data = {"name": label, "email": uuid.uuid4().hex + "@example.test", "password": "fixture-" + uuid.uuid4().hex}
    api("/customer/register", method="POST", body=data)
    return data, api("/customer/login", method="POST", body=data)["token"] if token else None


def room_url(v43, code):
    return (V43 + "/#tham-gia/" if v43 else OFFICIAL + "/group-order/") + code


def pane(page, v43):
    return page.locator("#drawer[open], #v43-group-checkout-page" if v43 else "main.group-studio")


def take(page, v43, label):
    target = pane(page, v43)
    assert target.evaluate("e => e.scrollWidth <= e.clientWidth + 1")
    page.evaluate("document.fonts.ready")
    page.screenshot(path=str(shots / (label + ".png")), animations="disabled")


def add_milk(page, v43):
    ui = pane(page, v43)
    if v43:
        if not ui.get_by_label("Chọn sản phẩm").is_visible():
            ui.get_by_role("button", name="Thêm món", exact=True).click()
        ui.get_by_label("Chọn sản phẩm").select_option(SKU)
    else:
        ui.get_by_role("button", name=re.compile("^Chọn sản phẩm:")).click()
        ui.get_by_role("option", name="TH true MILK ít đường · 27.400đ", exact=True).click()
    ui.get_by_role("button", name="Thêm món", exact=True).click()


def login(page, v43, user):
    page.locator("#login-email" if v43 else "#auth-contact").fill(user["email"])
    page.locator("#login-password" if v43 else "#auth-pass").fill(user["password"])
    if v43:
        page.get_by_role("button", name="Đăng nhập", exact=True).click()
    else:
        page.locator(".commerce-auth-submit").click()


def check_user_cart(room, member, unit):
    row = next(m["items"] for m in room["members"] if m["customer"]["name"] == member["name"])
    assert [(x["productId"], x["unitId"], x["quantity"], x["product"]["price"]) for x in row] == [
        (SKU, unit, 1, 27400),
    ], row


staff = api("/auth/login", method="POST", body={
    "email": os.environ["DOP_QA_STAFF_EMAIL"], "password": os.environ["DOP_QA_STAFF_PASSWORD"],
})["accessToken"]


def stock_to(n):
    before = api("/products/" + SKU)["inventory"]["quantity"]
    if before != n:
        api("/admin/inventory/" + SKU + "/movements", staff, "POST",
            {"delta": n - before, "reason": "Disposable cross-app parity test"})


with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ["CHROME"], args=["--no-sandbox", "--disable-dev-shm-usage"])
    for v43_host in (False, True):
        stock_to(3)
        host_name = ("V43" if v43_host else "Storefront") + " QA " + run
        _, host_token = register("Trưởng nhóm QA", True)
        member_user, _ = register("Thành viên QA")
        hctx = browser.new_context(viewport={"width": 1440, "height": 900}, reduced_motion="reduce")
        mctx = browser.new_context(viewport={"width": 375, "height": 812}, has_touch=True, reduced_motion="reduce")
        hctx.add_init_script("localStorage.setItem('dop_customer_access_token'," + json.dumps(host_token) + ")")
        host, member = hctx.new_page(), mctx.new_page()
        errors = []
        for page in (host, member):
            page.set_default_timeout(12000)
            page.on("pageerror", lambda error: errors.append(str(error)))
        host.goto(V43 + "/#dat-hang-nhom" if v43_host else OFFICIAL + "/group-start")
        hu, mu = pane(host, v43_host), pane(member, not v43_host)
        if v43_host:
            hu.get_by_label("Tên nhóm").fill(host_name)
        hu.get_by_role("button", name="Tạo nhóm", exact=True).click()
        expect(host).to_have_url(re.compile(r"(#tham-gia|/group-order)/[A-Za-z0-9_-]+$"))
        code = host.url.rsplit("/", 1)[-1]
        host_link = host.url
        group = api("/commerce/group-orders/invite/" + code, host_token)
        path = "/commerce/group-orders/" + group["id"]
        expect(hu.get_by_role("button", name=re.compile("Chốt phần của tôi|Chốt không lấy món"))).to_be_disabled()
        # A URL copied from one app is accepted by the other app's invite field.
        if v43_host:
            member.goto(OFFICIAL + "/group-start")
            mu.get_by_role("button", name="Nhập mã mời").click()
            mu.get_by_label("Mã mời hoặc link nhóm").fill(host_link)
            mu.get_by_role("button", name="Vào nhóm").click()
        else:
            member.goto(V43 + "/#dat-hang-nhom")
            mu.get_by_label("Link hoặc mã mời").fill(host_link)
            mu.get_by_role("button", name="Xem nhóm").click()
        login(member, not v43_host, member_user)
        expect(member).to_have_url(room_url(not v43_host, code))
        mu.get_by_role("button", name="Tham gia nhóm").click()
        member_token = member.evaluate("localStorage.getItem('dop_customer_access_token')")
        expect(hu.get_by_text("Thành viên QA", exact=True)).to_be_visible()
        for page, native in ((host, v43_host), (member, not v43_host)):
            ui = pane(page, native)
            if native:
                if not ui.get_by_label("Chọn sản phẩm").is_visible():
                    ui.get_by_role("button", name="Thêm món", exact=True).click()
                expect(ui.get_by_label("Chọn sản phẩm")).to_be_visible()
                expect(ui.locator(f'#live-group-product option[value="{SKU}"]')).to_have_count(0)
            else:
                ui.get_by_role("button", name=re.compile("^Chọn sản phẩm:")).click()
                expect(ui.get_by_role("option", name="TH true MILK ít đường · 27.400đ", exact=True)).to_have_count(0)
                page.keyboard.press("Escape")
        assert any(x["id"] == SKU for x in api("/products?availableOnly=1"))
        stock_to(4)
        host.reload()
        member.reload()
        add_milk(member, not v43_host)
        expect(hu.get_by_text("TH true MILK ít đường", exact=True)).to_be_visible()
        check_user_cart(api(path, host_token), member_user, PACK)
        assert api("/commerce/cart", member_token) == []
        # With a live group, ordinary Storefront PDP still targets the personal cart.
        # The V43 native suite exercises the corresponding catalog/search path.
        if v43_host:
            member.goto(OFFICIAL + "/product?id=sku-07617")
            with member.expect_response(lambda r: r.request.method=="PUT" and "/commerce/cart/sku-07617" in r.url) as personal_add:
                member.get_by_role("button",name="Thêm vào giỏ",exact=True).click()
            assert personal_add.value.ok
            personal=api("/commerce/cart",member_token)
            assert len(personal)==1 and personal[0]["productId"]=="sku-07617" and personal[0]["quantity"]==1
            check_user_cart(api(path,host_token),member_user,PACK)
            member.goto(room_url(False,code))
        else:
            personal=[]
        take(host, v43_host, ("v43" if v43_host else "storefront") + "-desktop-room")
        take(member, not v43_host, ("storefront" if v43_host else "v43") + "-mobile-room")
        mu.get_by_role("button", name="Chốt phần của tôi").click()
        mu.get_by_role("button", name="Quay lại chọn món").click()
        expect(mu.get_by_role("heading", name="Chọn món")).to_be_visible()
        for ui in (mu, hu):
            ui.get_by_role("button", name=re.compile("Chốt phần của tôi|Chốt không lấy món")).click()
            ui.get_by_role("button", name="Xác nhận chốt", exact=True).click()
        expect(hu.get_by_role("heading", name="Nhận hàng", exact=True)).to_be_visible()
        expect(mu.get_by_role("heading", name="Giỏ hàng đã khóa", exact=True)).to_be_visible()
        expect(mu.get_by_role("button", name="Kiểm tra tổng tiền")).to_have_count(0)
        hu.get_by_label("Người nhận", exact=True).fill("Người nhận QA")
        hu.get_by_label("Số điện thoại").fill("0900000000")
        hu.get_by_label("Địa chỉ giao hàng").fill("Lễ tân tầng 5 (QA)")
        hu.get_by_role("button", name="Kiểm tra tổng tiền").click()
        expect(hu.get_by_role("heading", name="Thanh toán", exact=True)).to_be_visible()
        hu.get_by_role("button", name="Sửa thông tin nhận hàng").click()
        expect(hu.get_by_label("Địa chỉ giao hàng")).to_have_value("Lễ tân tầng 5 (QA)")
        hu.get_by_role("button", name="Kiểm tra tổng tiền").click()
        take(host, v43_host, ("v43" if v43_host else "storefront") + "-desktop-cod")
        # Exercise duplicate activation while the request is still pending.
        hu.get_by_role("button", name="Xác nhận đặt hàng (COD)").evaluate("b => { b.click(); b.click(); }")
        expect(mu.get_by_text(re.compile("Mã đơn:"))).to_be_visible()
        identity=lambda rows: [(r["productId"],r.get("unitId"),r["quantity"]) for r in rows]
        assert identity(api("/commerce/cart",member_token))==identity(personal)
        result = api(path, host_token)
        assert result["status"] == "ORDERED" and result["order"]["total"] == 27400
        order_id = result["orderId"]
        assert [o["id"] for o in api("/commerce/orders", host_token)] == [order_id]
        assert api("/commerce/orders", member_token) == []
        assert api("/commerce/group-orders", member_token) == []
        member.route("**/events", lambda route: route.abort())
        member.reload()
        api("/admin/orders/" + order_id, staff, "PATCH", {"status": "confirmed"})
        api("/admin/orders/" + order_id, staff, "PATCH", {"status": "shipping"})
        expect(mu.get_by_text(re.compile(r"^(Trạng thái: )?Đang giao$"))).to_be_visible()
        api("/admin/orders/" + order_id, staff, "PATCH", {"status": "completed"})
        expect(mu.get_by_text(re.compile(r"^(Trạng thái: )?Đã giao$"))).to_be_visible()
        assert api("/products/" + SKU)["inventory"]["quantity"] == 0
        hu.get_by_role("button" if v43_host else "link", name="Lịch sử đơn nhóm").click()
        expect(hu.get_by_role("heading", name="Lịch sử đơn nhóm")).to_be_visible()
        expect(hu.get_by_role("button" if v43_host else "link", name=re.compile(group["name"]))).to_contain_text("Đã giao")
        assert not errors, errors
        mctx.close()
        hctx.close()
        print("PASS", "V43 → storefront" if v43_host else "storefront → V43",
              "invite/sign-in, default-pack stock boundary, shared cart, confirm/cancel, owner COD, polling, history and stock")
    browser.close()
