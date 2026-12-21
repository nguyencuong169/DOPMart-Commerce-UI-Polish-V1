"""Check the V3 shelf rail in Chromium with the real disposable catalog."""
import os
import re
from pathlib import Path
from playwright.sync_api import expect, sync_playwright

assert os.environ.get("DOP_STOREFRONT_DESIGN_FIXTURE") == "1"
assert re.fullmatch(r"postgresql://[^@]+@127\.0\.0\.1:\d+/dopmart_qa_[a-z_0-9]+", os.environ["DATABASE_URL"])
base = "http://127.0.0.1:5178"
shots = Path(os.environ.get("DOP_V3_RAIL_SHOTS", "/tmp/dop-v3-rail-shots"))
shots.mkdir(parents=True, exist_ok=True)
baseline = os.environ.get("DOP_V3_RAIL_BASELINE")
assert baseline in (None, "http://127.0.0.1:15173")

def snap(page, label, width):
    page.evaluate("document.fonts.ready")
    page.evaluate("""async()=>{await Promise.race([Promise.allSettled([...document.images]
      .filter(i=>i.getBoundingClientRect().top<innerHeight).map(i=>i.decode())),new Promise(r=>setTimeout(r,1500))]);}""")
    page.screenshot(path=shots / f"{label}-{width}.jpg", quality=90, animations="disabled")

with sync_playwright() as pw:
    chrome = pw.chromium.launch(executable_path=os.environ["CHROME"],
      args=["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu"])
    for width,height in ((1440,900),(390,844),(320,740)):
        p=chrome.new_page(viewport={"width":width,"height":height}, has_touch=width<600, reduced_motion="reduce")
        errors=[]
        p.on("pageerror",lambda e:errors.append(str(e)))
        if baseline and width != 320:
            p.goto(baseline+"/products?category=snacks", wait_until="domcontentloaded")
            expect(p.locator("#catalog-results .commerce-product-card").first).to_be_visible()
            snap(p,"before",width)
        p.goto(base+"/products?ui=v3&category=snacks", wait_until="domcontentloaded")
        expect(p.locator("#catalog-results .commerce-product-card").first).to_be_visible()
        rail=p.get_by_role("navigation",name="Danh mục sản phẩm",exact=True)
        expect(rail).to_have_count(1)
        expect(rail.get_by_role("button",name="Snack",exact=False).first).to_have_attribute("aria-pressed","true")
        assert p.evaluate("document.documentElement.scrollWidth<=document.documentElement.clientWidth+1")
        assert rail.evaluate("(rail)=>Math.abs(rail.getBoundingClientRect().top-rail.previousElementSibling.getBoundingClientRect().bottom)<2")
        assert rail.evaluate("(rail)=>new Set([...rail.querySelectorAll('button')].map(b=>b.offsetTop)).size===1")
        if width != 320: snap(p,"after",width)
        p.evaluate("scrollTo(0,document.querySelector('.v3-catalog-rail').getBoundingClientRect().top+400)")
        p.wait_for_function("""()=>{const rail=document.querySelector('.v3-catalog-rail').getBoundingClientRect(),
          header=document.querySelector('.site-header').getBoundingClientRect(), filters=document.querySelector('.v3-catalog-actions').getBoundingClientRect();
          return Math.abs(rail.top-header.bottom)<2 && filters.bottom<rail.bottom;}""")
        if width != 320: snap(p,"sticky",width)
        rail.get_by_role("button",name="Combo",exact=True).click()
        expect(rail.get_by_role("button",name="Combo",exact=True)).to_have_attribute("aria-pressed","true")
        expect(p.locator(".v2-combo-stage")).to_be_visible()
        p.wait_for_function("""()=>{const r=document.querySelector('.v3-catalog-rail').getBoundingClientRect(),
          a=document.querySelector('.v3-catalog-rail [aria-pressed=true]').getBoundingClientRect();
          return a.left>=r.left && a.right<=r.right && document.querySelector('.v3-catalog-actions').getBoundingClientRect().top>=r.bottom-1;}""")
        p.get_by_role("button",name="Bộ lọc",exact=True).click()
        expect(p.locator("#catalog-filter-panel")).to_be_visible()
        p.keyboard.press("Escape")
        expect(p.get_by_role("button",name="Bộ lọc",exact=True)).to_be_focused()
        p.go_back(wait_until="domcontentloaded")
        expect(rail.get_by_role("button",name="Snack",exact=False).first).to_have_attribute("aria-pressed","true")
        p.goto(base+"/products?ui=v3&category=combo",wait_until="domcontentloaded")
        expect(rail.get_by_role("button",name="Combo",exact=True)).to_have_attribute("aria-pressed","true")
        p.wait_for_function("""()=>{const r=document.querySelector('.v3-catalog-rail').getBoundingClientRect(),
          a=document.querySelector('.v3-catalog-rail [aria-pressed=true]').getBoundingClientRect();return a.left>=r.left && a.right<=r.right;}""")
        if width<600:
            rail.locator(".v3-catalog-rail-scroll").evaluate("(row)=>row.scrollLeft=0")
            rail.get_by_role("button",name="Combo",exact=True).focus()
            assert rail.locator(".v3-catalog-rail-scroll").evaluate("(row)=>row.scrollLeft")>0
        assert not errors,errors
        print(f"{width}: banner adjacency, sticky row, category change, filter, history, deep-link and no overflow")
        p.close()
    for version in ("v1","v2"):
        page=chrome.new_page(viewport={"width":1440,"height":900})
        page.goto(base+f"/products?ui={version}",wait_until="domcontentloaded")
        expect(page.locator("html")).to_have_attribute("data-storefront-design",version)
        expect(page.locator(".v3-catalog-rail")).to_have_count(0)
        expect(page.locator("#catalog-results .commerce-product-card").first).to_be_visible()
        page.close()
