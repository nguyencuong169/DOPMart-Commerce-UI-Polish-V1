"""Exercise the built-in Storefront switch on normal dev and production startup."""
import json
import os
import uuid
from urllib.parse import parse_qs, urlsplit
from playwright.sync_api import expect, sync_playwright

assert os.environ.get("DOP_STOREFRONT_DESIGN_FIXTURE") == "1"
database = urlsplit(os.environ["DATABASE_URL"])
assert database.hostname == "127.0.0.1" and database.path.startswith("/dopmart_qa_")
origins = {
    "dev": os.environ.get("DOP_MAIN_SWITCH_DEV", "http://127.0.0.1:5173"),
    "production": os.environ.get("DOP_MAIN_SWITCH_PRODUCTION", "http://127.0.0.1:3000"),
}
assert all(urlsplit(url).hostname == "127.0.0.1" for url in origins.values())

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ["CHROME"],
                                args=["--no-sandbox","--disable-dev-shm-usage","--disable-gpu"])
    for entry, base in origins.items():
        for width in (390, 1440):
            context = browser.new_context(viewport={"width":width,"height":850},
                                          has_touch=width<600,reduced_motion="reduce")
            account = {"email":uuid.uuid4().hex+"@example.test", "name":"QA đổi giao diện chính",
                       "password":uuid.uuid4().hex}
            assert context.request.post(base+"/api/customer/register",data=account).ok
            token = context.request.post(base+"/api/customer/login",data=account).json()["token"]
            assert context.request.put(base+"/api/commerce/cart/sku-07617",
                                       data={"unitId":"unit-07617-can","quantity":1},
                                       headers={"Authorization":"Bearer "+token}).ok
            context.add_init_script("""(token => {
                if (!sessionStorage.getItem('dopFixtureBoot')) {
                  sessionStorage.setItem('dopFixtureBoot','1');
                  localStorage.setItem('dop_customer_access_token',token);
                }
            })("""+json.dumps(token)+")")
            page = context.new_page()
            errors = []
            requests = []
            page.on("pageerror", lambda error: errors.append(str(error)))
            page.on("request", lambda req: requests.append(urlsplit(req.url).path))
            response = page.goto(base+"/products?category=drinks#catalog-view",wait_until="domcontentloaded")
            assert response and response.ok and "no-store" in response.headers["cache-control"]
            expect(page.locator("html")).to_have_attribute("data-storefront-design","v1",timeout=35000)
            expect(page.locator(".footer-design-switch")).to_contain_text("Giao diện V1")
            expect(page.locator(".footer-design-switch").get_by_role("link")).to_have_text(["Chuyển sang V3"])
            requests.clear()
            with page.expect_navigation(wait_until="domcontentloaded"):
                page.locator(".footer-design-switch").get_by_role("link",name="Chuyển sang V3").click()
            expect(page.locator("html")).to_have_attribute("data-storefront-design","v3",timeout=35000)
            expect(page.locator(".footer-design-switch")).to_contain_text("Giao diện V3")
            expect(page.locator(".footer-design-switch").get_by_role("link")).to_have_text(["Chuyển sang V1"])
            address = urlsplit(page.url)
            assert address.path == "/products" and address.fragment == "catalog-view"
            assert parse_qs(address.query) == {"category":["drinks"],"ui":["v3"]}
            good, wrong = (("/__storefront/v3/","/__storefront/v1/") if entry=="dev"
                           else ("/assets-v3/","/assets/"))
            assert any(path.startswith(good) for path in requests), requests[:35]
            assert not any(path.startswith((wrong, "/__storefront/v2/", "/assets-v2/")) for path in requests), requests[:35]
            assert page.evaluate("() => document.documentElement.scrollWidth <= innerWidth + 2")
            page.goto(base+"/cart",wait_until="domcontentloaded")
            expect(page.locator("html")).to_have_attribute("data-storefront-design","v3",timeout=35000)
            assert page.evaluate("() => !!getComputedStyle(document.documentElement).getPropertyValue('--v2-stage-yellow').trim()")
            expect(page.locator(".cart25-row")).to_have_count(1,timeout=15000)
            expect(page.locator(".cart25-row")).to_contain_text("Red Bull Extra")
            assert page.evaluate("localStorage.getItem('dop_customer_access_token')") == token
            checkbox = page.locator(".cart25-row").get_by_role("checkbox")
            checkbox.uncheck()
            expect(page.locator(".footer-design-switch")).to_contain_text("Giỏ đang chọn một phần")
            expect(page.locator(".footer-design-switch").get_by_role("link")).to_have_count(0)
            checkbox.check()
            with page.expect_navigation(wait_until="domcontentloaded"):
                page.locator(".footer-design-switch").get_by_role("link",name="Chuyển sang V1").click()
            expect(page.locator("html")).to_have_attribute("data-storefront-design","v1",timeout=35000)
            expect(page.locator(".footer-design-switch")).to_contain_text("Giao diện V1")
            expect(page.locator(".footer-design-switch").get_by_role("link")).to_have_text(["Chuyển sang V3"])
            assert "/cart" == urlsplit(page.url).path
            expect(page.locator(".cart25-row")).to_have_count(1,timeout=15000)
            expect(page.locator(".cart25-row")).to_contain_text("Red Bull Extra")
            assert page.evaluate("localStorage.getItem('dop_customer_access_token')") == token
            typ = context.request.get(base+"/api/products").headers["content-type"]
            assert "application/json" in typ
            missing = context.request.get(base+"/assets-v3/not-present.css",headers={"Accept":"text/html"})
            assert missing.status == 404
            assert not errors, errors
            context.close()
            print(f"PASS normal {entry} {width}px: V1 default, real footer, isolated CSS, filter/hash, session, cart and V1 return", flush=True)
    browser.close()
