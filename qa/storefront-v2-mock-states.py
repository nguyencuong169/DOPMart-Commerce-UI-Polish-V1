"""Check both V2 not-found contexts on the dual build and a disposable DB."""
import os
from pathlib import Path
import re
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

assert os.environ["DOP_STOREFRONT_DESIGN_FIXTURE"] == "1"
base = os.environ["DOP_STOREFRONT_ORIGIN"]
assert urlsplit(base).hostname == "127.0.0.1"

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ["CHROME"],
        args=["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu"])
    for width in (320, 390, 768, 1024, 1440):
        context = browser.new_context(viewport={"width": width, "height": 900}, reduced_motion="reduce")
        page = context.new_page()
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.goto(base + "/khong-co-trang-storefront-qa?ui=v2")
        expect(page).to_have_url(base + "/khong-co-trang-storefront-qa?ui=v2")
        stage = page.locator(".v2-pdp-missing")
        expect(page.get_by_role("main", name="Không tìm thấy trang này.")).to_be_visible()
        expect(stage).to_have_css("background-color", "rgb(242, 184, 26)")
        expect(stage.locator(".v2-not-found-art span")).to_have_text("404")
        art = stage.locator(".v2-not-found-art i").evaluate("e=>getComputedStyle(e).backgroundImage")
        assert art.startswith('url("') and page.request.get(art[5:-2]).ok
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 2")
        if os.environ.get("DOP_MOCK_STATE_SHOTS") and width in (390, 1440):
            path = Path(os.environ["DOP_MOCK_STATE_SHOTS"])
            path.mkdir(parents=True, exist_ok=True)
            page.screenshot(path=path/f"404-v2-{width}.png", animations="disabled")
        home = stage.get_by_role("link", name="Về trang chủ")
        home.focus()
        page.keyboard.press("Enter")
        expect(page.locator(".v2-stage-home > :last-child")).to_have_class("v2-shelf v2-office")
        expect(page.locator(".v2-stage-home > .v2-week + #new-shelf")).to_have_count(1)
        expect(page.locator(".v2-discovery, #categories-bar")).to_have_count(0)
        page.go_back()
        stage.get_by_role("link", name="Xem sản phẩm").click()
        expect(page.locator(".v2-catalog-filter-toggle")).to_be_visible()
        page.goto(base + "/product?id=unknown-claude-qa&ui=v2")
        expect(stage.get_by_role("heading", name="Món này không có trên kệ.")).to_be_visible()
        assert page.evaluate("()=>[...document.querySelectorAll('link[rel=stylesheet]')].every(e=>e.href.includes('/assets-v2/'))")
        page.route("**/api/products/unknown-claude-retry", lambda route: route.fulfill(status=503, json={"message":"QA"}), times=1)
        page.goto(base + "/product?id=unknown-claude-retry&ui=v2")
        expect(page.get_by_role("heading", name="Chưa tải được sản phẩm")).to_be_visible()
        expect(stage).to_have_count(0)
        with page.expect_response(lambda r: r.url.endswith("/api/products/unknown-claude-retry") and r.status == 404):
            page.get_by_role("button", name="Thử lại").click()
        expect(stage).to_be_visible()
        # The API and file namespaces still handle their own missing resources.
        assert page.request.get(base + "/api/products/unknown-claude-retry", headers={"Accept":"text/html"}).status == 404
        assert page.request.get(base + "/assets-v2/absent-qa-file.js", headers={"Accept":"text/html"}).status == 404
        page.goto(base + "/khong-co-trang-storefront-qa?ui=v1")
        expect(page).to_have_url(re.compile(re.escape(base) + r"/(?:[?]ui=v1)?$"))
        expect(page.locator("html")).to_have_attribute("data-storefront-design", "v1")
        expect(stage).to_have_count(0)
        assert page.evaluate("()=>[...document.querySelectorAll('link[rel=stylesheet]')].every(e=>!e.href.includes('/assets-v2/'))")
        page.goto(base + "/product?id=unknown-claude-qa&ui=v1")
        expect(page.get_by_role("heading", name="Không tìm thấy sản phẩm")).to_be_visible()
        assert not errors, errors
        print(f"PASS {width}: shared 404, actual return links, separate retry, V1 and CSS isolation", flush=True)
        context.close()
    browser.close()
