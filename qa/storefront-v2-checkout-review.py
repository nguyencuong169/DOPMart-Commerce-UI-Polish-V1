"""Check V2's explicit checkout review, using only the disposable Storefront fixture."""
import json
import os
import re
import uuid
from urllib.request import Request, urlopen
from playwright.sync_api import sync_playwright, expect

assert os.environ.get("DOP_STOREFRONT_DESIGN_FIXTURE") == "1"
BASE = "http://127.0.0.1:5177"
API = "http://127.0.0.1:3000/api"

def api(path, method="GET", data=None, token=None):
    headers={"Content-Type":"application/json"}
    if token: headers["Authorization"]="Bearer "+token
    req=Request(API+path,data=json.dumps(data).encode() if data is not None else None,method=method,headers=headers)
    with urlopen(req,timeout=12) as response: return json.load(response)

def fixture():
    user={"name":"Checkout review QA","email":str(uuid.uuid4())+"@example.test","password":uuid.uuid4().hex}
    api("/customer/register","POST",user)
    token=api("/customer/login","POST",user)["token"]
    api("/commerce/cart/sku-07617","PUT",{"quantity":1,"unitId":"unit-07617-can"},token)
    return token

with sync_playwright() as p:
    b=p.chromium.launch(executable_path=os.environ["CHROME"],args=["--no-sandbox","--disable-dev-shm-usage","--disable-gpu"])
    for width,height in ((1440,900),(390,844),(320,740)):
        token=fixture()
        page=b.new_page(viewport={"width":width,"height":height},reduced_motion="reduce")
        page.add_init_script("localStorage.setItem('dop_customer_access_token',"+json.dumps(token)+")")
        submissions=[]
        page.on("request",lambda r: submissions.append(r.post_data_json) if r.method=="POST" and r.url.endswith("/commerce/checkout") else None)
        page.goto(BASE+"/checkout",wait_until="domcontentloaded")
        after=page.get_by_role("button",name="Kiểm tra đơn hàng",exact=True)
        expect(after).to_be_enabled(timeout=10000)
        page.locator("#chk-name").fill("Checkout review QA")
        expect(page.get_by_role("button",name="Xác nhận đặt hàng",exact=True)).to_have_count(0)
        after.click()
        expect(page.locator("#chk-phone")).to_be_focused()
        assert not submissions
        page.locator("#chk-phone").fill("0900000000")
        page.locator("#chk-street").fill("Phòng QA, tầng 5")
        after.click()
        expect(page.get_by_role("heading",name="Kiểm tra đơn hàng",exact=True)).to_be_focused()
        expect(page.get_by_role("region",name="Kiểm tra đơn hàng")).to_contain_text("Phòng QA, tầng 5")
        assert not submissions and not api("/commerce/orders",token=token)
        page.get_by_role("button",name="Chỉnh sửa thông tin",exact=False).click()
        expect(after).to_be_focused()
        page.locator("#chk-street").fill("Phòng QA, tầng 6")
        after.click()
        expect(page.get_by_role("region",name="Kiểm tra đơn hàng")).to_contain_text("Phòng QA, tầng 6")
        assert not submissions
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+2")
        page.get_by_role("button",name="Xác nhận đặt hàng",exact=True).click()
        expect(page).to_have_url(re.compile(r"/orders\?order=.*created=1"),timeout=15000)
        expect(page.get_by_role("heading",name="Cảm ơn bạn đã mua sắm!")).to_be_visible()
        assert len(submissions)==1 and submissions[0]["address"]=="Phòng QA, tầng 6"
        assert len(api("/commerce/orders",token=token))==1
        page.goto(BASE+"/account?tab=notifications",wait_until="domcontentloaded")
        inbox=page.get_by_role("region",name="Tất cả thông báo",exact=True)
        expect(inbox).to_contain_text("Đã đặt hàng",timeout=10000)
        inbox.get_by_role("button",name="Khuyến mãi",exact=True).click()
        expect(inbox).to_contain_text("Không có thông báo trong mục này")
        inbox.get_by_role("button",name="Đơn hàng",exact=True).click()
        expect(inbox).to_contain_text("Đã đặt hàng")
        inbox.get_by_role("button",name=re.compile("Đánh dấu đã đọc: Đã đặt hàng")).click()
        expect(inbox.get_by_role("button",name=re.compile("Đánh dấu đã đọc: Đã đặt hàng"))).to_have_count(0)
        expect(page.locator(".commerce-notification-trigger")).to_have_attribute("aria-label","Thông báo")
        page.close()
        print(f"PASS V2 {width}px: validates, review/edit makes no order, final click places one COD; inbox filters and read receipt sync")
    login=b.new_page(viewport={"width":390,"height":844})
    login.goto(BASE+"/login?mode=register",wait_until="domcontentloaded")
    modes=login.get_by_role("group",name="Đăng nhập hoặc đăng ký")
    expect(modes.get_by_role("button",name="Đăng ký",exact=True)).to_have_attribute("aria-pressed","true")
    modes.get_by_role("button",name="Đăng nhập",exact=True).click()
    expect(login.get_by_role("heading",name="Chào mừng trở lại")).to_be_visible()
    expect(login.get_by_label("Họ và tên")).to_have_count(0)
    b.close()
