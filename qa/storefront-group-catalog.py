"""A/B Storefront 5173 group shopping. Mutates only the approved loopback test fixture."""
import json, os, re, uuid
from pathlib import Path
from urllib.request import Request, urlopen
from playwright.sync_api import expect, sync_playwright

assert os.environ.get("DOP_GROUP_PARITY_FIXTURE") == "1"
assert re.fullmatch(r"postgresql://[^@]+@127\.0\.0\.1:\d+/dopmart_qa_[a-z_]+", os.environ["DATABASE_URL"])
SHOTS = Path(os.getenv("GROUP_CATALOG_SHOTS", "/tmp/storefront-group-fix-qa/shots"))
SHOTS.mkdir(parents=True, exist_ok=True)
BASE = "http://127.0.0.1:5173"
BEFORE = "http://127.0.0.1:5177"
SKU = "sku-00355"

def api(path, token=None, method="GET", body=None):
    headers = {"Content-Type": "application/json"}
    if token:
        headers["Authorization"] = "Bearer " + token
    with urlopen(Request("http://127.0.0.1:3000/api" + path, headers=headers, method=method,
                         data=json.dumps(body).encode() if body is not None else None), timeout=15) as r:
        return json.load(r)

def signup(name):
    identity = {"name": name, "email": uuid.uuid4().hex + "@example.test", "password": uuid.uuid4().hex}
    api("/customer/register", method="POST", body=identity)
    return api("/customer/login", method="POST", body=identity)["token"]

def shot(page, name):
    page.evaluate("""async()=>{await document.fonts.ready;
      await Promise.race([Promise.all([...document.images].filter(i=>i.getBoundingClientRect().top<innerHeight).map(i=>i.decode().catch(()=>{}))),new Promise(r=>setTimeout(r,800))]);
    }""")
    page.screenshot(path=str(SHOTS / (name + ".png")), animations="disabled")

def click(locator):
    expect(locator).to_be_enabled(timeout=10000)
    locator.click()

owner, member = signup("Minh"), signup("Linh")
personal_path = "/commerce/cart/sku-03188"
api(personal_path, member, "PUT", {"quantity": 1})
room = api("/commerce/group-orders", owner, "POST", {"name": "Bữa xế cùng DOP", "durationMinutes": 30})
code = room["inviteCode"]
gp = "/commerce/group-orders/" + room["id"]
api("/commerce/group-orders/join", member, "POST", {"inviteCode": code})
api(gp+"/items/sku-04990", owner, "PUT", {"quantity": 1})
product = api("/products/"+SKU)
name = product["name"]
pack = next(u for u in product["units"] if u["multiplier"] == 4)
single = next(u for u in product["units"] if u["multiplier"] == 1)

def basket(token):
    return [(i["productId"], i.get("unitId",""), i["quantity"]) for i in api("/commerce/cart", token)]

def own(token, sku=SKU):
    mine = next(m for m in api(gp, token)["members"] if m["isMe"])
    return {i["unitId"]: i["quantity"] for i in mine["items"] if i["productId"] == sku}

def sku_write(response):
    return response.request.method == "PUT" and response.url.split("?")[0].endswith("/"+SKU)

def ready(page):
    button = page.get_by_role("button", name="Xác nhận chọn xong", exact=True)
    click(button)
    expect(page.get_by_role("group", name="Xác nhận chốt món")).to_be_visible()
    click(button)

with sync_playwright() as s:
    errors = []
    browser = s.chromium.launch(executable_path=os.environ["CHROME"], args=["--no-sandbox","--disable-dev-shm-usage"])
    def tab(token, viewport=None):
        context = browser.new_context(viewport=viewport or {"width":1440,"height":900}, reduced_motion="reduce",
                                      locale="vi-VN", timezone_id="Asia/Ho_Chi_Minh")
        context.add_init_script("if (!localStorage.getItem('dop_customer_access_token')) localStorage.setItem('dop_customer_access_token'," + json.dumps(token) + ")")
        page = context.new_page()
        page.set_default_timeout(10000)
        page.on("pageerror", lambda error: errors.append(str(error)))
        return page

    p0 = tab(member)
    p0.goto(BEFORE + "/group-order/" + code,wait_until="domcontentloaded")
    expect(p0.get_by_role("link",name="Tiếp tục mua sắm",exact=True)).to_be_visible()
    shot(p0,"01-before-room")
    p0.get_by_role("link",name="Tiếp tục mua sắm",exact=True).click()
    expect(p0.get_by_test_id("browse-group-shortcut")).to_be_visible()
    expect(p0.locator(".cart-add-btn").first).to_be_visible()
    shot(p0,"02-before-list")
    p0.goto(BEFORE + "/product?id=" + SKU,wait_until="domcontentloaded")
    expect(p0.get_by_role("button",name="Mua ngay",exact=True)).to_be_visible()
    shot(p0,"03-before-detail")
    p0.context.close()

    host, peer = tab(owner), tab(member)
    for p in [host,peer]:
        p.goto(BASE + "/group-order/" + code,wait_until="domcontentloaded")
        expect(p.get_by_role("heading",name=room["name"],exact=True)).to_be_visible()
        expect(p.get_by_role("button",name="Chọn món trong cửa hàng",exact=True)).to_be_enabled()
    shot(peer,"01-after-room")
    original_personal = basket(member)
    assert not basket(owner)
    click(peer.get_by_role("button",name="Chọn món trong cửa hàng",exact=True))
    expect(peer).to_have_url(re.compile("/products(?:[?#]|$)"))
    expect(peer.get_by_test_id("group-shopping-mode")).to_have_text("Đang mua cho nhóm")
    expect(peer.locator(".cart-add-btn").first).to_be_visible()
    shot(peer,"02-after-list")

    # Personal cart (including suggestions) resets only the shopping destination.
    peer.goto(BASE + "/cart",wait_until="domcontentloaded")
    expect(peer.get_by_role("heading",name="Giỏ cá nhân",exact=True)).to_be_visible()
    if peer.locator(".product-card").count():
        expect(peer.get_by_role("button",name=re.compile("^Thêm vào giỏ nhóm"))).to_have_count(0)
    click(peer.get_by_role("link",name="Tiếp tục mua sắm",exact=True))
    expect(peer).to_have_url(re.compile("/products(?:[?#]|$)"))
    expect(peer.get_by_test_id("group-shopping-mode")).to_have_count(0)
    expect(peer.get_by_test_id("browse-group-shortcut")).to_be_visible()
    assert not own(member) and basket(member)==original_personal
    shot(peer,"06-after-personal-resume")
    click(peer.get_by_role("button",name="Mua nhóm",exact=True))
    expect(peer.get_by_test_id("group-shopping-mode")).to_have_text("Đang mua cho nhóm")

    search=peer.get_by_role("searchbox",name="Tìm sản phẩm")
    search.fill("TH true MILK")
    search.press("Enter")
    expect(peer).to_have_url(re.compile(r"q=TH"))
    card=peer.locator("article.product-card").filter(has=peer.locator(f'a[href*="{SKU}"]'))
    expect(card).to_have_count(1)
    click(card.get_by_role("button",name=re.compile("^Chọn quy cách cho")))
    picker=peer.get_by_role("dialog",name=re.compile("^Chọn quy cách cho"))
    with peer.expect_response(sku_write) as added:
        click(picker.get_by_role("button",name=re.compile(re.escape(pack["name"]))))
    assert added.value.ok and "/group-orders/" in added.value.url
    assert own(member)=={pack["id"]:1}
    assert basket(member)==original_personal
    expect(host.get_by_test_id("group-cart-panel")).to_contain_text(name)
    expect(host.get_by_test_id("group-cart-panel")).to_contain_text(pack["name"])

    # One non-default row, with no default line: +/- must still update the displayed pack.
    peer.get_by_test_id("browse-group-shortcut").click()
    row=peer.locator(".gs-own-member .gs-line").filter(has_text=pack["name"])
    with peer.expect_response(sku_write) as updated:
        click(row.get_by_role("button",name=re.compile("^Tăng số lượng")))
    assert updated.value.ok and updated.value.request.post_data_json["unitId"]==pack["id"]
    assert own(member)=={pack["id"]:2}
    assert basket(member)==original_personal

    # Product detail works from the same group destination and shows its own quantities.
    peer.goto(BASE+"/product?id="+SKU,wait_until="domcontentloaded")
    cta=peer.get_by_role("button",name="Thêm vào giỏ nhóm",exact=True)
    expect(cta).to_be_enabled()
    expect(peer.get_by_role("button",name="Mua ngay",exact=True)).to_have_count(0)
    shot(peer,"03-after-detail")
    peer.set_viewport_size({"width":390,"height":844})
    expect(cta).to_be_visible()
    expect(peer.get_by_role("button",name="Mua ngay",exact=True)).to_have_count(0)
    assert peer.evaluate("document.documentElement.scrollWidth <= innerWidth+1")
    shot(peer,"03-after-detail-mobile")
    peer.set_viewport_size({"width":1440,"height":900})
    click(peer.get_by_role("radio",name=re.compile(re.escape(single["name"]))).first)
    with peer.expect_response(sku_write) as detail:
        click(cta)
    assert detail.value.ok and detail.value.request.post_data_json["unitId"]==single["id"]
    assert own(member)=={pack["id"]:2,single["id"]:1}
    assert basket(member)==original_personal

    # Leader uses the exact same destination and cannot edit the member's rows.
    click(host.get_by_role("button",name="Chọn món trong cửa hàng",exact=True))
    host.goto(BASE+"/product?id="+SKU,wait_until="domcontentloaded")
    expect(host.get_by_test_id("group-shopping-mode")).to_have_text("Đang mua cho nhóm")
    click(host.get_by_role("radio",name=re.compile(re.escape(single["name"]))).first)
    with host.expect_response(sku_write) as leader_add:
        click(host.get_by_role("button",name="Thêm vào giỏ nhóm",exact=True))
    assert leader_add.value.ok and own(owner)=={single["id"]:1}
    assert not basket(owner)

    peer.goto(BASE + "/group-order/" + code,wait_until="domcontentloaded")
    row=peer.locator(".gs-own-member .gs-line").filter(has_text=pack["name"])
    for desired in [1,0]:
        with peer.expect_response(sku_write) as reduced:
            click(row.get_by_role("button",name=re.compile("^Giảm số lượng")))
        assert reduced.value.ok and reduced.value.request.post_data_json["unitId"]==pack["id"]
        assert own(member).get(pack["id"],0)==desired
    assert own(member)=={single["id"]:1}
    expect(peer.get_by_test_id("group-cart-panel")).to_contain_text(name)
    shot(peer,"04-after-same-room")
    invite=peer.get_by_role("button",name="Mời thành viên",exact=True)
    click(invite)
    expect(invite).to_have_attribute("aria-expanded","true")
    expect(peer.get_by_label("Link mời tham gia nhóm",exact=True)).to_be_visible()
    click(invite)
    expect(peer.get_by_label("Link mời tham gia nhóm",exact=True)).to_be_hidden()
    ready(peer)
    waiting=peer.get_by_text("Bạn đã chốt. Đang chờ các thành viên còn lại.",exact=True)
    expect(waiting).to_be_visible()
    expect(invite).to_be_visible()

    # The group lock arrives while the other tab is still on PDP: no personal fallback.
    host_room=host.context.new_page()
    host_room.goto(BASE + "/group-order/" + code,wait_until="domcontentloaded")
    ready(host_room)
    expect(peer.get_by_role("heading",name="Giỏ hàng đã khóa",exact=True)).to_be_visible()
    expect(waiting).to_have_count(0)
    expect(invite).to_have_count(0)
    expect(host_room.get_by_role("button",name="Mời thành viên",exact=True)).to_have_count(0)
    shot(peer,"07-after-member-locked")
    inactive=host.get_by_test_id("group-shopping-mode")
    expect(inactive).to_have_text("Chưa thể thêm món vào nhóm",timeout=12000)
    expect(host.get_by_role("button",name="Thêm vào giỏ nhóm",exact=True)).to_be_disabled()
    expect(host.get_by_role("button",name="Mua ngay",exact=True)).to_have_count(0)
    host.reload(wait_until="domcontentloaded")
    expect(inactive).to_have_text("Chưa thể thêm món vào nhóm")
    expect(host.get_by_role("button",name="Thêm vào giỏ nhóm",exact=True)).to_be_disabled()
    assert not basket(owner)
    shot(host,"05-after-locked")
    click(host.get_by_role("button",name="Mua cá nhân",exact=True))
    expect(host.get_by_role("button",name="Mua ngay",exact=True)).to_be_enabled()
    with host.expect_response(sku_write) as personal:
        click(host.get_by_role("button",name="Thêm vào giỏ",exact=True))
    assert personal.value.ok and "/commerce/cart/" in personal.value.url
    assert own(owner)=={single["id"]:1}
    assert basket(member)==original_personal

    # Host-only checkout and the observer's live status remain intact.
    for label,value in [("Người nhận","Minh"),("Số điện thoại","0900000000"),("Địa chỉ giao hàng","Quầy lễ tân, tầng 5")]:
        host_room.get_by_label(label,exact=True).fill(value)
    click(host_room.get_by_role("button",name="Kiểm tra tổng tiền",exact=True))
    click(host_room.get_by_role("button",name="Xác nhận đặt hàng (COD)",exact=True))
    for p in (host_room,peer):
        expect(p.get_by_test_id("group-order-status")).to_contain_text("Chờ duyệt",timeout=12000)
        expect(p.get_by_role("button",name="Mời thành viên",exact=True)).to_have_count(0)
    assert len(api("/commerce/orders",owner))==1 and not api("/commerce/orders",member)
    assert not errors, errors
    print("PASS: search, catalog variant, PDP, exact +/- and removal, both roles, reload + lock guard, explicit personal switch, host COD and member realtime")
