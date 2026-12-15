"""Check first-entry layout and working links against the real seeded V43 API."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

root = os.getenv("V43_URL", "http://127.0.0.1:5175").rstrip("/")
shots = os.getenv("CATALOG_SHOTS")
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.getenv("CHROME", "/usr/bin/chromium"),
                                args=["--no-sandbox", "--disable-dev-shm-usage"])
    for w, h, touch in [(320, 568, True), (390, 844, True), (768, 1024, True),
                        (844, 390, True), (900, 720, False), (1440, 900, False), (1920, 1080, False)]:
        page = browser.new_page(viewport={"width":w,"height":h}, has_touch=touch, reduced_motion="reduce")
        page.goto(root)
        hero = page.locator(".home-fold")
        banners = page.get_by_role("region", name="Tiện ích văn phòng")
        tour = page.locator(".home-collections")
        expect(hero).to_be_visible()
        expect(banners.get_by_role("button")).to_have_count(3)
        assert banners.evaluate("""node => node.previousElementSibling.matches('.home-collections') &&
                                            node.previousElementSibling.previousElementSibling.matches('.home-fold')""")
        btns = banners.get_by_role("button").all()
        assert [btn.get_attribute("aria-label") for btn in btns] == [
            "Đặt hàng nhóm", "Rao vặt", "Gian hàng liên kết"]
        artwork=banners.get_by_role("button",name="Đặt hàng nhóm").locator(".bottles")
        url=artwork.evaluate("""async node=>{
          const url=getComputedStyle(node).backgroundImage.slice(5,-2);
          const image=new Image();image.src=url;await image.decode();
          return image.src;
        }""")
        assert url.endswith("/uploads/content/v43-reference-bottles.webp"),url
        expect(banners.get_by_role("button",name="Gian hàng liên kết").locator(".ice")).to_have_count(1)
        top = banners.bounding_box()
        fold = hero.bounding_box()
        showroom = tour.bounding_box()
        assert abs(fold["y"]+fold["height"]-showroom["y"]) <= 2, (w,fold,showroom)
        assert abs(showroom["y"]+showroom["height"]-top["y"]) <= 2, (w,showroom,top)
        for b in btns:
            box=b.bounding_box()
            assert box["width"]>=44 and box["height"]>=44,(w,box)
        cta = hero.get_by_role("button",name="Xem sản phẩm",exact=True).bounding_box()
        assert cta["y"]+cta["height"]<showroom["y"],(w,cta,showroom)
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")
        if shots and w in (390,1440):
            page.evaluate("document.fonts.ready")
            page.screenshot(path=str(Path(shots)/f"DOP-v43-trang-chu-{w}.png"))
        if w in (390,1440):
            btns[0].click()
            expect(page.get_by_role("heading",name="Đặt hàng nhóm",exact=True)).to_be_visible()
            page.go_back()
            btns[2].click()
            expect(page.locator("#drawer[open]").get_by_text("Gian hàng liên kết",exact=True).first).to_be_visible()
            page.keyboard.press("Escape")
            expect(page.locator("#drawer[open]")).to_have_count(0)
            btns[1].click()
            expect(page.locator("#drawer[open]").get_by_text("Rao vặt văn phòng",exact=True).first).to_be_visible()
            page.keyboard.press("Escape")
            expect(page.locator("#drawer[open]")).to_have_count(0)
            page.evaluate("window.scrollTo(0,0)")
            page.get_by_role("button", name="Mở menu").click()
            for label in ["Khuyến mãi","Combo","Đăng nhập"]:
                expect(page.locator("#drawer[open]").get_by_role("button",name=label,exact=False).first).to_be_visible()
            page.keyboard.press("Escape")
        page.evaluate("window.scrollTo(0,document.querySelector('.home-collections').offsetTop+8)")
        expect(page.get_by_role("tab", name="Mới về")).to_have_attribute("aria-selected","true")
        # Test the pinned showroom tabs while retaining real products.
        page.get_by_role("tab",name="Khuyến mãi").click()
        expect(page.locator(".tour-title")).to_have_text("Khuyến mãi")
        page.get_by_role("tab",name="Combo").click()
        expect(page.locator(".tour-title")).to_have_text("Combo")
        assert page.locator("#tour-panel-4 .shop-card").count()>0
        print(f"PASS {w}x{h}: hero -> working tour -> office banners")
        page.close()
