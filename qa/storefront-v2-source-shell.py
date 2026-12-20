"""Source ZIP parity smoke. Run after starting a disposable PostgreSQL, API, and dual preview."""
import json
import os
import re
from pathlib import Path
from urllib.request import Request, urlopen
from urllib.parse import urlsplit
from uuid import uuid4
from playwright.sync_api import sync_playwright, expect

assert os.environ.get("DOP_STOREFRONT_DESIGN_FIXTURE") == "1"
origin = os.environ.get("DOP_DUAL_PREVIEW", "http://127.0.0.1:5178")
api = os.environ.get("DOP_NOTIFICATIONS_API", "http://127.0.0.1:3000/api")
assert urlsplit(origin).hostname == urlsplit(api).hostname == "127.0.0.1"
out = Path(os.environ.get("DOP_ZIP_SCREENSHOTS", "/tmp/dop-zip-shots"))
out.mkdir(parents=True, exist_ok=True)

def req(path, method="GET", data=None, token=None):
    headers = {"Content-Type": "application/json"}
    if token:
        headers["Authorization"] = "Bearer " + token
    with urlopen(Request(api + path, data=json.dumps(data).encode() if data is not None else None,
                         method=method, headers=headers), timeout=15) as response:
        return json.load(response)

profile = {"email": uuid4().hex + "@example.test", "password": "Fixture-" + uuid4().hex, "name": "Kiểm thử Sân khấu màu"}
req("/customer/register", "POST", profile)
token = req("/customer/login", "POST", profile)["token"]
req("/commerce/cart/sku-07617", "PUT", {"unitId":"unit-07617-can","quantity":1}, token)

routes = [
    ("home", "/", ".v2-stage-home"),
    ("snacks", "/products?category=snacks", "#catalog-view"),
    ("oishi", "/product?id=sku-12880", ".v2-pdp"),
    ("combo", "/products?category=combo", ".v2-combo-stage"),
    ("deals", "/deals", "#deals-vouchers"),
    ("group", "/group-orders", "#v2-group-create"),
    ("cart", "/cart", "#cart-view"),
    ("checkout", "/checkout", "#checkout-view"),
    ("account", "/account", "#account-view"),
    ("orders", "/orders", "#orders-view"),
    ("notifications", "/account?tab=notifications&topic=news", ".v2-notification-page"),
    ("community", "/community", "#v2-community-page"),
    ("news", "/news", "#v2-news-page"),
]

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ["CHROME"], args=["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu"])
    for width in (320, 390, 1440):
        context = browser.new_context(viewport={"width":width,"height":900}, reduced_motion="reduce", has_touch=width < 600)
        context.add_init_script(f"localStorage.setItem('dop_customer_access_token', {json.dumps(token)})")
        page = context.new_page()
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        for key, path, selector in routes:
            response = page.goto(origin + path + ("&" if "?" in path else "?") + "ui=v2", wait_until="domcontentloaded")
            assert response.ok
            expect(page.locator(selector).first).to_be_visible(timeout=12000)
            expect(page.locator("html")).to_have_attribute("data-storefront-design","v2")
            if key == "notifications":
                expect(page.locator(selector).get_by_role("button", name="Tin DOP Mart", exact=True)).to_have_attribute("aria-pressed", "true")
            if key in ("community", "news"):
                expect(page.locator(selector).locator("h1")).to_have_css("color", "rgb(255, 255, 255)")
            if key == "deals":
                expect(page.locator('.v2-deals-ticket[data-status="available"] h3').first).to_have_css("color", "rgb(255, 255, 255)")
                if width >= 1024:
                    actions=page.locator(".v2-deals-stage-actions").bounding_box()
                    kicker=page.locator(".v2-deals-wallet .v2-deals-kicker").bounding_box()
                    first=page.locator(".v2-deals-ticket").first.bounding_box()
                    hero=page.locator(".v2-deals-stage").bounding_box()
                    assert kicker["y"] >= actions["y"] + actions["height"] + 12, (actions,kicker)
                    assert first["y"] < hero["y"] + hero["height"], (first,hero)
            if key == "group" and width == 1440:
                first = page.locator(".v2-group-hub-intro").bounding_box()
                form = page.locator("#v2-group-create").bounding_box()
                assert abs(first["y"] - form["y"]) <= 24 and first["x"] < form["x"], (first, form)
            expect(page.locator(".site-header")).to_have_css("background-color","rgb(168, 34, 45)")
            expect(page.locator(".site-footer")).to_have_css("background-color","rgb(168, 34, 45)")
            css = page.locator('link[rel="stylesheet"]').evaluate_all("nodes=>nodes.map(e=>new URL(e.href).pathname)")
            assert css and all(path.startswith("/assets-v2/") for path in css), css
            assert page.evaluate("()=>document.documentElement.scrollWidth <= innerWidth+2"), (key,width)
            if width != 320:
                page.evaluate("document.fonts.ready")
                page.evaluate("window.scrollTo(0,0)")
                page.screenshot(path=out/f"{key}-{width}.png", animations="disabled")
                if key == "deals":
                    page.locator("#deals-vouchers-heading").scroll_into_view_if_needed()
                    page.screenshot(path=out/f"deals-wallet-{width}.png", animations="disabled")
        # The Community artboard must not imply a working posting or marketplace API.
        page.goto(origin + "/community?ui=v2")
        expect(page.get_by_role("heading", name="Chưa mở đăng tin")).to_be_visible()
        expect(page.get_by_role("button", name="Đăng bài", exact=True)).to_have_count(0)
        expect(page.get_by_role("link", name="Đặt hàng nhóm", exact=True).first).to_have_attribute("href", "/group-orders")
        page.goto(origin + "/product?id=dop-audit-missing&ui=v2")
        expect(page.get_by_role("heading", name="Món này không có trên kệ.")).to_be_visible(timeout=12000)
        expect(page.get_by_role("link", name="Xem sản phẩm", exact=True)).to_have_attribute("href", "/products")
        page.goto(origin + "/news?ui=v2")
        expect(page.get_by_role("heading", name="Chưa có tin đã nhận")).to_be_visible()
        page.get_by_role("link", name="Cài đặt nhận tin").click()
        expect(page.locator(".v2-notification-page").get_by_role("button", name="Tin DOP Mart", exact=True)).to_have_attribute("aria-pressed", "true")
        guest=browser.new_context(viewport={"width":width,"height":900}, reduced_motion="reduce", has_touch=width<600)
        sign_in=guest.new_page()
        sign_in.goto(origin + "/news?ui=v2")
        news_sign_in=sign_in.locator("#v2-news-page").get_by_role("link",name="Đăng nhập")
        expect(news_sign_in).to_have_attribute("href", "/login?redirect=/news")
        news_sign_in.click()
        expect(sign_in.locator("#login-view")).to_be_visible()
        if width != 320:
            sign_in.evaluate("document.fonts.ready")
            sign_in.screenshot(path=out/f"auth-{width}.png",animations="disabled")
        guest.close()
        assert not errors, errors
        page.goto(origin + "/news?ui=v1", wait_until="domcontentloaded")
        expect(page.locator("html")).to_have_attribute("data-storefront-design","v1")
        page.wait_for_url(re.compile(re.escape(origin) + r"/(?:[?#].*)?$"), timeout=10000)
        expect(page.locator("#v2-news-page")).to_have_count(0)
        assert page.evaluate("()=>!getComputedStyle(document.documentElement).getPropertyValue('--v2-stage-community').trim()")
        assert all(path.startswith("/assets/") for path in page.locator('link[rel="stylesheet"]').evaluate_all("nodes=>nodes.map(e=>new URL(e.href).pathname)"))
        print(f"PASS {width}: 14 V2 screens + missing PDP state, responsive layout, and V1 isolation", flush=True)
        context.close()
    browser.close()
