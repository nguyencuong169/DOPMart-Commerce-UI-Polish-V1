"""V43 account, search, combos, order and voucher DB smoke. Use an isolated API/database."""
import json
import os
import re
import uuid
from urllib.error import HTTPError
from urllib.parse import urlparse
from urllib.request import Request, urlopen

from playwright.sync_api import expect, sync_playwright

root = os.getenv("V43_URL", "http://127.0.0.1:5175").rstrip("/")
assert urlparse(root).hostname in ("127.0.0.1", "localhost", "::1"), "Disposable loopback only"
api = root + "/api"
suffix = uuid.uuid4().hex[:10]
mail = f"v43-db-{suffix}@example.test"
other = f"v43-other-{suffix}@example.test"
password = uuid.uuid4().hex
code = f"QA{suffix.upper()}"
who = "Người thử V43"
profile = "Khách kiểm thử V43"
address = "Tầng 5, quầy lễ tân"
edited = "Tầng 6, phòng nhận hàng"
width = int(os.getenv("V43_WIDTH","390"))
height = int(os.getenv("V43_HEIGHT","844"))

def call(path, data=None, token=None, method=None, error=None):
    headers = {"Content-Type": "application/json"}
    if token:
        headers["Authorization"]="Bearer "+token
    try:
        with urlopen(Request(api+path, json.dumps(data).encode() if data is not None else None,
                             headers=headers, method=method), timeout=10) as response:
            assert error is None, (path, error)
            return json.load(response)
    except HTTPError as exc:
        if exc.code!=error:
            raise
        return None

def session(page):
    return page.evaluate("localStorage.getItem('dop_customer_access_token')")

def open_menu(page):
    page.locator("#topbar [data-act=menu]:visible").first.click()
    return page.locator("#drawer[open]")

staff = call("/auth/login", {"email":os.environ["DOP_QA_STAFF_EMAIL"],"password":os.environ["DOP_QA_STAFF_PASSWORD"]})["accessToken"]
call("/admin/promotions/"+code, {"kind":"fixed","value":1000,"minimum":0,"active":True}, staff, "PUT")
assert any(v["code"]==code for v in call("/promotions"))
call("/commerce/saved-vouchers", error=401)
products=call("/products?availableOnly=1")
combo=next(p for p in products if p["category"]=="combo" and len(p["comboItems"])>=2)
assert combo["id"].startswith("combo:")
call("/customer/register", {"name":"Tài khoản đối chiếu","email":other,"password":password})
other_token=call("/customer/login", {"email":other,"password":password})["token"]

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ["CHROME"], args=["--no-sandbox","--disable-dev-shm-usage"])
    errors=[]
    def new_context():
        context=browser.new_context(viewport={"width":width,"height":height},has_touch=width<800,reduced_motion="reduce")
        page=context.new_page()
        page.set_default_timeout(12000)
        page.on("pageerror", lambda error: errors.append(str(error)))
        return page

    page=new_context()
    page.goto(root+"/")
    open_menu(page).get_by_role("button",name="Đăng ký",exact=True).click()
    expect(page).to_have_url(root+"/live/login?mode=register")
    expect(page.get_by_text("Tối thiểu 12 ký tự.")).to_be_visible()
    page.locator("#auth-name").fill(who)
    page.locator("#auth-contact").fill(mail)
    page.locator("#auth-pass").fill(password)
    page.locator(".commerce-auth-submit").click()
    expect(page).to_have_url(re.compile(r"/live/account(?:\?tab=overview)?$"))
    token=session(page)
    assert call("/commerce/profile",token=token)["email"]==mail

    page.goto(root+"/live/account?tab=profile")
    form=page.locator(".customer26-form")
    form.get_by_label("Họ và tên").fill(profile)
    form.get_by_label("Điện thoại").fill("0900000000")
    form.get_by_role("button",name="Lưu thay đổi").click()
    expect(page.get_by_text("Đã lưu thông tin cá nhân.")).to_be_visible()
    page.reload()
    expect(form.get_by_label("Họ và tên")).to_have_value(profile)
    assert call("/commerce/profile",token=token)["phone"]=="0900000000"

    page.goto(root+"/#trang-chu")
    open_menu(page).get_by_role("button",name="Sổ địa chỉ",exact=True).click()
    expect(page).to_have_url(root+"/live/account?tab=addresses")
    page.get_by_role("button",name="Thêm địa chỉ",exact=True).click()
    form.get_by_label("Người nhận").fill(profile)
    form.get_by_label("Điện thoại").fill("0900000000")
    form.get_by_label("Địa chỉ chi tiết").fill(address)
    form.get_by_role("button",name="Lưu địa chỉ").click()
    expect(page.get_by_text(address,exact=True)).to_be_visible()
    page.reload()
    row=page.locator(".customer26-address")
    expect(row).to_contain_text(address)
    row.get_by_role("button",name="Chỉnh sửa",exact=True).click()
    form.get_by_label("Địa chỉ chi tiết").fill(edited)
    form.get_by_role("button",name="Lưu địa chỉ").click()
    expect(row).to_contain_text(edited)
    assert call("/commerce/addresses",token=token)[0]["address"]==edited
    assert call("/commerce/addresses",token=other_token)==[]

    page.goto(root+"/#voucher")
    expect(page).to_have_url(root+"/live/deals#deals-vouchers")
    page.get_by_role("button",name="Lưu mã "+code,exact=True).click()
    expect(page.get_by_role("button",name="Đã lưu "+code,exact=True)).to_be_disabled()
    assert call("/commerce/saved-vouchers",token=token)==[{"promotionCode":code, "status":"available"}]
    call("/commerce/saved-vouchers/"+code,token=token,method="PUT")
    assert call("/commerce/saved-vouchers",token=token)==[{"promotionCode":code, "status":"available"}]
    call("/commerce/saved-vouchers/INVALID-"+code,token=token,method="PUT",error=404)
    assert call("/commerce/saved-vouchers",token=other_token)==[]

    # A separate clean browser signs in, rather than copying rendered state or local storage.
    second=new_context()
    second.goto(root+"/#dang-nhap")
    expect(second).to_have_url(root+"/live/login")
    second.locator("#auth-contact").fill(mail)
    second.locator("#auth-pass").fill(password)
    second.locator(".commerce-auth-submit").click()
    expect(second).to_have_url(re.compile(r"/live/account(?:\?tab=overview)?$"))
    second.goto(root+"/live/account?tab=vouchers")
    expect(second.get_by_role("button",name="Chọn mã "+code,exact=True)).to_be_visible()
    second.goto(root+"/live/account?tab=addresses")
    expect(second.locator(".customer26-address")).to_contain_text(edited)
    second.goto(root+"/#combo")
    expect(second.get_by_role("heading",name=re.compile("Combo",re.I)).first).to_be_visible()

    second.locator("#topbar [data-act=find]").click()
    drawer=second.get_by_role("dialog",name="Tìm món")
    drawer.get_by_role("searchbox").fill(combo["name"])
    match=drawer.locator("#results .row").filter(has=second.get_by_text(combo["name"],exact=True))
    expect(match).to_have_count(1)
    match.locator("[data-act=quick-add]").click()
    expect(second.locator("#topbar .cart-count")).to_have_text("1")
    assert call("/commerce/cart",token=session(second))[0]["productId"]==combo["id"]
    selected=call("/commerce/quote",{"productIds":[combo["id"]]},session(second))
    assert selected["subtotal"]==combo["price"], selected

    second.goto(root+"/live/checkout")
    expect(second.locator("#checkout-view")).to_be_visible()
    apply_saved=second.get_by_role("button",name=re.compile("^"+code+r"\s+Áp dụng$"))
    expect(apply_saved).to_be_visible()
    apply_saved.click()
    expect(second.locator("#checkout-voucher")).to_have_value(code)
    second.locator("#chk-name").fill(profile)
    second.locator("#chk-phone").fill("0900000000")
    second.locator("#chk-street").fill(edited)
    button=second.get_by_role("button",name="Xác nhận đặt hàng",exact=True)
    expect(button).to_be_enabled()
    button.click()
    expect(second).to_have_url(re.compile(r"/live/orders\?"))
    order=call("/commerce/orders",token=token)[0]
    assert order["promotionCode"]==code and order["discount"]==1000 and order["combos"],order
    call("/admin/orders/"+order["id"], {"status":"confirmed"}, staff, "PATCH")
    second.reload()
    expect(second.get_by_text("Đã xác nhận",exact=True).last).to_be_visible()
    assert call("/commerce/orders",token=other_token)==[]
    assert not errors,errors

    # Removing from another browser is reflected after reload, even with a valid prior token.
    second.goto(root+"/live/account?tab=vouchers")
    second.get_by_role("button",name="Bỏ lưu "+code,exact=True).click()
    expect(second.get_by_text("Chưa có mã đã lưu")).to_be_visible()
    page.goto(root+"/live/account?tab=vouchers")
    expect(page.get_by_text("Chưa có mã đã lưu")).to_be_visible()
    page.goto(root+"/live/account?tab=addresses")
    row=page.locator(".customer26-address")
    row.get_by_role("button",name="Xóa",exact=True).click()
    row.get_by_role("button",name="Xác nhận",exact=True).click()
    expect(row).to_have_count(0)
    page.reload()
    expect(page.get_by_text("Chưa lưu địa chỉ nào.")).to_be_visible()
    assert call("/commerce/addresses",token=token)==[]
    page.goto(root+"/#voucher")
    page.get_by_role("button",name="Lưu mã "+code,exact=True).click()
    expect(page.get_by_role("button",name="Đã lưu "+code,exact=True)).to_be_disabled()
    # Switch accounts within the same Vue instance to catch stale wallet data.
    page.evaluate("document.querySelector('#app').__vue_app__.config.globalProperties.$router.push('/login')")
    page.locator("#auth-contact").fill(other)
    page.locator("#auth-pass").fill(password)
    page.locator("#auth-pass").press("Enter")
    expect(page).to_have_url(re.compile(r"/live/account(?:\?tab=overview)?$"))
    page.evaluate("document.querySelector('#app').__vue_app__.config.globalProperties.$router.push('/account?tab=vouchers')")
    expect(page.get_by_text("Chưa có mã đã lưu")).to_be_visible()
    assert call("/commerce/saved-vouchers",token=token)==[{"promotionCode":code, "status":"available"}]
    assert not errors,errors
    print(f"PASS {width}×{height}: UI registration/login, profile and address CRUD across reload, real combo/search, isolated cross-browser voucher wallet, voucher checkout and staff-to-customer order status.")
