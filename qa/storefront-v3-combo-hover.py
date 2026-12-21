"""V2 and V3 home combo poses in a local build with real packshots and disposable API fixtures."""
import math
import os
from pathlib import Path
from urllib.parse import urlparse

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
URL = os.environ["DOP_STOREFRONT_ORIGIN"].rstrip("/")
assert urlparse(URL).hostname in ("localhost", "127.0.0.1")
OUT = Path(os.getenv("DOP_V3_COMBO_SHOTS", "/tmp/storefront-v3-combo"))
OUT.mkdir(parents=True, exist_ok=True)
BASELINE = os.getenv("DOP_V3_COMBO_BASELINE") == "1"
VERSION = os.getenv("DOP_STAGE_VERSION", "v3")
assert VERSION in ("v2", "v3")
PACKS = ".v2-combo-lane > img" if VERSION == "v2" else ".v2-card-slot > img"


def item(sku, name, category="snacks", image="packshot.webp"):
    return dict(id="sku-" + sku, name=name, category=category, imagePath=f"uploads/products/sku-{sku}/{image}",
                price=14000, oldPrice=None, unit="Gói", brand=name.split()[0], desc=name, inventory={"quantity": 60, "availableQuantity": 60},
                isActive=True, isNew=True)


items = [item("07617", "Red Bull Extra", "drinks", "can.webp"), item("75708", "Xúc xích heo Ponnie", "noodles"),
         item("26078", "Snack Oishi bắp ngọt"), item("12880", "Snack Oishi bí đỏ bò nướng"),
         item("23352", "Snack Poca bắp xóc bơ"), item("23291", "Đậu phộng Poca mực cay"),
         *[item(sku, "Boom " + name, "candy", "studio-product.webp")
           for sku, name in (("27976", "đào"), ("27990", "dâu"), ("27983", "nho"))]]


def bundle(n, name, indexes, price, old, qty=1):
    return dict(id=f"qa-combo-{n}", name=name, category="combo", unit="Combo", price=price, oldPrice=old, brand="DOP", desc=name,
                inventory={"quantity": 12, "availableQuantity": 12}, isActive=True,
                comboItems=[{"productId": items[index]["id"], "qty": qty if pos == 0 else 1}
                            for pos, index in enumerate(indexes)])


bundles = [bundle(2, "Combo Tỉnh Táo Đầu Ca", [0, 1], 53400, 60700, 2),
           bundle(3, "Combo Bộ Ba Kẹo Dẻo Boom", [6, 7, 8], 27500, 30900),
           bundle(4, "Combo Tiệc Snack Văn Phòng 4 Vị", [2, 3, 4, 5], 28500, 31990),
           bundle(13, "Combo Chia Cả Nhóm", [0, 2, 5], 35000, 38500),
           bundle(14, "Combo Nổi Bật", [1, 3, 4, 6], 31000, 48000),
           bundle(12, "Combo Hai Món", [0, 2], 23000, 25000)]
fixture = {"/api/products": items + bundles, "/api/categories": [
    {"id": c, "name": c, "isActive": True} for c in ("drinks", "noodles", "snacks", "candy", "combo")],
    "/api/commerce/voucher-catalog": {"offers": []}}


def api(route):
    assert route.request.method in ("GET", "HEAD"), "The fixture never writes"
    route.fulfill(json=fixture.get(urlparse(route.request.url).path, []))


def asset(route):
    base = ROOT / "apps/api/uploads"
    path = (base / urlparse(route.request.url).path.removeprefix("/uploads/")).resolve()
    if path.is_relative_to(base) and path.is_file():
        return route.fulfill(path=path)
    route.fulfill(status=404, body="")


def transforms(card):
    return card.locator(PACKS).evaluate_all("""images=>images.map(e=>{
       const style=getComputedStyle(e).transform, m=new DOMMatrixReadOnly(style==='none'?undefined:style);
       return {x:m.e,y:m.f,angle:Math.atan2(m.b,m.a)*180/Math.PI};
    })""")


def settle(card):
    card.locator(".v2-card-photos").evaluate("""async e=>{
      await Promise.allSettled([...e.querySelectorAll('img')].map(i=>i.decode()));
      await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
    }""")
    card.page.wait_for_timeout(420)


def verify(n, poses):
    if n == 4:
        for i, direction in enumerate((1, -1, 1, -1)):
            assert poses[i]["angle"] * direction > 6 and poses[i]["x"] * direction > 3, (VERSION, n, poses)
    elif VERSION == "v3":
        assert poses[0]["angle"] > 6 and poses[0]["x"] > 2, (n, poses)
        assert poses[-1]["angle"] < -6 and poses[-1]["x"] < -2, (n, poses)
        if n == 2:
            assert abs(poses[0]["angle"] - 10) < .1 and abs(poses[-1]["angle"] + 10) < .1, poses
        elif n == 3:
            assert poses[1]["y"] < -4 and abs(poses[1]["x"]) < .5, poses


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ["CHROME"],
                                 args=["--no-sandbox", "--disable-dev-shm-usage", "--no-zygote", "--single-process"])
    context = browser.new_context(viewport={"width": 1440, "height": 900})
    page = context.new_page()
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.route("**/api/**", api)
    page.route("**/uploads/**", asset)
    page.goto(URL + "/?ui=" + VERSION, wait_until="domcontentloaded")
    expect(page.locator("html")).to_have_attribute("data-storefront-design", VERSION)
    def bundle_card(name):
        return page.locator('#combo-shelf .v2-stage-card[data-kind="combo"]').filter(has_text=name).first

    for n, product in zip((2, 3, 4), bundles):
        card = bundle_card(product["name"])
        expect(card.locator(PACKS)).to_have_count(n)
        card.evaluate("e=>e.scrollIntoView({block:'center',behavior:'instant'})")
        page.mouse.move(1, 1)
        settle(card)
        resting = transforms(card)
        assert all(abs(p["x"])+abs(p["y"])+abs(p["angle"]) < .1 for p in resting), resting
        card.locator(".v2-card-photos").hover()
        settle(card)
        poses = transforms(card)
        card.screenshot(path=str(OUT / f"combo-{n}.png"), animations="disabled")
        if not BASELINE:
            verify(n, poses)
            page.mouse.move(1, 1)
            page.keyboard.press("Tab")
            card.locator(".v2-card-stage").focus()
            expect(card.locator(".v2-card-stage")).to_be_focused()
            settle(card)
            verify(n, transforms(card))
            page.evaluate("document.activeElement.blur()")
            page.emulate_media(reduced_motion="reduce")
            card.locator(".v2-card-photos").hover()
            settle(card)
            assert transforms(card) == resting, (n, transforms(card))
            page.mouse.move(1, 1)
            page.emulate_media(reduced_motion="no-preference")
        print(f"{VERSION}: Combo {n}: {poses}", flush=True)
    if not BASELINE:
        page.set_viewport_size({"width": 390, "height": 844})
        page.emulate_media(reduced_motion="reduce")
        page.reload(wait_until="domcontentloaded")
        expect(bundle_card(bundles[2]["name"]).locator(PACKS)).to_have_count(4)
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")
        for product in bundles[:3]:
            expect(bundle_card(product["name"]).locator(".v2-pick")).to_be_visible()
        print("Mobile 390: unchanged card layout and CTA", flush=True)
    assert not errors, errors
    browser.close()
