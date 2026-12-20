"""Exercise the V2 shelf against an isolated build and disposable API database."""
import os
import re
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright, expect

assert os.environ.get("DOP_STOREFRONT_DESIGN_FIXTURE") == "1"
shots = Path(os.environ.get("STOREFRONT_DESIGN_SHOTS", "/tmp/dop-storefront-stage-shots"))
shots.mkdir(parents=True, exist_ok=True)

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ["CHROME"],
                                args=["--no-sandbox","--disable-dev-shm-usage","--disable-gpu"])
    for width, height, version in [(1440, 900, "v1"), (1440, 900, "v2"), (390, 844, "v2"), (320, 740, "v2")]:
        origin = os.environ.get("STOREFRONT_" + version.upper(), "http://127.0.0.1:" + ("5173" if version == "v1" else "5177"))
        page = browser.new_page(viewport={"width":width, "height":height}, reduced_motion="reduce")
        errors, styles = [], []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on("response", lambda r: styles.append(urlsplit(r.url).path) if r.request.resource_type == "stylesheet" else None)
        page.goto(origin + "/products?category=snacks", wait_until="domcontentloaded")
        expect(page.locator("html")).to_have_attribute("data-storefront-design", version)
        rows = page.locator(".product-grid > article.product-card")
        expect(rows.first).to_be_visible(timeout=12000)
        if version == "v1":
            expect(page.locator(".v2-catalog-stage")).to_have_count(0)
            expect(page.locator(".catalog-sidebar")).to_be_visible()
            assert styles and all(path.startswith("/assets/") for path in styles), styles
            page.close()
            print("PASS V1 shelf unchanged")
            continue

        stage = page.locator(".v2-catalog-stage")
        expect(stage.get_by_role("heading", name=re.compile(r"Snack giòn\s*cứu đói\."))).to_be_visible()
        expect(stage).to_have_css("background-image", "none")
        expect(stage.locator(".v2-catalog-word")).to_have_css("opacity", "1")
        expect(stage.locator(".v2-catalog-word")).to_have_css("color", "rgb(220, 86, 10)")
        grid = page.locator(".product-grid").first
        assert grid.evaluate("e=>getComputedStyle(e).gridTemplateColumns.split(' ').length") == (4 if width > 900 else 2)
        expect(page.get_by_role("region", name="Combo cùng kệ")).to_be_visible()
        expect(stage.get_by_role("button", name="Snack", exact=True)).to_have_attribute("aria-pressed","true")
        assert page.evaluate("()=>document.documentElement.scrollWidth<=innerWidth+2")
        card_count = rows.count()
        page.evaluate("async()=>{await document.fonts.ready; await Promise.allSettled([...document.images].map(i=>{i.loading='eager';return i.decode()}))}")
        if width in (390,1440):
            page.screenshot(path=shots/f"DOP-Mart-V2-Ke-Snack-{width}.png", full_page=(width == 1440), animations="disabled")
        view = page.get_by_role("group", name="Kiểu xem")
        view.get_by_role("button", name="Danh sách").click()
        expect(page.locator("#catalog-view")).to_have_attribute("data-view", "list")
        expect(rows).to_have_count(card_count)
        assert page.evaluate("()=>document.documentElement.scrollWidth<=innerWidth+2")
        if width == 390:
            page.screenshot(path=shots/"DOP-Mart-V2-Ke-Snack-Danh-sach.png", animations="disabled")
        page.reload(wait_until="domcontentloaded")
        expect(view.get_by_role("button", name="Danh sách")).to_have_attribute("aria-pressed", "true")
        view.get_by_role("button", name="Lưới").click()
        quick = page.get_by_role("group", name="Lọc nhanh")
        quick.get_by_role("button", name="Đang giảm giá").click()
        expect(page).to_have_url(re.compile(r"quick=sale"))
        expect(page.locator(".v2-catalog-shelf-combo")).to_have_count(0)
        quick.get_by_role("button", name="Tất cả").click()
        page.get_by_role("button", name=re.compile(r"^Sắp xếp:")).click()
        page.get_by_role("option", name="Giá thấp đến cao").click()
        expect(page).to_have_url(re.compile(r"sort=price-asc"))
        if width < 768:
            filter_button = page.get_by_role("button", name="Bộ lọc")
            filter_button.click()
            expect(page.get_by_role("dialog", name="Bộ lọc sản phẩm")).to_be_visible()
            page.keyboard.press("Escape")
            expect(filter_button).to_be_focused()
            expect(page.get_by_role("dialog", name="Bộ lọc sản phẩm")).to_have_count(0)
        page.goto(origin+"/products?q=Oishi",wait_until="domcontentloaded")
        expect(stage.get_by_role("heading",name=re.compile("Kết quả.*Oishi"))).to_be_visible()
        card = page.locator('[data-v2-shelf-sku="sku-12880"]')
        expect(card).to_be_visible(timeout=12000)
        card.get_by_role("link",name=re.compile("Oishi")).click()
        expect(page.locator(".pdp25-stage")).to_be_visible(timeout=10000)
        page.go_back()
        expect(card).to_be_visible(timeout=12000)
        card.get_by_role("button",name=re.compile(r"^Thêm .* vào giỏ")).click()
        expect(card.locator(".card-qty-value")).to_have_text("1")
        page.goto(origin+"/cart",wait_until="domcontentloaded")
        expect(page.locator(".cart25-row")).to_contain_text("Oishi",timeout=12000)
        page.goto(origin+"/products?q=khongtimthayzzzzz",wait_until="domcontentloaded")
        expect(page.get_by_text("Chưa tìm thấy sản phẩm",exact=True)).to_be_visible(timeout=12000)
        assert page.evaluate("()=>document.documentElement.scrollWidth<=innerWidth+2")
        assert styles and all(path.startswith("/assets-v2/") for path in styles), styles
        assert not errors, errors
        page.close()
        print(f"PASS V2 {width}: grid/list, query, quick filter, sort, detail/back, guest cart, empty state, CSS")
    browser.close()
