"""Account.dc parity and single-item rebuy using only a disposable API/database."""
import json
import os
import re
import uuid
from pathlib import Path
from urllib.parse import urlsplit
from urllib.request import Request, urlopen

from playwright.sync_api import expect, sync_playwright

assert os.environ["DOP_STOREFRONT_DESIGN_FIXTURE"] == "1"
assert re.fullmatch(r"postgresql://[^@]+@127\.0\.0\.1:\d+/dopmart_qa_[a-z0-9_]+", os.environ["DATABASE_URL"])
base = os.environ.get("DOP_STOREFRONT_ORIGIN", "http://127.0.0.1:3000")
assert urlsplit(base).hostname == "127.0.0.1"
api_root = "http://127.0.0.1:3000/api"

def api(path, method="GET", data=None, token=None):
    headers = {"Content-Type": "application/json"}
    if token:
        headers["Authorization"] = "Bearer " + token
    with urlopen(Request(api_root + path, method=method, headers=headers,
                         data=json.dumps(data).encode() if data is not None else None), timeout=15) as reply:
        return json.load(reply)

staff = api("/auth/login", "POST", {"email": os.environ["ADMIN_EMAIL"], "password": os.environ["ADMIN_PASSWORD"]})["accessToken"]
customer = {"name": "Minh thử nghiệm", "email": uuid.uuid4().hex + "@example.test", "password": "Fixture-" + uuid.uuid4().hex}
api("/customer/register", "POST", customer)
owner = api("/customer/login", "POST", customer)["token"]
sku, can, pack = "sku-07617", "unit-07617-can", "unit-07617-pack"
def place(*units):
    for unit in units:
        api("/commerce/cart/" + sku, "PUT", {"unitId": unit, "quantity": 1}, owner)
    keys = [sku + ":" + unit for unit in units]
    quote = api("/commerce/quote", "POST", {"productIds": keys}, owner)
    return api("/commerce/checkout", "POST", {
        "recipient": customer["name"], "phone": "0900000000", "address": "Tầng 5, Test",
        "payment": "cod", "key": uuid.uuid4().hex, "productIds": keys,
        "expectedTotal": quote["total"], "reviewToken": quote["reviewToken"],
    }, owner)

old = place(can, pack)
for state in ("confirmed", "shipping", "completed"):
    api("/admin/orders/" + old["id"], "PATCH", {"status": state}, staff)
place(can)
room = api("/commerce/group-orders", "POST", {"name": "Nhóm thử nghiệm", "durationMinutes": 30}, owner)
room_api = "/commerce/group-orders/" + room["id"]
api(room_api + "/items/" + sku, "PUT", {"unitId": can, "quantity": 1}, owner)
def lines(rows):
    return {(row["productId"], row.get("unitId"), row["quantity"]) for row in rows}

group_items = lines(api(room_api, token=owner)["items"])
assert not api("/commerce/cart", token=owner)

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ["CHROME"], args=["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu"])
    for width, height in ((320, 740), (390, 844), (1440, 900)):
        ctx = browser.new_context(viewport={"width": width, "height": height}, has_touch=width < 600, reduced_motion="reduce")
        ctx.add_init_script("localStorage.setItem('dop_customer_access_token'," + json.dumps(owner) + ")")
        page = ctx.new_page()
        page.goto(base + "/account?ui=v2")
        expect(page.locator("html")).to_have_attribute("data-storefront-design", "v2")
        group = page.locator(".customer26-nav").get_by_role("link", name="Đơn nhóm", exact=True)
        expect(group).to_have_attribute("href", "/group-orders")
        board = page.locator(".v2-account-order-board")
        active = board.locator(".v2-account-active-order")
        expect(active.locator(".v2-account-active-art img")).to_be_visible()
        expect(board.locator(".v2-account-repeat-art > li")).to_have_count(2)
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")
        get_box = lambda locator: locator.evaluate("(e)=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y+scrollY,w:r.width,h:r.height}}")
        left, right = map(get_box, (board.locator("section").first, board.locator("section").last))
        if width == 1440:
            assert left["y"] == right["y"] and left["x"] + left["w"] + 18 <= right["x"]
        else:
            assert left["x"] == right["x"] and left["y"] + left["h"] + 14 <= right["y"]
        if os.environ.get("DOP_V2_ACCOUNT_SHOTS"):
            out = Path(os.environ["DOP_V2_ACCOUNT_SHOTS"])
            out.mkdir(parents=True, exist_ok=True)
            page.screenshot(path=str(out / f"account-{width}.png"), full_page=True, animations="disabled")
        card = board.get_by_role("link", name=re.compile(r"^Mua lại .*Lốc"))
        card.click()
        rebuy = page.locator(".v2-rebuy")
        expect(rebuy.get_by_role("checkbox", name=re.compile("Lốc"))).to_be_checked()
        expect(rebuy.get_by_role("checkbox", name=re.compile("Lon"))).not_to_be_checked()
        expect(rebuy.get_by_role("heading")).to_be_focused()
        assert not api("/commerce/cart", token=owner)
        assert lines(api(room_api, token=owner)["items"]) == group_items
        if width == 1440:
            rebuy.get_by_role("button", name="Thêm món đã chọn").click()
            expect(page).to_have_url(re.compile(r"/cart"))
            assert lines(api("/commerce/cart", token=owner)) == {(sku, pack, 1)}
            assert lines(api(room_api, token=owner)["items"]) == group_items
            page.goto(base + "/account?ui=v2")
            group.click()
            expect(page).to_have_url(re.compile(r"/group-orders"))
            expect(page.locator("#group-orders-view.v2-group-hub").get_by_role("heading", name="Mở đơn cho cả team")).to_be_visible()
            page.goto(base + "/account?ui=v1")
            expect(page.locator("html")).to_have_attribute("data-storefront-design", "v1")
            expect(page.locator(".customer26-nav").get_by_role("link", name="Đơn nhóm", exact=True)).to_have_count(0)
            expect(page.locator(".customer216-repeat-card .purchase-btn")).to_be_visible()
            expect(page.locator(".v2-account-order-board")).to_have_count(0)
        ctx.close()
    browser.close()
print("Account mock passed at 320, 390 and 1440: personal rebuy confirmation, group isolation, real group nav, and V1 baseline.")
