"""Native V43 SSE and form geometry against a disposable, real Nest/PostgreSQL stack."""
import json
import os
import re
import time
import uuid
from pathlib import Path
from urllib.request import Request, urlopen

from playwright.sync_api import expect, sync_playwright

assert os.environ.get("DOP_GROUP_PARITY_FIXTURE") == "1", "Disposable localhost fixture only"
BASE = "http://127.0.0.1:5175"
API = "http://127.0.0.1:3000/api"
SHOTS = Path(os.environ.get("V43_GROUP_LAYOUT_SHOTS", "/tmp/dop-v43-group-layout"))
SHOTS.mkdir(parents=True, exist_ok=True)
VIEWPORTS = [(320, 568), (375, 812), (390, 844), (768, 1024), (844, 390), (1440, 900)]
SKU = "sku-07617"


def api(path, token=None, method="GET", body=None):
    headers = {"Content-Type": "application/json"}
    if token:
        headers["Authorization"] = "Bearer " + token
    with urlopen(Request(API + path, headers=headers, method=method,
                         data=json.dumps(body).encode() if body is not None else None), timeout=12) as reply:
        return json.load(reply)


def customer(name):
    user = {"name": name, "email": uuid.uuid4().hex + "@example.test", "password": "test-" + uuid.uuid4().hex}
    api("/customer/register", method="POST", body=user)
    return api("/customer/login", method="POST", body=user)["token"], user


def layout(page, drawer, button, label):
    expect(button).to_be_visible()
    button.scroll_into_view_if_needed()
    info = drawer.evaluate("""(panel, label) => {
      const inside=panel.querySelector('.dialog-content'), footer=panel.querySelector('.dialog-foot');
      const target=[...footer.querySelectorAll('button')].find(el => el.textContent.trim() === label);
      const d=panel.getBoundingClientRect(), c=inside.getBoundingClientRect(), f=footer.getBoundingClientRect();
      const b=target?.getBoundingClientRect(), range=document.createRange();
      if(!b) return {missing:label};
      range.selectNodeContents(target);
      const text=[...range.getClientRects()].filter(r=>r.width>0&&r.height>0);
      const modal=panel.id==='drawer';
      const r=panel.querySelector('[data-drawer-title],#group-page-title').getBoundingClientRect();
      const icon=panel.querySelector('.dialog-head .icon-btn').getBoundingClientRect();
      return {
        contentHeight:c.height, footerHeight:f.height, ctaHeight:b.height,
        separate:c.bottom<=f.top+1, within:f.bottom<=innerHeight+1&&b.bottom<=f.bottom+1&&b.top>=f.top-1,
        titleClear:modal?r.right<=icon.left+1:r.left>=icon.right-1,
        noX:panel.scrollWidth<=panel.clientWidth+1&&inside.scrollWidth<=inside.clientWidth+1&&document.documentElement.scrollWidth<=innerWidth+1,
        gutters:b.left>=d.left+8&&b.right<=d.right-8,
        legible:text.length>0&&text.every(t=>t.left>=b.left+4&&t.right<=b.right-4&&t.top>=b.top+2&&t.bottom<=b.bottom-2),
      };
    }""", label)
    assert info["contentHeight"] >= 70 and info["ctaHeight"] >= 44, info
    assert all(info[k] for k in ("separate", "within", "titleClear", "noX", "gutters", "legible")), info


def check_widths(page, drawer, label, slug):
    for w, h in VIEWPORTS:
        page.set_viewport_size({"width": w, "height": h})
        button = drawer.get_by_role("button", name=label, exact=True)
        layout(page, drawer, button, label)
        if w in (390, 1440):
            review = drawer.locator("details.group-review")
            if review.count() and review.evaluate("e=>e.open") != (w >= 901):
                review.locator("summary").click()
            drawer.locator(".dialog-content").evaluate("e=>e.scrollTop=0")
            page.evaluate("document.fonts.ready")
            page.screenshot(path=str(SHOTS / f"V43-dat-nhom-{slug}-{w}.png"), animations="disabled")


owner_token, owner_user = customer("Trưởng nhóm QA")
member_token, _ = customer("Thành viên QA")

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ["CHROME"], args=["--no-sandbox", "--disable-dev-shm-usage"])
    errors = []
    streams = {}

    def session(token, width, height):
        ctx = browser.new_context(viewport={"width": width, "height": height}, has_touch=width < 900, reduced_motion="reduce")
        ctx.add_init_script("localStorage.setItem('dop_customer_access_token'," + json.dumps(token) + ")")
        # Prove quick changes are delivered by the authenticated stream, not the ordinary interval.
        ctx.add_init_script("""const interval = window.setInterval;
          window.setInterval = (fn,delay,...a)=>interval(fn,[2500,5000].includes(delay)?30000:delay,...a);""")
        page = ctx.new_page()
        page.set_default_timeout(9000)
        page.on("pageerror", lambda error: errors.append(str(error)))
        streams[page] = []
        page.on("response", lambda res: streams[page].append(res.status) if res.url.endswith("/events") else None)
        return page, page.locator("#drawer[open], #v43-group-checkout-page")

    host, hd = session(owner_token, 1440, 900)
    member, md = session(member_token, 390, 844)
    device, dd = session(member_token, 375, 812)
    host.goto(BASE + "/#dat-hang-nhom")
    hd.get_by_label("Tên nhóm / dự án",exact=True).fill("QA realtime group")
    hd.get_by_role("button", name="Tạo nhóm").click()
    expect(host).to_have_url(re.compile("#tham-gia/[A-Za-z0-9_-]+$"))
    room = host.url
    member.goto(room)
    md.get_by_role("button", name="Tham gia nhóm").click()
    expect(hd.get_by_text("Thành viên QA", exact=True)).to_be_visible(timeout=2500)
    with device.expect_response(lambda r: r.url.endswith("/events") and r.ok):
        device.goto(room)
    expect(dd.get_by_role("heading",name="Giỏ hàng của bạn")).to_be_visible()
    expect(hd.get_by_text("Đồng bộ trực tiếp", exact=True)).to_be_visible()
    expect(md.get_by_text("Đồng bộ trực tiếp", exact=True)).to_be_visible()
    # Storefront parity: no in-room picker; the room offers "Tiếp tục mua sắm".
    expect(hd.get_by_label("Chọn sản phẩm")).to_have_count(0)
    desktop_footer = hd.locator(".group-page-actions").evaluate("""node => {
      const total = node.querySelector(".price-row");
      const action = node.querySelector("button");
      const [a,b] = [total,action].map(e=>e.getBoundingClientRect());
      return {sameRow:b.left>a.right && b.top<=a.top+1 && b.bottom>=a.bottom-1,
              total:a.toJSON(), action:b.toJSON(), layout:getComputedStyle(node).display,
              totalFlex:getComputedStyle(total).flex, actionFlex:getComputedStyle(action).flex};
    }""")
    assert desktop_footer["sameRow"], desktop_footer
    keep = hd.get_by_role("button", name="Tiếp tục mua sắm", exact=True)
    keep.focus()
    keep.evaluate("e=>e.dataset.focusProof='kept'")
    md.get_by_role("button", name="Tiếp tục mua sắm", exact=True).click()
    expect(member.get_by_test_id("group-shopping-mode")).to_have_text("Đang mua cho nhóm")
    member.locator("#topbar [data-act=find]:visible").click()
    md.get_by_role("searchbox").fill("Red Bull Extra")
    row = md.locator("#results .row").filter(has=member.get_by_text("Red Bull Extra", exact=True))
    expect(row).to_have_count(1)
    start = time.monotonic()
    with member.expect_response(lambda r: r.request.method == "PUT" and "/items/" + SKU in r.url) as added:
        row.locator("[data-act=quick-add]").click()
    assert added.value.ok, added.value.status
    expect(hd.get_by_text("Red Bull Extra", exact=True)).to_be_visible(timeout=2000)
    expect(dd.get_by_text("Red Bull Extra", exact=True)).to_be_visible(timeout=2000)
    latency = round((time.monotonic()-start)*1000)
    assert all(200 in captures for captures in streams.values()), streams
    expect(keep).to_be_focused()
    expect(keep).to_have_attribute("data-focus-proof", "kept")
    member.keyboard.press("Escape")
    member.locator(".group-mode-signal [data-act=browse-group]").click()
    expect(md.get_by_role("heading", name="Giỏ hàng của bạn")).to_be_visible()
    assert api("/commerce/cart", member_token) == []

    md.get_by_role("button", name="Xác nhận chọn xong").click()
    check_widths(member, md, "Xác nhận chốt", "xac-nhan-phan")
    md.get_by_role("button", name="Quay lại chọn món").click()
    expect(md.get_by_role("button", name="Tiếp tục mua sắm", exact=True)).to_be_visible()
    length_in_room = host.evaluate("history.length")
    # Host confirms first. SSE from the member’s final confirmation advances the host.
    for drawer in (hd, md):
        drawer.get_by_role("button", name="Xác nhận chọn xong").click()
        drawer.get_by_role("button", name="Xác nhận chốt", exact=True).click()
    expect(md.get_by_role("heading", name="Giỏ hàng đã khóa")).to_be_visible(timeout=2000)
    # Another open tab must become read-only when this role confirms or the room locks.
    expect(dd.get_by_role("heading",name="Giỏ hàng đã khóa")).to_be_visible()
    expect(dd.get_by_role("button",name="Tiếp tục mua sắm",exact=True)).to_have_count(0)
    assert api("/commerce/cart", member_token) == []
    assert api("/commerce/group-orders/invite/" + room.rsplit("/", 1)[-1], member_token)["itemCount"] == 1

    # Keeping a distinct personal basket must not affect any group route.
    api("/commerce/cart/sku-03188", owner_token, "PUT", {"quantity": 1})
    personal = api("/commerce/cart", owner_token)
    assert len(personal) == 1 and personal[0]["productId"] == "sku-03188"
    room_code = room.rsplit("/", 1)[-1]
    receiving = BASE + "/#dat-nhom/" + room_code + "/nhan-hang"
    paying = BASE + "/#dat-nhom/" + room_code + "/thanh-toan"
    expect(host).to_have_url(receiving)
    expect(host.get_by_role("main", name="Nhận hàng")).to_be_visible()
    assert host.evaluate("history.length") == length_in_room + 1
    expect(host.locator("#drawer[open]")).to_have_count(0)
    expect(hd.get_by_role("heading", name="Nhận hàng", exact=True)).to_be_visible()
    # A member opening even the owner's checkout URL only sees the locked room.
    device.goto(paying)
    expect(device).to_have_url(room)
    expect(dd.get_by_role("heading", name="Giỏ hàng đã khóa")).to_be_visible()
    expect(dd.get_by_role("button", name="Xác nhận đặt hàng (COD)")).to_have_count(0)
    host.set_viewport_size({"width": 320, "height": 568})
    hd.get_by_role("button", name="Kiểm tra tổng tiền").click()
    recipient = hd.get_by_label("Người nhận", exact=True)
    expect(recipient).to_be_focused()
    expect(recipient).to_have_attribute("aria-invalid", "true")
    recipient.fill("Người nhận thử có họ tên dài và nhiều dấu")
    phone = hd.get_by_label("Số điện thoại")
    expect(phone).to_have_attribute("type", "tel")
    phone.fill("0900000000")
    address = hd.get_by_label("Địa chỉ giao hàng")
    location = "Quầy nhận thử, tầng 15, tòa nhà DOP Mart, khu vực dành riêng cho nhóm"
    address.fill(location)
    hd.locator(".group-voucher summary").click()
    voucher = hd.get_by_label("Mã ưu đãi", exact=True)
    voucher.scroll_into_view_if_needed()
    assert voucher.evaluate("""el => {
      const a=el.getBoundingClientRect(), s=el.closest('.dialog-content').getBoundingClientRect();
      return a.bottom<=s.bottom+1 && a.top>=s.top-1
    }""")
    hd.locator(".group-voucher summary").click()
    check_widths(host, hd, "Kiểm tra tổng tiền", "nhan-hang")
    hd.get_by_role("button", name="Kiểm tra tổng tiền").click()
    expect(hd.get_by_role("heading", name="Thanh toán", exact=True)).to_be_visible()
    check_widths(host, hd, "Xác nhận đặt hàng (COD)", "xac-nhan-cod")
    hd.get_by_role("button", name="Sửa thông tin nhận hàng").click()
    expect(hd.get_by_label("Địa chỉ giao hàng")).to_have_value(location)
    hd.get_by_role("button", name="Kiểm tra tổng tiền").click()
    expect(host).to_have_url(paying)
    host.reload()
    expect(host).to_have_url(receiving)
    expect(hd.get_by_text("Kiểm tra lại thông tin nhận hàng và tổng tiền trước khi thanh toán.")).to_be_visible()
    expect(hd.get_by_role("button", name="Xác nhận đặt hàng (COD)")).to_have_count(0)
    expect(hd.get_by_label("Người nhận", exact=True)).to_have_value("")
    host.go_back()
    expect(host).to_have_url(room)
    expect(host.locator('#v43-group-checkout-page[data-stage=room]')).to_be_visible()
    hd.get_by_role("button", name="Đến nhận hàng", exact=True).click()
    expect(host).to_have_url(receiving)
    hd.get_by_role("button", name="Về giỏ nhóm", exact=True).click()
    expect(host).to_have_url(room)
    expect(host.locator('#v43-group-checkout-page[data-stage=room]')).to_be_visible()
    assert host.evaluate("history.length") == length_in_room + 1
    host.reload()
    expect(host).to_have_url(room)
    expect(hd.get_by_role("button", name="Đến nhận hàng", exact=True)).to_be_visible()
    # A fresh owner entry should go straight to receiving even when the room already locked.
    owner_second, owner_second_ui = session(owner_token, 1440, 900)
    owner_second.goto(room)
    expect(owner_second).to_have_url(receiving)
    expect(owner_second_ui.get_by_role("button", name="Kiểm tra tổng tiền")).to_be_visible()
    # Open a fresh, signed-out browser directly at the room's payment URL.
    # Login (even after reload) returns to group receiving and never sends checkout.
    signed_out = browser.new_page(viewport={"width": 390, "height": 844}, has_touch=True, reduced_motion="reduce")
    signed_out.on("pageerror", lambda error: errors.append(str(error)))
    signed_out.goto(paying)
    expect(signed_out.get_by_role("heading", name="Đăng nhập", exact=True)).to_be_visible()
    signed_out.reload()
    signed_out.locator("#login-email").fill(owner_user["email"])
    signed_out.locator("#login-password").fill(owner_user["password"])
    signed_out.get_by_role("button", name="Đăng nhập", exact=True).click()
    expect(signed_out).to_have_url(receiving)
    expect(signed_out.get_by_role("main", name="Nhận hàng")).to_be_visible()
    expect(signed_out.get_by_role("button", name="Xác nhận đặt hàng (COD)")).to_have_count(0)
    assert api("/commerce/orders", owner_token) == []
    assert api("/commerce/cart", owner_token) == personal
    assert not errors, errors
    print(f"PASS native V43 SSE room + catalog across three browser sessions in {latency} ms; room focus retained; ready/delivery/COD at six sizes; direct member URL denied, reload and Back preserve room scope and personal cart; no order submitted.")
    browser.close()
