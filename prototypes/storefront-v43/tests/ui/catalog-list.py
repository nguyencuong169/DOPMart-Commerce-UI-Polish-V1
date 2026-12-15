"""Live catalog parity against a disposable seeded API; never submits an order."""
import json
import os
from pathlib import Path
from urllib.request import urlopen
from playwright.sync_api import expect, sync_playwright

base = os.getenv("V43_URL", "http://127.0.0.1:5175").rstrip("/")
with urlopen(base + "/api/products") as response:
    products = json.load(response)

drinking = [p for p in products if p["category"] == "drinks"]
milk = next(p for p in drinking if p["id"] == "sku-00362")
brand = milk["brand"]
catalog_query = base + "/#san-pham?category=drinks&sort=price-asc"

def check_rows(page, expected_count):
    expect(page.locator(".v43-catalog-grid .shop-card")).to_have_count(expected_count)
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")

with sync_playwright() as pw:
    browser = pw.chromium.launch(
        executable_path=os.getenv("CHROME", "/usr/bin/chromium"),
        args=["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu"],
    )
    for width, height in [(320, 568), (390, 844), (1440, 900)]:
        page = browser.new_page(viewport={"width":width,"height":height}, has_touch=width<810, reduced_motion="reduce")
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.goto(base + "/#trang-chu")
        expect(page.locator(".hero .showcase .classic")).to_be_attached()
        if width < 810:
            page.get_by_role("button",name="Mở menu").click()
            page.locator("#drawer").get_by_role("navigation",name="Danh mục sản phẩm").get_by_role("button",name="Combo",exact=True).click()
            expect(page).to_have_url(base+"/#san-pham?category=combo")
            expect(page.locator(".catalog-result-head h1")).to_have_text("Combo")
        else:
            page.locator("#nav").get_by_role("button",name="Sản phẩm",exact=True).click()
            expect(page.locator(".v43-category-pane")).to_be_visible()
        page.goto(catalog_query)
        check_rows(page,min(15,len(drinking)))
        expect(page.locator(".catalog-result-head p")).to_contain_text(str(len(drinking)))
        if width < 810:
            page.get_by_role("button",name="Bộ lọc và sắp xếp").click()
        expect(page.get_by_role("combobox",name="Sắp xếp",exact=True)).to_have_value("price-asc")
        page.get_by_role("combobox",name="Thương hiệu",exact=True).select_option(brand)
        page.get_by_role("combobox",name="Tồn kho",exact=True).select_option("out")
        expect(page.get_by_role("combobox",name="Tồn kho",exact=True)).to_have_value("out")
        page.get_by_role("searchbox",name="Tìm trong danh mục").fill("sua 110ml")
        page.get_by_role("button",name="Tìm",exact=True).click()
        expected_hash = page.evaluate("location.hash")
        assert "category=drinks" in expected_hash and "sort=price-asc" in expected_hash and "inStock=0" in expected_hash
        expect(page.locator(".catalog-result-head h1")).to_contain_text("sua 110ml")
        check_rows(page,1)
        listing = page.locator(".v43-catalog-grid .shop-card").first
        expect(listing.locator("strong")).to_have_text(milk["name"])
        expect(listing.get_by_role("button",name="Thêm "+milk["name"]+" vào giỏ").first).to_be_disabled()
        favorite=listing.get_by_role("button",name="Yêu thích "+milk["name"])
        favorite.click()
        expect(favorite).to_have_attribute("aria-pressed","true")
        listing.locator(".shop-card-link").click()
        expect(page.locator(".product-intro h1")).to_have_text(milk["name"])
        page.go_back()
        expect(page).to_have_url(base+"/"+expected_hash)
        check_rows(page,1)
        page.reload()
        expect(page).to_have_url(base+"/"+expected_hash)
        expect(page.locator(".v43-catalog-grid .catalog-card-favorite")).to_have_attribute("aria-pressed","true")
        page.get_by_role("button",name="Xóa từ khóa tìm kiếm",exact=True).click()
        cleared=page.evaluate("location.hash")
        assert all(term in cleared for term in ("category=drinks","brand=TH+true+Milk","inStock=0","sort=price-asc"))
        assert "&q=" not in cleared
        page.get_by_role("button",name="Xóa bộ lọc",exact=True).click()
        expect(page).to_have_url(base+"/#san-pham")
        check_rows(page,15)
        page.get_by_role("button",name="Trang 2",exact=True).click()
        expect(page).to_have_url(base+"/#san-pham?page=2")
        check_rows(page,min(15,len(products)-15))
        page.goto(base + "/products?sort=price-asc&page=2")
        expect(page.locator(".v43-catalog-pages [aria-current=page]")).to_have_text("2")
        on_page=page.locator(".v43-catalog-grid .shop-card-link[data-act=detail]").first
        title=on_page.locator("strong").inner_text()
        on_page.click()
        expect(page.locator(".product-intro h1")).to_have_text(title)
        page.go_back()
        expect(page).to_have_url(base + "/products?sort=price-asc&page=2")
        expect(page.locator(".v43-catalog-pages [aria-current=page]")).to_have_text("2")
        page.goto(base + "/#san-pham")
        page.get_by_role("button",name="Trang 2",exact=True).click()
        page.go_back()
        expect(page).to_have_url(base+"/#san-pham")
        check_rows(page,15)
        page.goto(catalog_query)
        redbull = page.locator(".v43-catalog-grid .shop-card").filter(has_text="Red Bull Extra").first
        redbull.locator(".touch-cart").click()
        qty=redbull.locator(".catalog-card-quantity")
        expect(qty.locator("output")).to_have_text("1")
        qty.get_by_role("button",name="Tăng số lượng",exact=False).click()
        expect(qty.locator("output")).to_have_text("2")
        qty.get_by_role("button",name="Giảm số lượng",exact=False).click()
        expect(qty.locator("output")).to_have_text("1")
        qty.get_by_role("button",name="Bỏ",exact=False).click()
        expect(qty).to_have_count(0)
        shots=os.getenv("CATALOG_SHOTS")
        if shots:
            Path(shots).mkdir(parents=True,exist_ok=True)
            page.goto(base+"/#san-pham")
            expect(page.locator(".v43-catalog-grid .shop-card").first).to_be_visible()
            page.evaluate("document.fonts.ready")
            page.wait_for_timeout(400)
            page.screenshot(path=str(Path(shots)/f"catalog-{width}.png"))
        assert not errors, errors
        print(f"{width}×{height}: menu, filters, favorites, stock, quantities, Back, reload, pagination")
        page.close()
    page=browser.new_page()
    page.route("**/api/products",lambda route:route.fulfill(status=503,body="Unavailable"))
    page.goto(base+"/#san-pham")
    expect(page.get_by_role("heading",name="Chưa tải được danh mục")).to_be_visible()
    expect(page.locator(".shop-card")).to_have_count(0)
    expect(page.get_by_role("button",name="Thử lại")).to_be_visible()
    print("API 503: retry without a mock fallback")
    browser.close()
