"""V43 homepage navigation and touch targets against a disposable live catalog."""
import os
import re
from playwright.sync_api import expect, sync_playwright

assert os.environ.get("DOP_GROUP_PARITY_FIXTURE") == "1"
assert re.fullmatch(r"postgresql://preview@127\.0\.0\.1:\d+/dopmart_qa_v43_ui",os.environ["DATABASE_URL"])
URL = "http://127.0.0.1:5175/"
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.environ["CHROME"],args=["--no-sandbox","--disable-dev-shm-usage"])
    for w,h in [(1440,900),(1024,768),(390,844),(320,568),(844,390)]:
        page=browser.new_page(viewport={"width":w,"height":h},has_touch=w<=844,reduced_motion="reduce")
        page.set_default_timeout(8500)
        errors=[]
        page.on("pageerror",lambda e:errors.append(str(e)))
        def home():
            page.goto(URL,wait_until="domcontentloaded")
            expect(page.locator(".hero h1")).to_contain_text("Small money")
            page.evaluate("document.fonts.ready")
        home()
        hero_cta=page.locator(".hero-actions").get_by_role("button",name="Xem sản phẩm")
        expect(hero_cta.get_by_text("Xem sản phẩm",exact=True)).to_be_visible()
        assert hero_cta.bounding_box()["height"]>=44
        dots=page.locator(".hero .pages button")
        follow=page.get_by_role("button",name="Banner sau",exact=True)
        (dots.nth(1) if dots.nth(1).is_visible() else follow).focus()
        page.keyboard.press("Enter")
        expect(page.locator(".hero h1")).to_contain_text("Giòn tan")
        expect(dots.nth(1) if dots.nth(1).is_visible() else follow).to_be_focused()
        page.get_by_role("button",name="Banner trước",exact=True).click()
        expect(page.locator(".hero h1")).to_contain_text("Small money")
        hero_cta.click()
        expect(page).to_have_url(re.compile("#san-pham$"))
        for i,(route,view) in enumerate([("san-pham?loc=moi","shelf"),("khuyen-mai","shop"),("combo","shop")]):
            home()
            tab=page.locator(".tour-tabs [role=tab]").nth(i)
            # Scroll-triggered tabs can move during a pointer click; activate the target tab first.
            tab.evaluate("el=>el.click()")
            expect(tab).to_have_attribute("aria-selected","true")
            page.wait_for_function("document.querySelector('#viewport').classList.contains('tour-pinned')")
            heading=page.locator(".tour-heading")
            link=heading.locator(".tour-all:not([hidden])")
            expect(link.get_by_text("Xem tất cả",exact=True)).to_be_visible()
            assert link.evaluate("""el=>{
              const r=el.getBoundingClientRect(), t=el.parentElement.querySelector('h2').getBoundingClientRect(), b=el.querySelector('.tour-all-caption').getBoundingClientRect();
              const hit=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);
              return r.height>=44 && r.width>=44 && t.right<=r.left+1 &&
                b.left>=r.left && b.right<=r.right && el.contains(hit) && document.documentElement.scrollWidth<=innerWidth;
            }""")
            link.click()
            expect(page).to_have_url(re.compile("#"+re.escape(route)+"$"))
            expect(page.locator("#viewport")).to_have_attribute("data-view",view)
        home()
        tiles=page.locator(".office-link")
        expect(tiles).to_have_count(3)
        for tile in tiles.all():
            assert tile.evaluate("""e=>{
              const a=e.getBoundingClientRect(),b=e.querySelector('.office-link-arrow').getBoundingClientRect();
              return b.height>0&&b.top>=a.top&&b.bottom<=a.bottom&&b.left>=a.left&&b.right<=a.right;
            }""")
        tiles.first.click()
        # Storefront parity: the group tile opens the cart at its group entry.
        expect(page.locator("#cart-group-order")).to_be_visible()
        assert not errors,errors
        print(f"PASS {w}x{h}: hero, keyboard slide focus, three collection destinations and group entry",flush=True)
        page.close()
    browser.close()
