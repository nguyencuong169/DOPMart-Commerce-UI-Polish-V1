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
expected=set(p["name"] for p in physical)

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
        expect(page.locator(".shelf-grid .shop-card")).to_have_count(29)
        names=set(page.locator(".shelf-grid .shop-card-link strong").all_text_contents())
        assert names==expected
        # True API zero-stock only, not purchase limits or the product category.
        cards=page.locator(".shelf-grid .shop-card").filter(has_text="TH true MILK")
        expect(cards).to_have_count(3)
        for card in cards.all():
            expect(card.locator(".stock-tag")).to_have_text("Sold out")
            expect(card.locator(".shop-card-link")).to_have_attribute("aria-label",__import__("re").compile("hết hàng"))
            expect(card.locator(".price-line .stock-tag")).to_have_text("Sold out")
            expect(card.locator(".shop-art .stock-tag")).to_have_count(0)
            expect(card.locator(".price-line .shop-price")).to_have_count(0)
            assert card.evaluate("el => el.querySelector('.stock-tag').getBoundingClientRect().top >= el.querySelector('.shop-card-link strong').getBoundingClientRect().bottom - 1")
            assert card.locator("[data-act=quick-add]").is_disabled()
            assert card.locator(".shop-art").evaluate("el => getComputedStyle(el).opacity")=="0.57"
            assert card.locator(".stock-tag").evaluate("el => getComputedStyle(el).opacity")=="1"
        open_card=page.locator(".shelf-grid .shop-card").filter(has_text="Red Bull Extra")
        expect(open_card.locator(".stock-tag")).to_have_count(0)
        assert open_card.locator("[data-act=quick-add]").is_enabled()
        def stocks(product):
            default=next((u for u in product.get("units",[]) if u.get("isDefault")),None)
            inventory=product.get("inventory") or {}
            return inventory.get("availableQuantity",0)//(default["multiplier"] if default else 1)
        expect(page.locator(".shelf-grid .stock-tag")).to_have_count(sum(stocks(p)==0 for p in physical))
        images=page.locator(".shelf-grid .main-pack .studio-photo")
        expect(images).to_have_count(29)
        assert images.evaluate_all("imgs => Promise.all(imgs.map(img=>img.decode())).then(()=>imgs.every(img=>img.naturalWidth>0))")
        link=page.locator(".shelf-grid .shop-card-link").filter(has_text="Bánh gạo Ichi")
        expect(link.locator(".main-pack .studio-photo")).to_have_attribute("src",__import__("re").compile("09943"))
        page.goto(base+"/#san-pham?q=sua+110ml")
        expect(page.locator(".shelf-grid .shop-card-link strong")).to_have_text(["TH true MILK ít đường"])
        page.locator(".shelf-grid .shop-card-link").click()
        expect(page.locator(".product-intro h1")).to_have_text("TH true MILK ít đường")
        expect(page.locator(".variant-label")).to_contain_text("110 ml")
        page.go_back()
        expect(page.locator(".shelf-grid .shop-card-link strong")).to_have_text(["TH true MILK ít đường"])
        if os.getenv("CATALOG_SHOTS"):
            folder=Path(os.environ["CATALOG_SHOTS"])
            folder.mkdir(exist_ok=True,parents=True)
            for name,q in (("sua","category=drinks"),("keo","category=candy")):
                page.goto(base+"/#san-pham?"+q)
                expect(page.locator(".shelf-grid .main-pack .studio-photo").first).to_be_visible()
                page.mouse.move(2,2)
                page.evaluate("document.fonts.ready")
                page.locator(".shelf-grid .main-pack .studio-photo").evaluate_all("imgs => Promise.all(imgs.map(img=>img.decode()))")
                page.screenshot(path=str(folder/f"{name}-{width}.png"),animations="disabled")
        assert not errors,errors
        print(f"{width}×{height}: 29 live names and photos, exact source, correct milk size, unchanged shelf")
        page.close()
    browser.close()
