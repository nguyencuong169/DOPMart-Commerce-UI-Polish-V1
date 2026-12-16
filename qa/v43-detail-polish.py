"""Read-only visual regression with API-shaped fixtures and checked-in packshots."""
import os
from urllib.parse import urlparse
from playwright.sync_api import expect, sync_playwright
from v43_detail_fixtures import root, assets, shots, products

shots.mkdir(parents=True, exist_ok=True)
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ["CHROME"], args=["--no-sandbox","--disable-dev-shm-usage"])
    for width,height in [(1440,900),(390,844),(320,640),(1024,768),(1280,800),(1536,864)]:
        page=browser.new_page(viewport={"width":width,"height":height},reduced_motion="reduce")
        errors=[]
        page.on("pageerror",lambda error:errors.append(str(error)))
        page.route("**/api/products?*",lambda r: r.fulfill(json=products))
        page.route("**/api/categories",lambda r: r.fulfill(json=[{"id":"drinks","name":"Đồ uống"},{"id":"candy","name":"Kẹo"}]))
        page.route("**/uploads/products/**",lambda r: r.fulfill(path=assets / urlparse(r.request.url).path.lstrip("/")) if (assets / urlparse(r.request.url).path.lstrip("/")).is_file() else r.fulfill(status=404))
        def open_card(name):
            page.goto(root+"/#san-pham")
            page.locator(".shelf-grid .shop-card-link").filter(has_text=name).first.click()
            expect(page.locator("#stage>.screen:last-child .detail-polished h1")).to_contain_text(name)
            page.wait_for_function("!document.querySelector('#stage>.screen:last-child>.surface').dataset.bgWave")
            page.locator(".detail-stage img").first.evaluate("img=>img.decode()")
        panel=page.locator("#stage>.screen:last-child .detail-polished")
        intro=panel.locator(".product-intro")
        opt=panel.locator(".sale-unit-options")
        cta=panel.locator(".purchase-btn")
        desktop = width>800 and width/height>1.1 and height>540
        badge_text=panel.locator(".detail-amount > span")
        def check_single_unit():
            card=opt.get_by_role("button")
            expect(card).to_have_count(1)
            size=card.bounding_box()["width"]
            if desktop:
                assert 143.5<=size<=180.5
                assert abs(card.bounding_box()["x"]-opt.bounding_box()["x"])<1
            else:
                assert abs(size-opt.bounding_box()["width"])<1
        def check_fit():
            assert page.evaluate("document.documentElement.scrollHeight <= innerHeight + 1")
            assert cta.bounding_box()["y"]+cta.bounding_box()["height"]<=height+1
        open_card("Red Bull")
        check_fit()
        expect(intro.locator("p")).not_to_contain_text("250ml")
        expect(panel.locator(".detail-amount")).to_have_text("Lon 250ml")
        assert badge_text.inner_text().splitlines()==["Lon","250ml"]
        assert cta.evaluate("x=>getComputedStyle(x).backgroundColor")=="rgb(255, 255, 255)"
        expect(panel.locator(".detail-depth-ink > span")).to_have_text(['RED', 'BULL'])
        assert panel.locator(".feature>.pack").evaluate("(x)=>getComputedStyle(x,'::after').content")=="none"
        assert cta.bounding_box()["height"]==48
        if width>=1024:
            labels=panel.locator(".direction-name").all_text_contents()
            assert len(labels)==2 and all(any(v in label for label in labels) for v in ("110ml","180ml")),labels
            left=panel.locator(".direction.previous").bounding_box()
            assert left["x"]+left["width"]+4<intro.bounding_box()["x"]
            label=panel.locator(".direction.previous .direction-name")
            assert label.bounding_box()["width"]<=84
            assert intro.bounding_box()["x"]-label.bounding_box()["x"]-label.bounding_box()["width"]>=(16 if width>=1280 else 8)
            if width>=1280:
                gap=intro.bounding_box()["x"]-left["x"]-left["width"]
                assert left["x"]==16 and left["width"]<=72 and gap>=56,(left,gap)
                assert panel.locator(".direction.previous .direction-icon").bounding_box()["width"]==40
                assert panel.locator(".direction.previous .direction-name-short").is_visible()
                assert label.evaluate("x=>getComputedStyle(x).whiteSpace")=="nowrap"
                print(f"Safe-zone {width}: {gap:g}px")
        page.screenshot(path=str(shots/f"{width}-red-bull.png"))
        expect(opt.get_by_role("button",name="Lốc 6 lon 250ml",exact=False)).to_be_disabled()
        opt.get_by_role("button",name="Lốc 3 lon 250ml",exact=False).click()
        expect(panel.locator(".detail-amount")).to_have_text("Lốc 3 lon 250ml")
        expect(cta).to_contain_text("42.500")
        cta.focus()
        page.keyboard.press("ArrowRight")
        expect(intro.locator("h1")).to_contain_text("TH true MILK")
        page.wait_for_function("!document.querySelector('#stage>.screen:last-child>.surface').dataset.bgWave")
        expect(panel.locator(".detail-depth-ink > span")).to_have_text(['TRUE', 'MILK'])
        panel.locator(".detail-stage img").first.evaluate("img=>img.decode()")
        assert page.locator("#topbar").evaluate("x=>getComputedStyle(x).color")=="rgb(17, 52, 84)"
        check_fit()
        check_single_unit()
        assert badge_text.inner_text().splitlines()==["Hộp","110ml"]
        assert cta.evaluate("x=>[getComputedStyle(x).backgroundColor,getComputedStyle(x).color]")==["rgb(15, 37, 64)","rgb(255, 255, 255)"]
        if desktop:
            cta.hover()
            page.wait_for_function("getComputedStyle(document.querySelector('.purchase-btn')).backgroundColor==='rgb(22, 53, 91)'")
            page.mouse.move(width/2,8)
            page.wait_for_function("getComputedStyle(document.querySelector('.purchase-btn')).backgroundColor==='rgb(15, 37, 64)'")
        page.screenshot(path=str(shots/f"{width}-milk.png"))
        open_card("Zoo Jelly")
        check_single_unit()
        assert badge_text.inner_text().splitlines()==["Gói","100g"]
        assert cta.evaluate("x=>getComputedStyle(x).backgroundColor")=="rgb(255, 255, 255)"
        expect(opt.get_by_role("button")).to_have_attribute("aria-pressed","true")
        expect(opt.get_by_role("button")).to_contain_text("Gói 100g")
        expect(panel.locator(".detail-depth-ink > span")).to_have_text(['ZOO', 'JELLY'])
        variant=opt.bounding_box()
        if width<800:
            assert cta.bounding_box()["y"]-variant["y"]-variant["height"]<30
        pack=panel.locator(".feature").bounding_box()
        badge=panel.locator(".detail-amount").bounding_box()
        assert abs(badge["y"]+badge["height"]-pack["y"]-pack["height"])<32
        assert panel.evaluate("x=>x.closest('.screen').dataset.detailTone")=="amber"
        check_fit()
        page.screenshot(path=str(shots/f"{width}-zoo.png"))
        assert not errors,errors
        print(f"PASS {width}×{height}: Red Bull, TH true MILK, Zoo Jelly")
        page.close()
