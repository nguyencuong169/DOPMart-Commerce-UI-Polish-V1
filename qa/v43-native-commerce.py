"""Exercise the actual V43 UI against a disposable local Nest/PostgreSQL fixture."""
import json
import os
import re
import uuid
from pathlib import Path
from urllib.parse import urlparse
from urllib.request import Request, urlopen
from playwright.sync_api import sync_playwright, expect

root="http://127.0.0.1:5175"
shot=Path(os.environ.get("V43_NATIVE_SHOTS","/tmp/dop-native"))
shot.mkdir(parents=True,exist_ok=True)
password="qa-"+uuid.uuid4().hex
code="NATIVEQA"
def api(path,method="GET",body=None,token=None):
    headers={"Content-Type":"application/json"}
    if token: headers["Authorization"]="Bearer "+token
    with urlopen(Request(root+"/api"+path,method=method,headers=headers,data=json.dumps(body).encode() if body is not None else None),timeout=12) as response:
        return json.load(response)
staff=api("/auth/login","POST",{"email":os.environ["DOP_QA_STAFF_EMAIL"],"password":os.environ["DOP_QA_STAFF_PASSWORD"]})["accessToken"]
api("/admin/promotions/"+code,"PUT",{"kind":"fixed","value":1000,"minimum":0,"active":True},staff)
combo=next(p for p in api("/products?availableOnly=1") if p["id"].startswith("combo:"))
width=int(os.getenv("V43_WIDTH","390"))
height=int(os.getenv("V43_HEIGHT","844"))
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.environ["CHROME"],args=["--no-sandbox","--disable-dev-shm-usage"])
    page=browser.new_page(viewport={"width":width,"height":height},has_touch=width<800,reduced_motion="reduce")
    page.set_default_timeout(9000)
    errors=[];legacy=[]
    page.on("pageerror",lambda e:errors.append(str(e)))
    page.on("request",lambda q:legacy.append(q.url) if "/live/assets/" in q.url else None)
    drawer=page.locator("#drawer[open]")
    def save(name):
        page.evaluate("document.fonts.ready")
        assert urlparse(page.url).path=="/",page.url
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")
        page.screenshot(path=str(shot/(f"{width}-{name}.png")),animations="disabled")
    def nav(hash):
        page.goto(root+"/#"+hash)
    email=uuid.uuid4().hex+"@example.test"
    nav("dang-ky")
    expect(page.get_by_role("heading",name="Đăng ký",exact=True)).to_be_visible()
    save("register")
    page.locator("#register-name").fill("Khách V43")
    page.locator("#register-email").fill(email)
    page.locator("#register-password").fill(password)
    page.locator("#register-confirm").fill(password)
    page.get_by_role("button",name="Đăng ký",exact=True).click()
    expect(drawer.get_by_role("heading",name="Tài khoản",exact=True)).to_be_visible()
    token=page.evaluate("localStorage.getItem('dop_customer_access_token')")
    assert api("/commerce/profile",token=token)["email"]==email
    nav("ho-so")
    drawer.get_by_label("Điện thoại").fill("0900000000")
    drawer.get_by_role("button",name="Lưu thay đổi").click()
    expect(drawer.get_by_label("Điện thoại")).to_have_value("0900000000")
    save("profile")
    nav("so-dia-chi")
    drawer.get_by_role("button",name="Thêm địa chỉ").click()
    drawer.get_by_label("Người nhận").fill("Khách V43")
    drawer.get_by_label("Điện thoại").fill("0900000000")
    drawer.get_by_label("Địa chỉ chi tiết").fill("Tầng 5, quầy lễ tân")
    drawer.get_by_role("button",name="Lưu địa chỉ").click()
    expect(drawer.get_by_text("Tầng 5, quầy lễ tân")).to_be_visible()
    assert api("/commerce/addresses",token=token)[0]["phone"]=="0900000000"
    save("address")
    nav("voucher")
    page.get_by_role("button",name="Lưu mã "+code,exact=True).click()
    expect(page.get_by_role("button",name="Bỏ lưu "+code,exact=True)).to_be_visible()
    assert api("/commerce/saved-vouchers",token=token)==[{"promotionCode":code, "status":"available"}]
    save("vouchers")
    nav("vi-voucher")
    expect(page.locator(".customer-wallet-card").get_by_text(code,exact=True)).to_be_visible()
    save("wallet")
    nav("combo")
    page.locator("#topbar [data-act=find]:visible").click()
    drawer.get_by_role("searchbox").fill(combo["name"])
    hit=drawer.locator("#results .row").filter(has_text=combo["name"])
    expect(hit).to_have_count(1)
    hit.locator("[data-act=quick-add]").click()
    expect(page.locator("#topbar .cart-count")).to_have_text("1")
    assert api("/commerce/cart",token=token)[0]["productId"]==combo["id"]
    nav("gio-hang")
    expect(drawer.get_by_text(combo["name"],exact=True)).to_be_visible()
    drawer.get_by_role("button",name=re.compile("^Tăng ")).click()
    expect(drawer.locator("output").first).to_have_text("2")
    assert api("/commerce/cart",token=token)[0]["quantity"]==2
    expect(drawer.locator(".cart-line .combo-photo img").first).to_be_visible()
    page.wait_for_function('Array.from(document.querySelectorAll("#drawer .cart-line .combo-photo img")).every(i=>i.complete && i.naturalWidth>0 && i.getBoundingClientRect().width>0)')
    save("cart")
    drawer.get_by_role("button",name="Tiếp tục",exact=True).click()
    expect(drawer.get_by_label("Người nhận")).to_have_value("Khách V43")
    save("delivery")
    drawer.get_by_role("button",name="Đến thanh toán").click()
    expect(drawer.get_by_text("Thanh toán khi nhận hàng",exact=True)).to_be_visible()
    drawer.get_by_text("Xem mã khác",exact=True).click()
    drawer.get_by_text("Xem mã hiện có",exact=True).click()
    drawer.get_by_role("button",name="Áp dụng "+code,exact=True).click()
    expect(drawer.get_by_role("button",name="Gỡ mã "+code,exact=True)).to_be_visible()
    save("payment")
    summary=drawer.get_by_role("region",name="Đơn của bạn",exact=True)
    toggle=summary.locator(".order-toggle")
    if toggle.count():
        toggle.click()
    line=summary.locator(".purchase-summary-item")
    expect(line.first.locator("img").first).to_be_visible()
    line.first.locator("img").evaluate_all("images=>Promise.all(images.map(i=>i.decode()))")
    expect(line.first.locator("img")).to_have_count(len(combo["comboItems"]))
    line.first.scroll_into_view_if_needed()
    save("payment-thumbnails")
    drawer.get_by_role("button",name="Xác nhận đặt hàng",exact=True).click()
    expect(drawer.get_by_role("heading",name="Đã tạo đơn hàng",exact=True)).to_be_visible()
    order=api("/commerce/orders",token=token)[0]
    assert order["promotionCode"]==code and order["discount"]==1000 and order["combos"][0]["quantity"]==2
    assert api("/commerce/cart",token=token)==[]
    api("/admin/orders/"+order["id"],"PATCH",{"status":"confirmed"},staff)
    nav("don-hang/"+order["id"])
    page.reload()
    expect(drawer.get_by_role("heading",name="Đã xác nhận")).to_be_visible()
    save("order")
    page.goto(root+"/live/login")
    expect(page.get_by_role("heading",name="Đăng nhập",exact=True)).to_be_visible()
    save("login")
    assert not errors,errors
    assert not legacy,legacy
    print(f"PASS native V43 {width}x{height}: registration, profile, addresses, vouchers, combo cart, COD, order status; no legacy bundle")
