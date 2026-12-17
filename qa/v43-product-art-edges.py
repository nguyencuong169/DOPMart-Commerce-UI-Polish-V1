"""Verify stock and unit packshots in V43 plus the shared cart-add glyph."""
import copy
import json
import os
import re
from urllib.parse import urlparse
from playwright.sync_api import expect, sync_playwright
from v43_detail_fixtures import assets, root, shots
from v43_seed_art_fixtures import payload, products, probe, sql

seed=copy.deepcopy(payload)
by_id={p["id"]:p for p in seed["/api/products"]}
units=sql.split('INSERT INTO "ProductUnit"')[1].split('ON CONFLICT')[0]
for uid,sku,name,mult,price,path,default in re.findall(
    r"'(unit-[^']+)',\s*'(sku-[^']+)',\s*'([^']+)',\s*(\d+),\s*(\d+),\s*NULL,\s*'(uploads/products/[^']+)',\s*(true|false)",units
):
    by_id[sku].setdefault("units",[]).append(dict(id=uid,name=name,multiplier=int(mult),price=int(price),imagePath="/"+path,isDefault=default=="true"))
assert sum(len(p.get("units",[])) for p in by_id.values())==14
for i,sku in enumerate(products):
    p=by_id[sku]
    p["homeShelf"]="best" if i%5==4 else "sale" if i%2 else "new"
    if i%5==4:p["bestSellerRank"]=i
    if i%2:p["oldPrice"]=p["price"]+3000

def hash_key(value):
    h=2166136261
    for byte in value.encode():
        h=((h^byte)*16777619)&0xffffffff
    return 1000+h

def configure(page):
    page.route("**/api/**",lambda r:r.fulfill(json=seed.get(urlparse(r.request.url).path,[])))
    page.route("**/uploads/**",lambda r:r.fulfill(path=assets/urlparse(r.request.url).path.lstrip("/")))

def inspect(img):
    img.evaluate("i=>i.decode()")
    verify=img.evaluate(probe.replace("img.closest('.ground-art-window')", "(img.closest('.ground-art-window')||img.parentElement)"))
    assert max(verify["losses"])<1.25,verify
    return verify["url"]

def buttons(panel):
    btn=panel.locator(".touch-cart use")
    expect(btn.first).to_have_attribute("href","#add-cart")
    assert set(btn.evaluate_all("a=>a.map(el=>el.getAttribute('href'))"))=={"#add-cart"}
    expect(panel.locator(".cart-add use").first).to_have_attribute("href","#add-cart")
    # Quantity controls still mean increase/decrease, not add to basket.
    expect(panel.locator('button[aria-label^="Tăng "] svg use').first).to_have_attribute("href","#plus")

shots.mkdir(parents=True,exist_ok=True)
before=os.getenv("V43_OLD_URL")
if before:
    assert urlparse(before).hostname in ("localhost","127.0.0.1","::1")
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ["CHROME"],args=["--no-sandbox","--disable-dev-shm-usage"])
    for w,h in [(1440,900),(390,844),(320,568),(844,390)]:
        page=browser.new_page(viewport=dict(width=w,height=h),has_touch=w<900,reduced_motion="reduce")
        configure(page)
        for route,selector in [("san-pham",".shelf-grid"),("san-pham-moi",".shelf-grid"),("khuyen-mai",".shop-grid"),("ban-chay",".shop-grid"),("combo",".combo-grid")]:
            page.goto(root+"/#"+route)
            panel=page.locator(selector)
            expect(panel.locator(".shop-card").first).to_be_visible()
            buttons(panel)
            image=panel.locator(".shop-card .ground-art-window img").first
            expect(image).to_be_visible()
            inspect(image)
        page.goto(root+"/#trang-chu")
        for i in (1,2,4):
            page.locator(f"#tour-tab-{i}").evaluate("el=>el.click()")
            panel=page.locator(f"#tour-panel-{i}")
            expect(panel.locator(".shop-card").first).to_be_visible()
            buttons(panel)
            inspect(panel.locator(".shop-card .ground-art-window img").first)
        visited=set()
        # All SKUs and every alternate packaging variant in the seed. Change
        # only the hash so the live app exercises route and image replacement.
        keys=list(products) if w in (1440,390) else ["sku-22348","sku-00355","sku-23352","sku-27983"]
        for sku in (k for k in keys if k in products):
            base=f"mon-db-{hash_key(sku)}"
            page.evaluate("hash=>location.hash=hash",base)
            img=page.locator("#stage>.screen:last-child .detail-stage .ground-art-window img")
            expect(img).to_have_attribute("src",re.compile(sku+"/"))
            visited.add(inspect(img))
            if sku=="sku-00355" and w in (1440,390):
                page.locator(".detail-stage").screenshot(path=str(shots/f"full-pack-{w}-after.png"),animations="disabled")
            for unit in by_id[sku].get("units",[])[1:]:
                unit_key=2**33+hash_key(json.dumps([sku,unit["id"]],ensure_ascii=False,separators=(",",":")))
                page.evaluate("hash=>location.hash=hash",f"{base}?unit={unit_key}")
                expected=unit["imagePath"]
                if expected=="/uploads/products/sku-00355/pack.jpg":
                    expected="/uploads/products/sku-00355/packshot.webp"
                expect(img).to_have_attribute("src",re.compile(re.escape(expected)+"$"))
                visited.add(inspect(img))
        print(f"PASS {w}x{h}: {len(visited)} distinct seeded detail assets, full artwork, shared cart icon",flush=True)
        page.close()
        if before and w in (1440,390):
            p=browser.new_page(viewport=dict(width=w,height=h),has_touch=w<900,reduced_motion="reduce")
            configure(p)
            p.goto(before+f"/#mon-db-{hash_key('sku-00355')}")
            im=p.locator(".detail-stage .ground-art-window img")
            expect(im).to_have_attribute("src",re.compile("sku-00355/box.webp"))
            im.evaluate("i=>i.decode()")
            assert im.evaluate(probe)["footLoss"]>2
            p.locator(".detail-stage").screenshot(path=str(shots/f"full-pack-{w}-before.png"),animations="disabled")
            if w==390:
                for label,url in [("before",before),("after",root)]:
                    p.goto(url+"/#khuyen-mai")
                    card=p.locator(".shop-grid .shop-card").first
                    expect(card.locator(".touch-cart use")).to_have_attribute("href","#plus" if label=="before" else "#add-cart")
                    card.screenshot(path=str(shots/f"all-cart-{label}.png"),animations="disabled")
            p.close()
    browser.close()
