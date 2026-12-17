"""Verify the group shortcut with real Storefronts/Nest/Postgres on a disposable DB."""
import json
import os
import re
import uuid
from pathlib import Path
from urllib.request import Request, urlopen
from playwright.sync_api import expect, sync_playwright

assert os.environ.get("DOP_GROUP_PARITY_FIXTURE") == "1"
assert re.fullmatch(r"postgresql://preview@127\.0\.0\.1:\d+/dopmart_qa_v43_ui", os.environ["DATABASE_URL"])
SHOTS = Path(os.environ["OUT"]) / "shots"
SHOTS.mkdir(parents=True, exist_ok=True)
ORIGINS = {"storefront": "http://127.0.0.1:5173", "v43": "http://127.0.0.1:5175"}
HOME = {"storefront": "/", "v43": "/#trang-chu"}
LIST = {"storefront": "/products", "v43": "/#san-pham"}

def stable_id(sku):
    h = 2166136261
    for c in sku.encode():
        h = ((h ^ c) * 16777619) & 0xffffffff
    return h + 1000

DETAIL = {"storefront": "/product?id=sku-04990", "v43": "/#mon-db-" + str(stable_id("sku-04990"))}

def api(path, token=None, method="GET", body=None):
    headers = {"Content-Type": "application/json"}
    if token:
        headers["Authorization"] = "Bearer " + token
    with urlopen(Request("http://127.0.0.1:3000/api" + path, headers=headers, method=method,
                         data=json.dumps(body).encode() if body is not None else None), timeout=15) as response:
        return json.load(response)

def user(name):
    identity = {"name": name, "email": uuid.uuid4().hex + "@example.test", "password": "qa-" + uuid.uuid4().hex}
    api("/customer/register", method="POST", body=identity)
    return api("/customer/login", method="POST", body=identity)["token"]

def room_link(app, group):
    return ORIGINS[app] + ("/group-order/" if app == "storefront" else "/#tham-gia/") + group["inviteCode"]

def capture(page, filename):
    page.evaluate("""async()=>{await document.fonts.ready;await Promise.all([...document.images].filter(i=>{const y=i.getBoundingClientRect().top;return y<innerHeight&&y>=0}).map(i=>Promise.race([i.decode().catch(()=>{}),new Promise(r=>setTimeout(r,600))])))}""")
    page.screenshot(path=str(SHOTS / filename), animations="disabled")

host, peer, picker = user("Minh"), user("Linh"), user("An")
group = api("/commerce/group-orders", host, "POST", {"name": "Bữa xế DOP · Nhóm 3 người", "durationMinutes": 30})
gpath = "/commerce/group-orders/" + group["id"]
for member in (peer, picker):
    api("/commerce/group-orders/join", member, "POST", {"inviteCode": group["inviteCode"]})
for token, skus in ((host, ("sku-07617", "sku-00362")), (peer, ("sku-09943", "sku-05823")), (picker, ("sku-04990", "sku-00355"))):
    for sku in skus:
        api(gpath + "/items/" + sku, token, "PUT", {"quantity": 1})
api(gpath + "/ready", host, "POST")
api("/commerce/cart/sku-03188", picker, "PUT", {"quantity": 1})
assert api(gpath, host)["itemCount"] == 6

with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=os.environ["CHROME"], args=["--no-sandbox", "--disable-dev-shm-usage"])
    errors = []
    def account(token):
        context = browser.new_context(viewport={"width": 1440, "height": 960}, reduced_motion="reduce")
        context.add_init_script("if (!localStorage.getItem('dop_customer_access_token')) localStorage.setItem('dop_customer_access_token'," + json.dumps(token) + ")")
        return context
    context = account(picker)
    pages = {}
    def shortcut(page, app, stage="browse"):
        if app == "storefront" and stage == "home":
            return page.locator(".office-quick-pill--group")
        return page.get_by_test_id("browse-group-shortcut")
    def navigate(page, app, url):
        page.goto(ORIGINS[app] + url[app], wait_until="domcontentloaded")
        page.reload(wait_until="domcontentloaded")
    def badge(page, app):
        return page.locator("#hdr-cart-btn" if app == "storefront" else "#topbar .cart-trigger")
    def assert_one(page, app):
        expect(badge(page, app)).to_have_attribute("aria-label", re.compile("Giỏ hàng, 1"))
    for app in ORIGINS:
        page = context.new_page(); pages[app] = page
        page.set_default_timeout(7500)
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.goto(room_link(app, group), wait_until="domcontentloaded")
        expect(page.get_by_role("heading",name=group["name"])).to_be_visible()
        navigate(page, app, LIST)
        expect(shortcut(page, app)).to_contain_text("1/3 đã chốt")
        assert_one(page, app)
    # No page reload between these server and browser assertions: both active badges must update.
    api(gpath + "/ready", peer, "POST")
    for app, page in pages.items():
        expect(shortcut(page, app)).to_contain_text("2/3 đã chốt", timeout=4500)
        capture(page, f"02-list-{app}.png")
        navigate(page, app, DETAIL)
        expect(page.get_by_role("heading", name="Red Bull", exact=True)).to_be_visible()
        expect(shortcut(page, app)).to_contain_text("2/3 đã chốt")
        assert_one(page, app)
        capture(page, f"03-detail-{app}.png")
        navigate(page, app, HOME)
        home = shortcut(page, app, "home")
        expect(home).to_contain_text("2/3 đã chốt")
        home.scroll_into_view_if_needed()
        capture(page, f"01-home-{app}.png")
        home.click()
        expect(page.get_by_role("heading", name=group["name"])).to_be_visible()
        navigate(page, app, LIST)
        # On narrow screens, full text must still be available to assistive technology.
        page.set_viewport_size({"width": 390, "height": 844})
        label = shortcut(page, app)
        expect(label).to_be_visible()
        expect(label).to_have_accessible_name(re.compile("Giỏ nhóm.*2/3 đã chốt"))
        assert label.evaluate("""e=>{const r=e.getBoundingClientRect(),b=document.querySelector('#topbar .cart-trigger,#hdr-cart-btn')?.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.width>=40&&r.height>=40&&(!b||r.bottom<=b.top||r.top>=b.bottom||r.right<=b.left||r.left>=b.right)}""")
        page.set_viewport_size({"width": 1440, "height": 960})
    assert api(gpath, picker)["itemCount"] == 6
    assert len(api("/commerce/cart", picker)) == 1
    # Clicking the product Add button still modifies only the personal basket.
    page = pages["v43"]
    navigate(page, "v43", {"v43": "/#mon-db-" + str(stable_id("sku-03188"))})
    buy = page.get_by_role("button", name=re.compile("^Thêm vào giỏ"))
    expect(buy).to_be_visible()
    buy.click()
    expect(badge(page,"v43")).to_have_attribute("aria-label", re.compile("Giỏ hàng, 2"))
    assert sum(row["quantity"] for row in api("/commerce/cart", picker)) == 2
    assert api(gpath, picker)["itemCount"] == 6
    api("/commerce/cart/sku-03188", picker, "PUT", {"quantity": 1})
    page = pages["storefront"]
    navigate(page, "storefront", {"storefront":"/product?id=sku-12255"})
    buy = page.get_by_role("button", name="Thêm vào giỏ", exact=True)
    expect(buy).to_be_enabled()
    with page.expect_response(lambda r:r.request.method=="PUT" and "/commerce/cart/sku-12255" in r.url) as write:
        buy.click()
    assert write.value.ok
    expect(badge(page,"storefront")).to_have_attribute("aria-label", re.compile("Giỏ hàng, 2"))
    rows = api("/commerce/cart", picker)
    assert any(row["productId"]=="sku-12255" and row["quantity"]==1 for row in rows), rows
    assert api(gpath, picker)["itemCount"] == 6
    api("/commerce/cart/sku-12255", picker, "PUT", {"quantity": 0})
    # A clean browser won't discover a room it hasn't entered; its original invitation works.
    fresh = account(picker)
    group_b = api("/commerce/group-orders", host, "POST", {"name":"Nhóm B", "durationMinutes": 30})
    for app in ORIGINS:
        fresh_page = fresh.new_page()
        navigate(fresh_page, app, LIST)
        expect(shortcut(fresh_page, app)).to_have_count(0)
        fresh_page.goto(room_link(app, group), wait_until="domcontentloaded")
        expect(fresh_page.get_by_role("heading", name=group["name"])).to_be_visible()
        navigate(fresh_page, app, LIST)
        expect(shortcut(fresh_page, app)).to_contain_text("2/3 đã chốt")
        page = pages[app]
        page.goto(room_link(app, group_b), wait_until="domcontentloaded")
        expect(page.get_by_role("heading", name="Nhóm B")).to_be_visible()
        join = page.get_by_role("button", name="Tham gia nhóm", exact=True)
        if app == "storefront":
            with page.expect_response(lambda r:r.request.method=="POST" and "/group-orders/join" in r.url) as joined:
                join.click()
            assert joined.value.ok
        expected_storage = "dop_group_shopping_v1" if app == "storefront" else "dop-v43-group-shopping"
        page.wait_for_function("([key,code])=>JSON.parse(localStorage.getItem(key)||'null')?.code===code",
                               arg=[expected_storage,group_b["inviteCode"]])
        navigate(page, app, LIST)
        expect(shortcut(page, app)).to_contain_text("0/2 đã chốt")
        shortcut(page, app).click()
        expect(page.get_by_role("heading", name="Nhóm B")).to_be_visible()
    # Lock A; a lead and member see different truthful routes into the same room.
    api(gpath + "/ready", picker, "POST")
    lead_ctx = account(host)
    for app, page in pages.items():
        lead = lead_ctx.new_page()
        for client, status in ((page,"Chờ trưởng nhóm"),(lead,"Tiếp tục nhận hàng")):
            client.goto(room_link(app, group), wait_until="domcontentloaded")
            if client == lead:
                expect(client.get_by_role("heading",name="Nhận hàng",exact=True)).to_be_visible()
            else:
                expect(client.get_by_role("heading",name="Giỏ hàng đã khóa")).to_be_visible()
            navigate(client, app, DETAIL)
            expect(shortcut(client, app)).to_contain_text(status)
            shortcut(client, app).click()
            expect(client.get_by_role("heading",name="Nhận hàng" if client==lead else "Giỏ hàng đã khóa",exact=True)).to_be_visible()
    assert not errors, errors
    assert all(api("/commerce/orders", token) == [] for token in (host,peer,picker))
    print("PASS: realtime 1/3 -> 2/3, browse/reload, private-cart isolation, verified room switching, role-aware locked shortcuts, narrow layout; no orders")
    browser.close()
