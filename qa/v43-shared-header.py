"""Header/active navigation and transparent sale-unit cards using a read-only catalog fixture."""
import os
import re
from urllib.parse import urlparse

from playwright.sync_api import expect, sync_playwright

from v43_detail_fixtures import assets, products, root, shots, choose_unit

shots.mkdir(parents=True, exist_ok=True)
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ["CHROME"], args=["--no-sandbox", "--disable-dev-shm-usage"])
    profiles=[(1440,900),(1024,768),(390,844),(320,640),(844,390)]
    for width,height in profiles:
        if os.environ.get("V43_HEADER_CAPTURES_ONLY") and width not in (1440,390):
            continue
        compact = width<=800 or (width<=1000 and width/height<=1.1) or height<=525
        page = browser.new_page(viewport={"width":width,"height":height},has_touch=compact,reduced_motion="reduce")
        errors=[]
        page.on("pageerror",lambda e: errors.append(str(e)))
        page.route(re.compile(r"/api/products(\?.*)?$"),lambda r:r.fulfill(json=products))
        page.route("**/api/categories",lambda r:r.fulfill(json=[{"id":"drinks","name":"Đồ uống"},{"id":"candy","name":"Kẹo"}]))
        page.route("**/api/**",lambda r:r.fallback() if re.search(r"/api/(products|categories)\b",r.request.url) else r.fulfill(json=[]))
        page.route("**/uploads/**",lambda r:r.fulfill(path=assets/urlparse(r.request.url).path.lstrip("/")) if (assets/urlparse(r.request.url).path.lstrip("/")).is_file() else r.fulfill(status=404))
        header=page.locator("#topbar")
        nav=header.locator("#nav")
        # Since the app bar, phones open the menu from the account button; sections live in the bottom tab bar.
        menu=header.get_by_role("button",name="Tài khoản và tiện ích",exact=True)
        tabbar=page.locator(".app-tabbar")
        panel=page.locator("#stage>.screen:last-child")
        expected=None
        for route,active in [("",""),("san-pham","Sản phẩm"),("khuyen-mai","Khuyến mãi"),("combo","Combo"),("dang-nhap",""),("dang-ky","")]:
            page.goto(root+"/#"+route)
            expect(panel).to_be_visible()
            expect(header).to_be_visible()
            expect(header.get_by_role("button",name="Tìm món",exact=True)).to_be_visible()
            expect(header.get_by_role("button",name="Giỏ hàng",exact=True)).to_be_visible()
            if compact:
                expect(nav).to_be_hidden()
                expect(menu).to_be_visible()
                if route in ("","san-pham","khuyen-mai","combo"):
                    expect(tabbar.get_by_role("button")).to_have_count(4)
                    current=tabbar.locator("[aria-current=page]")
                    if active: expect(current).to_have_attribute("aria-label",active)
                    else: expect(current).to_have_count(0)
            else:
                expect(nav.get_by_role("button")).to_have_count(4)
                expect(nav).to_be_visible()
                current=nav.locator("[aria-current=page]")
                if active:
                    expect(current).to_have_attribute("aria-label",active)
                    # Active section is a solid pill (no underline marker) since the text-only header.
                    assert current.evaluate("el=>getComputedStyle(el).backgroundColor")!= "rgba(0, 0, 0, 0)"
                    assert current.evaluate("el=>getComputedStyle(el,'::after').display")=="none"
                else:
                    expect(current).to_have_count(0)
            dimensions=header.evaluate("""e=>[e.offsetHeight,...['.brand','#nav','.bar-end'].map(s=>{
                const r=e.querySelector(s).getBoundingClientRect()
                return [Math.round(r.x),Math.round(r.y),Math.round(r.width)]
            })]""")
            if expected is None: expected=dimensions
            assert expected==dimensions,(route,expected,dimensions)
            assert page.evaluate("document.documentElement.scrollWidth === innerWidth")
            if width in (1440,390) and route in ("","san-pham","khuyen-mai","combo","dang-nhap"):
                header.screenshot(path=str(shots/f"{width}-header-{route or 'home'}.png"))
        page.goto(root+"/#san-pham")
        bull=page.locator(".shelf-grid .shop-card-link").filter(has_text="Red Bull").first
        bull.click()
        expect(panel.locator("h1")).to_have_text("Red Bull")
        expect(panel).to_have_attribute("data-detail-palette","artwork")
        expect(panel.locator(".detail-stage img").first).to_be_visible()
        expect(header.get_by_role("button",name="Tìm món",exact=True)).to_be_visible()
        portrait=width<=800 or width/height<=1.1
        if portrait:
            # Phones: one compact dropdown (native picker) instead of option cards.
            expect(panel.get_by_role("group",name="Chọn đơn vị bán")).to_be_hidden()
            pick=panel.locator(".sale-unit-select select")
            expect(pick).to_have_accessible_name("Chọn đơn vị bán")
            expect(pick.locator("option:checked")).to_contain_text("Lon 250ml")
            options=pick.evaluate("s=>[...s.options].map(o=>[o.text,o.disabled])")
            assert [d for t,d in options if "Lốc 6" in t]==[True] and "Chưa đủ tồn" in options[-1][0],options
            assert pick.bounding_box()["height"]>=44
            choose_unit(panel,"Lốc 3")
            expect(panel.locator(".detail-amount")).to_contain_text("3 lon")
            choose_unit(panel,"Lon 250ml")
            expect(pick.locator("option:checked")).to_contain_text("Lon 250ml")
        else:
            units=panel.get_by_role("group",name="Chọn đơn vị bán")
            selected=units.get_by_role("button",name=re.compile("Lon 250ml"))
            available=units.get_by_role("button",name=re.compile("Lốc 3"))
            disabled=units.get_by_role("button",name=re.compile("Lốc 6"))
            expect(selected).to_have_attribute("aria-pressed","true")
            expect(disabled).to_be_disabled()
            assert selected.evaluate("e=>getComputedStyle(e).backgroundColor")!=available.evaluate("e=>getComputedStyle(e).backgroundColor")
            assert disabled.evaluate("e=>getComputedStyle(e).borderTopStyle")=="dashed"
            available.click()
            expect(available).to_have_attribute("aria-pressed","true")
            expect(panel.locator(".detail-amount")).to_contain_text("3 lon")
            selected.click()
            expect(selected).to_have_attribute("aria-pressed","true")
        artwork=panel.locator(".feature img").first
        expect(artwork).to_have_attribute("src",re.compile("can\\.webp"))
        artwork.evaluate("im=>im.decode()")
        expect(panel.locator("[data-stage-art-pending],.pack-decode-bridge")).to_have_count(0)
        page.evaluate("document.fonts.ready")
        page.mouse.move(1,height-1)
        if width in (1440,390):
            page.screenshot(path=str(shots/f"{width}-detail.png"))
        nav_trigger=menu if compact else header.get_by_role("button",name="Tài khoản và tiện ích",exact=True)
        nav_trigger.click()
        current=page.locator("#drawer .menu-list [aria-current=page]")
        expect(current).to_have_attribute("aria-label","Sản phẩm")
        if width==390:
            page.screenshot(path=str(shots/"390-menu.png"))
        if not compact:
            page.goto(root+"/#")
            nav.get_by_role("button",name="Đặt hàng nhóm",exact=True).click()
            # Storefront parity: "Đặt nhóm" opens the cart at its group entry.
            expect(page.locator("#drawer #cart-group-order")).to_be_visible()
            expect(page.locator("#cart-group-duration")).to_be_focused()
            if width==1440:
                header.screenshot(path=str(shots/"1440-header-group.png"))
            page.keyboard.press("Escape")
            expect(nav.locator("[aria-current=page]")).to_have_count(0)
        assert not errors,errors
        page.close()
        print(f"PASS {width}×{height}: shared header, section marker, responsive menu, and unit selection")
