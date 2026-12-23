"""V2 homepage regression against the isolated dual-storefront demo fixture (not production)."""
import json, os, uuid
from urllib.parse import urlsplit
from datetime import datetime, timedelta, timezone
from playwright.sync_api import sync_playwright, expect

assert os.environ.get("DOP_STOREFRONT_DESIGN_FIXTURE") == "1"
origin = os.environ.get("DOP_STOREFRONT_ORIGIN", "http://127.0.0.1:5173")
assert urlsplit(origin).hostname == "127.0.0.1"
now = datetime.now(timezone.utc)
def promo(code, start, end, minimum=0):
    return dict(code=code, kind="percent", value=10, minimum=minimum, status="available",
                startsAt=start.isoformat(), endsAt=end.isoformat())

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ["CHROME"], args=["--no-sandbox","--disable-dev-shm-usage","--disable-gpu"])
    for width in (320,390,1440):
        context=browser.new_context(viewport={"width":width,"height":900},has_touch=width<600)
        page=context.new_page()
        errors=[]
        page.on("pageerror",lambda e: errors.append(str(e)))
        # Override just the catalog conditions; retain actual seed names, routes and packshots.
        fixture=page.request.get(origin+"/api/products").json()
        preferred=next(p for p in fixture if p["id"]=="sku-07617")
        preferred["inventory"]={"quantity":50,"availableQuantity":0}
        other=next(p for p in fixture if p["category"]=="drinks" and p["id"]!=preferred["id"] and p.get("imagePath"))
        other["homeShelf"]="new"
        other["isNew"]=True
        other["inventory"]={"quantity":6,"availableQuantity":6}
        photo=other["imagePath"]
        other["units"]=[
            dict(id="qa-bulk", productId=other["id"],name="Lốc",multiplier=6,price=60000,oldPrice=70000,imagePath=photo,isDefault=True,sortOrder=0),
            dict(id="qa-single",productId=other["id"],name="Lon",multiplier=1,price=10000,oldPrice=None,imagePath=photo,isDefault=False,sortOrder=1),
        ]
        fixture.insert(0,fixture.pop(fixture.index(other)))
        page.route("**/api/products",lambda route: route.fulfill(json=fixture))
        guest=[dict(id=other["id"]+":qa-bulk",productId=other["id"],unitId="qa-bulk",unitMultiplier=6,unitName="Lốc",unitPrice=60000,qty=1,stock=1,checked=True)]
        context.add_init_script("localStorage.setItem('dop_remote_guest_cart',"+json.dumps(json.dumps(guest))+")")
        calls=[]
        open_at=datetime.now(timezone.utc)+timedelta(seconds=9) if width==390 else None
        def offers(route):
            calls.append(1)
            if len(calls)==1:
                route.fulfill(status=503,json={"message":"fixture unavailable"})
            else:
                offers_list=[promo("EARLY",now+timedelta(days=1),now+timedelta(days=2)),
                             promo("EXPIRED",now-timedelta(days=2),now-timedelta(days=1)),
                             promo("VALID",now-timedelta(days=1),now+timedelta(days=1),50000)]
                if open_at:
                    scheduled = promo("OPENS",open_at,open_at+timedelta(days=1))
                    if len(calls)==2:
                        scheduled["status"]="scheduled"
                    offers_list.append(scheduled)
                route.fulfill(json={"offers":offers_list})
        page.route("**/api/commerce/voucher-catalog",offers)
        page.goto(origin+"/?ui=v2")
        expect(page.locator("html")).to_have_attribute("data-storefront-design","v2")
        expect(page.locator(".v2-mood-description [data-active=true]")).to_contain_text(other["name"])
        expect(page.locator(".v2-mood-description [data-active=true]")).to_contain_text("Lon")
        expect(page.locator(".v2-mood .v2-act")).to_be_disabled()
        card=page.locator("#new-shelf .v2-stage-card").filter(has=page.get_by_role("link", name="Xem "+other["name"], exact=True)).first
        expect(card).to_be_visible()
        expect(card.locator(".v2-card-name")).to_have_count(0)
        expect(card.locator(".v2-card-price small")).to_have_text("Lon")
        expect(card.locator(".v2-card-price del")).to_have_count(0)
        expect(card.locator(".v2-pick")).to_be_disabled()
        expect(page.locator("#sale-shelf .v2-stage-card").filter(has_text=preferred["name"])).to_have_count(0)
        expect(page.locator(".v2-drop")).to_contain_text("Chưa tải được voucher.")
        page.locator(".v2-drop").get_by_role("button",name="Thử lại").click()
        expect(page.locator(".v2-voucher-code")).to_have_text("VALID")
        expect(page.get_by_role("link",name="Xem tất cả voucher")).to_have_attribute("href","/deals#deals-vouchers")
        # Main.dc.html goes directly from featured offers to the new-product stage.
        expect(page.locator("#categories-bar")).to_have_count(0)
        expect(page.locator(".v2-stage-home > .v2-week + #new-shelf")).to_have_count(1)
        page.locator(".v2-mood").scroll_into_view_if_needed()
        pause=page.get_by_role("button",name="Tạm dừng hiệu ứng sân khấu")
        pause.click()
        expect(pause).to_have_attribute("aria-pressed","true")
        expect(page.locator(".v2-stage-home")).to_have_attribute("data-stage-paused","true")
        expect(page.locator(".v2-mood .v2-motion-track-lap").first).to_have_css("animation-play-state","paused")
        pause.click()
        expect(pause).to_have_attribute("aria-pressed","false")
        if width==390:
            assert page.locator(".v2-grid-three").evaluate("e=>getComputedStyle(e).gridTemplateColumns.split(' ').length") == 2
            expect(page.locator(".v2-voucher-code")).to_have_text("OPENS",timeout=13000)
            assert len(calls) == 3
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+2")
        # Color changes are on V2's continuous surface; the masthead and Mood stay fixed.
        page.emulate_media(reduced_motion="reduce")
        hero=page.locator("#hero-section")
        arrows=hero.get_by_role("button",name="Slide sau",exact=True)
        for _ in range(2):
            if hero.get_attribute("data-theme")=="brand":
                break
            arrows.click()
        layout=page.locator(".storefront-layout")
        expect(layout).to_have_attribute("data-surface-ready","true")
        heights=[]
        for index,(theme,sample,label,accent) in enumerate((
            ("brand","","Xem sản phẩm","rgb(255, 220, 73)"),
            ("value","#de9804","Xem mì ly","rgb(255, 197, 49)"),
            ("break","#016605","Xem đồ uống","rgb(181, 220, 195)"),
        )):
            if index: arrows.click()
            expect(layout).to_have_attribute("data-home-theme",theme)
            assert layout.evaluate("e=>getComputedStyle(e).getPropertyValue('--hero-tone-sample').trim()")==sample
            expect(page.locator(".site-header")).to_have_css("background-color","rgb(168, 34, 45)")
            expect(page.locator(".v2-mood")).to_have_css("background-color","rgb(242, 184, 26)")
            expect(hero.locator(".campaign-title .campaign-accent")).to_have_css("color",accent)
            mobile_cta=hero.locator(".campaign-mobile-cta")
            if width<768:
                expect(mobile_cta).to_be_visible()
                expect(mobile_cta).to_have_text(label)
                assert mobile_cta.evaluate("e=>e.getBoundingClientRect().height")>=44
                heights.append(hero.locator(".campaign-banner").evaluate("e=>e.getBoundingClientRect().height"))
            else:
                expect(mobile_cta).to_be_hidden()
        if heights: assert max(heights)-min(heights)<1,heights
        page.get_by_role("link",name="Chuyển sang V1",exact=True).click()
        expect(page.locator("html")).to_have_attribute("data-storefront-design","v1")
        expect(page.locator(".v2-stage-home")).to_have_count(0)
        expect(page.locator(".campaign-mobile-rail")).to_have_count(0)
        expect(page.locator("#categories-bar")).to_be_visible()
        assert page.evaluate("()=>[...document.querySelectorAll('link[rel=stylesheet]')].every(e=>!e.href.includes('/assets-v2/'))")
        expect(page.locator(".footer-design-switch").get_by_role("link")).to_have_text(["Chuyển sang V3"])
        page.goto(origin+"/?ui=v2",wait_until="domcontentloaded")
        expect(page.locator("html")).to_have_attribute("data-storefront-design","v2")
        page.goto(origin+"/products?category=snacks&ui=v2",wait_until="domcontentloaded")
        expect(page.locator(".v2-catalog-filter-toggle")).to_be_visible()
        assert not errors, errors
        print(f"PASS {width}: stock, smallest unit, voucher, mock section order, catalog tabs, pause, V2 legacy URL and footer exit to V1",flush=True)
        context.close()
    # No route stubs: exercise the actual homepage mutation on the seeded DB.
    context=browser.new_context(viewport={"width":390,"height":844},has_touch=True,reduced_motion="reduce")
    page=context.new_page()
    api=origin+"/api"
    credentials={"name":"V2 homepage fixture","email":uuid.uuid4().hex+"@example.test","password":uuid.uuid4().hex}
    assert page.request.post(api+"/customer/register",data=credentials).ok
    token=page.request.post(api+"/customer/login",data=credentials).json()["token"]
    headers={"Authorization":"Bearer "+token}
    product=next(p for p in page.request.get(api+"/products").json() if p["id"]=="sku-07617")
    units = sorted(product["units"], key=lambda unit: unit["multiplier"])
    single, bulk = units[0], units[-1]
    assert single["multiplier"] == 1 and bulk["multiplier"] > 1
    assert page.request.put(api+"/commerce/cart/"+product["id"],data={"unitId":bulk["id"],"quantity":1},headers=headers).ok
    context.add_init_script("localStorage.setItem('dop_customer_access_token',"+json.dumps(token)+")")
    page.goto(origin+"/?ui=v2",wait_until="domcontentloaded")
    expect(page.locator(".v2-mood-description [data-active=true]")).to_contain_text(single["name"])
    with page.expect_response(lambda r:r.request.method=="PUT" and r.url.endswith("/commerce/cart/"+product["id"])) as added:
        page.locator(".v2-mood .v2-act").click()
    assert added.value.ok and added.value.request.post_data_json["unitId"] == single["id"]
    rows=page.request.get(api+"/commerce/cart",headers=headers).json()
    assert {row["unitId"]:row["quantity"] for row in rows} == {bulk["id"]:1,single["id"]:1}
    print("PASS real API: Mood adds one base unit without overwriting the pack",flush=True)
    context.close()
    browser.close()
