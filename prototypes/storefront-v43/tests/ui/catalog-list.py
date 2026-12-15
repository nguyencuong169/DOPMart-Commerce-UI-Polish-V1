"""Verify catalog integration without replacing the v43 shelf or opening real orders."""
import os
from pathlib import Path
from urllib.parse import parse_qs, urlsplit
from playwright.sync_api import expect, sync_playwright

base = os.getenv("V43_URL", "http://127.0.0.1:5175").rstrip("/")
before = os.getenv("V43_BEFORE")
shots = os.getenv("CATALOG_SHOTS")

def catalog_query(url):
    return parse_qs(urlsplit(url).fragment.partition("?")[2])

def check_template(page):
    expect(page.locator(".shelf-links .shelf-heading .shelf-filter-outlet")).to_be_visible()
    expect(page.locator(".screen.shelf .shelf-grid")).to_be_visible()
    expect(page.locator(".screen.shelf .pages")).to_be_attached()
    expect(page.locator(".v43-catalog,.v43-category-pane,.catalog-list-outlet")).to_have_count(0)
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")

def snap(page, path):
    page.evaluate("document.fonts.ready")
    page.wait_for_timeout(400)
    return page.screenshot(path=path, animations="disabled")

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv("CHROME", "/usr/bin/chromium"), args=["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu"])
    for width,height in [(320,568),(390,844),(1440,900)]:
        page = browser.new_page(viewport={"width":width,"height":height},has_touch=width<800,reduced_motion="reduce")
        errors=[]
        page.on("pageerror",lambda error:errors.append(str(error)))
        page.goto(base + "/#san-pham")
        check_template(page)
        expect(page.locator(".shelf-grid .shop-card").first).to_be_visible()
        path=None
        if shots:
            Path(shots).mkdir(parents=True,exist_ok=True)
            path=str(Path(shots)/f"v43-catalog-{width}.png")
        actual=snap(page,path) if before or shots else None
        if before:
            old=browser.new_page(viewport={"width":width,"height":height},has_touch=width<800,reduced_motion="reduce")
            old.goto(before + "/#san-pham")
            expect(old.locator(".shelf-grid .shop-card").first).to_be_visible()
            prior=snap(old,None)
            assert prior==actual, f"Default catalog screenshot differs at {width}×{height}"
            old.close()

        # Existing top-level search, existing drawer, existing FormSelect components.
        page.get_by_role("button",name="Tìm món",exact=True).first.click()
        page.locator("#query").fill("sua 110ml")
        expect(page.locator("#results .search-item").first).to_contain_text("110ml")
        page.get_by_role("button",name="Lọc danh mục",exact=True).click()
        select=page.get_by_role("combobox",name="Tồn kho",exact=True)
        select.click()
        page.get_by_role("option",name="Hết hàng",exact=True).click()
        page.get_by_role("button",name="Áp dụng",exact=True).click()
        expect(page.locator(".shelf-grid .shop-card")).to_have_count(1)
        assert catalog_query(page.url)=={"q":["sua 110ml"],"inStock":["0"]}
        first=page.locator(".shelf-grid .shop-card").first
        expect(first.locator("strong")).to_contain_text("110ml")
        assert first.locator("[data-act=quick-add]").is_disabled()
        before_detail=page.url
        first.locator(".shop-card-link").click()
        expect(page.locator(".product-intro h1")).to_contain_text("110ml")
        page.go_back()
        expect(page).to_have_url(before_detail)
        expect(page.locator(".shelf-grid .shop-card")).to_have_count(1)
        page.reload()
        expect(page.locator(".shelf-grid .shop-card")).to_have_count(1)
        check_template(page)

        page.goto(base + "/#san-pham?category=drinks&brand=Red+Bull&sort=price-desc")
        expect(page.locator(".shelf-heading h1")).to_have_text("Đồ uống")
        expect(page.locator(".shelf-grid .shop-card")).to_have_count(2)
        expect(page.locator(".shelf-grid .shop-card strong").first).to_contain_text("Lô 6")
        page.goto(base + "/#san-pham?loc=moi")
        expect(page.locator(".shelf-heading h1")).to_have_text("Sản phẩm mới")
        expect(page.locator(".shelf-grid .shop-card").first).to_be_visible()
        page.goto(base + "/#san-pham")
        marker=page.locator(".screen.shelf .pages button").nth(1)
        marker.click()
        expect(page).to_have_url(base + "/#san-pham?page=2")
        expect(marker).to_have_attribute("aria-pressed","true")
        page.reload()
        expect(marker).to_have_attribute("aria-pressed","true")
        assert not errors, errors
        print(f"{width}×{height}: v43 template, drawer, search, stock, URL, back, reload and category")
        page.close()

    page=browser.new_page()
    page.route("**/api/products",lambda route:route.fulfill(status=503,body="Unavailable"))
    page.goto(base+"/#san-pham")
    expect(page.locator(".shelf-grid")).to_contain_text("Chưa tải được dữ liệu sản phẩm")
    expect(page.locator(".shelf-grid .shop-card")).to_have_count(0)
    browser.close()
