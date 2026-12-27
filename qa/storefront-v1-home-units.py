"""Real-browser V1 home unit regression, on an explicitly disposable local seed."""
import json
import os
from pathlib import Path
import re
from urllib.request import Request, urlopen
from uuid import uuid4

from playwright.sync_api import expect, sync_playwright

assert os.environ.get("DOP_HOME_UNIT_TEST_FIXTURE") == "1"
assert re.fullmatch(r"postgresql://[^@]+@127\.0\.0\.1:\d+/dopmart_qa_[a-z_]+", os.environ["DATABASE_URL"])
api_base = "http://127.0.0.1:3000/api"
base = "http://127.0.0.1:5173"
before = os.environ.get("DOP_HOME_UNIT_BEFORE")
shots = Path(os.environ.get("DOP_HOME_UNIT_SHOTS", "/tmp/dop-home-unit-shots"))
shots.mkdir(parents=True, exist_ok=True)
sku = "sku-00362"

def api(path, token=None, method="GET", body=None):
    headers = {"Content-Type": "application/json"}
    if token:
        headers["Authorization"] = "Bearer " + token
    request = Request(api_base + path, json.dumps(body).encode() if body is not None else None, headers, method=method)
    with urlopen(request, timeout=10) as response:
        return json.load(response)

def account(name):
    data = {"email": f"home-unit-{uuid4().hex}@example.test", "password": uuid4().hex}
    api("/customer/register", method="POST", body=dict(data, name=name))
    return api("/customer/login", method="POST", body=data)["token"]

product = api("/products/" + sku)
box = next(unit for unit in product["units"] if unit["multiplier"] == 1)
pack = next(unit for unit in product["units"] if unit["isDefault"])
assert pack["multiplier"] > box["multiplier"] and not box["oldPrice"] and pack["oldPrice"] > pack["price"]
owner, member = account("QA trưởng nhóm"), account("QA thành viên")
cart_path = "/commerce/cart/" + sku
api(cart_path, member, "PUT", {"quantity": 1, "unitId": pack["id"]})
group = api("/commerce/group-orders", owner, "POST", {"name": "QA quy cách trang chủ", "durationMinutes": 30})
group_path = "/commerce/group-orders/" + group["id"]
api("/commerce/group-orders/join", member, "POST", {"inviteCode": group["inviteCode"]})
api(group_path + "/items/" + sku, member, "PUT", {"quantity": 1, "unitId": pack["id"]})

def personal():
    return {row["unitId"]:row["quantity"] for row in api("/commerce/cart", member) if row["productId"] == sku}

def team():
    mine = next(row for row in api(group_path, member)["members"] if row["isMe"])
    return {row["unitId"]:row["quantity"] for row in mine["items"] if row["productId"] == sku}

def card(page):
    return page.locator("section[aria-labelledby='new-heading'] article.product-card").filter(
        has=page.locator(f".product-title[href*='{sku}']"))

def shown_price(unit):
    return re.compile(f"{unit['price']:,}".replace(",", r"[.,\s]"))

def shot(page, phase, width):
    selected = card(page)
    selected.scroll_into_view_if_needed()
    if width >= 800:
        shelf = page.locator("section[aria-labelledby='new-heading']")
        shelf.scroll_into_view_if_needed()
        shelf.evaluate("""async section=>{
          await document.fonts.ready;
          const images = [...section.querySelectorAll('img.product-img')];
          images.forEach(image=>image.loading='eager');
          await Promise.race([Promise.allSettled(images.map(img=>img.decode())),
            new Promise(resolve=>setTimeout(resolve,2500))]);
        }""")
        shelf.screenshot(path=shots / f"{phase}-{width}.png", animations="disabled")
    else:
        selected.locator("img.product-img").evaluate("i=>i.decode()")
        page.evaluate("()=>document.fonts.ready")
        selected.screenshot(path=shots / f"{phase}-{width}.png", animations="disabled")

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ.get("CHROME", "/usr/bin/chromium"),
        args=["--no-sandbox","--disable-dev-shm-usage","--disable-gpu"])
    errors = []
    def tab(width=1440, token=None):
        context = browser.new_context(viewport={"width": width, "height": 900 if width > 500 else 844},
            reduced_motion="reduce", has_touch=width < 500, locale="vi-VN")
        if token:
            context.add_init_script(f"localStorage.setItem('dop_customer_access_token', {json.dumps(token)})")
        page = context.new_page()
        page.set_default_timeout(12500)
        page.on("pageerror", lambda e: errors.append(str(e)))
        return page

    for width in (1440, 390, 320):
        if before and width != 320:
            p = tab(width)
            p.goto(before)
            expect(card(p).locator(".price-now")).to_have_text(shown_price(pack))
            shot(p, "before", width)
            p.context.close()
        p = tab(width)
        p.goto(base)
        selected = card(p)
        expect(selected.locator(".price-now")).to_have_text(shown_price(box))
        expect(selected.locator(".commerce-units-tag")).to_have_text(box["name"])
        expect(selected.locator("img.product-img")).to_have_attribute("src", re.compile(re.escape(box["imagePath"])))
        expect(selected.locator(".price-was")).to_have_count(0)
        expect(selected.locator(".cart-add-btn")).not_to_have_attribute("aria-expanded", "false")
        for selector in (".product-title", ".product-media"):
            expect(selected.locator(selector)).to_have_attribute("href", re.compile(f"homeUnit={box['id']}"))
        if width != 320:
            shot(p, "after", width)
        assert p.evaluate("document.documentElement.scrollWidth<=innerWidth+2")
        for control in (".product-title", ".product-media"):
            with p.expect_response(lambda r: r.url.endswith("/api/products/" + sku) and r.ok):
                link = card(p).locator(control)
                if width < 768 and control == ".product-title":
                    # Mobile keeps this canonical link for keyboard/AT, not pointer clicks.
                    link.focus()
                    expect(link).to_be_focused()
                    link.press("Enter")
                else:
                    link.click()
            expect(p.locator(".pdp25-prices strong")).to_have_text(shown_price(box))
            expect(p.locator(".pdp25-prices del")).to_have_count(0)
            expect(p.locator(".pdp211-quick-facts")).to_contain_text(box["name"])
            expect(p.locator(".pdp25-stage img").first).to_have_attribute("src", re.compile(re.escape(box["imagePath"])))
            p.get_by_role("radio", name=re.compile(re.escape(pack["name"]))).click()
            expect(p.locator(".pdp25-prices strong")).to_have_text(shown_price(pack))
            expect(p.locator(".pdp25-prices del")).to_be_visible()
            p.go_back()
        p.context.close()
        print(f"PASS {width}px: card and both links agree; pack remains selectable.")

    p = tab(390)
    p.goto(base)
    deals = p.locator("#sale-shelf")
    # V1 uses one grid; the old view switch was explicitly removed.
    expect(deals.get_by_role("button", name=re.compile("Xem dạng"))).to_have_count(0)
    expect(deals.locator(".product-card .price-was").first).to_be_visible()
    expect(deals.locator(f".product-title[href*='{sku}']")).to_have_count(0)
    p.goto(base + "/product?id=" + sku)
    expect(p.locator(".pdp25-prices strong")).to_have_text(shown_price(pack))
    p.context.close()
    print("PASS pack-only discount stays off the box in the approved single Deals grid; direct detail retains default.")

    p = tab(1440, member)
    p.goto(base)
    add = card(p).locator(".cart-add-btn")
    def put(route, action, quantity):
        with p.expect_response(lambda r: r.request.method == "PUT" and r.url.endswith(route)) as response:
            action()
        assert response.value.ok
        assert response.value.request.post_data_json["unitId"] == box["id"]
        assert response.value.request.post_data_json["quantity"] == quantity

    put(cart_path, add.click, 1)
    expect(card(p).locator(".card-qty-value")).to_have_text("1")
    assert personal() == {pack["id"]:1, box["id"]:1} and team() == {pack["id"]:1}
    put(cart_path, card(p).locator(".card-qty-btn--plus").click, 2)
    assert personal() == {pack["id"]:1, box["id"]:2}
    put(cart_path, card(p).locator(".card-qty-btn").first.click, 1)
    put(cart_path, card(p).locator(".card-qty-btn").first.click, 0)
    assert personal() == {pack["id"]:1}
    p.goto(base + "/group-order/" + group["inviteCode"])
    p.get_by_role("link", name="Tiếp tục mua sắm", exact=True).click()
    expect(p.get_by_test_id("group-shopping-mode")).to_have_text("Đang mua cho nhóm")
    p.goto(base)
    expect(p.get_by_test_id("group-shopping-mode")).to_have_text("Đang mua cho nhóm")
    route = group_path + "/items/" + sku
    put(route, card(p).locator(".cart-add-btn").click, 1)
    expect(card(p).locator(".card-qty-value")).to_have_text("1")
    assert team() == {pack["id"]:1, box["id"]:1} and personal() == {pack["id"]:1}
    put(route, card(p).locator(".card-qty-btn--plus").click, 2)
    assert team() == {pack["id"]:1, box["id"]:2}
    put(route, card(p).locator(".card-qty-btn").first.click, 1)
    put(route, card(p).locator(".card-qty-btn").first.click, 0)
    assert team() == {pack["id"]:1} and personal() == {pack["id"]:1}
    assert not errors, errors
    print("PASS exact box +/- via real API in both baskets; existing packs untouched.")
