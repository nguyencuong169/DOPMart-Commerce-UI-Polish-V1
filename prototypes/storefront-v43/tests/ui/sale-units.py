"""Browser checks against the real Nest API and an isolated full-stock PostgreSQL fixture."""
import os
from pathlib import Path
import re
from urllib.request import urlopen
import json
from playwright.sync_api import sync_playwright, expect

root=os.getenv("V43_URL","http://127.0.0.1:5175").rstrip("/")
shots=os.getenv("CATALOG_SHOTS")
with urlopen(root+"/api/products?availableOnly=1") as response:
    products=[p for p in json.load(response) if p["category"]!="combo"]
assert len({p["id"] for p in products})==29
red_product=next(p for p in products if p["id"]=="sku-04990")
red_single=next(u for u in red_product["units"] if u["multiplier"]==1)
red_image="/"+(red_single.get("imagePath") or red_product["imagePath"]).lstrip("/")
milk=next(p for p in products if p["id"]=="sku-00362")
milk_single=next(u for u in milk["units"] if u["multiplier"]==1)
milk_image="/"+(milk_single.get("imagePath") or milk["imagePath"]).lstrip("/")


def save(page,name):
    if not shots:
        return
    page.evaluate("document.fonts.ready")
    folder=Path(shots)
    folder.mkdir(parents=True,exist_ok=True)
    page.mouse.move(1,1)
    page.screenshot(path=str(folder/f"DOP-Mart-v43-{name}.png"),animations="disabled")

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv("CHROME","/usr/bin/chromium"),args=["--no-sandbox","--disable-dev-shm-usage","--disable-gpu"])
    for width,height in ((320,568),(390,844),(844,390),(900,650),(1440,900)):
        compact=width<=800 or width/height<=1.1 or (width<=950 and height<=525)
        page=browser.new_page(viewport={"width":width,"height":height},has_touch=compact,reduced_motion="reduce")
        errors=[]
        page.on("pageerror",lambda e:errors.append(str(e)))
        page.goto(root+"/#san-pham")
        cards=page.locator(".shelf-grid .shop-card")
        expect(cards).to_have_count(29)
        expect(cards.locator(".miniature")).to_have_count(0)
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
        if compact:
            expect(cards.locator(".shop-card-link").first).to_have_accessible_name(re.compile(r".+"))
            expect(page.locator(".shop-filters button > span")).to_have_count(0)
        else:
            expect(cards.locator("strong").first).to_be_visible()
            expect(page.get_by_role("group",name="Loại sản phẩm")).to_be_visible()
            assert page.locator("#topbar").evaluate("""el=>{
              const [start,nav,end]=['.bar-start','#nav','.bar-end'].map(s=>el.querySelector(s).getBoundingClientRect());
              return start.right<=nav.left+1 && nav.right<=end.left+1;
            }""")
        page.get_by_role("button",name="Đồ uống",exact=True).click()
        expect(page.locator(".shelf-heading h1")).to_have_text("Đồ uống")
        expect(page.get_by_role("button",name="Đồ uống",exact=True)).to_have_attribute("aria-pressed","true")
        single=cards.filter(has=page.locator("strong",has_text=re.compile("^Red Bull$")))
        expect(single.locator(".shop-price")).to_have_text(re.compile("12.500"))
        expect(single.locator(".main-pack img")).to_have_attribute("src",red_image)
        expect(single.locator(".price-unit")).to_have_text("/ lon")
        if width in (390,1440):
            save(page,f"catalog-{width}")
        page.goto(root+"/#san-pham?q=sua+110ml")
        expect(cards).to_have_count(1)
        card=cards.first
        expect(card.locator(".shop-card-link")).to_have_attribute("aria-label",re.compile("TH true MILK ít đường"))
        expect(card.locator(".main-pack img")).to_have_attribute("src",milk_image)
        expect(card.locator(".price-line")).to_contain_text(re.compile(r"hộp|110\s*ml",re.I))
        # Direct quick-add is one carton, not the pack.
        if compact:
            card.locator("[data-act=quick-add]").click()
            expect(page.locator("#topbar .cart-count")).to_have_text("1")
        card.locator(".shop-card-link").click()
        expect(page.locator(".product-intro h1")).to_have_text("TH true MILK ít đường")
        expect(page.locator(".current-price b")).to_have_text("7.000đ")
        group=page.get_by_role("group",name="Chọn đơn vị bán")
        box=group.get_by_role("button",name=re.compile("^Hộp 110ml"))
        pack=group.get_by_role("button",name=re.compile("^Lốc 4 hộp"))
        carton=group.get_by_role("button",name=re.compile("^Thùng 48 hộp"))
        expect(box).to_have_attribute("aria-pressed","true")
        pack.click()
        expect(page.locator(".current-price b")).to_have_text("27.400đ")
        expect(page.locator(".sale-unit-saving")).to_contain_text("600đ")
        expect(pack).to_have_attribute("aria-pressed","true")
        purchase=page.get_by_role("button",name="Thêm vào giỏ",exact=True)
        expect(purchase).to_be_enabled()
        if width==390: save(page,"chi-tiet-loc-390")
        page.reload()
        expect(pack).to_have_attribute("aria-pressed","true")
        carton.click()
        expect(page.locator(".purchase-btn")).to_be_disabled()
        pack.click()
        if compact:
            purchase.click()
            expect(page.locator("#topbar .cart-count")).to_have_text("2")
            page.locator("#topbar .cart-trigger").click()
            expect(page).to_have_url(root+"/live/cart")
            units = page.evaluate("JSON.parse(localStorage.getItem('dop_remote_guest_cart'))")
            assert sorted(row["unitMultiplier"] for row in units) == [1,4], units
        page.goto(root+"/#san-pham?category=drinks")
        single.locator(".shop-card-link").click()
        expect(page.locator(".current-price b")).to_have_text("12.500đ")
        page.get_by_role("button",name=re.compile("^Lốc 6 lon")).click()
        expect(page.locator(".current-price b")).to_have_text("70.700đ")
        expect(page.locator(".sale-unit-saving")).to_contain_text("4.300đ")
        assert not errors,errors
        print(f"{width}×{height}: header, single shelf art and price, pack prices and stock; cart checked on compact layouts")
        page.close()
    browser.close()
