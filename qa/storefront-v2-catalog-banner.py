"""Measure the V2 category banner against the original ZIP on a disposable preview.

Optional: DOP_COLOR_STAGE_MOCK is the local HTTP origin for the original ZIP.
"""
import os
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright, expect

assert os.environ.get("DOP_STOREFRONT_DESIGN_FIXTURE") == "1"
app = os.environ.get("DOP_DUAL_PREVIEW", "http://127.0.0.1:5178")
mock = os.environ.get("DOP_COLOR_STAGE_MOCK")
assert all(urlsplit(url).hostname == "127.0.0.1" for url in (app, mock) if url)
out = Path(os.environ.get("DOP_BANNER_SCREENSHOTS", "/tmp/dop-v2-banner"))
out.mkdir(parents=True, exist_ok=True)

def measure(stage, nav):
    stage.wait_for()
    nav.wait_for()
    return {
        "height": round(stage.bounding_box()["height"]),
        "size": nav.evaluate("""e=>({client:e.clientWidth, scroll:e.scrollWidth,
            rows:new Set([...e.querySelectorAll('button')].map(b=>Math.round(b.getBoundingClientRect().top))).size,
            button:e.querySelector('button')?.getBoundingClientRect().height})"""),
    }

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ["CHROME"], args=["--no-sandbox","--disable-dev-shm-usage","--disable-gpu"])
    for width in (320, 390, 768, 900, 1024, 1280, 1366, 1440, 1920):
        page = browser.new_page(viewport={"width":width,"height":900}, reduced_motion="reduce", has_touch=width < 768)
        page.goto(app + "/products?category=snacks&ui=v2", wait_until="domcontentloaded")
        expect(page.locator("html")).to_have_attribute("data-storefront-design","v2")
        page.evaluate("document.fonts.ready")
        stage = page.locator(".v2-catalog-stage")
        nav = stage.get_by_role("navigation", name="Danh mục sản phẩm")
        live = measure(stage, nav)
        assert live["size"]["rows"] == 1, (width, live)
        if width >= 1024:
            assert live["size"]["scroll"] <= live["size"]["client"] + 1, (width, live)
        assert page.evaluate("()=>document.documentElement.scrollWidth<=innerWidth+2"), (width, live)
        combo = nav.get_by_role("button", name="Combo", exact=True)
        combo.focus()
        expect(combo).to_be_focused()
        combo.scroll_into_view_if_needed()
        assert combo.evaluate("""b=>{const a=b.parentElement.getBoundingClientRect(), c=b.getBoundingClientRect();
            return c.left>=a.left-1 && c.right<=a.right+1}"""), (width, live)
        # Return to the first chip before capture so the mobile scroll affordance is visible.
        combo.evaluate("e=>e.blur()")
        nav.evaluate("e=>e.scrollLeft=0")
        page.evaluate("window.scrollTo(0,0)")
        if width in (390,1440):
            page.screenshot(path=out/f"v2-{width}.png", animations="disabled")
        if width == 1440 and mock:
            source = browser.new_page(viewport={"width":width,"height":900},reduced_motion="reduce")
            source.goto(mock + "/Products.dc.html",wait_until="domcontentloaded")
            source.evaluate("document.fonts.ready")
            reference = source.locator("section").filter(has=source.get_by_role("heading", name="Snack giòn cứu đói."))
            value = measure(reference, source.get_by_role("tablist", name="Danh mục"))
            assert value["size"]["rows"] == 1
            assert abs(live["height"] - value["height"]) <= 6, (live, value)
            source.screenshot(path=out/"zip-1440.png",animations="disabled")
            print(f'ZIP source banner {value["height"]}px / V2 {live["height"]}px at 1440px',flush=True)
            source.close()
        if width in (390,1440):
            combo.click()
            expect(page.locator(".v2-combo-stage")).to_be_visible()
        print(width, live, flush=True)
        page.close()
    browser.close()
