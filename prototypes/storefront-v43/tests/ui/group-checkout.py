"""Exercise a V43 group across independent host and member browser sessions."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

root=os.getenv("V43_URL","http://127.0.0.1:5175").rstrip("/")+"/"
demo=os.getenv("DOP_GROUP_DEMO")=="1"
base=root+("?demo=1" if demo else "")
photos=os.getenv("GROUP_SHOTS")
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.environ["CHROME"],args=["--no-sandbox","--disable-dev-shm-usage"])
    host,guest=[browser.new_page(viewport={"width":390,"height":844},has_touch=True,reduced_motion="reduce") for _ in range(2)]
    for page in (host,guest):
        page.set_default_timeout(10000)
    hd,gd=[page.locator("#drawer[open]") for page in (host,guest)]
    def act(scope,action):
        scope.locator("[data-act='"+action+"']:visible").first.click()
    def add_one(page):
        act(page.locator(".shelf-grid .shop-card").first,"quick-add")
    def link(drawer):
        return drawer.get_by_role("textbox",name="Liên kết").input_value()
    def shot(page,name):
        if photos:
            page.evaluate("document.fonts.ready")
            page.screenshot(path=str(Path(photos)/f"{name}.png"))
    def open_link(page,url):
        # Navigate as opening a forwarded link, not a programmatic in-app hash change.
        page.goto("about:blank")
        page.goto(url)
    host.goto(base+"#san-pham")
    add_one(host)  # Keep a distinct personal basket in the host's account.
    host.goto(base+"#dat-hang-nhom")
    host.locator("#new-group [name=name]").fill("Bữa xế phòng thiết kế")
    host.locator("#new-group [name=member]").fill("Nguyệt")
    host.locator("#new-group [name=member]").press("Enter")
    expect(host.locator(".team-roster")).to_be_visible()
    act(host,"invite")
    invite=link(hd)
    open_link(guest,invite)
    gd.locator("#join-team input").fill("Minh")
    gd.get_by_role("button",name="Tham gia",exact=True).click()
    act(guest,"shop-group")
    add_one(guest)
    act(guest.locator("#topbar"),"cart")
    expect(gd.get_by_role("heading",name="Phần của tôi",exact=True)).to_be_visible()
    expect(gd.locator(".purchase-steps")).to_have_count(0)
    expect(gd.get_by_text("Trưởng nhóm thanh toán cả đơn")).to_be_visible()
    expect(gd.locator("[data-act=checkout]")).to_have_count(0)
    shot(guest,"01-thanh-vien")
    act(gd,"send-part")
    selected=link(gd)
    guest.keyboard.press("Escape")
    expect(gd).to_have_count(0)
    act(guest.locator("#topbar"),"cart")
    gd.get_by_role("button",name="Xem lại liên kết",exact=True).click()
    assert link(gd)==selected

    open_link(host,selected)
    expect(hd.get_by_role("heading",name="Duyệt lựa chọn",exact=True)).to_be_visible()
    # A pending part alone is not a payable cart and cannot be bypassed.
    open_link(host,base+"#thanh-toan")
    expect(hd.get_by_role("button",name="Duyệt 1 phần",exact=True)).to_be_visible()
    expect(hd.locator("[data-act=confirm-order]")).to_have_count(0)
    shot(host,"02-cho-duyet")
    act(hd,"review-part")
    act(hd,"accept-part")
    reply=link(hd)
    open_link(guest,reply)
    expect(guest.get_by_role("status").filter(has_text="Đã được duyệt")).to_be_visible()

    # A correction stays out of the approved quantity until it is approved.
    act(guest.locator("#topbar"),"cart")
    gd.locator(".qty button").last.click()
    expect(gd.locator(".qty output")).to_have_text("2")
    act(gd,"send-part")
    amended=link(gd)
    assert amended!=selected
    open_link(host,amended)
    expect(hd.get_by_role("button",name="Cập nhật phần",exact=True)).to_be_visible()
    open_link(host,base+"#thanh-toan")
    expect(hd.get_by_role("button",name="Duyệt 1 phần",exact=True)).to_be_visible()
    expect(hd.locator(".qty output")).to_have_text("1")
    act(hd,"review-part")
    act(hd,"decline-part")
    rejected=link(hd)
    open_link(guest,rejected)
    expect(guest.get_by_role("status").filter(has_text="Cần sửa và gửi lại")).to_be_visible()

    open_link(host,base+"#thanh-toan")
    expect(hd.get_by_role("button",name="Khóa giỏ và tiếp tục",exact=True)).to_be_visible()
    expect(hd.locator("[data-act=confirm-order]")).to_have_count(0)
    act(hd,"checkout")
    expect(hd.locator("[aria-current=step]")).to_contain_text("Nhận hàng")
    expect(hd.locator("#checkout [name=name]")).to_have_value("Nguyệt")
    host.go_back()
    expect(hd.get_by_text("Đã khóa chỉnh sửa · Trưởng nhóm đặt toàn bộ")).to_be_visible()
    expect(hd.locator(".qty")).to_have_count(0)
    shot(host,"03-truong-nhom")
    act(hd,"unlock-group-cart")
    expect(hd.locator(".qty")).to_have_count(1)
    act(hd,"checkout")
    hd.locator("#checkout [name=office]").fill("Quầy lễ tân, tầng 5")
    hd.get_by_role("button",name="Đến thanh toán").click()
    expect(hd.locator("[aria-current=step]")).to_contain_text("Thanh toán")
    total=hd.locator(".dialog-foot .grand strong").inner_text()
    shot(host,"04-thanh-toan")
    act(hd,"confirm-order")
    expect(hd.get_by_text("Đã tạo đơn thử",exact=True)).to_be_visible()
    expect(hd.locator(".grand strong")).to_have_text(total)
    act(hd,"orders")
    expect(hd.locator(".history-row")).to_have_count(1)
    expect(hd.locator(".history-row")).to_contain_text("Bữa xế phòng thiết kế")
    host.keyboard.press("Escape")
    expect(hd).to_have_count(0)
    act(host.locator("#topbar"),"cart")
    expect(hd.get_by_role("heading",name="Giỏ hàng",exact=True)).to_be_visible()
    expect(hd.locator(".qty output")).to_have_text("1")
    open_link(host,selected)
    expect(hd.get_by_text("Chưa thể tiếp tục",exact=True)).to_be_visible()
    print("PASS group at 390px: isolated invite/member/reply, pending gate, approval, lock/unlock, single host order, personal cart preserved, old link rejected",flush=True)
