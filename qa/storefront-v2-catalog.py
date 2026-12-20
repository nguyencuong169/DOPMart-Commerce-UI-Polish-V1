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
    for width, height, version in [(1440, 900, "v1"), (1440, 900, "v2"), (1024, 768, "v2"), (768, 844, "v2"), (390, 844, "v2"), (320, 740, "v2")]:
        origin = os.environ.get("STOREFRONT_" + version.upper(), "http://127.0.0.1:" + ("5173" if version == "v1" else "5177"))
        page = browser.new_page(viewport={"width":width, "height":height}, reduced_motion="reduce")
        errors, styles = [], []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on("response", lambda r: styles.append(urlsplit(r.url).path) if r.request.resource_type == "stylesheet" else None)
        page.goto(origin + "/products?category=snacks&ui=" + version, wait_until="domcontentloaded")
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
        if width >= 768:
            expect(stage.get_by_role("button", name="Snack", exact=True)).to_have_attribute("aria-pressed","true")
        assert page.evaluate("()=>document.documentElement.scrollWidth<=innerWidth+2")
        toolbar = page.locator(".v2-catalog-viewbar")
        filter_button = toolbar.get_by_role("button", name="Bộ lọc")
        panel = page.locator("#catalog-filter-panel")
        quick = toolbar.get_by_role("group", name="Lọc nhanh")
        expect(filter_button).to_be_visible()
        expect(panel).to_be_hidden()
        categories = stage.get_by_role("navigation", name="Danh mục sản phẩm")
        mobile = width < 768
        if mobile:
            expect(categories).to_have_count(0)
            expect(quick).to_have_count(0)
            expect(toolbar.get_by_role("button")).to_have_count(1)
        else:
            expect(quick.get_by_role("button")).to_have_count(5)
            for chips in (quick, categories):
                assert chips.evaluate("""bar=>[...bar.querySelectorAll('button')].every(button=>{
                    const r=button.getBoundingClientRect(), b=bar.getBoundingClientRect();
                    return r.width>0 && r.left>=b.left-1 && r.right<=b.right+1 &&
                        r.top>=b.top-1 && r.bottom<=b.bottom+1 && r.right<=innerWidth+1;
                })"""), "Every desktop chip must fit without horizontal scrolling"
            if width >= 1024:
                assert len({round(box) for box in categories.get_by_role("button").evaluate_all(
                    "chips=>chips.map(chip=>chip.getBoundingClientRect().y)")}) == 1
            if width == 1440:
                quick_chip = quick.get_by_role("button", name="Tất cả")
                assert abs(quick_chip.bounding_box()["y"] - filter_button.bounding_box()["y"]) <= 4
                assert toolbar.bounding_box()["height"] < 60
        card_count = rows.count()
        page.evaluate("async()=>{await document.fonts.ready; await Promise.allSettled([...document.images].map(i=>{i.loading='eager';return i.decode()}))}")
        if width in (390,1440):
            page.screenshot(path=shots/f"DOP-Mart-V2-Ke-Snack-{width}.png", full_page=(width == 1440), animations="disabled")

        if mobile:
            filter_button.click()
            expect(page.get_by_role("dialog", name="Bộ lọc sản phẩm")).to_be_visible()
            expect(panel.get_by_role("button", name="Đóng bộ lọc")).to_be_focused()
            cat = panel.get_by_role("button", name=re.compile(r"^Danh mục:"))
            cat.click()
            expect(panel.get_by_role("option", name="Snack")).to_have_attribute("aria-selected", "true")
            panel.get_by_role("option", name="Đồ uống").click()
            expect(page).to_have_url(re.compile(r"category=drinks"))
            cat.click()
            panel.get_by_role("option", name="Snack").click()
            expect(page).to_have_url(re.compile(r"category=snacks"))
            if width == 390:
                page.screenshot(path=shots/"DOP-Mart-V2-Bo-loc-mobile-mo.png", animations="disabled")
        view = (panel if mobile else toolbar).get_by_role("group", name="Kiểu xem")
        view.get_by_role("button", name="Danh sách").click()
        expect(page.locator("#catalog-view")).to_have_attribute("data-view", "list")
        expect(rows).to_have_count(card_count)
        if mobile:
            panel.get_by_role("button", name=re.compile("^Xem [0-9]+ sản phẩm$")).click()
            expect(filter_button).to_be_focused()
        if width == 390:
            page.screenshot(path=shots/"DOP-Mart-V2-Ke-Snack-Danh-sach.png", animations="disabled")
        page.reload(wait_until="domcontentloaded")
        if mobile:
            filter_button.click()
        expect(view.get_by_role("button", name="Danh sách")).to_have_attribute("aria-pressed", "true")
        view.get_by_role("button", name="Lưới").click()
        if mobile:
            quick_select = panel.get_by_role("button", name=re.compile(r"^Lọc nhanh:"))
            quick_select.click()
            panel.get_by_role("option", name="Đang giảm giá").click()
        else:
            quick.get_by_role("button", name="Đang giảm giá").click()
        expect(page).to_have_url(re.compile(r"quick=sale"))
        expect(page.locator(".v2-catalog-shelf-combo")).to_have_count(0)
        if mobile:
            quick_select.click()
            panel.get_by_role("option", name="Tất cả", exact=True).click()
        else:
            quick.get_by_role("button", name="Tất cả").click()
        page.get_by_role("button", name=re.compile(r"^Sắp xếp:")).click()
        page.get_by_role("option", name="Giá thấp đến cao").click()
        expect(page).to_have_url(re.compile(r"sort=price-asc"))
        if not mobile:
            filter_button.click()
        expect(panel).to_be_visible()
        panel.get_by_role("button", name=re.compile(r"^Tình trạng hàng:")).click()
        page.keyboard.press("Escape")
        expect(panel).to_be_visible()
        panel.get_by_role("button", name=re.compile(r"^Tình trạng hàng:")).click()
        panel.get_by_role("option", name="Còn hàng").click()
        expect(page).to_have_url(re.compile(r"inStock=1"))
        page.keyboard.press("Escape")
        expect(filter_button).to_be_focused()
        expect(panel).to_be_hidden()
        expect(filter_button).to_have_attribute("aria-expanded", "false")
        if mobile:
            expect(filter_button.locator(".catalog-filter-count")).to_have_text("2")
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
