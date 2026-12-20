"""Verify CSS and shopping entry points for both builds, on disposable PostgreSQL only."""
import json
import os
import re
import uuid
from pathlib import Path
from urllib.request import Request, urlopen
from playwright.sync_api import sync_playwright, expect

assert os.environ.get("DOP_STOREFRONT_DESIGN_FIXTURE") == "1"
V1 = "http://127.0.0.1:5173"
V2 = "http://127.0.0.1:5177"  # Test-only second port.
API = "http://127.0.0.1:3000/api"
shots = Path(os.environ.get("STOREFRONT_DESIGN_SHOTS", "/tmp/dop-storefront-stage-shots"))
shots.mkdir(parents=True, exist_ok=True)

def req(path, method="GET", body=None, token=None):
    headers={"Content-Type":"application/json"}
    if token:
        headers["Authorization"]="Bearer "+token
    with urlopen(Request(API+path, headers=headers, method=method, data=json.dumps(body).encode() if body is not None else None),timeout=12) as res:
        return json.load(res)

def new_customer():
    payload={"email":uuid.uuid4().hex+"@example.test","password":"fixture-"+uuid.uuid4().hex,"name":"QA Sân khấu màu"}
    req("/customer/register","POST",payload)
    return req("/customer/login","POST",payload)["token"]

routes=[("/products","#catalog-view"),("/deals","#deals-view"),("/cart","#cart-view"),
        ("/checkout","#checkout-view"),("/account","#account-view"),
        ("/orders","#orders-view"),("/group-orders","main"),("/login","#login-view")]

with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.environ["CHROME"],args=["--no-sandbox","--disable-dev-shm-usage","--disable-gpu"])
    for idx,(origin,version,width,height) in enumerate([(V1,"v1",1440,900),(V2,"v2",1440,900),(V2,"v2",390,844)]):
        token=new_customer()
        ctx=browser.new_context(viewport={"width":width,"height":height},has_touch=width<600,reduced_motion="reduce")
        ctx.add_init_script("localStorage.setItem('dop_customer_access_token',"+json.dumps(token)+")")
        page=ctx.new_page()
        errors=[]
        css=[]
        page.on("pageerror",lambda error:errors.append(str(error)))
        page.on("response",lambda r:css.append((r.url,r.status)) if r.request.resource_type=="stylesheet" else None)
        def boundary():
            expect(page.locator("html")).to_have_attribute("data-storefront-design",version)
            assert page.locator("html").evaluate("e=>!!getComputedStyle(e).getPropertyValue('--v2-stage-yellow').trim()")== (version=="v2")
            assert page.evaluate("()=>document.documentElement.scrollWidth <= innerWidth+2")
            assert all(url.startswith(origin+'/') and status<400 for url,status in css), css
        page.goto(origin+"/",wait_until="domcontentloaded")
        expect(page.locator("#hero-section")).to_be_visible(timeout=12000)
        if version=="v1":
            expect(page.locator(".v2-stage-home")).to_have_count(0)
            expect(page.locator("#storefront-view .home-deals")).to_be_visible(timeout=12000)
            req("/commerce/cart/sku-07617","PUT",{"unitId":"unit-07617-can","quantity":1},token)
        else:
            expect(page.locator(".v2-stage-home")).to_be_visible()
            expect(page.locator(".v2-mood-pack[data-active=true] img")).to_be_visible(timeout=12000)
            page.get_by_role("button",name="Chạy deadline",exact=True).click()
            expect(page.get_by_role("button",name="Chạy deadline",exact=True)).to_have_attribute("aria-pressed","true")
            expect(page.locator(".v2-mood-showcase")).to_have_attribute("aria-label",re.compile("Xylitol"))
            page.get_by_role("button",name="Buồn ngủ",exact=True).click()
            expect(page.locator(".v2-mood-showcase")).to_have_attribute("aria-label",re.compile("Red Bull Extra"))
            page.wait_for_function("()=>document.querySelector('.v2-mood-pack[data-active=true] img')?.naturalWidth>0")
            for stage in ("#new-shelf","#sale-shelf","#combo-shelf",".v2-group",".v2-office"):
                expect(page.locator(stage)).to_be_visible(timeout=10000)
            page.evaluate("document.fonts.ready")
            page.evaluate("async()=>{ await Promise.allSettled([...document.images].map(i=>{i.loading='eager';return i.decode()})) }")
            page.screenshot(path=shots/("V2-home-mobile.png" if width<600 else "V2-home-desktop.png"),full_page=True,animations="disabled")
            page.locator(".v2-mood").scroll_into_view_if_needed()
            page.evaluate("()=>window.scrollTo(0,document.querySelector('.v2-mood').offsetTop)")
            page.screenshot(path=shots/("V2-mood-mobile.png" if width<600 else "V2-mood-desktop.png"),animations="disabled")
            with page.expect_response(lambda r:'/commerce/cart/' in r.url and r.request.method=='PUT') as added:
                page.locator(".v2-mood-copy").get_by_role("button",name=re.compile("^Thêm vào giỏ")).click()
            assert added.value.ok
            assert any(x["productId"]=="sku-07617" for x in req("/commerce/cart",token=token))
            page.locator(".v2-stage-card a.v2-card-stage").first.click()
            expect(page.locator("#product-detail-view, .pdp25-stage").first).to_be_visible(timeout=12000)
            boundary()
            page.go_back()
            expect(page.locator(".v2-stage-home")).to_be_visible(timeout=12000)
        boundary()
        for slug,selector in routes:
            page.goto(origin+slug,wait_until="domcontentloaded")
            if slug=="/login":
                # Login can redirect an already-authenticated customer to the account.
                expect(page.locator("#login-view, #account-view").first).to_be_visible(timeout=12000)
            else:
                expect(page.locator(selector).first).to_be_visible(timeout=12000)
            boundary()
        assert not errors, errors
        assert len(css)>0
        print(f"PASS {version} {width}: isolated styles, home, catalog, deals, cart, checkout, account, orders and group history",flush=True)
        ctx.close()
    browser.close()
