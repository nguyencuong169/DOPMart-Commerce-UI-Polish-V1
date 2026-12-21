"""Exercise the V3 search groups against the disposable Storefront fixture."""
import os
import re
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import urlopen
import json
from playwright.sync_api import expect, sync_playwright

assert os.environ.get("DOP_STOREFRONT_DESIGN_FIXTURE") == "1"
assert re.fullmatch(r"postgresql://[^@]+@127\.0\.0\.1:\d+/dopmart_qa_[a-z_0-9]+", os.environ["DATABASE_URL"])
BASE = "http://127.0.0.1:5178"
before = os.environ.get("DOP_V3_COMBO_SEARCH_BASELINE")
assert not before or before == "http://127.0.0.1:15173"
shots = Path(os.environ.get("DOP_V3_COMBO_SEARCH_SHOTS", "/tmp/dop-v3-combo-search"))
shots.mkdir(parents=True, exist_ok=True)

def catalog_snapshot():
    # Combo visibility uses the actual Vietnam selling window. Use the public
    # API as the oracle, not the same renderer under test or a hard-coded total.
    with urlopen("http://127.0.0.1:3000/api/products", timeout=10) as response:
        return json.load(response)

def card_ids(cards):
    return cards.evaluate_all("cards=>cards.map(card=>card.dataset.v2ShelfSku)")

def assert_cards(cards, ids):
    expect(cards).to_have_count(len(ids))
    assert sorted(card_ids(cards)) == sorted(ids)

def capture(page, path):
    page.evaluate("""async()=>{await document.fonts.ready;
      await Promise.race([Promise.allSettled([...document.images].filter(i=>i.getBoundingClientRect().top<innerHeight).map(i=>i.decode())),new Promise(r=>setTimeout(r,1500))]);}""")
    page.screenshot(path=shots / path, type="jpeg", quality=88, animations="disabled")

def search(page, word, **query):
    page.goto(BASE + "/products?" + urlencode(dict(ui="v3", q=word, **query)), wait_until="domcontentloaded")
    expect(page.locator("html")).to_have_attribute("data-storefront-design", "v3")
    expect(page.locator("#v2-catalog-title")).to_contain_text(word)

with sync_playwright() as pw:
    chrome = pw.chromium.launch(executable_path=os.environ["CHROME"],args=["--no-sandbox","--disable-dev-shm-usage","--disable-gpu"])
    for width,height in ((1440,900),(390,844),(320,740)):
        p=chrome.new_page(viewport={"width":width,"height":height}, has_touch=width<600, reduced_motion="reduce")
        errors=[]
        p.on("pageerror",lambda e:errors.append(str(e)))
        catalog = catalog_snapshot()
        combo_ids = [item["id"] for item in catalog if item["category"] == "combo" and "combo" in item["name"].casefold()]
        assert len(combo_ids) >= 2, "Fixture must include multiple visible bundles"
        if before and width!=320:
            p.goto(before + "/products?q=Combo", wait_until="domcontentloaded")
            expect(p.get_by_text(f"Có thêm {len(combo_ids)} combo phù hợp.", exact=False).or_(
                p.get_by_role("region",name="Combo phù hợp",exact=True))).to_be_visible()
            capture(p,f"before-{width}.jpg")
        search(p,"Combo")
        combo=p.get_by_role("region",name="Combo phù hợp",exact=True)
        assert_cards(combo.locator(".commerce-combo-card"), combo_ids)
        expect(p.locator(".catalog-result-meta:visible").first).to_have_text(f"{len(combo_ids)} combo")
        expect(p.get_by_role("heading",name="Chưa tìm thấy sản phẩm")).to_have_count(0)
        expect(p.get_by_role("region",name="Sản phẩm lẻ",exact=True)).to_have_count(0)
        expect(combo.locator("img").first).to_be_visible()
        combos=combo.locator(".commerce-combo-card")
        assert combos.evaluate_all("""cards=>cards.every(e=>{const r=e.getBoundingClientRect(); return r.width>0 && r.right<=innerWidth+1})""")
        if width!=320:capture(p,f"after-{width}.jpg")
        # Pricing/stock remain real; the first result need not be the same SKU.
        expect(combo.locator(".cart-add-btn:not(:disabled)").first).to_be_enabled()
        # Native sort order has priority over row packing, and the same query can be shared/reloaded.
        search(p,"Combo",sort="price-asc")
        assert_cards(combo.locator(".commerce-combo-card"), combo_ids)
        prices=combo.locator(".price-now").all_inner_texts()
        values=[int(re.sub(r"\D","",price)) for price in prices]
        assert len(values)==len(combo_ids) and values==sorted(values),values
        # The breakfast combo goes offline at 11:30. This mixed query targets
        # a seeded all-day combo, not an incidental morning-only match.
        mixed = "Sữa chua"
        mixed_bundle_ids = [item["id"] for item in catalog if item["category"]=="combo" and mixed.casefold() in item["name"].casefold()]
        mixed_product_ids = [item["id"] for item in catalog if item["category"]!="combo" and mixed.casefold() in item["name"].casefold()]
        assert mixed_bundle_ids and mixed_product_ids, "Fixture must include an all-day bundle and standalone products"
        search(p,mixed)
        singles=p.get_by_role("region",name="Sản phẩm lẻ",exact=True)
        expect(singles.locator(".product-title").first).to_be_visible()
        expect(combo.locator(".product-title").first).to_be_visible()
        assert set(mixed_product_ids).issubset(card_ids(singles.locator(".product-card")))
        assert set(mixed_bundle_ids).issubset(card_ids(combo.locator(".commerce-combo-card")))
        total=singles.locator(".product-card").count()+combo.locator(".product-card").count()
        expect(p.locator(".catalog-result-meta:visible").first).to_have_text(f"{total} kết quả")
        assert combo.locator(".product-card:not(.commerce-combo-card)").count()==0
        assert singles.locator(".commerce-combo-card").count()==0
        if width==390:capture(p,"mixed-390.jpg")
        search(p,"Oishi",category="snacks")
        expect(p.locator("#catalog-results .product-title").first).to_be_visible()
        expect(p.locator("#catalog-results .commerce-combo-card")).to_have_count(0)
        search(p,"zzkhongcodoituongqazzz")
        expect(p.get_by_role("heading",name="Chưa tìm thấy sản phẩm")).to_be_visible()
        expect(p.get_by_role("button",name="Xóa từ khóa",exact=True)).to_be_visible()
        p.goto(BASE+"/products?category=snacks&ui=v3",wait_until="domcontentloaded")
        expect(p.locator("#catalog-results .product-title").first).to_be_visible()
        expect(p.locator("#catalog-results .commerce-combo-card")).to_have_count(0)
        p.goto(BASE+"/products?category=combo&ui=v3",wait_until="domcontentloaded")
        expect(p.locator("#catalog-results .commerce-combo-card").first).to_be_visible()
        assert p.evaluate("document.documentElement.scrollWidth <= innerWidth+1")
        assert not errors,errors
        p.close()
        print(f"PASS V3 {width}: combo only, mixed, ordinary, no result, sort, and both browse shelves",flush=True)
    # V2 remains the reference: it still lists bundles inline when searching.
    p=chrome.new_page(viewport={"width":1440,"height":900},reduced_motion="reduce")
    p.goto(BASE+"/products?ui=v2&q=Combo",wait_until="domcontentloaded")
    expect(p.locator("html")).to_have_attribute("data-storefront-design","v2")
    visible = [item["id"] for item in catalog_snapshot() if item["category"] == "combo" and "combo" in item["name"].casefold()]
    assert_cards(p.locator("#catalog-results .commerce-combo-card"),visible)
    expect(p.locator(".v3-catalog-search-sections")).to_have_count(0)
    print("PASS V2: inline combo search unchanged",flush=True)
    chrome.close()
