"""Check full-page account routes and orders with disposable Nest/PostgreSQL."""
import json
import os
import uuid
from pathlib import Path
from urllib.request import Request, urlopen
from playwright.sync_api import sync_playwright, expect

assert os.environ.get("DOP_ACCOUNT_FIXTURE") == "1"
API = "http://127.0.0.1:3000/api"
WEB = "http://127.0.0.1:5175/"
shots = Path(os.environ.get("ACCOUNT_SHOTS", "/tmp/v43-account-shots"))
shots.mkdir(parents=True, exist_ok=True)

def api(path, token=None, method="GET", value=None):
    headers = {"Content-Type": "application/json"}
    if token:
        headers["Authorization"] = "Bearer " + token
    request = Request(API + path, method=method, headers=headers, data=json.dumps(value).encode() if value is not None else None)
    with urlopen(request, timeout=12) as response:
        return json.load(response)

user = {"name": "Người mua thử", "email": "preview-" + uuid.uuid4().hex[:8] + "@example.test", "password": "fixture-" + uuid.uuid4().hex}
api("/customer/register", method="POST", value=user)
token = api("/customer/login", method="POST", value=user)["token"]
cart_path = "/commerce/cart/sku-00362"
api(cart_path, token, "PUT", {"unitId": "unit-00362-box", "quantity": 1})
quote = api("/commerce/quote", token, "POST", {})
order = api("/commerce/checkout", token, "POST", {
    "recipient": "QA", "phone": "0900000000", "address": "Địa chỉ dữ liệu thử", "payment": "cod",
    "expectedTotal": quote["total"], "reviewToken": quote["reviewToken"], "key": uuid.uuid4().hex,
})
api("/commerce/wishlist/sku-00362", token, "PUT", {})
promotions = [p for p in api("/promotions") if p["kind"] != "shipping"]
if promotions:
    voucher = promotions[0]["code"]
    api("/commerce/saved-vouchers/" + voucher, token, "PUT", {})
else:
    voucher = None

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get("CHROME", "/tmp/chromium"),
        args=["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu"])
    for width, height in [(320, 568), (390, 844), (1440, 900)]:
        ctx = browser.new_context(viewport={"width": width, "height": height}, has_touch=width < 800, reduced_motion="reduce")
        ctx.add_init_script("localStorage.setItem('dop_customer_access_token', " + json.dumps(token) + ")")
        page = ctx.new_page()
        errors = []
        page.on("pageerror", lambda err: errors.append(str(err)))
        def open_at(slug):
            page.goto(WEB + "?qa=" + uuid.uuid4().hex[:5] + "#" + slug, wait_until="domcontentloaded")
        def proof(name):
            page.evaluate("document.fonts.ready")
            page.locator("#drawer img").evaluate_all("imgs=>Promise.all(imgs.map(img=>img.decode().catch(()=>{})))")
            page.screenshot(path=shots / name, animations="disabled")
        open_at("tai-khoan")
        drawer = page.locator("#drawer[data-page=account]")
        def active(title):
            nav=drawer.get_by_role("navigation",name="Quản lý tài khoản")
            link=nav.get_by_role("link",name=title,exact=True)
            if width<761 and title not in ("Tổng quan","Đơn của tôi") and not link.is_visible():
                nav.locator("summary").click()
            return link
        expect(drawer.get_by_role("heading",name="Xin chào, "+user["name"],exact=True)).to_be_visible()
        feature=drawer.locator(".customer-feature")
        expect(feature).to_be_visible()
        stats=drawer.locator(".customer-stat")
        expect(stats).to_have_count(4)
        assert all(b.evaluate("e=>e.offsetHeight>=44&&e.offsetHeight<=70&&e.scrollWidth<=e.clientWidth+2") for b in stats.all())
        assert drawer.locator(".customer-greeting").bounding_box()["height"]<=60
        for title, slug in [("Thông tin cá nhân","ho-so"),("Sổ địa chỉ","so-dia-chi"),("Ví voucher","vi-voucher"),("Yêu thích","yeu-thich"),("Phương thức thanh toán","phuong-thuc-thanh-toan"),("Cài đặt thông báo","cai-dat-thong-bao"),("Tổng quan","tai-khoan")]:
            active(title).click()
            expect(drawer.get_by_role("heading", name="Tài khoản" if title=="Tổng quan" else title, exact=True)).to_be_focused()
            expect(active(title)).to_have_attribute("aria-current", "page")
            # Inspecting a mobile shortcut opens its popover; dismiss it before testing content.
            menu=drawer.locator(".customer-shortcuts details[open] summary")
            if menu.is_visible():
                menu.click()
            assert page.url.endswith("#"+slug)
            assert drawer.evaluate("(e,w) => e.getBoundingClientRect().width == w && e.scrollWidth <= w", width)
            if slug=="phuong-thuc-thanh-toan":
                expect(drawer.get_by_role("heading",name="Thanh toán khi nhận hàng (COD)")).to_be_visible()
            if slug=="cai-dat-thong-bao":
                switch=drawer.get_by_role("switch",name="Tin DOP Mart")
                expect(switch).to_be_visible()
                if width==390:
                    previous=switch.get_attribute("aria-checked")
                    with page.expect_response(lambda r: r.url.endswith("/notification-preferences") and r.request.method=="PATCH") as saved:
                        switch.click()
                    assert saved.value.ok
                    expect(switch).to_have_attribute("aria-checked","false" if previous=="true" else "true")
                    open_at(slug)
                    expect(switch).to_have_attribute("aria-checked","false" if previous=="true" else "true")
        open_at("yeu-thich")
        expect(drawer.get_by_text("TH true MILK ít đường",exact=True)).to_be_visible()
        if width==1440:
            proof("v43-tai-khoan-desktop.png")
        if width==390:
            proof("v43-tai-khoan-mobile.png")
        active("Ví voucher").click()
        if voucher:
            expect(drawer.get_by_text(voucher,exact=True)).to_be_visible()
            wallet_card=drawer.locator(".customer-wallet-card").filter(has_text=voucher)
            assert wallet_card.bounding_box()["height"] <= (128 if width<761 else 90)
            assert wallet_card.evaluate("""e=>e.scrollWidth<=e.clientWidth+2&&
                [...e.querySelectorAll('button')].every(b=>b.offsetWidth>=44&&b.offsetHeight>=44)""")
            remove=wallet_card.get_by_role("button",name="Bỏ lưu "+voucher,exact=True)
            expect(remove).to_have_attribute("title","Bỏ lưu "+voucher)
            if width<761:
                assert remove.bounding_box()["width"]<=48
        else:
            expect(drawer.get_by_text("Chưa có mã đã lưu",exact=True)).to_be_visible()
        active("Tổng quan").click()
        active("Đơn của tôi").click()
        orders = page.locator("#drawer[data-page=orders]")
        expect(orders.get_by_role("button",name="Sao chép mã đơn "+order["id"],exact=True)).to_be_visible()
        page.keyboard.press("Escape")
        expect(active("Tổng quan")).to_have_attribute("aria-current", "page")
        if width==390:
            active("Thông tin cá nhân").click()
            profile = drawer.locator("#live-profile")
            profile.locator("[name=name]").fill("Người mua thử đã sửa")
            profile.locator("[name=phone]").fill("0900000001")
            with page.expect_response(lambda r: r.url.endswith("/commerce/profile") and r.request.method=="PATCH") as saved:
                profile.get_by_role("button",name="Lưu thay đổi").click()
            assert saved.value.ok
            expect(profile.locator("[name=name]")).to_have_value("Người mua thử đã sửa")
            saved_profile = api("/commerce/profile",token)
            assert saved_profile["phone"] == "0900000001"
            assert saved_profile["name"] == "Người mua thử đã sửa"
            user["name"] = saved_profile["name"]  # Subsequent viewport checks use persisted name.
            active("Sổ địa chỉ").click()
            drawer.get_by_role("button",name="Thêm địa chỉ").click()
            popup = page.locator("#drawer[open]")
            for field,value in {"recipient":"QA", "phone":"0900000000", "address":"Địa chỉ thử"}.items():
                popup.locator("[name="+field+"]").fill(value)
            popup.get_by_role("button",name="Lưu địa chỉ").click()
            expect(drawer.get_by_text("Địa chỉ thử",exact=True)).to_be_visible()
            drawer.locator("[data-address-id]").get_by_role("button",name="Sửa",exact=True).click()
            popup.locator("[name=address]").fill("Địa chỉ thử mới")
            popup.get_by_role("button",name="Lưu địa chỉ").click()
            expect(drawer.get_by_text("Địa chỉ thử mới",exact=True)).to_be_visible()
            drawer.locator("[data-address-id]").get_by_role("button",name="Xóa",exact=True).click()
            popup.get_by_role("button",name="Xác nhận xóa").click()
            expect(drawer.get_by_text("Chưa lưu địa chỉ")).to_be_visible()
            assert api("/commerce/addresses",token)==[]
        for target, kind in [("don-hang","orders"),("don-hang/"+order["id"],"order")]:
            page.route("**/api/commerce/orders", lambda r: r.fulfill(status=503,json={"message":"disposable fixture"}))
            open_at(target)
            screen = page.locator("#drawer[data-page="+kind+"]")
            expect(screen.get_by_role("button",name="Thử lại",exact=True)).to_be_visible()
            assert screen.evaluate("(e,w)=>e.getBoundingClientRect().width==w",width)
            assert page.url.endswith("#"+target)
            if width==1440 and kind=="orders":
                proof("v43-don-hang-loi-desktop.png")
            page.unroute("**/api/commerce/orders")
            screen.get_by_role("button",name="Thử lại",exact=True).click()
            if kind == "orders":
                expect(screen.get_by_role("button",name="Sao chép mã đơn "+order["id"],exact=True)).to_be_visible()
            else:
                expect(screen.get_by_role("button",name="Mua lại",exact=True)).to_be_visible()
        assert not errors, errors
        ctx.close()
    # Logged-out direct link returns to the requested tab after actual login.
    pg=browser.new_page(viewport={"width":390,"height":844})
    pg.goto(WEB+"#vi-voucher")
    pg.locator("#login-email").fill(user["email"])
    pg.locator("#login-password").fill(user["password"])
    pg.get_by_role("button",name="Đăng nhập",exact=True).click()
    expect(pg.locator("#drawer[data-page=account]").get_by_role("heading",name="Ví voucher",exact=True)).to_be_visible()
    assert pg.url.endswith("#vi-voucher")
    browser.close()
print("PASS 320/390/1440: 7 account tabs, preference persistence, exact routes, focus, profile + address CRUD, loading failure + retry for list and detail, signed-out deep link continuation.")
