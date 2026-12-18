"""Read-only visual regression with API-shaped fixtures and checked-in packshots."""
import re
import os
from urllib.parse import urlparse
from playwright.sync_api import expect, sync_playwright
from v43_detail_fixtures import root, assets, shots, products, choose_unit

shots.mkdir(parents=True, exist_ok=True)
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ["CHROME"], args=["--no-sandbox","--disable-dev-shm-usage"])
    for width,height in [(1440,900),(390,844),(320,640),(1024,768),(1280,800),(1536,864)]:
        page=browser.new_page(viewport={"width":width,"height":height},reduced_motion="reduce")
        errors=[]
        page.on("pageerror",lambda error:errors.append(str(error)))
        page.route(re.compile(r"/api/products(\?.*)?$"),lambda r: r.fulfill(json=products))
        page.route("**/api/categories",lambda r: r.fulfill(json=[{"id":"drinks","name":"Đồ uống"},{"id":"candy","name":"Kẹo"}]))
        page.route("**/uploads/products/**",lambda r: r.fulfill(path=assets / urlparse(r.request.url).path.lstrip("/")) if (assets / urlparse(r.request.url).path.lstrip("/")).is_file() else r.fulfill(status=404))
        def open_card(name):
            page.goto(root+"/#san-pham")
            page.locator(".shelf-grid .shop-card-link").filter(has_text=name).first.click()
            expect(page.locator("#stage>.screen:last-child .detail-polished h1")).to_contain_text(name)
            page.wait_for_function("!document.querySelector('#stage>.screen:last-child>.surface').dataset.bgWave")
            page.locator(".detail-stage img").first.evaluate("img=>img.decode()")
            expect(page.locator("#stage>.screen:last-child")).to_have_attribute("data-detail-palette","artwork")
        panel=page.locator("#stage>.screen:last-child .detail-polished")
        intro=panel.locator(".product-intro")
        opt=panel.locator(".sale-unit-options")
        cta=panel.locator(".purchase-btn")
        desktop = width>800 and width/height>1.1 and height>540
        badge_text=panel.locator(".detail-amount > span")
        def check_cta_accent():
            assert cta.evaluate("""x=>{
                const b=getComputedStyle(x.closest('.screen').querySelector('.detail-amount'))
                const c=getComputedStyle(x)
                return c.backgroundColor===b.backgroundColor && c.color===b.color
            }""")
        portrait=width<=800 or width/height<=1.1
        def check_single_unit():
            if portrait:
                # Phones: one sale unit needs no control (badge + buy button already say it).
                expect(opt).to_be_hidden()
                expect(panel.locator(".sale-unit-select")).to_have_count(0)
                return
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
        # Short (phone) and full (desktop) descriptions: neither may promise a package size.
        assert not any("250ml" in t for t in intro.locator("p").all_inner_texts()+intro.locator("p").evaluate_all("ps=>ps.map(p=>p.textContent)"))
        expect(panel.locator(".detail-amount")).to_have_text("Lon 250ml")
        assert badge_text.inner_text().splitlines()==["Lon","250ml"]
        check_cta_accent()
        expect(panel.locator(".detail-depth-ink > span")).to_have_text(['RED', 'BULL'])
        assert panel.locator(".feature>.pack").evaluate("(x)=>getComputedStyle(x,'::after').content")=="none"
        assert cta.bounding_box()["height"]==48
        rail=panel.get_by_role("navigation",name="Chuyển sản phẩm")
        expect(rail).to_be_visible()
        prev=rail.locator(".previous")
        next_button=rail.locator(".next")
        expect(prev.locator(".direction-name")).to_have_text("TH true MILK ít đường 180ml")
        expect(next_button.locator(".direction-name")).to_have_text("TH true MILK ít đường 110ml")
        stage_box=panel.locator(".detail-stage").bounding_box()
        rail_box=rail.bounding_box()
        intro_box=intro.bounding_box()
        assert rail_box["y"]>=stage_box["y"]+stage_box["height"]-1,(rail_box,stage_box)
        assert abs((rail_box["x"]+rail_box["width"]/2)-(stage_box["x"]+stage_box["width"]/2))<1
        assert all(b.bounding_box()["height"]>=44 for b in (prev,next_button))
        if desktop:
            assert rail_box["x"]>=intro_box["x"]+intro_box["width"]+8,(rail_box,intro_box)
            assert prev.locator(".step-arrow").bounding_box()["width"]>=44
        else:
            assert rail_box["y"]+rail_box["height"]<=intro_box["y"]+1,(rail_box,intro_box)
            assert prev.locator(".step-arrow").bounding_box()["width"]>=34
        page.screenshot(path=str(shots/f"{width}-red-bull.png"))
        if portrait:
            options=panel.locator(".sale-unit-select select").evaluate("s=>[...s.options].map(o=>[o.text,o.disabled])")
            assert [d for t,d in options if "Lốc 6" in t]==[True],options
        else:
            expect(opt.get_by_role("button",name="Lốc 6 lon 250ml",exact=False)).to_be_disabled()
        choose_unit(panel,"Lốc 3 lon 250ml")
        expect(panel.locator(".detail-amount")).to_have_text("Lốc 3 lon 250ml")
        expect(cta).to_contain_text("42.500")
        cta.focus()
        page.keyboard.press("ArrowRight")
        expect(intro.locator("h1")).to_contain_text("TH true MILK")
        page.wait_for_function("!document.querySelector('#stage>.screen:last-child>.surface').dataset.bgWave")
        expect(panel.locator(".detail-depth-ink > span")).to_have_text(['TRUE', 'MILK'])
        panel.locator(".detail-stage img").first.evaluate("img=>img.decode()")
        expect(page.locator("#topbar")).to_have_css("color","rgb(17, 52, 84)")
        check_fit()
        check_single_unit()
        assert badge_text.inner_text().splitlines()==["Hộp","110ml"]
        check_cta_accent()
        if desktop:
            cta.hover()
            check_cta_accent()
            page.mouse.move(width/2,8)
            check_cta_accent()
        page.screenshot(path=str(shots/f"{width}-milk.png"))
        open_card("Zoo Jelly")
        check_single_unit()
        assert badge_text.inner_text().splitlines()==["Gói","100g"]
        check_cta_accent()
        if not portrait:
            expect(opt.get_by_role("button")).to_have_attribute("aria-pressed","true")
            expect(opt.get_by_role("button")).to_contain_text("Gói 100g")
        expect(panel.locator(".detail-depth-ink > span")).to_have_text(['ZOO', 'JELLY'])
        variant=opt.bounding_box() if not portrait else intro.locator("h1").bounding_box()
        if width<800:
            assert cta.bounding_box()["y"]-variant["y"]-variant["height"]<30,(variant,cta.bounding_box())
        pack=panel.locator(".feature").bounding_box()
        badge=panel.locator(".detail-amount").bounding_box()
        assert abs(badge["y"]+badge["height"]-pack["y"]-pack["height"])<32
        assert abs(badge["y"]+badge["height"]-pack["y"]-pack["height"])<32,(badge,pack)
        check_fit()
        page.screenshot(path=str(shots/f"{width}-zoo.png"))
        if width==1440:
            old_next=panel.locator(".detail-switcher .next")
            page.keyboard.press("Tab")
            old_next.focus()
            expect(old_next).to_be_focused()
            old_next.press("Enter")
            expect(panel.locator("h1")).not_to_have_text("Kẹo dẻo Zoo Jelly")
            expect(panel.locator(".detail-switcher .next")).to_be_focused()
        assert not errors,errors
        print(f"PASS {width}×{height}: Red Bull, TH true MILK, Zoo Jelly")
        page.close()
