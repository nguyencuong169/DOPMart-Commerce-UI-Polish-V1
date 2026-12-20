"""Browser regression for the V2 editorial product detail on a disposable Storefront."""
import json
import os
import re
import uuid
from pathlib import Path
from urllib.parse import urlsplit
from urllib.request import Request, urlopen
from playwright.sync_api import sync_playwright, expect

assert os.environ.get("DOP_STOREFRONT_DESIGN_FIXTURE") == "1"
v2 = os.environ.get("STOREFRONT_V2", "http://127.0.0.1:5177")
v1 = os.environ.get("STOREFRONT_V1", "http://127.0.0.1:5173")
api = os.environ.get("STOREFRONT_FIXTURE_API", "http://127.0.0.1:3000/api")
snack = "/product?id=sku-12880"
drink = "/product?id=sku-07617"
shots = Path(os.environ.get("STOREFRONT_DESIGN_SHOTS", "/tmp/dop-storefront-stage-shots"))
shots.mkdir(parents=True, exist_ok=True)

def req(path, method="GET", body=None, token=None):
    headers = {"Content-Type":"application/json"}
    if token:
        headers["Authorization"] = "Bearer " + token
    with urlopen(Request(api + path, json.dumps(body).encode() if body is not None else None,
                         headers, method=method), timeout=12) as response:
        return json.load(response)

def overlap_free(page):
    overflowing=page.evaluate("""()=>({width:innerWidth,scroll:document.documentElement.scrollWidth,
      nodes:document.documentElement.scrollWidth<=innerWidth+2?[]:[...document.querySelectorAll('body *')].map(e=>[e,e.getBoundingClientRect()]).filter(([,r])=>r.right>innerWidth+2 && r.width>1).slice(0,18).map(([e,r])=>[e.localName,e.className,r.left,r.right])})""")
    assert overflowing["scroll"]<=overflowing["width"]+2, overflowing
    stage=page.locator(".pdp25-stage")
    assert stage.evaluate("e=>e.offsetHeight>=220")
    assert stage.evaluate("""e=>{const art=e.querySelector(':scope > img'); if(!art)return true;
      return art.getBoundingClientRect().bottom <= e.getBoundingClientRect().bottom+2;
    }""")

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ["CHROME"],
        args=["--no-sandbox","--disable-dev-shm-usage","--disable-gpu"])
    control = browser.new_page(viewport={"width":1440,"height":900})
    control.goto(v1 + snack, wait_until="domcontentloaded")
    expect(control.get_by_role("heading", name=re.compile("Oishi bí đỏ"))).to_be_visible(timeout=12000)
    expect(control.locator(".v2-pdp")).to_have_count(0)
    expect(control.locator("#pdp211-details")).to_have_count(1)
    expect(control.get_by_role("button", name="Mua ngay")).to_have_class(re.compile("purchase-btn-primary"))
    expect(control.locator(".top-strip")).to_have_count(1)
    control.close()
    print("PASS V1 unchanged")

    for width,height in [(1440,900),(390,844),(320,740)]:
        page = browser.new_page(viewport={"width":width,"height":height}, reduced_motion="reduce")
        style_paths, errors = [], []
        page.on("response",lambda r: style_paths.append(urlsplit(r.url).path)
                if r.request.resource_type=="stylesheet" else None)
        page.on("pageerror",lambda e: errors.append(str(e)))
        page.goto(v2 + snack,wait_until="domcontentloaded")
        expect(page.get_by_role("heading", name=re.compile("Oishi bí đỏ"), level=1)).to_be_visible(timeout=12000)
        expect(page.locator(".pdp25-hero")).to_have_css("background-image","none")
        expect(page.locator(".pdp25-hero .breadcrumb-trail")).to_be_visible()
        expect(page.locator(".top-strip")).to_have_count(0)
        expect(page.locator(".site-header")).to_have_css("background-color","rgb(168, 34, 45)")
        expect(page.locator(".site-footer")).to_have_css("background-color","rgb(168, 34, 45)")
        title=page.locator(".v2-pdp-title")
        expect(title).to_have_css("font-style","italic")
        if width==1440:
            expect(title).to_have_css("font-size","48px")
            expect(page.locator(".pdp25-stage")).to_have_css("height","600px")
            expect(page.locator(".v2-pdp-sale")).to_have_css("height","120px")
            expect(page.locator(".pdp25-hero")).to_have_css("column-gap","40px")
            assert page.locator(".pdp25-hero").evaluate("e=>Math.abs(e.getBoundingClientRect().top+scrollY-72)<=8")
            assert page.locator(".pdp25-hero").evaluate("e=>e.offsetHeight>=750")
            add=page.get_by_role("button",name="Thêm vào giỏ",exact=True)
            assert abs(add.evaluate("e=>e.getBoundingClientRect().top")-page.locator(".pdp25-quantity-row").evaluate("e=>e.getBoundingClientRect().top"))<=8
        shelf=page.locator(".v2-pdp-shelf")
        expect(shelf.get_by_role("heading",name="Cùng kệ Snack")).to_be_visible(timeout=12000)
        expect(shelf.locator(".commerce-product-card")).to_have_count(4)
        expect(page.get_by_role("link", name="Đặt hàng nhóm",exact=True)).to_have_attribute("href","/group-orders")
        expect(page.locator(".v2-pdp-sale")).to_have_text("−10%")
        expect(page.locator(".v2-pdp-sale")).to_have_css("animation-name","none")
        expect(page.locator(".pdp25-prices strong")).to_have_text(re.compile("7.290"))
        expect(page.locator(".pdp25-stage img")).to_have_css("mix-blend-mode","normal")
        expect(page.get_by_role("button",name="Thêm vào giỏ",exact=True)).to_have_class(re.compile("purchase-btn-primary"))
        overlap_free(page)
        expect(page.locator(".pdp25-quantity-row output")).to_have_text("1")
        facts=page.locator(".pdp25-info .v2-pdp-facts")
        disclosure=facts.locator("summary")
        expect(disclosure).to_have_text("Thông tin sản phẩm")
        expect(page.locator("#pdp211-details")).to_have_count(0)
        expect(facts.locator(".v2-pdp-facts-body")).not_to_be_visible()
        stage_top=page.locator(".pdp25-stage").evaluate("e=>e.getBoundingClientRect().top+scrollY")
        disclosure.focus()
        page.keyboard.press("Enter")
        expect(facts.locator(".v2-pdp-facts-body")).to_be_visible()
        assert abs(page.locator(".pdp25-stage").evaluate("e=>e.getBoundingClientRect().top+scrollY")-stage_top)<2
        expect(facts.get_by_text("Gói 68g",exact=True)).to_be_visible()
        expect(facts.get_by_text("Việt Nam",exact=True)).to_be_visible()
        if width==390:
            facts.evaluate("e=>e.scrollIntoView({block:'center',behavior:'instant'})")
            facts.screenshot(path=shots/"DOP-Mart-V2-Thong-tin-Mo-rong-Mobile.png",animations="disabled")
        if width==1440:
            page.evaluate("()=>window.scrollTo(0,0)")
            page.screenshot(path=shots/"DOP-Mart-V2-Thong-tin-Mo-rong-Desktop.png",full_page=True,animations="disabled")
        page.keyboard.press("Space")
        expect(facts.locator(".v2-pdp-facts-body")).not_to_be_visible()
        zoom=page.get_by_role("button",name="Phóng to ảnh sản phẩm",exact=True)
        zoom.click()
        dialog=page.get_by_role("dialog",name="Ảnh sản phẩm phóng to")
        expect(dialog).to_be_visible()
        page.keyboard.press("Escape")
        expect(dialog).not_to_be_visible()
        page.evaluate("async()=>{await document.fonts.ready;await Promise.allSettled([...document.images].map(i=>{i.loading='eager';return i.decode()}))}")
        if width!=320:
            page.evaluate("()=>window.scrollTo(0,0)")
            page.screenshot(path=shots/f"DOP-Mart-V2-Chi-tiet-Oishi-{width}.png",full_page=True,animations="disabled")
        if width==1440:
            pair=page.locator(".v2-pdp-pair")
            expect(pair.get_by_role("heading",name="Giòn thì phải có lon lạnh.")).to_be_visible()
            expect(pair.locator(".v2-pdp-pair-total")).to_have_text(re.compile("18.490"))
            assert pair.locator(".v2-pdp-pair-story").evaluate("e=>e.getBoundingClientRect().right") < pair.locator(".v2-pdp-pair-card").evaluate("e=>e.getBoundingClientRect().left")
            pair.get_by_text("Đổi món đi kèm",exact=True).click()
            expect(pair.locator(".v2-pdp-pair-preview img")).to_have_count(2)
            choices=pair.get_by_role("radio")
            if choices.count()>1 and choices.nth(1).is_enabled():
                choices.nth(1).check()
                expect(choices.nth(1)).to_be_checked()
            pair.get_by_role("button",name="Thêm cả hai",exact=True).click()
            expect(page.locator("#toast").get_by_text("Đã thêm cả hai sản phẩm vào giỏ",exact=True)).to_be_visible()
            page.goto(v2+"/cart",wait_until="domcontentloaded")
            expect(page.locator(".cart25-row")).to_have_count(2)
        page.goto(v2 + drink,wait_until="domcontentloaded")
        units=page.get_by_role("radiogroup",name="Quy cách đóng gói")
        single=units.get_by_role("radio", name=re.compile("^Lon 250ml",re.I))
        pack=units.get_by_role("radio", name=re.compile("Lốc 6",re.I))
        single.focus()
        page.keyboard.press("ArrowRight")
        expect(pack).to_have_attribute("aria-checked","true")
        expect(page.locator(".pdp25-stage img")).to_have_attribute("src",re.compile("studio-pack"))
        expect(page.locator(".pdp25-prices strong")).to_have_text(re.compile("65.000"))
        facts.locator("summary").click()
        expect(facts.get_by_text("Lốc 6 lon",exact=True)).to_be_visible()
        single.click()
        expect(facts.get_by_text("Lon 250ml",exact=True)).to_be_visible()
        pack.click()
        expect(facts.get_by_text("Lốc 6 lon",exact=True)).to_be_visible()
        facts.locator("summary").click()
        overlap_free(page)
        if width==390:
            page.evaluate("()=>window.scrollTo(0,0)")
            page.screenshot(path=shots/"DOP-Mart-V2-Chi-tiet-Red-Bull-Loc-6.png",animations="disabled")
        page.get_by_role("button",name="Thêm vào giỏ",exact=True).click()
        page.goto(v2+"/cart",wait_until="domcontentloaded")
        expect(page.locator(".cart25-row").filter(has_text=re.compile("Lốc 6",re.I))).to_contain_text(re.compile("65.000"))
        page.goto(v2+"/products?category=snacks",wait_until="domcontentloaded")
        page.get_by_role("region",name="Combo cùng kệ").get_by_role("link",name=re.compile("Tiệc Snack")).click(timeout=12000)
        expect(page.get_by_role("heading",name="Trong combo có gì?")).to_be_visible(timeout=12000)
        expect(page.locator(".commerce225-combo-item")).to_have_count(4)
        page.goto(v2+"/product?id=unknown-v2-fixture",wait_until="domcontentloaded")
        expect(page.get_by_role("heading",name="Món này không có trên kệ.")).to_be_visible(timeout=12000)
        assert style_paths and all(path.startswith("/assets-v2/") for path in style_paths),style_paths
        assert not errors,errors
        page.close()
        print(f"PASS V2 {width}: inline disclosure, packshot, zoom, unit artwork and price, cart, combo and empty state")

    account={"email":uuid.uuid4().hex+"@example.test","password":"fixture-"+uuid.uuid4().hex,"name":"QA PDP V2"}
    req("/customer/register","POST",account)
    token=req("/customer/login","POST",account)["token"]
    req("/commerce/cart/sku-07617","PUT",{"unitId":"unit-07617-can","quantity":1},token)
    customer_page=browser.new_page(viewport={"width":1440,"height":900},reduced_motion="reduce")
    customer_page.add_init_script("localStorage.setItem('dop_customer_access_token',"+json.dumps(token)+")")
    customer_page.goto(v2+drink,wait_until="domcontentloaded")
    customer_page.get_by_role("radio",name=re.compile("Lốc 6",re.I)).click()
    # Let the signed-in cart restore before evaluating the Buy Now behavior.
    expect(customer_page.locator("#hdr-cart-btn")).to_have_attribute("aria-label",re.compile("1 sản phẩm"))
    customer_page.get_by_role("button",name="Mua ngay",exact=True).click()
    expect(customer_page).to_have_url(re.compile("/checkout"))
    expect(customer_page.locator("#checkout-view .checkout25-order-item")).to_have_count(1)
    expect(customer_page.locator("#checkout-view .checkout25-order-item")).to_contain_text(re.compile("Lốc 6",re.I))
    assert len(req("/commerce/cart",token=token))==2  # Buy Now did not remove the can.
    print("PASS V2 Buy Now: exact six-pack only in checkout; can stays in cart")
    customer_page.close()
    before_group=req("/commerce/cart",token=token)
    room=req("/commerce/group-orders","POST",{"name":"QA sân khấu V2","durationMinutes":30},token)
    group_page=browser.new_page(viewport={"width":390,"height":844},reduced_motion="reduce")
    group_page.add_init_script("localStorage.setItem('dop_customer_access_token',"+json.dumps(token)+")")
    group_page.goto(v2+"/group-order/"+room["inviteCode"],wait_until="domcontentloaded")
    group_page.get_by_role("link",name="Tiếp tục mua sắm",exact=True).click(timeout=12000)
    expect(group_page.get_by_test_id("group-shopping-mode")).to_have_text("Đang mua cho nhóm")
    group_page.goto(v2+drink,wait_until="domcontentloaded")
    group_page.get_by_role("radio",name=re.compile("Lốc 6",re.I)).click()
    expect(group_page.get_by_role("button",name="Mua ngay")).to_have_count(0)
    with group_page.expect_response(lambda r:r.request.method=="PUT" and "/group-orders/" in r.url) as result:
        group_page.get_by_role("button",name="Thêm vào giỏ nhóm",exact=True).click()
    assert result.value.ok
    assert result.value.request.post_data_json["unitId"]=="unit-07617-pack"
    current=req("/commerce/cart",token=token)
    assert {(row["unitId"],row["quantity"]) for row in current}=={(row["unitId"],row["quantity"]) for row in before_group}
    print("PASS V2 group: exact 6-pack goes to group, personal cart stays intact")
    browser.close()
