"""Real V43 group smoke with two customer sessions; use the disposable project fixture only."""
import json
import os
import re
import uuid
from pathlib import Path
from urllib.request import Request, urlopen
from urllib.error import HTTPError
from playwright.sync_api import sync_playwright, expect

root="http://127.0.0.1:5175"
size={"width":int(os.getenv("V43_WIDTH","390")),"height":int(os.getenv("V43_HEIGHT","844"))}
shots=Path(os.environ.get("V43_NATIVE_SHOTS","/tmp/dop-native"))
shots.mkdir(parents=True,exist_ok=True)
password="qa-"+uuid.uuid4().hex
def call(path,method="GET",body=None,token=None):
    h={"Content-Type":"application/json"}
    if token: h["Authorization"]="Bearer "+token
    with urlopen(Request(root+"/api"+path,method=method,headers=h,data=json.dumps(body).encode() if body is not None else None),timeout=12) as r: return json.load(r)
staff=call("/auth/login","POST",{"email":os.environ["DOP_QA_STAFF_EMAIL"],"password":os.environ["DOP_QA_STAFF_PASSWORD"]})["accessToken"]
def create(name):
    user={"name":name,"email":uuid.uuid4().hex+"@example.test","password":password}
    call("/customer/register","POST",user)
    return user,call("/customer/login","POST",user)["token"]
GROUP="QA Nhóm DOP Mart"
leader,leader_token=create("Minh trưởng nhóm")
member,member_token=create("Linh thành viên")
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.environ["CHROME"],args=["--no-sandbox","--disable-dev-shm-usage"])
    errors=[]
    def page(token):
        page=browser.new_page(viewport=size,has_touch=size["width"]<800,reduced_motion="reduce")
        page.set_default_timeout(9000)
        page.on("pageerror",lambda e:errors.append(str(e)))
        if token: page.add_init_script("localStorage.setItem('dop_customer_access_token',"+json.dumps(token)+")")
        return page,page.locator("#drawer[open], #v43-group-checkout-page")
    host,hd=page(leader_token)
    guest,gd=page(None)
    def snap(page,key):
        page.evaluate("document.fonts.ready")
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
        page.screenshot(path=str(shots/(str(size["width"])+"-group-"+key+".png")),animations="disabled")
    host.goto(root+"/#dat-hang-nhom")
    # Blank or whitespace cannot create a room, then an explicit name is submitted.
    create_hub=host.locator("#stage .v43-public-hub")
    name_input=create_hub.get_by_label("Tên nhóm / dự án",exact=True)
    create_hub.get_by_role("button",name="Tạo nhóm",exact=True).click()
    expect(name_input).to_be_focused()
    name_input.fill("   ")
    create_hub.get_by_role("button",name="Tạo nhóm",exact=True).click()
    expect(host).to_have_url(re.compile("#dat-hang-nhom$"))
    name_input.fill("  "+GROUP+"  ")
    expect(host.locator("#stage .v43-public-hub").get_by_role("combobox",name="Thời gian mở nhóm")).to_have_text("30 phút")
    host.locator("#stage .v43-public-hub").get_by_role("button",name="Tạo nhóm",exact=True).click()
    expect(host).to_have_url(re.compile("#tham-gia/[A-Za-z0-9_-]+"))
    expect(host.locator('#v43-group-checkout-page[data-stage=room]')).to_be_visible()
    expect(host.locator("#drawer[open]")).to_have_count(0)
    invite=host.url
    invite_code=invite.split("/")[-1]
    group=call("/commerce/group-orders/invite/"+invite_code,token=leader_token)
    group_path="/commerce/group-orders/"+group["id"]
    hd.get_by_role("button",name="Mời đồng nghiệp").click()
    with host.expect_response(lambda r:r.url.endswith("/extend") and r.request.method=="POST") as extended:
        hd.get_by_role("button",name="Gia hạn 30 phút",exact=True).click()
    assert extended.value.ok
    fresh=call(group_path,token=leader_token)
    from datetime import datetime
    assert (datetime.fromisoformat(fresh["expiresAt"])-datetime.fromisoformat(group["expiresAt"])).total_seconds()==1800
    hd.get_by_role("button",name="Mời đồng nghiệp").click()
    expect(hd.locator("#v43-group-invite")).to_have_count(0)
    guest.goto(invite)
    expect(guest.get_by_role("heading",name="Đăng nhập",exact=True)).to_be_visible()
    expect(guest.get_by_text("Đăng nhập để xem lời mời và tham gia nhóm.")).to_be_visible()
    guest.reload()
    expect(guest.get_by_role("heading",name="Đăng nhập",exact=True)).to_be_visible()
    expect(guest.get_by_text("Đăng nhập để xem lời mời và tham gia nhóm.")).to_be_visible()
    snap(guest,"invite-login")
    guest.locator("#login-email").fill(member["email"])
    guest.locator("#login-password").fill(password)
    guest.get_by_role("button",name="Đăng nhập",exact=True).click()
    gd.get_by_role("button",name="Tham gia nhóm",exact=True).click()
    expect(hd.get_by_text("0/2 người đã chốt",exact=True)).to_be_visible(timeout=3000)
    roster=hd.locator(".group-roster-details")
    if not roster.evaluate("el=>el.open"): roster.locator("summary").click()
    expect(hd.get_by_text("Linh thành viên",exact=True)).to_be_visible()
    # Own cart is visible without expanding the other members.
    expect(gd.get_by_role("heading",name="Giỏ hàng của bạn",exact=True)).to_be_visible()
    # Storefront parity: no in-room picker. Members shop the normal catalog in group mode.
    expect(gd.locator("#live-group-product")).to_have_count(0)
    milk=next(x for x in call("/products?availableOnly=1") if x["name"].startswith("Red Bull Extra"))
    label,sku=milk["name"],milk["id"]
    gd.get_by_role("button",name="Tiếp tục mua sắm",exact=True).click()
    mode=guest.get_by_test_id("group-shopping-mode")
    expect(mode).to_have_text("Đang mua cho nhóm")
    def quick_add(pattern):
        guest.locator("#topbar [data-act=find]:visible").click()
        gd.get_by_role("searchbox").fill(label)
        result=gd.locator("#results .row").filter(has=guest.get_by_text(label,exact=True))
        expect(result).to_have_count(1)
        target="vào giỏ nhóm" if pattern=="/items/" else "vào giỏ"
        expect(result.locator("[data-act=quick-add]")).to_have_attribute("aria-label","Thêm "+label+" "+target)
        with guest.expect_response(lambda r:r.request.method=="PUT" and pattern in r.url) as added:
            result.locator("[data-act=quick-add]").click()
        assert added.value.ok,(added.value.status,added.value.text())
        guest.keyboard.press("Escape")
    quick_add("/items/")
    expect(hd.locator(".cart-lines").get_by_text(label,exact=True)).to_be_visible(timeout=3000)
    quick_add("/items/")
    expect(hd.locator(".cart-line").get_by_text(re.compile("2 phần"))).to_be_visible(timeout=4000)
    assert call("/commerce/cart",token=member_token)==[]
    # "Mua cá nhân" on the group strip switches adds back to the personal cart.
    guest.locator(".group-mode-signal [data-act=group-mode-personal]").click()
    expect(mode).to_have_count(0)
    guest.reload()
    quick_add("/commerce/cart/")
    items=next(m["items"] for m in call(group_path,token=member_token)["members"] if m["isMe"])
    assert sum(i["quantity"] for i in items)==2
    personal=call("/commerce/cart",token=member_token)
    assert len(personal)==1 and personal[0]["quantity"]==1 and personal[0]["productId"]==sku
    guest.locator("#topbar [data-act=cart]:visible").first.click()
    expect(gd.get_by_role("heading",name="Giỏ cá nhân",exact=True)).to_be_visible()
    expect(gd.locator("#cart-group-order")).to_be_visible()
    snap(guest,"personal-cart")
    gd.get_by_role("button",name=re.compile(GROUP)).click()
    expect(gd.get_by_role("heading",name=GROUP)).to_be_visible()
    expect(gd.get_by_role("heading",name="Giỏ hàng của bạn",exact=True)).to_be_visible()
    if size["width"]<901:
        expect(gd.locator(".group-roster-details")).not_to_have_attribute("open","")
    # Reload maintains the room entry; closing hides the room without leaving the group.
    history_length=guest.evaluate("history.length")
    guest.reload()
    expect(gd.get_by_role("heading",name=GROUP)).to_be_visible()
    assert guest.evaluate("history.length")==history_length
    if size["width"]>=901:
        expect(roster.locator(".member-head").filter(has_text="Linh thành viên").get_by_text("Đang chọn",exact=True)).to_be_visible()
    else:
        expect(hd.get_by_text("Còn chọn: Linh thành viên")).to_be_visible()
    expect(hd.get_by_role("button",name="Xác nhận chọn xong")).to_be_enabled()
    snap(host,"cart")
    snap(guest,"member")
    gd.get_by_role("button",name="Xác nhận chọn xong").click()
    gd.get_by_role("button",name="Quay lại chọn món").click()
    expect(gd.get_by_role("button",name="Tiếp tục mua sắm",exact=True)).to_be_visible()
    for d in (gd,hd):
        d.get_by_role("button",name="Xác nhận chọn xong").click()
        d.get_by_role("button",name="Xác nhận chốt",exact=True).click()
    expect(gd.get_by_text("Đã chốt nhóm",exact=True)).to_be_visible(timeout=3000)
    assert not gd.get_by_role("button",name="Kiểm tra tổng tiền").count()
    assert not gd.get_by_role("button",name="Tiếp tục mua sắm").count()
    try:
        call(group_path+"/checkout","POST",{"key":"guest-denied","recipient":"Khách","phone":"0900000000","address":"Tầng 5","payment":"cod"},member_token)
        raise AssertionError("Member must not be able to submit checkout")
    except HTTPError as error:
        assert error.code==401
    promo="PARITYQA"
    def set_promo(value):
        call("/admin/promotions/"+promo,"PUT",{"kind":"fixed","value":value,"minimum":0,"active":True},staff)
    set_promo(1000)
    expect(hd.get_by_role("heading",name="Nhận hàng",exact=True)).to_be_visible()
    expect(hd.locator("[aria-current=step]")).to_have_text(re.compile("Nhận hàng"))
    snap(host,"receiving")
    hd.get_by_label("Người nhận",exact=True).fill("Minh trưởng nhóm")
    hd.get_by_label("Số điện thoại",exact=True).fill("0900000000")
    hd.get_by_label("Địa chỉ giao hàng").fill("Tầng 5")
    voucher=hd.locator("details.group-voucher")
    if not voucher.evaluate("el=>el.open"): voucher.locator("summary").first.click()
    hd.get_by_label("Mã ưu đãi",exact=True).fill(promo)
    hd.get_by_role("button",name="Kiểm tra tổng tiền",exact=True).click()
    expect(hd.get_by_text("Thanh toán khi nhận hàng",exact=True)).to_be_visible()
    expect(hd.locator("[aria-current=step]")).to_have_text(re.compile("Thanh toán"))
    snap(host,"payment")
    # Change the voucher after the host reviewed the total. The server must reject the stale total.
    set_promo(2000)
    with host.expect_response(lambda r:r.url.endswith("/checkout") and r.request.method=="POST") as denied:
        hd.get_by_role("button",name="Xác nhận đặt hàng (COD)",exact=True).click()
    assert denied.value.status==409
    assert denied.value.request.post_data_json["expectedTotal"]==call(group_path,token=leader_token)["total"]-1000
    assert call("/commerce/orders",token=leader_token)==[]
    expect(hd.get_by_role("heading",name="Nhận hàng",exact=True)).to_be_visible()
    expect(hd.get_by_label("Số điện thoại",exact=True)).to_have_value("0900000000")
    expect(hd.get_by_text(re.compile("^Đơn chưa được tạo"))).to_be_visible()
    expect(host.locator("#toast")).to_be_hidden()
    hd.get_by_role("button",name="Kiểm tra tổng tiền",exact=True).click()
    expect(hd.get_by_text("Thanh toán khi nhận hàng",exact=True)).to_be_visible()
    expect(hd.get_by_text(re.compile("^Tổng COD đã đổi:.*→"))).to_be_visible()
    snap(host,"revalidated")
    hd.get_by_role("button",name="Xác nhận đặt hàng (COD)",exact=True).click()
    expect(hd.get_by_role("heading",name="Đã đặt đơn nhóm")).to_be_visible()
    expect(host.locator("#toast")).to_be_hidden()
    expect(gd.get_by_role("list",name="Tiến độ đơn")).to_be_visible()
    snap(host,"placed")
    expect(gd.get_by_role("list",name="Tiến độ đơn").locator("[aria-current=step]")).to_have_text("Chờ xác nhận",timeout=3000)
    order=call("/commerce/orders",token=leader_token)[0]
    assert order["groupOrder"]["name"]==GROUP
    assert order["discount"]==2000
    assert call("/commerce/orders",token=member_token)==[]
    identity=lambda rows: [(r["productId"],r.get("unitId"),r["quantity"]) for r in rows]
    assert identity(call("/commerce/cart",token=member_token))==identity(personal)
    call("/admin/orders/"+order["id"],"PATCH",{"status":"confirmed"},staff)
    expect(gd.get_by_role("list",name="Tiến độ đơn").locator("[aria-current=step]")).to_have_text("Đã xác nhận",timeout=3000)
    guest.route("**/events",lambda route:route.abort())
    guest.reload()
    expect(gd.get_by_text("Đồng bộ định kỳ",exact=True)).to_be_visible()
    call("/admin/orders/"+order["id"],"PATCH",{"status":"shipping"},staff)
    expect(gd.get_by_role("list",name="Tiến độ đơn").locator("[aria-current=step]")).to_have_text("Đang giao",timeout=6500)
    expect(gd.locator(".group-own-receipt").get_by_text(label,exact=True)).to_be_visible()
    guest.unroute("**/events")
    guest.reload()
    expect(gd.get_by_text("Đồng bộ trực tiếp",exact=True)).to_be_visible()
    call("/admin/orders/"+order["id"],"PATCH",{"status":"completed"},staff)
    expect(gd.get_by_text("Đã giao",exact=True)).to_be_visible(timeout=3000)
    expect(gd.locator(".cart-lines")).to_have_count(0)
    assert guest.evaluate("localStorage.getItem('dop-v43-group-shopping')") is None
    expect(gd.locator(".group-own-receipt").get_by_text(label,exact=True)).to_be_visible()
    assert "0900000000" not in gd.inner_text() and "Tầng 5" not in gd.inner_text()
    gd.get_by_text("Lưu link theo dõi đơn nhóm",exact=True).click()
    expect(gd.get_by_label("Link theo dõi đơn nhóm")).to_have_value(invite)
    snap(guest,"member-receipt")
    assert call("/commerce/group-orders",token=leader_token)[0]["name"]==GROUP
    assert call("/commerce/group-orders",token=member_token)==[]
    snap(host,"complete")
    hd.get_by_role("button",name="Lịch sử đơn nhóm",exact=True).click()
    history=host.locator("#stage .v43-public-hub")
    expect(history.get_by_role("heading",name="Lịch sử đơn nhóm",exact=True)).to_be_visible()
    expect(history.get_by_label("Tên nhóm")).to_have_count(0)
    expect(history.get_by_role("button",name=re.compile(GROUP))).to_be_visible()
    snap(host,"history")
    assert not errors,errors
    print("PASS native V43 group: invite across login reload and extension, group and personal purchase paths after reload, no cross-cart leak, permissions, stale quote rejection, single COD order, live and fallback fulfilment, terminal cleanup and host-only history.")
