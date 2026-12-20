"""Storefront V2 continuity checks. Only use the disposable loopback fixture."""
import json
import os
from pathlib import Path
import re
import time
from urllib.request import Request, urlopen
import uuid
from playwright.sync_api import sync_playwright, expect

assert os.environ.get("DOP_STOREFRONT_DESIGN_FIXTURE") == "1"
assert re.fullmatch(r"postgresql://[^@]+@127\.0\.0\.1:\d+/dopmart_qa_[a-z_0-9]+", os.environ["DATABASE_URL"])
BASE, API = "http://127.0.0.1:5178", "http://127.0.0.1:3000/api"
shots = os.environ.get("DOP_V2_SECONDARY_SHOTS")
if shots:
    Path(shots).mkdir(parents=True, exist_ok=True)

def api(path, method="GET", data=None, token=None):
    headers = {"Content-Type": "application/json"}
    if token:
        headers["Authorization"] = "Bearer " + token
    with urlopen(Request(API + path, method=method, headers=headers,
                         data=json.dumps(data).encode() if data is not None else None), timeout=15) as resp:
        return json.load(resp)

def user(name):
    data = {"name": name, "email": uuid.uuid4().hex + "@example.test", "password": uuid.uuid4().hex}
    api("/customer/register", "POST", data)
    return api("/customer/login", "POST", data)["token"]

owner, member = user("Minh thử nghiệm"), user("Linh thử nghiệm")
sku, unit = "sku-07617", "unit-07617-can"
address = {"recipient":"Minh thử nghiệm", "phone":"0900000000", "address":"Tầng 5, khu thử nghiệm"}
api("/commerce/addresses", "POST", address, owner)
api("/commerce/wishlist/"+sku,"PUT",None,owner)
api("/commerce/cart/"+sku,"PUT",{"unitId":unit,"quantity":1},owner)
key = sku+":"+unit
quote = api("/commerce/quote","POST",{"productIds":[key]},owner)
order = api("/commerce/checkout","POST",dict(address,key=uuid.uuid4().hex,payment="cod",
            productIds=[key],expectedTotal=quote["total"],reviewToken=quote["reviewToken"]),owner)
room = api("/commerce/group-orders","POST",{"name":"Bữa xế · Team Design","durationMinutes":30},owner)
group = "/commerce/group-orders/"+room["id"]
group_route = "/group-order/"+room["inviteCode"]
api("/commerce/group-orders/join","POST",{"inviteCode":room["inviteCode"]},member)
api(group+"/items/"+sku,"PUT",{"unitId":unit,"quantity":5},owner)
for token in (owner,member):
    api(group+"/ready","POST",{},token)

def visit(page, route, version):
    page.goto(BASE+route+("&" if "?" in route else "?")+"ui="+version,wait_until="domcontentloaded")
    expect(page.locator("html")).to_have_attribute("data-storefront-design",version)
    prefix="/assets-v2/" if version=="v2" else "/assets/"
    css=page.locator('link[rel="stylesheet"]').evaluate_all("nodes=>nodes.map(x=>new URL(x.href).pathname)")
    assert css and all(value.startswith(prefix) for value in css),css

def screenshot(page, name, element=None):
    if not shots:
        return
    page.evaluate("document.fonts.ready")
    (element if element else page).screenshot(path=f"{shots}/{name}.png",animations="disabled")

def no_overflow(page):
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1"),page.evaluate("""() => ({
      width:innerWidth, scroll:document.documentElement.scrollWidth, overflowing:
        [...document.querySelectorAll('main *')].filter(e=>e.getBoundingClientRect().right>innerWidth+1)
          .map(e=>[e.tagName,e.getAttribute('class'),e.getBoundingClientRect().right]).slice(0,16)
    })""")

with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.environ["CHROME"],args=["--no-sandbox","--disable-dev-shm-usage","--disable-gpu"])
    def tab(width,height,token=owner):
        c=browser.new_context(viewport={"width":width,"height":height},has_touch=width<600,reduced_motion="reduce")
        if token:
            c.add_init_script("localStorage.setItem('dop_customer_access_token',"+json.dumps(token)+")")
        return c,c.new_page()

    for width,height in ((320,740),(390,844),(1440,900)):
        ctx,page=tab(width,height)
        for section in ("profile","addresses","wishlist","vouchers","payments"):
            visit(page,"/account?tab="+section,"v2")
            frame=page.locator(f'.v2-account-subpage[data-account-section="{section}"]')
            heading=frame.locator("h1")
            expect(heading).to_be_visible()
            expect(heading).to_have_css("font-style","italic")
            expect(frame).to_have_css("background-color","rgb(255, 246, 230)")
            no_overflow(page)
            if section=="profile":
                expect(frame.locator('input[autocomplete="email"]')).to_have_attribute("readonly","")
                expect(frame.get_by_text("Email dùng để đăng nhập, không đổi được.")).to_be_visible()
                expect(frame.get_by_role("button",name="Lưu thay đổi")).to_be_visible()
                if width==1440:screenshot(page,"account-profile-desktop")
            if section=="addresses":
                expect(frame.get_by_text(address["address"],exact=True)).to_be_visible()
                if width==390:screenshot(page,"addresses-mobile")
            if section=="payments":
                expect(frame.get_by_text("Thanh toán khi nhận hàng (COD)",exact=True)).to_be_visible()

        visit(page,"/orders?order="+order["id"]+"&rebuy=1","v2")
        rebuy=page.locator(".v2-rebuy")
        expect(rebuy.get_by_role("heading",name="Chọn món muốn mua lại")).to_have_css("font-style","italic")
        checkbox=rebuy.get_by_role("checkbox",name=re.compile("Lon 250ml"))
        submit=rebuy.get_by_role("button",name="Thêm món đã chọn")
        expect(checkbox).to_be_checked()
        checkbox.evaluate("(e)=>e.scrollIntoView({block:'center'})")
        checkbox.uncheck()
        expect(submit).to_be_disabled()
        checkbox.check()
        expect(submit).to_be_enabled()
        expect(rebuy).to_contain_text("11.200đ")
        no_overflow(page)
        if width==390:screenshot(page,"rebuy-mobile",rebuy)

        visit(page,"/group-orders","v2")
        hub=page.locator("#group-orders-view.v2-group-hub")
        intro=hub.locator(".v2-group-hub-intro")
        active=hub.locator(".v2-group-hub-active")
        mint="rgb(220, 241, 227)"
        forest="rgb(20, 90, 42)"
        tint="rgb(234, 247, 239)"
        outer_canvas=page.locator(".storefront-layout").evaluate("(e) => getComputedStyle(e).background")
        assert mint in outer_canvas,outer_canvas
        create=hub.locator("#v2-group-create")
        expect(create.get_by_role("heading",name="Mở đơn cho cả team")).to_have_css("font-style","italic")
        expect(create.get_by_role("radio",name="30 phút")).to_be_checked()
        assert create.get_by_label("Tên nhóm",exact=True).bounding_box()["height"]>=50
        no_overflow(page)
        left,right,ongoing=intro.bounding_box(),create.bounding_box(),active.bounding_box()
        if width>=900:
            assert right["x"]-left["x"]-left["width"]>=20 and abs(left["y"]-right["y"])<24,(left,right)
            assert ongoing["y"]>=left["y"]+left["height"]+16
        elif active.get_attribute("data-active")=="false":
            assert right["y"]>=left["y"]+left["height"]+14 and ongoing["y"]>=right["y"]+right["height"]+14
        if width in (390,1440):
            screenshot(page,f"group-hub-{width}")
        visit(page,group_route,"v2")
        flow=page.locator(".gs-stage-flow.gs-room-workspace")
        expect(flow.locator(".gs-steps [aria-current=step]")).to_contain_text("Thanh toán")
        expect(flow.locator("h1")).to_have_text(room["name"])
        expect(flow.locator("h1")).to_have_css("color","rgb(255, 255, 255)")
        expect(flow.locator("h1")).to_have_css("font-style","italic")
        assert page.locator(".storefront-layout").evaluate("(e) => getComputedStyle(e).background")==outer_canvas
        expect(flow.locator(".gs-meta [data-status=LOCKED]")).to_have_text("Đã chốt nhóm")
        form=flow.locator("#group-delivery")
        summary=flow.locator(".gs-room-summary")
        roster=flow.get_by_test_id("group-cart-panel")
        expect(roster.get_by_role("heading")).to_have_text("Thành viên · 2/2 đã chốt")
        expect(summary).to_have_css("position","static")
        expect(summary.locator(".gs-review-items")).to_have_css("background-color",tint)
        expect(form.locator("details")).to_have_css("background-color",tint)
        expect(flow.locator(".gs-foot,.purchase-steps")).to_have_count(0)
        desk=flow.locator(".gs-sections > .gs-desk")
        def doc_box(node):
            return node.evaluate("(e)=>{const r=e.getBoundingClientRect();return {x:r.x+scrollX,y:r.y+scrollY,w:r.width,h:r.height}}")
        d,c,r=[doc_box(node) for node in (desk,summary,roster)]
        if width>=901:
            assert abs(r["w"]-d["w"])<1 and abs(d["y"]-r["y"])<1 and r["x"]<d["x"],(d,r)
            assert c["y"]>=max(r["y"]+r["h"],d["y"]+d["h"])+12,(d,c,r)
            assert abs(c["w"]-(d["x"]+d["w"]-r["x"]))<1,(d,c,r)
        else:
            assert c["y"]>=d["y"]+d["h"]+11 and r["y"]>=c["y"]+c["h"]+11,(d,c,r)
        for suffix in (".gs-overview",".gs-steps",".gs-roster",".gs-room-summary"):
            page.evaluate("(k)=>{ (window._groupNodes??={})[k]=document.querySelector(k) }",suffix)
        for label,value in [("Người nhận",address["recipient"]),("Số điện thoại",address["phone"]),("Địa chỉ giao hàng",address["address"])]:
            field=form.get_by_label(label,exact=True)
            field.fill(value)
        form.get_by_text("Mã ưu đãi",exact=True).first.click()
        voucher_field=form.get_by_label("Mã ưu đãi",exact=True)
        voucher_field.fill("DOP10")
        button=flow.get_by_role("button",name="Kiểm tra tổng tiền",exact=True)
        summary_position=doc_box(summary)
        if width in (390,1440):
            page.evaluate("window.scrollTo(0,0)")
            screenshot(page,f"group-delivery-{width}")
        button.press("Enter")
        panel=flow.get_by_test_id("group-payment-panel")
        expect(panel).to_be_visible()
        expect(panel.get_by_role("heading",name="Kiểm tra · Thông tin nhận hàng")).to_be_focused()
        expect(flow.locator(".gs-steps [aria-current=step]")).to_contain_text("Thanh toán")
        expect(panel.locator(".gs-flow-cod")).to_have_css("background-color",tint)
        assert page.evaluate("Object.entries(window._groupNodes).every(([k,e])=>e===document.querySelector(k))")
        expect(form.get_by_label("Địa chỉ giao hàng",exact=True)).to_have_value(address["address"])
        expect(form.get_by_label("Địa chỉ giao hàng",exact=True)).to_have_attribute("readonly","")
        expect(voucher_field).to_have_value("DOP10")
        expect(summary.get_by_text("Tổng thanh toán (COD)",exact=True)).to_be_visible()
        expect(summary.get_by_text("50.400đ",exact=True)).to_be_visible()
        expect(summary.get_by_text("Đã trừ ưu đãi 5.600đ",exact=True)).to_be_visible()
        expect(panel.get_by_text("Phí giao hàng",exact=True)).to_have_count(0)
        assert abs(doc_box(summary)["y"]-summary_position["y"])<=2,(doc_box(summary),summary_position)
        if width==390:
            lines=summary.locator("details summary")
            lines.click()
            expect(summary.get_by_text("Red Bull Extra",exact=True)).to_be_visible()
            expect(summary.get_by_text("Ưu đãi sản phẩm",exact=True)).to_be_visible()
            lines.click()
        panel.get_by_role("button",name="Sửa thông tin nhận hàng").press("Enter")
        expect(button).to_be_focused()
        expect(form.get_by_label("Địa chỉ giao hàng",exact=True)).to_have_value(address["address"])
        expect(voucher_field).to_have_value("DOP10")
        button.press("Enter")
        expect(flow.get_by_role("button",name="Xác nhận đặt hàng (COD)",exact=True)).to_be_enabled()
        no_overflow(page)
        if width in (390,1440):
            page.evaluate("document.activeElement.blur();window.scrollTo(0,0)")
            screenshot(page,f"group-cod-{width}")
        assert api(group,token=owner)["status"]=="LOCKED"
        ctx.close()
        print(f"PASS {width}px: account tabs, rebuy selection/units, group delivery to COD (no submission)",flush=True)

    ctx,v1=tab(390,844)
    for route,sel in [("/account?tab=profile",".v2-account-subpage"),(group_route,".gs-stage-flow"),
                       ("/orders?order="+order["id"]+"&rebuy=1",".v2-rebuy")]:
        visit(v1,route,"v1")
        expect(v1.locator(sel)).to_have_count(0)
    ctx.close()
    ctx,guest=tab(390,844,None)
    held=[]
    guest.route(re.compile(r"/api/products(?:[?]|$)"),lambda r:held.append((r,time.monotonic())))
    visit(guest,"/products?category=snacks","v2")
    skeleton=guest.locator(".commerce27-card-skeleton").first
    expect(skeleton).to_have_count(0)
    expect(skeleton).to_be_visible(timeout=2600)
    assert held and time.monotonic()-held[0][1] >= .9
    held.pop()[0].fulfill(status=503,json={"message":"Fixture unavailable"})
    expect(guest.get_by_role("heading",name="Chưa tải được sản phẩm")).to_be_visible()
    expect(guest.get_by_role("button",name="Thử lại")).to_be_visible()
    expect(skeleton).to_have_count(0)
    ctx.close()
    ctx,fast=tab(390,844,None)
    fast.add_init_script("""window.dopSkeletonSeen=false;
      new MutationObserver(()=>{if(document.querySelector('.commerce27-card-skeleton')) window.dopSkeletonSeen=true;})
        .observe(document,{childList:true,subtree:true});""")
    fast.route(re.compile(r"/api/products(?:[?]|$)"),lambda route:route.fulfill(json=[]))
    visit(fast,"/products?category=snacks","v2")
    expect(fast.get_by_role("heading",name="Chưa tìm thấy sản phẩm")).to_be_visible()
    assert not fast.evaluate("window.dopSkeletonSeen")
    ctx.close()
    print("PASS legacy opt-out; V2 skeleton deferred, honest failure, no fast-load flash",flush=True)
    # Submit exactly one order against the disposable DB to exercise the
    # actual post-COD tracker and the member's view, not a mocked status.
    ctx,host=tab(1440,900)
    visit(host,group_route,"v2")
    delivery=host.locator("#group-delivery")
    for label,value in [("Người nhận",address["recipient"]),("Số điện thoại",address["phone"]),("Địa chỉ giao hàng",address["address"])]:
        delivery.get_by_label(label,exact=True).fill(value)
    delivery.get_by_text("Mã ưu đãi",exact=True).first.click()
    delivery.get_by_label("Mã ưu đãi",exact=True).fill("DOP10")
    host.get_by_role("button",name="Kiểm tra tổng tiền",exact=True).click()
    final=host.get_by_role("button",name="Xác nhận đặt hàng (COD)",exact=True)
    peer_ctx,peer=tab(390,844,member)
    visit(peer,group_route,"v2")
    expect(peer.get_by_text("Giỏ hàng đã khóa",exact=True)).to_be_visible()
    peer_link=peer.locator(".gs-flow-tools").get_by_role("link",name="Mua cá nhân")
    peer_link.focus()
    expect(peer_link).to_be_focused()
    with host.expect_response(lambda r:r.request.method=="POST" and r.url.endswith("/checkout")) as placed:
        final.click()
    assert placed.value.ok
    expect(host.locator(".gs-stage-flow .gs-intro .gs-kicker")).to_have_text("PHÒNG NHÓM · BƯỚC 4")
    expect(host.locator(".gs-stage-flow .gs-steps [aria-current=step]")).to_contain_text("Theo dõi đơn")
    placed_group=api(group,token=owner)
    assert placed_group["status"]=="ORDERED" and placed_group["order"]["total"]==50400
    assert placed_group["order"]["merchandiseDiscount"]==5600
    assert len(api("/commerce/orders",token=owner))==2
    expect(host.get_by_role("heading",name="Đã đặt đơn nhóm",exact=True)).to_be_focused()
    expect(peer.locator(".gs-stage-flow .gs-intro .gs-kicker")).to_have_text("PHÒNG NHÓM · BƯỚC 4",timeout=15000)
    expect(peer_link).to_be_focused()
    expect(peer.get_by_role("button",name="Xác nhận đặt hàng (COD)",exact=True)).to_have_count(0)
    ctx.close()
    peer_ctx.close()
    print("PASS fixture-only COD: one group order, real step 4, no submit action for member",flush=True)
    fresh=user("Chủ nhóm kiểm thử")
    create_ctx,page=tab(390,844,fresh)
    visit(page,"/group-orders","v2")
    page.get_by_label("Tên nhóm",exact=True).fill("Cùng DOP · giỏ mới")
    page.get_by_role("radio",name="15 phút",exact=True).check()
    with page.expect_response(lambda r:r.request.method=="POST" and r.url.endswith("/commerce/group-orders")) as group_created:
        page.get_by_role("button",name="Tạo nhóm & lấy link mời").click()
    assert group_created.value.ok and group_created.value.request.post_data_json["durationMinutes"]==15
    expect(page.locator(".gs-stage-room")).to_be_visible()
    room_frame=page.locator(".gs-stage-room").evaluate("(e) => getComputedStyle(e,'::before').backgroundImage")
    assert "rgb(31, 122, 58)" in room_frame and forest in room_frame,room_frame
    expect(page.locator(".gs-stage-room h1")).to_have_text("Cùng DOP · giỏ mới")
    visit(page,"/group-orders","v2")
    active=page.locator(".v2-group-hub-active[data-active=true]")
    expect(active.get_by_role("link",name=re.compile("Cùng DOP · giỏ mới"))).to_be_visible()
    assert active.bounding_box()["y"] < page.locator("#v2-group-create").bounding_box()["y"]
    screenshot(page,"group-hub-active-390")
    create_ctx.close()
    print("PASS hub: mobile priority, desktop spacing, real create and duration",flush=True)
    browser.close()
