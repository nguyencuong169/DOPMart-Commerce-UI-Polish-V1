"""Motion parity for Storefront V2. Run against the isolated demo API and V2 build."""
import os
import re
from playwright.sync_api import sync_playwright, expect

assert os.environ.get("DOP_STOREFRONT_DESIGN_FIXTURE") == "1"
V2 = "http://127.0.0.1:5177"
ART = '.v2-mood-pack[data-active="true"] img'

def motion(page, selector, name, duration, reduced, pseudo=None):
    elt = page.locator(selector).first
    expect(elt).to_be_attached()
    actual = elt.evaluate("(e,p)=>{const s=getComputedStyle(e,p); return [s.animationName,s.animationDuration]}", pseudo)
    assert actual[0] == ("none" if reduced else name), (selector, actual)
    if not reduced:
        assert actual[1] == duration, (selector, actual)

def page_ready(page, path, target):
    page.goto(V2 + path, wait_until="domcontentloaded")
    expect(page.locator("html")).to_have_attribute("data-storefront-design", "v2")
    expect(page.locator(target).first).to_be_visible(timeout=12000)
    assert page.evaluate("()=>document.documentElement.scrollWidth<=innerWidth+2")

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ["CHROME"], args=["--no-sandbox","--disable-dev-shm-usage","--disable-gpu"])
    for width, reduced in [(1440, False), (390, False), (320, False), (390, True)]:
        mobile = width < 600
        page = browser.new_page(viewport={"width":width,"height":900}, has_touch=mobile, is_mobile=mobile,
                                reduced_motion="reduce" if reduced else "no-preference")
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page_ready(page, "/", ART)
        # Check the built CSS, not the authored declarations: an opaque red header
        # must not retain the old backdrop blur after production minification.
        expect(page.locator(".site-header")).to_have_css("background-color", "rgb(168, 34, 45)")
        if width >= 960:
            expect(page.locator(".site-header")).to_have_css("backdrop-filter", "none")
        expect(page.locator("#v2-new-heading")).to_have_text("Vừa lên sân khấu")
        expect(page.get_by_role("link",name="Tạo nhóm",exact=True)).to_have_attribute("href","/group-orders#v2-group-create")
        expect(page.get_by_role("link",name="Nhập mã nhóm",exact=True)).to_have_attribute("href","/group-orders#v2-group-join")
        sticker = page.locator(".v2-price-sticker")
        assert sticker.evaluate("node=>Math.abs(node.offsetWidth-node.offsetHeight)<=1")
        if not mobile:
            expect(page.locator(".v2-mood-art")).to_have_css("height","640px")
            expect(page.locator(ART)).to_have_css("height","540px")
            expect(page.locator(".v2-mood")).to_have_css("border-top-left-radius","56px")
            expect(page.locator(".v2-new .v2-stage-card").first).to_have_css("min-height","636px")
            expect(page.locator(".v2-deals .v2-stage-card").first).to_have_css("min-height","406px")
            expect(page.locator(".v2-combos .v2-stage-card").first).to_have_css("min-height","388px")
        else:
            mood_rows = page.locator(".v2-mood-tabs button").evaluate_all(
                "buttons=>buttons.reduce((rows,b)=>{const y=b.offsetTop; rows[y]=(rows[y]||0)+1;return rows;},{})"
            )
            assert list(mood_rows.values()) == [2,2], mood_rows
        for selector, name, duration, pseudo in [
            (".v2-mood-pack[data-active=true] .v2-mood-float","v2-stage-bob","4.6s",None),
            (".v2-mood-pack[data-active=true]","v2-stage-breathe","4.6s","::before"),
            (".v2-price-sticker","v2-stage-wobble","3.2s",None),
            (".v2-mood .v2-motion-track-lap","v2-stage-scroll","26s",None),
            (".v2-ribbon .v2-motion-track-lap","v2-stage-scroll","22s",None),
            (".v2-home-footer-word .v2-motion-track-lap","v2-stage-scroll","50s",None),
            (".v2-combos .v2-motion-track-lap","v2-stage-scroll","40s",None),
            (".v2-drop","v2-stage-shine","3.6s","::after"),
            (".v2-deals","v2-beam","9s","::before"),
            (".v2-ensemble img","v2-stage-bob","4.6s",None),
        ]:
            motion(page, selector, name, duration, reduced, pseudo)
        page.locator(".v2-mood").scroll_into_view_if_needed()
        expect(page.locator(".v2-mood")).to_have_attribute("data-stage-motion","live")
        # Warmup is near the stage, not on the first interaction. The incoming
        # artwork is mounted and follows the mock's vertical entry pose.
        page.wait_for_function("""()=>document.querySelector('.v2-mood-pack[data-tone=deadline] img')?.naturalWidth>0""")
        if not reduced:
            expect(page.locator(".v2-mood-pack[data-tone=deadline]")).to_have_css("transform","matrix(0.92, 0, 0, 0.92, 0, 60)")
        old_src = page.locator(ART).get_attribute("src")
        floor_size = page.locator(".v2-mood").evaluate("e=>[e.offsetWidth,e.offsetHeight]")
        buttons_before = page.locator('.v2-mood-tabs button').count()
        ribbon = page.locator(".v2-ribbon").evaluate("e=>getComputedStyle(e).backgroundColor")
        # Capture from the actual click event, not including auto-scroll/actionability.
        page.locator(".v2-mood-tabs").evaluate("""e=>e.addEventListener('click',()=>{
            const start=performance.now();
            const stage=document.querySelector('.v2-mood-showcase');
            window.moodCheck={start, before:stage.clientHeight};
            function frame() {
              const layers=[...stage.querySelectorAll('.v2-mood-pack')];
              const inactive=layers.filter(e=>e.dataset.active==='false');
              const active=layers.find(e=>e.dataset.active==='true');
              const img=active?.querySelector('img');
              const visible=e=>getComputedStyle(e).display!=='none' && +getComputedStyle(e).opacity>.01;
              window.moodCheck.overlap ||= active && visible(active) && inactive.some(visible);
              window.moodCheck.showcaseStable = (window.moodCheck.showcaseStable ?? true) && stage.clientHeight===window.moodCheck.before;
              if (img?.complete && img.naturalWidth && img.src.includes('sku-00334') && visible(active)
                  && +getComputedStyle(active).opacity===1 && !inactive.some(visible)) {
                window.moodCheck.ms=Math.round(performance.now()-start);
                return;
              }
              if(performance.now()-start<1000) requestAnimationFrame(frame);
            }
            requestAnimationFrame(frame);
        }, {once:true, capture:true})""")
        page.get_by_role("button", name="Chạy deadline", exact=True).click()
        page.wait_for_function("window.moodCheck?.ms !== undefined", timeout=1000, polling="raf")
        measure = page.evaluate("window.moodCheck")
        assert measure["ms"] <= (250 if reduced else 650), measure
        assert measure["showcaseStable"], measure
        assert bool(measure.get("overlap")) != reduced, measure
        expect(page.locator(".v2-mood-showcase")).to_have_attribute("aria-label", re.compile("Xylitol"))
        assert page.locator(ART).get_attribute("src") != old_src
        assert ribbon == page.locator(".v2-ribbon").evaluate("e=>getComputedStyle(e).backgroundColor")
        page.locator(".v2-mood-tabs button").evaluate_all("buttons=>[0,2,1,3,0].forEach((i,k)=>setTimeout(()=>buttons[i].click(),40*k))")
        page.wait_for_function("""old=> {
            const active=document.querySelector('.v2-mood-pack[data-active=true]');
            return active?.querySelector('img')?.getAttribute('src')===old && +getComputedStyle(active).opacity===1 &&
              [...document.querySelectorAll('.v2-mood-pack[data-active=false]')].every(e=>getComputedStyle(e).display==='none' || +getComputedStyle(e).opacity===0);
        }""",arg=old_src,timeout=950)
        expect(page.get_by_role("button",name="Buồn ngủ",exact=True)).to_have_attribute("aria-pressed","true")
        assert page.locator(".v2-mood").evaluate("e=>[e.offsetWidth,e.offsetHeight]") == floor_size
        assert page.locator('.v2-mood-tabs button').count() == buttons_before
        page.wait_for_function("""()=>[...document.querySelectorAll('.v2-mood-backdrop')].every(el=>+getComputedStyle(el).opacity===0)""")


        page_ready(page, "/products?category=snacks", ".product-grid .commerce-product-card")
        motion(page,".v2-catalog-word .v2-motion-track-lap","v2-stage-scroll","40s",reduced)
        card=page.locator(".product-grid .commerce-product-card").first
        if not mobile:
            card.locator(".product-media").hover()
            expect(card).not_to_have_css("transform","none")
            expect(card.locator(".product-media img")).to_have_css("transition-duration","0.2s")
            page.mouse.move(0,0)
            page.keyboard.press("Tab")
            card.locator(".product-title").focus()
            expect(card).not_to_have_css("transform","none")
        elif not reduced:
            expect(card).to_have_css("transform","none")
        else:
            assert card.locator(".product-media img").evaluate("""e=>getComputedStyle(e).transitionDuration
                .split(",").every(duration=>parseFloat(duration)<0.001)""")
        if mobile:
            filter_button = page.locator(".v2-catalog-filter-toggle")
            filter_button.click()
        page.get_by_role("button", name="Danh sách", exact=True).click()
        if mobile:
            page.keyboard.press("Escape")
        expect(page.locator("#catalog-view")).to_have_attribute("data-view","list")
        expect(card).to_have_css("transform","none")
        card.locator(".product-title").click()
        expect(page.locator(".pdp25-stage")).to_be_visible()
        page.go_back()
        if mobile:
            filter_button.click()
        expect(page.get_by_role("button", name="Danh sách", exact=True)).to_have_attribute("aria-pressed","true")
        if mobile:
            page.keyboard.press("Escape")

        page_ready(page, "/product?id=sku-12880", ".pdp25-stage img")
        motion(page,".v2-pdp-word .v2-motion-track-lap","v2-stage-scroll","40s",reduced)
        motion(page,".pdp25-stage img","v2-stage-bob","4.6s",reduced)
        motion(page,".pdp25-stage","v2-stage-breathe","4.6s",reduced,"::after")
        page.locator(".v2-pdp-facts summary").click()
        expect(page.locator(".v2-pdp-facts-body")).to_be_visible()
        page_ready(page,"/product?id=sku-07617",".pdp25-stage img")
        page.get_by_role("radio", name=re.compile("^Lốc 6")).click(timeout=10000)
        expect(page.locator(".pdp25-stage img")).to_have_attribute("src",re.compile("studio-pack"))
        assert not errors, errors
        print(f"PASS {width}px, reduced={reduced}: {measure['ms']} ms mood swap; stable stage; catalog/detail motion and actions", flush=True)
        page.close()
    browser.close()
