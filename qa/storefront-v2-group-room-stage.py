"""Verify the V2 open-room artboard using only a disposable loopback database."""
import json
import os
import re
import uuid
from datetime import datetime
from pathlib import Path
from urllib.request import Request, urlopen
from playwright.sync_api import sync_playwright, expect

assert os.environ.get("DOP_STOREFRONT_DESIGN_FIXTURE") == "1"
assert re.fullmatch(r"postgresql://[^@]+@127\.0\.0\.1:\d+/dopmart_qa_[a-z_0-9]+", os.environ["DATABASE_URL"])
BASE = "http://127.0.0.1:5178"
API = "http://127.0.0.1:3000/api"
shots = os.environ.get("DOP_V2_ROOM_SHOTS")

def api(path, method="GET", data=None, token=None):
    headers = {"Content-Type": "application/json"}
    if token:
        headers["Authorization"] = "Bearer " + token
    payload = json.dumps(data).encode() if data is not None else None
    with urlopen(Request(API + path, method=method, data=payload, headers=headers), timeout=15) as response:
        return json.load(response)

def account(name):
    profile = {"name": name, "email": uuid.uuid4().hex + "@example.test", "password": uuid.uuid4().hex}
    api("/customer/register", "POST", profile)
    return api("/customer/login", "POST", profile)["token"]

owner, peer, member, other = [account(n) for n in ("Hà", "Quân", "Mai", "Nam")]
room = api("/commerce/group-orders", "POST", {"name": "Team Design · chiều thứ Sáu", "durationMinutes": 30}, owner)
group_path = "/commerce/group-orders/" + room["id"]
route = "/group-order/" + room["inviteCode"]
for token in (peer, member, other):
    api("/commerce/group-orders/join", "POST", {"inviteCode": room["inviteCode"]}, token)
for token, sku, unit in [(owner, "sku-12880", None), (owner, "sku-07617", "unit-07617-can"),
                         (peer, "sku-07617", "unit-07617-pack"), (member, "sku-07617", "unit-07617-can")]:
    api(group_path + "/items/" + sku, "PUT", {"quantity": 1, **({"unitId": unit} if unit else {})}, token)
for token in (owner, peer):
    api(group_path + "/ready", "POST", {}, token)

def new_page(browser, width, height, token, version):
    ctx = browser.new_context(viewport={"width": width, "height": height}, has_touch=width < 600, reduced_motion="reduce")
    ctx.grant_permissions(["clipboard-read", "clipboard-write"], origin=BASE)
    ctx.add_init_script("localStorage.setItem('dop_customer_access_token'," + json.dumps(token) + ")")
    page = ctx.new_page()
    page.goto(BASE + route + "?ui=" + version)
    expect(page.locator("html")).to_have_attribute("data-storefront-design", version)
    return ctx, page

def wait_for_art(page, section):
    page.evaluate("document.fonts.ready")
    section.locator("img").evaluate_all("imgs=>Promise.all(imgs.map(i=>i.decode().catch(()=>{})))")

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ["CHROME"], args=["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu"])
    for width, height, token in ((1440, 900, owner), (390, 844, member), (320, 740, member)):
        ctx, page = new_page(browser, width, height, token, "v2")
        panel = page.locator(".gs-stage-room")
        title = panel.get_by_role("heading", name="Team Design · chiều thứ Sáu")
        expect(title).to_be_visible()
        expect(title).to_have_css("color", "rgb(255, 255, 255)")
        expect(title).to_have_css("font-style", "italic")
        if width == 1440:
            expect(title).to_have_css("font-size", "48px")
        expect(panel.get_by_role("progressbar", name="Thành viên đã sẵn sàng")).to_have_attribute("aria-valuenow", "2")
        expect(panel.get_by_role("progressbar", name="Thành viên đã sẵn sàng")).to_have_attribute("aria-valuemax", "4")
        for selector, color in [(".gs-steps [aria-current]", "rgb(255, 197, 49)"), (".gs-room-clock strong", "rgb(255, 197, 49)")]:
            prop = "background-color" if selector.startswith(".gs-steps") else "color"
            expect(panel.locator(selector)).to_have_css(prop, color)
        assert "radial-gradient" in panel.evaluate("(p)=>getComputedStyle(p,'::before').backgroundImage")
        assert panel.evaluate("(p)=>getComputedStyle(p,'::before').backgroundImage").find("rgb(31, 122, 58)") >= 0
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")
        roster = panel.get_by_test_id("group-cart-panel")
        mine = panel.get_by_role("region", name="Giỏ hàng của bạn")
        total = panel.get_by_role("region", name="Tạm tính cả nhóm")
        expect(total).to_contain_text("94.690đ")
        pos = [x.bounding_box() for x in (roster, panel.locator(".gs-sections > .gs-desk"), total)]
        if width >= 900:
            assert pos[0]["x"] < pos[1]["x"] and abs(pos[0]["width"] - pos[1]["width"]) <= 1
            assert pos[2]["y"] >= max(p["y"] + p["height"] for p in pos[:2])
        else:
            assert pos[1]["y"] < pos[2]["y"] < pos[0]["y"]
            button = mine.get_by_role("button", name="Xác nhận chọn xong")
            expect(button).to_be_enabled()
            rect = button.bounding_box()
            assert rect["height"] >= 44 and rect["y"] + rect["height"] <= height - 52, rect
        link = panel.get_by_label("Link mời", exact=True)
        expected_invite = BASE + route
        expect(link).to_have_value(expected_invite)
        copy = panel.get_by_role("button", name="Sao chép link mời")
        assert copy.bounding_box()["height"] >= 44
        wait_for_art(page, mine)
        if shots:
            Path(shots).mkdir(parents=True, exist_ok=True)
            page.evaluate("window.scrollTo(0,0)")
            page.screenshot(path=f"{shots}/v2-room-{width}.png", animations="disabled")
        copy.click()
        assert page.evaluate("navigator.clipboard.readText()") == expected_invite
        page.locator("#toast").get_by_role("button", name="Đóng thông báo").click()
        expect(page.locator("#toast")).to_have_attribute("aria-hidden","true")
        expect(copy).to_be_visible()
        if token == owner:
            extend = panel.get_by_role("button", name="Gia hạn 30 phút")
            expect(extend).to_be_enabled()
            before = api(group_path, token=owner)["expiresAt"]
            with page.expect_response(lambda r: r.request.method == "POST" and "/extend" in r.url) as request:
                extend.click()
            assert request.value.ok
            after = api(group_path, token=owner)["expiresAt"]
            assert (datetime.fromisoformat(after) - datetime.fromisoformat(before)).total_seconds() == 1800
        else:
            expect(panel.get_by_role("button", name="Gia hạn 30 phút")).to_have_count(0)
        disclosure = panel.get_by_role("button", name="Xem chi tiết của Quân")
        expect(disclosure).to_have_attribute("aria-expanded", "false")
        disclosure.evaluate("(e)=>e.scrollIntoView({block:'center'})")
        disclosure.click(timeout=5000)
        expect(disclosure).to_have_attribute("aria-expanded", "true")
        expect(roster.get_by_text("Lốc 6 lon · SL 1")).to_be_visible()
        if token == owner:
            panel.get_by_role("button", name="Xóa khỏi nhóm", exact=True).click()
            expect(panel.get_by_role("group", name="Xác nhận xóa Quân khỏi nhóm")).to_be_visible()
            panel.get_by_role("button", name="Giữ lại", exact=True).click()
            expect(panel.get_by_role("group", name="Xác nhận xóa Quân khỏi nhóm")).to_have_count(0)
        else:
            expect(panel.get_by_role("button", name="Xóa khỏi nhóm", exact=True)).to_have_count(0)
        ctx.close()
        print(f"PASS room {width}: real 2/4, layout, invite copy, role controls and item disclosure", flush=True)

    ctx, v1 = new_page(browser, 1440, 900, owner, "v1")
    expect(v1.locator(".gs-stage-room")).to_have_count(0)
    expect(v1.get_by_role("heading", name="Giỏ hàng đồng nghiệp")).to_be_visible()
    expect(v1.get_by_test_id("group-cart-panel").get_by_text("Lốc 6 lon · SL 1")).to_be_visible()
    ctx.close()

    member_ctx, member_page = new_page(browser, 390, 844, member, "v2")
    host_ctx, host_page = new_page(browser, 1440, 900, owner, "v2")
    shell_nodes=(".gs-overview",".gs-steps",".gs-roster",".gs-room-summary")
    # The HTML version flag is available before the async open-room contents.
    expect(host_page.locator(".gs-stage-room")).to_be_visible()
    for selector in shell_nodes:
        expect(host_page.locator(selector)).to_have_count(1)
        host_page.evaluate("(k)=>{(window._roomNodes??={})[k]=document.querySelector(k)}", selector)
    original_url=host_page.url
    original_background=host_page.locator(".gs-room-workspace").evaluate("(e)=>getComputedStyle(e,'::before').backgroundImage")
    def same_room():
        assert host_page.url==original_url
        assert host_page.evaluate("Object.entries(window._roomNodes).every(([k,e])=>e===document.querySelector(k))")
        assert host_page.locator(".gs-room-workspace").evaluate("(e)=>getComputedStyle(e,'::before').backgroundImage")==original_background
    def room_capture(step):
        if not shots:
            return
        host_page.evaluate("document.activeElement.blur();window.scrollTo(0,0)")
        host_page.evaluate("document.fonts.ready")
        host_page.screenshot(path=f"{shots}/one-room-{step}.png",animations="disabled",full_page=True)
    room_capture("02-choose")
    ready = member_page.get_by_role("button", name="Xác nhận chọn xong")
    ready.click()
    expect(member_page.get_by_role("group", name="Xác nhận chốt món")).to_be_visible()
    ready.click()
    expect(host_page.get_by_role("progressbar", name="Thành viên đã sẵn sàng")).to_have_attribute("aria-valuenow", "3")
    api(group_path + "/ready", "POST", {}, other)
    expect(host_page.locator("#group-delivery")).to_be_visible()
    expect(host_page.locator(".gs-stage-room")).to_have_count(0)
    same_room()
    expect(host_page.locator(".gs-steps [aria-current]")).to_contain_text("Thanh toán")
    form=host_page.locator("#group-delivery")
    for label,value in (("Người nhận","Hà kiểm thử"),("Số điện thoại","0900000000"),("Địa chỉ giao hàng","Phòng thiết kế, tầng 5")):
        form.get_by_label(label,exact=True).fill(value)
    room_capture("03-delivery")
    host_page.get_by_role("button",name="Kiểm tra tổng tiền",exact=True).press("Enter")
    expect(host_page.get_by_test_id("group-payment-panel")).to_be_visible()
    same_room()
    assert not api("/commerce/orders", token=owner)
    room_capture("03-review")
    host_page.get_by_role("button",name="Xác nhận đặt hàng (COD)",exact=True).press("Enter")
    expect(host_page.locator(".gs-steps [aria-current]")).to_contain_text("Theo dõi đơn",timeout=12000)
    same_room()
    expect(host_page.get_by_test_id("group-order-status")).to_be_visible()
    assert len(api("/commerce/orders",token=owner))==1
    room_capture("04-tracking")
    for c in (member_ctx, host_ctx):
        c.close()
    browser.close()
    print("PASS live room on one URL with the same frame, steps, members and total through ready, delivery, review and one fixture COD", flush=True)
