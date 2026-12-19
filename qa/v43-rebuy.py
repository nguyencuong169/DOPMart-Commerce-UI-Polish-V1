"""Rebuy isolation via browser and Nest API. Use only disposable PostgreSQL data."""
import json
import os
import uuid
from pathlib import Path
from urllib.request import Request, urlopen
from playwright.sync_api import sync_playwright, expect

assert os.environ.get("DOP_REBUY_FIXTURE") == "1"
API = "http://127.0.0.1:3000/api"
WEB = "http://127.0.0.1:5175"
shots = Path(os.environ.get("REBUY_SHOTS", "/tmp/rebuy-shots"))
shots.mkdir(parents=True, exist_ok=True)

def request(path, token=None, method="GET", data=None):
    headers = {"Content-Type": "application/json"}
    if token:
        headers["Authorization"] = "Bearer " + token
    body = json.dumps(data).encode() if data is not None else None
    with urlopen(Request(API + path, data=body, headers=headers, method=method), timeout=12) as response:
        return json.load(response)

def account(name):
    details = dict(name=name, email=uuid.uuid4().hex + "@example.test", password="fixture-" + uuid.uuid4().hex)
    request("/customer/register", method="POST", data=details)
    return request("/customer/login", method="POST", data=details)["token"]

def capture(page, name):
    page.evaluate("document.fonts.ready")
    page.screenshot(path=str(shots / name), animations="disabled")

catalog = request("/products")
milk = next(p for p in catalog if p["id"] == "sku-00362")
sku = milk["id"]
base, pack = (next(u for u in milk["units"] if u["multiplier"] == size) for size in (1, 4))
other = next(p for p in catalog if p["id"] == "sku-04990")
individual = next(u for u in other["units"] if u["multiplier"] == 1)
draft = {"recipient":"QA", "phone":"0900000000", "address":"Địa chỉ thử v43", "payment":"cod"}
owner, member = account("Chủ nhóm kiểm thử"), account("Thành viên kiểm thử")
cart_path = "/commerce/cart"
def set_line(product, unit, qty):
    return request(cart_path+"/"+product, owner, "PUT", {"unitId":unit, "quantity":qty})
def checkout(scope, quote, **body):
    return request(scope+"/checkout", owner, "POST", {**draft, **body, "expectedTotal":quote["total"], "reviewToken":quote["reviewToken"], "key":uuid.uuid4().hex})
set_line(sku, base["id"], 1)
set_line(other["id"], individual["id"], 1)
history_quote = request("/commerce/quote", owner, "POST", {})
history = checkout("/commerce", history_quote)
set_line(sku, base["id"], 1)
room = request("/commerce/group-orders", owner, "POST", {"name":"Nhóm kiểm thử mua lại","durationMinutes":30})
group = "/commerce/group-orders/"+room["id"]
request("/commerce/group-orders/join", member, "POST", {"inviteCode":room["inviteCode"]})
assert [(i["productId"],i["unitId"],i["quantity"]) for i in request(group, owner)["items"]] == [(sku,base["id"],1)]
set_line(sku, pack["id"], 1)

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ["CHROME"], args=["--no-sandbox","--disable-dev-shm-usage","--disable-gpu"])
    errors = []
    def start(token, width, height, suffix):
        ctx = browser.new_context(viewport={"width":width,"height":height},has_touch=width<800,reduced_motion="reduce")
        ctx.add_init_script("localStorage.setItem('dop_customer_access_token', "+json.dumps(token)+");"+
            "localStorage.setItem('dop-v43-group-shopping', "+json.dumps(json.dumps({"code":room["inviteCode"],"mode":"group"}))+");")
        page = ctx.new_page()
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.goto(WEB+"/#"+suffix, wait_until="domcontentloaded")
        return page

    owner_path = "don-hang/"+history["id"]
    for width,height in ((320,568),(390,844),(1440,900)):
        page = start(owner,width,height,owner_path)
        drawer = page.locator("#drawer[open]")
        drawer.get_by_role("button",name="Mua lại",exact=True).focus()
        page.keyboard.press("Enter")
        panel = drawer.locator(".rebuy-box")
        expect(drawer.get_by_role("heading",name="Mua lại",exact=True)).to_be_focused()
        expect(drawer.get_by_text("Thanh toán khi nhận hàng",exact=True)).to_have_count(0)
        expect(drawer.get_by_text("Giỏ cá nhân",exact=True)).to_be_visible()
        # Uncheck the second product; its history remains visible without being added.
        panel.get_by_role("checkbox",name=other["name"],exact=False).uncheck()
        expect(drawer.get_by_role("button",name="Thêm món đã chọn")).to_be_enabled()
        assert drawer.evaluate("el=>el.scrollWidth<=el.clientWidth+1")
        assert drawer.get_by_role("button",name="Thêm món đã chọn").evaluate("el=>el.getBoundingClientRect().bottom <= innerHeight")
        if width in (390,1440):
            capture(page, "v43-mua-lai-"+("mobile" if width==390 else "desktop")+".png")
        if width != 1440:

            if width == 320: page.keyboard.press("Escape")
            else: drawer.get_by_role("button",name="Về chi tiết đơn").click()
            expect(drawer.get_by_role("button",name="Mua lại",exact=True)).to_be_focused()
            page.context.close()
            continue
        writes = []
        page.on("request", lambda q: writes.append(q.url) if q.method in ("PUT","POST","PATCH","DELETE") else None)
        drawer.get_by_role("button",name="Thêm món đã chọn").click()
        expect(panel.get_by_role("status")).to_contain_text("Đã thêm 1 phần vào giỏ cá nhân")
        expect(page).to_have_url(WEB+"/#"+owner_path+"/mua-lai")
        assert page.evaluate("JSON.parse(localStorage.getItem('dop-v43-group-shopping')).mode") == "group"
        assert writes == [WEB+"/api/commerce/cart/"+sku], writes
    m = start(member,390,844,"don-hang/"+history["id"])
    expect(m.locator("#drawer[open]").get_by_role("heading",name="Không tìm thấy đơn",exact=True).first).to_be_visible()
    expect(m.locator("#drawer[open]").get_by_text(history["id"],exact=True)).to_have_count(0)
    assert request(group,member)["isMember"]
    expect(m.locator("#drawer[open]").get_by_role("button",name="Mua lại",exact=True)).to_have_count(0)
    assert request("/commerce/orders",member) == []
    # Send a real cart write but lose its response. The UI must stop the batch,
    # not report success, and not retry the write.
    lost = start(owner,390,844,owner_path)
    lost_drawer = lost.locator("#drawer[open]")
    lost_drawer.get_by_role("button",name="Mua lại",exact=True).click()
    lost_panel = lost_drawer.locator(".rebuy-box")
    commit = []
    def lose_after_write(route):
        response = route.fetch()
        assert response.ok
        commit.append(route.request.url)
        route.abort()
    lost_panel.get_by_role("checkbox",name=milk["name"],exact=False).uncheck()
    lost.route("**/commerce/cart/"+other["id"],lose_after_write)
    lost_drawer.get_by_role("button",name="Thêm món đã chọn").click()
    expect(lost_panel.get_by_role("status")).to_contain_text("Chưa xác nhận được")
    expect(lost_drawer.get_by_role("button",name="Thêm món đã chọn")).to_have_count(0)
    assert len(commit) == 1, commit
    stale = start(owner,390,844,owner_path)
    stale_drawer = stale.locator("#drawer[open]")
    stale_drawer.get_by_role("button",name="Mua lại",exact=True).click()
    stale_panel = stale_drawer.locator(".rebuy-box")
    expect(stale_drawer.get_by_role("button",name="Thêm món đã chọn")).to_be_enabled()
    def stale_price(route):
        response = route.fetch()
        products = response.json()
        shown = next(p for p in products if p["id"] == sku)
        next(u for u in shown["units"] if u["id"] == base["id"])["price"] += 500
        route.fulfill(response=response,json=products)
    stale.route("**/api/products",stale_price)
    stale_writes = []
    stale.on("request",lambda req: stale_writes.append(req.url) if req.method == "PUT" else None)
    stale_drawer.get_by_role("button",name="Thêm món đã chọn").click()
    expect(stale_panel.get_by_role("status")).to_contain_text("Kiểm tra lại trước khi thêm")
    assert not stale_writes
    assert not errors, errors
    browser.close()
    assert {r["unitId"]:r["quantity"] for r in request(cart_path,owner)} == {base["id"]:2,pack["id"]:1,individual["id"]:1}
    set_line(other["id"], individual["id"], 0)

def current_cart():
    return {r["unitId"]:r["quantity"] for r in request(cart_path,owner)}
assert current_cart() == {base["id"]:2,pack["id"]:1}
assert [r["id"] for r in request("/commerce/orders",owner)] == [history["id"]]
for user in (owner,member):
    request(group+"/ready",user,"POST",{})
locked = request(group,owner)
assert locked["status"] == "LOCKED"
assert [(i["productId"],i["unitId"],i["quantity"]) for i in locked["items"]] == [(sku,base["id"],1)]
group_quote = request(group+"/quote",owner,"POST",{})
group_order = checkout(group,group_quote)
assert [(i["productId"],i["unitId"],i["quantity"]) for i in group_order.get("items",[])] == [(sku,base["id"],1)]
assert current_cart() == {base["id"]:2,pack["id"]:1}
print("PASS at 320,390,1440: exact line only, keyboard, same mode/URL, member isolation, deliberate COD group, personal lines intact.")
