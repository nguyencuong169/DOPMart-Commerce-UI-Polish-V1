"""Read-only homepage browser check. Run against v43 with a disposable, seeded API.
Requires Chromium and Python Playwright. Never submits or confirms an order.
"""
import os
from urllib.request import urlopen
import json

from playwright.sync_api import expect, sync_playwright

base = os.getenv("V43_URL", "http://127.0.0.1:5175").rstrip("/")
with urlopen(base + "/api/products?availableOnly=1") as response:
    products = json.load(response)

def prices(p):
    default = min(p.get("units", []),key=lambda u:(u["multiplier"],not u.get("isDefault")),default=None)
    row = default or p
    return row["price"], row.get("oldPrice") or 0

expected = [
    [p["name"] for p in products if p["category"] != "combo" and p["isNew"]][:6],
    [p["name"] for p in products if p["category"] != "combo" and prices(p)[1] > prices(p)[0]][:6],
    [p["name"] for p in products if p["category"] == "combo"][:6],
]
assert expected[0] and expected[2], "Seed the disposable API with new products and active combos."
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv("CHROME", "/usr/bin/chromium"), args=["--no-sandbox"])
    for width, height in [(390, 844), (1440, 900)]:
        page = browser.new_page(viewport={"width":width,"height":height}, has_touch=width<800, reduced_motion="reduce")
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.goto(base + "/#trang-chu")
        expect(page.locator(".home-collections")).to_be_attached()
        page.locator(".home-collections").evaluate("e => e.scrollIntoView()")
        for index, names in enumerate(expected):
            page.locator(".tour-tabs button").nth(index).click()
            row = page.locator(".tour-panel:visible .tour-row")
            expect(row.locator(".shop-card strong")).to_have_text(names)
            if not names:
                expect(row).to_contain_text("Chưa có sản phẩm")
        page.locator(".tour-all:visible").click()
        expect(page.locator(".combo-catalog h1")).to_have_text("Combo")
        page.locator(".combo-catalog .shop-card-link").first.click()
        expect(page.locator(".product-intro h1")).to_have_text(expected[2][0])
        page.go_back()
        expect(page.locator(".combo-catalog h1")).to_have_text("Combo")
        page.goto(base + "/#san-pham")
        expect(page.locator(".shelf-grid .shop-card").first).to_be_visible()
        first = page.locator(".shelf-grid .shop-card-link").first
        title = first.locator("strong").inner_text()
        first.click()
        expect(page.locator(".product-intro h1")).to_have_text(title)
        page.reload()
        expect(page.locator(".product-intro h1")).to_have_text(title)
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")
        assert not errors, errors
        print(f"{width}x{height}: API lists, real details, reload and Back pass")
        page.close()
    page = browser.new_page()
    page.route("**/api/products?availableOnly=1", lambda route: route.fulfill(status=503, body="Unavailable"))
    page.goto(base + "/#trang-chu")
    expect(page.locator(".tour-panel:visible")).to_contain_text("Chưa tải được dữ liệu sản phẩm")
    expect(page.locator(".tour-row .shop-card")).to_have_count(0)
    print("API 503: no demo fallback")
    browser.close()
