"""Browser regression for V43 Home and the sale/catalog showcase (fixture API)."""
import os
from urllib.parse import urlparse

from playwright.sync_api import expect, sync_playwright

from v43_detail_fixtures import assets, products, root, shots

catalog = []
for i in range(30):
    product = products[i % len(products)]
    catalog.append(dict(product, id=f"fixture-{i}", name=f"{product['name']} {i+1:02}",
                        units=[], oldPrice=product["price"] + 2000, homeShelf="sale"))
categories = [{"id": "drinks", "name": "Đồ uống"}, {"id": "candy", "name": "Kẹo"}]
before = os.getenv("V43_OLD_URL")
if before:
    assert urlparse(before).hostname in ("127.0.0.1", "localhost", "::1")
shots.mkdir(parents=True, exist_ok=True)
probe = """
window.effects = [];
const animate = Element.prototype.animate;
Element.prototype.animate = function(frames, options) {
  if (this.matches('.hero .showcase,.hero h1,.hero .copy p,.hero-actions,.office-link,.hero-switch,.shop-art,#topbar'))
    effects.push({el:this,frames,duration:options.duration,delay:options.delay});
  return animate.call(this,frames,options);
};
"""
hero_signature = """()=>effects.filter(e=>e.el.matches('.hero .showcase,.hero h1,.hero .copy p,.hero-actions')).map(e=>[e.duration,e.delay])"""
hero_full = [[545, 88], [435, 112], [412, 200], [395, 285]]
count_columns = """()=>{const cards=[...document.querySelectorAll('.shop-grid .shop-card')];
 return cards.filter(c=>Math.abs(c.offsetTop-cards[0].offsetTop)<2).length}"""


def configure(page):
    page.route("**/api/**", lambda route: route.fulfill(
        json={"/api/products": catalog, "/api/categories": categories}.get(urlparse(route.request.url).path, [])))

    def photo(route):
        path = assets / urlparse(route.request.url).path.lstrip("/")
        if path.is_file():
            route.fulfill(path=path)
        else:
            route.fulfill(status=404)

    page.route("**/uploads/**", photo)
    page.add_init_script(probe)


def settle(page):
    page.evaluate("document.fonts.ready")
    page.wait_for_function("""()=>![...document.querySelectorAll('.hero, .office-links')].some(
        el=>el.getAnimations({subtree:true}).some(e=>e.id==='html-home-entry'&&e.playState==='running'))""")
    page.evaluate("""()=>Promise.allSettled([...document.querySelectorAll('.shop-art img')].filter(
        el=>el.getBoundingClientRect().top<innerHeight).map(el=>el.decode()))""")


def shot(page, filename):
    page.screenshot(path=str(shots / f"{filename}.png"), animations="disabled")


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ["CHROME"], args=["--no-sandbox"])
    for w,h in [(1440,900),(2048,1043),(1024,768),(390,844),(320,568),(844,390)]:
        p = browser.new_page(viewport={"width":w,"height":h},has_touch=w<900)
        p.set_default_timeout(6500)
        configure(p)
        errors=[]
        p.on("pageerror",lambda err:errors.append(str(err)))
        p.goto(root + '/#trang-chu')
        arrows = p.locator(".hero-switch button")
        expect(arrows.first).to_be_visible()
        assert p.evaluate(hero_signature) == hero_full, p.evaluate(hero_signature)
        settle(p)
        first=arrows.first.bounding_box()
        second=arrows.last.bounding_box()
        band=p.locator(".office-link.white").bounding_box()
        assert first["width"]>=44 and first["height"]>=44
        assert abs(first["y"]+first["height"]-band["y"])<2,(w,h,first,band)
        if w>=741: assert abs(second["x"]+second["width"]-band["x"]-band["width"])<2
        assert p.evaluate("document.documentElement.scrollWidth===innerWidth")
        if w in (1440,390):
            shot(p,f"home-after-{w}")
        arrows.last.focus()
        arrows.last.press("Enter")
        expect(p.locator(".hero.salty")).to_be_visible()
        expect(arrows.last).to_be_focused()
        arrows.first.click()
        expect(p.locator(".hero:not(.salty)")).to_be_visible()
        settle(p)
        p.get_by_role("button",name="Xem sản phẩm",exact=True).click()
        expect(p.locator(".shelf-grid .shop-card").first).to_be_visible()
        p.evaluate("effects.length=0")
        p.go_back()
        expect(arrows.first).to_be_visible()
        assert p.evaluate(hero_signature) == hero_full
        assert not p.evaluate("effects.some(e=>e.el.matches('#topbar'))")
        settle(p)
        p.goto(root + '/#khuyen-mai')
        cards=p.locator(".shop-grid .shop-card")
        expect(cards).to_have_count(len(catalog))
        assert p.evaluate(count_columns)==(6 if w>=1024 else 4 if w==844 else 2),(w,p.evaluate(count_columns))
        assert p.evaluate("document.documentElement.scrollWidth===innerWidth")
        if w in (1440,390):
            settle(p)
            shot(p,f"sale-after-{w}")
        if w==1440:
            p.goto(root+'/#danh-muc')
            cards = p.locator(".shelf-grid .shop-card")
            expect(cards).to_have_count(len(catalog))
            p.wait_for_function("!document.getAnimations().some(e=>e.id==='html-shelf-art'&&e.playState==='running')")
            p.wait_for_timeout(200)
            p.mouse.move(w-1,1)
            p.keyboard.press("Tab")
            sprite=cards.first.locator(".main-pack .pack")
            expect(sprite).to_have_css("animation-name","pack-lift")
            expect(cards.first.locator(".pack-reflection")).to_have_css("animation-name","pack-floor-reflection")
            cards.first.locator(".shop-card-link").focus()
            expect(sprite).to_have_css("animation-play-state","paused")
            last=cards.last
            last.scroll_into_view_if_needed()
            p.wait_for_function("effects.some(e=>e.frames[0].scale==='.976')")
            expect(last.locator(".main-pack .pack")).to_have_css("animation-play-state","running")
            expect(sprite).to_have_css("animation-play-state","paused")
        assert not errors,errors
        print(f"PASS {w}×{h}: hero, arrows, Back, Khuyến mãi",flush=True)
        p.close()
    p=browser.new_page(viewport={"width":390,"height":844},reduced_motion="reduce")
    configure(p)
    p.goto(root+'/#trang-chu')
    expect(p.locator(".hero-switch button").first).to_be_visible()
    assert p.evaluate(hero_signature)==[]
    p.locator(".hero-switch button").last.click()
    expect(p.locator(".hero.salty")).to_be_visible()
    assert p.evaluate(hero_signature)==[]
    print("PASS reduced motion: no entrance, controls still work",flush=True)
    p.close()
    if before:
        for w,h in [(1440,900),(390,844)]:
            p=browser.new_page(viewport={"width":w,"height":h},has_touch=w<900,reduced_motion="reduce")
            configure(p)
            p.goto(before+'/#trang-chu')
            expect(p.locator(".hero .showcase")).to_be_visible()
            settle(p)
            shot(p,f"home-before-{w}")
            p.goto(before+'/#khuyen-mai')
            expect(p.locator(".shop-grid .shop-card")).to_have_count(len(catalog))
            settle(p)
            shot(p,f"sale-before-{w}")
            p.close()
