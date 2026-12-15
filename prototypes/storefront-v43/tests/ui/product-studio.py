"""Check the renamed seed and the v43 SKU photos against a disposable API."""
import json
import os
from pathlib import Path
from urllib.request import urlopen
from playwright.sync_api import expect, sync_playwright

base=os.getenv("V43_URL","http://127.0.0.1:5175").rstrip("/")
with urlopen(base+"/api/products") as r:
    physical=[p for p in json.load(r) if p["category"]!="combo"]
assert len(physical)==29
assert sum(p["name"]=="TH true MILK ít đường" for p in physical)==2
assert not any(p["name"].startswith(("Lốc ","Lô ")) for p in physical)
def units_available(p):
    default=min(p.get("units",[]),key=lambda u:(u["multiplier"],not u.get("isDefault")),default=None)
    return (p.get("inventory") or {}).get("availableQuantity",0)//(default["multiplier"] if default else 1)

with urlopen(base+"/api/products?availableOnly=1") as r:
    in_stock=json.load(r)
visible=[p for p in physical if units_available(p)>0]
assert {p["id"] for p in in_stock if p["category"]!="combo"}=={p["id"] for p in visible}
assert all(p["inventory"]["quantity"]>0 for p in in_stock if p["category"]=="combo")
expected=[p["name"] for p in visible]

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv("CHROME","/usr/bin/chromium"),args=["--no-sandbox","--disable-dev-shm-usage","--disable-gpu"])
    for width,height in ((320,568),(390,844),(844,390),(1440,900)):
        page=browser.new_page(viewport={"width":width,"height":height},has_touch=width<900,reduced_motion="reduce")
        errors=[]
        page.on("pageerror",lambda e: errors.append(str(e)))
        page.goto(base+"/#san-pham")
        expect(page.locator(".screen.shelf .shelf-filter-outlet")).to_be_visible()
        nav=page.locator(".screen.shelf .shop-filters")
        expect(nav.get_by_role("button",name="Tất cả",exact=True)).to_be_visible()
        expect(nav.get_by_role("button",name="Đồ khô",exact=True)).to_be_visible()
        if width<900:
            expect(nav.locator("button > span")).to_have_count(0)
            expect(nav.get_by_role("button",name="Mì & Ăn liền",exact=True).locator("use")).to_have_attribute("href","#noodles")
            assert nav.evaluate("""rail=>{
              const buttons=[...rail.querySelectorAll('button')];
              return buttons.every(b=>{
                const a=b.getBoundingClientRect(), i=b.querySelector('svg').getBoundingClientRect();
                return a.width>=43 && a.height>=43 && Math.abs(i.x+i.width/2-a.x-a.width/2)<1.5 &&
                  Math.abs(i.y+i.height/2-a.y-a.height/2)<1.5;
              });
            }""")
            assert nav.evaluate("""rail=>{
              const r=rail.getBoundingClientRect(),bs=rail.querySelectorAll('button');
              const first=bs[0].getBoundingClientRect(),last=bs[bs.length-1].getBoundingClientRect();
              if(rail.getAttribute('aria-orientation')==='vertical'||getComputedStyle(rail).flexDirection==='column')
                return Math.abs((first.top+last.bottom)/2-(r.top+r.bottom)/2)<3;
              return Math.abs((first.left+last.right)/2-(r.left+r.right)/2)<3;
            }""")
        else:
            assert nav.locator("button > span").count()>0
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")
        expect(page.locator(".shelf-grid .shop-card-link strong")).to_have_text(expected)
        expect(page.locator(".shelf-grid .stock-tag")).to_have_count(0)
        expect(page.locator(".shelf-grid .shop-card").filter(has_text="TH true MILK")).to_have_count(sum(p["name"].startswith("TH true MILK") for p in visible))
        images=page.locator(".shelf-grid .main-pack img")
        expect(images).to_have_count(len(visible))
        assert images.evaluate_all("imgs => Promise.all(imgs.map(img=>img.decode())).then(()=>imgs.every(img=>img.naturalWidth>0))")
        page.goto(base+"/#san-pham?q=sua+110ml")
        expect(page.locator(".shelf-grid .shop-card")).to_have_count(1)
        page.goto(base+"/#san-pham?q=Red+Bull+Extra")
        expect(page.locator(".shelf-grid .shop-card-link").first).to_be_visible()
        link=page.locator(".shelf-grid .shop-card-link").first
        name=link.locator("strong").inner_text()
        link.click()
        expect(page.locator(".product-intro h1")).to_have_text(name)
        page.go_back()
        expect(page.locator(".shelf-grid .shop-card-link strong").first).to_have_text(name)
        if os.getenv("CATALOG_SHOTS"):
            folder=Path(os.environ["CATALOG_SHOTS"])
            folder.mkdir(exist_ok=True,parents=True)
            for name,q in (("sua","category=drinks"),("keo","category=candy")):
                page.goto(base+"/#san-pham?"+q)
                expect(page.locator(".shelf-grid .main-pack img").first).to_be_visible()
                page.mouse.move(2,2)
                page.evaluate("document.fonts.ready")
                page.locator(".shelf-grid .main-pack img").evaluate_all("imgs => Promise.all(imgs.map(img=>img.decode()))")
                page.screenshot(path=str(folder/f"{name}-{width}.png"),animations="disabled")
        assert not errors,errors
        print(f"{width}×{height}: SQL-filtered listings only, images decode, old shelf retained")
        page.close()
    browser.close()
