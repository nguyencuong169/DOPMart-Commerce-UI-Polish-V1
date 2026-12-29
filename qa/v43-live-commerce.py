"""Exercise the real API and disposable PostgreSQL through the V43 port only."""
import json
import os
import re
import uuid
from urllib.parse import urlparse
from urllib.request import Request, urlopen

from playwright.sync_api import expect, sync_playwright

root = os.getenv("V43_URL", "http://127.0.0.1:5175").rstrip("/")
assert urlparse(root).hostname in ("127.0.0.1", "localhost", "::1"), "Disposable loopback only"
api = root + "/api"
password = uuid.uuid4().hex
email = f"v43-{uuid.uuid4().hex[:10]}@example.test"

def call(path, data=None, token=None):
    headers = {"Content-Type":"application/json"}
    if token:
        headers["Authorization"] = "Bearer "+token
    with urlopen(Request(api+path, json.dumps(data).encode() if data is not None else None, headers), timeout=8) as response:
        return json.load(response)

call("/customer/register", {"name":"Khách V43 thử", "email":email, "password":password})
token = call("/customer/login", {"email":email, "password":password})["token"]
products = call("/products?availableOnly=1")
product = next(p for p in products if p["id"] == "sku-04990")
pack = next(u for u in product["units"] if u["multiplier"]==6)
assert not call("/commerce/cart", token=token)

with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=os.environ["CHROME"], args=["--no-sandbox","--disable-dev-shm-usage"])
    for width,height in [(320,568),(390,844),(1440,900)]:
        page = browser.new_page(viewport={"width":width,"height":height}, reduced_motion="reduce", has_touch=width<800)
        page.set_default_timeout(12000)
        errors = []
        unexpected = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on("request", lambda r: unexpected.append(r.url) if ":5173/" in r.url else None)
        page.goto(root+"/#san-pham?q=red+bull")
        card = page.locator(".shop-card").filter(has=page.locator("strong",has_text=re.compile("^Red Bull$")))
        expect(card.locator(".main-pack img")).to_have_attribute("src", re.compile("/uploads/products/"))
        card.locator(".shop-card-link").click()
        page.get_by_role("button",name=re.compile("^Lốc 6 lon")).click()
        page.get_by_role("button",name="Thêm vào giỏ",exact=True).click()
        expect(page.locator("#topbar .cart-count")).to_have_text("1")
        assert not call("/commerce/cart", token=token), "Guest cart was written to a customer"
        page.locator("#topbar [data-act=cart]").click()
        expect(page).to_have_url(root+"/live/cart")
        expect(page.locator("main, #cart-view").filter(has_text="Lốc 6 lon").last).to_be_visible()
        page.goto(root+"/live/checkout")
        expect(page).to_have_url(re.compile(r"/live/login\?"))
        page.locator("#auth-contact").fill(email)
        page.locator("#auth-pass").fill(password)
        page.locator(".commerce-auth-submit").click()
        expect(page).to_have_url(root+"/live/checkout")
        checkout = page.locator("#checkout-view")
        expect(checkout).to_be_visible()
        rows = call("/commerce/cart",token=token)
        assert [(r["productId"],r["unitId"],r["quantity"]) for r in rows] == [(product["id"],pack["id"],1)],rows
        page.locator("#chk-name").fill("Nhận thử tại V43")
        page.locator("#chk-phone").fill("0900000000")
        page.locator("#chk-street").fill("Lễ tân tầng 5")
        prior = len(call("/commerce/orders",token=token))
        button = page.get_by_role("button",name="Xác nhận đặt hàng",exact=True)
        expect(button).to_be_enabled()
        button.click()
        expect(page).to_have_url(re.compile(r"/live/orders\?"))
        orders = call("/commerce/orders",token=token)
        assert len(orders)==prior+1 and not call("/commerce/cart",token=token)
        assert any(o["payment"]=="cod" and any(i["productId"]==product["id"] and i["unitMultiplier"]==6 for i in o["items"]) for o in orders)
        if width==390:
            # Existing customer uses the same V43 Add button, writing directly to the real cart.
            page.goto(root+"/#san-pham?q=red+bull")
            page.locator(".shop-card-link").first.click()
            page.get_by_role("button",name=re.compile("^Lốc 6 lon")).click()
            with page.expect_response(lambda r:r.request.method=="PUT" and r.url.endswith("/commerce/cart/"+product["id"])) as added:
                page.get_by_role("button",name="Thêm vào giỏ",exact=True).click()
            assert added.value.ok
            lines=call("/commerce/cart",token=token)
            assert len(lines)==1 and lines[0]["unitId"]==pack["id"] and lines[0]["quantity"]==1
            page.locator("#topbar [data-act=cart]").click()
            expect(page).to_have_url(root+"/live/cart")
            # Remove test data through the same public endpoint to isolate the next viewport.
            headers={"Content-Type":"application/json","Authorization":"Bearer "+token}
            with urlopen(Request(api+"/commerce/cart/"+product["id"],
                json.dumps({"unitId":pack["id"],"quantity":0}).encode(),headers,method="PUT"),timeout=8):
                pass
        page.goto(root+"/")
        page.locator(".office-link[data-act=group]").filter(visible=True).first.click()
        expect(page).to_have_url(root+"/live/cart#cart-group-order")
        page.get_by_label("Tên nhóm / dự án",exact=True).fill("QA nhóm V43")
        with page.expect_response(lambda r:r.request.method=="POST" and r.url.endswith("/commerce/group-orders")) as created:
            page.get_by_role("button",name="Tạo nhóm",exact=True).click()
        assert created.value.ok
        code=created.value.json()["inviteCode"]
        expect(page).to_have_url(root+"/live/group-order/"+code)
        expect(page.get_by_test_id("group-cart-panel")).to_contain_text("Đồng bộ trực tiếp")
        page.goto(root+"/?demo=1#dang-nhap")
        mock_login=page.get_by_role("button",name="Đăng nhập thử")
        expect(mock_login).to_be_visible()
        if width==390:
            api_writes=[]
            page.on("request",lambda r: api_writes.append(r.url) if "/api/" in r.url and r.method!="GET" else None)
            page.locator("#login-email").fill("demo@example.test")
            page.locator("#login-password").fill("Demo-fixture-password!")
            mock_login.click()
            expect(page.get_by_text("Đã đăng nhập mẫu.")).to_be_visible()
            assert not api_writes
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth+1")
        assert not errors and not unexpected, (errors,unexpected)
        page.close()
        print(f"PASS {width}×{height}: V43→guest pack→real login→COD→order history; group creation on 5175; isolated demo")
    browser.close()
