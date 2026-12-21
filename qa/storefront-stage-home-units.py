"""Exercise the V2/V3 homepage handoff and exact-unit quick-add against a local test DB."""
import json
import os
from pathlib import Path
import re
from urllib.request import Request, urlopen
from uuid import uuid4

from playwright.sync_api import expect, sync_playwright

assert os.environ.get("DOP_HOME_UNIT_TEST_FIXTURE") == "1"
assert re.fullmatch(r"postgresql://[^@]+@127\.0\.0\.1:\d+/dopmart_qa_[a-z_]+", os.environ["DATABASE_URL"])
api_url = "http://127.0.0.1:3000/api"
targets = {"V2": 5176, "V3": 5178}
shots = Path(os.getenv("DOP_STAGE_HOME_UNIT_SHOTS", "/tmp/dop-stage-home-unit-shots"))
shots.mkdir(parents=True, exist_ok=True)
before = os.getenv("DOP_STAGE_HOME_UNIT_BEFORE") == "1"
# Both homepage curation layouts include this exact 180ml SKU.
sku = "sku-00058"

def api(path, token=None, method="GET", body=None):
    headers = {"Content-Type": "application/json"}
    if token:
        headers["Authorization"] = "Bearer " + token
    request = Request(api_url + path, json.dumps(body).encode() if body is not None else None, headers, method=method)
    with urlopen(request, timeout=12) as response:
        return json.load(response)

def account(name):
    data = {"email": f"stage-unit-{uuid4().hex}@example.test", "password": uuid4().hex}
    api("/customer/register", method="POST", body=dict(data, name=name))
    return api("/customer/login", method="POST", body=data)["token"]

def amount(price):
    return re.compile(f"{price:,}".replace(",", r"[.,\s]"))

def card(page, product_id=sku):
    return page.locator("#new-shelf .v2-stage-card").filter(
        has=page.locator(f".v2-card-stage[href*='id={product_id}']"))

def details(page, unit, *, discounted=False):
    expect(page.locator(".pdp25-prices strong")).to_have_text(amount(unit["price"]))
    expect(page.locator(".pdp25-stage img").first).to_have_attribute("src", re.compile(re.escape(unit["imagePath"])))
    if discounted:
        expect(page.locator(".pdp25-prices del")).to_have_text(amount(unit["oldPrice"]))
    else:
        expect(page.locator(".pdp25-prices del")).to_have_count(0)

def screenshot(page, phase, version, width):
    region = page.locator(".pdp25-hero")
    region.locator(".pdp25-stage img").first.evaluate("i=>i.decode()")
    page.evaluate("()=>document.fonts.ready")
    if width >= 1000:
        region.screenshot(path=shots / f"{version}-{width}-{phase}.png", animations="disabled")
    else:
        page.screenshot(path=shots / f"{version}-{width}-{phase}.png", animations="disabled")

product = api("/products/" + sku)
pack = next(u for u in product["units"] if u["isDefault"])
box = next(u for u in product["units"] if u["multiplier"] == 1)
assert pack["multiplier"] > box["multiplier"] and pack["oldPrice"] > pack["price"] and not box["oldPrice"]
owner, member = account("QA trưởng nhóm"), account("QA thành viên")
cart_path = "/commerce/cart/" + sku

def personal():
    return {row["unitId"]:row["quantity"] for row in api("/commerce/cart", member) if row["productId"] == sku}

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ.get("CHROME", "/usr/bin/chromium"),
        args=["--no-sandbox","--disable-dev-shm-usage","--disable-gpu"])
    errors = []

    def tab(width=1440, token=None, group=None):
        context = browser.new_context(viewport={"width": width, "height": 900 if width > 500 else 844},
            reduced_motion="reduce", has_touch=width < 500, locale="vi-VN")
        if token:
            context.add_init_script(f"localStorage.setItem('dop_customer_access_token', {json.dumps(token)})")
        if group:
            mode = json.dumps({"code":group["inviteCode"],"target":group["inviteCode"],"mode":"group"})
            context.add_init_script(f"localStorage.setItem('dop_group_shopping_v1', {json.dumps(mode)})")
        page = context.new_page()
        page.set_default_timeout(13000)
        page.on("pageerror", lambda error: errors.append(str(error)))
        return page

    for version, port in targets.items():
        base = f"http://127.0.0.1:{port}"
        old_base = f"http://127.0.0.1:{port + 10000}"
        for width in (1440, 390, 320):
            if before and width != 320:
                p = tab(width)
                p.goto(old_base)
                expect(card(p).locator(".v2-card-price strong")).to_have_text(amount(box["price"]))
                card(p).locator(".v2-card-stage").click()
                details(p, pack, discounted=True)
                screenshot(p, "before", version, width)
                p.context.close()
            p = tab(width)
            p.goto(base)
            selected = card(p)
            expect(selected.locator(".v2-card-price strong")).to_have_text(amount(box["price"]))
            expect(selected.locator(".v2-card-price small")).to_have_text(box["name"])
            expect(selected.locator("img").first).to_have_attribute("src", re.compile(re.escape(box["imagePath"])))
            expect(selected.locator(".v2-card-price del")).to_have_count(0)
            expect(p.locator(f"#sale-shelf [href*='id={sku}']")).to_have_count(0)
            expect(selected.locator(".v2-card-stage")).to_have_attribute("href", re.compile(f"homeUnit={box['id']}"))
            if version == "V3":
                expect(selected.locator(".v2-card-name")).to_have_attribute("href", re.compile(f"homeUnit={box['id']}"))
            expect(p.locator("#combo-shelf .v2-card-stage").first).not_to_have_attribute("href", re.compile("homeUnit="))
            assert p.evaluate("document.documentElement.scrollWidth<=innerWidth+2")
            selected.locator(".v2-card-stage").click()
            details(p, box)
            if width != 320:
                screenshot(p, "after", version, width)
            p.reload()
            details(p, box)
            p.get_by_role("radio", name=re.compile(re.escape(pack["name"]))).click()
            details(p, pack, discounted=True)
            p.goto(base + "/product?id=" + sku + "&homeUnit=retired-unit")
            details(p, box)
            p.goto(base + "/product?id=" + sku)
            details(p, pack, discounted=True)
            p.context.close()
        print(f"PASS {version} at 1440 / 390 / 320: exact unit image/price/deep link, reload, no pack-only discount on box.")

        # Reuse the same member across the two design checks but reset only the isolated fixture rows.
        api(cart_path, member, "PUT", {"quantity": 0, "unitId": box["id"]})
        api(cart_path, member, "PUT", {"quantity": 1, "unitId": pack["id"]})
        group = api("/commerce/group-orders", owner, "POST", {"name": "QA quy cách " + version, "durationMinutes": 30})
        group_path = "/commerce/group-orders/" + group["id"]
        api("/commerce/group-orders/join", member, "POST", {"inviteCode": group["inviteCode"]})
        api(group_path + "/items/" + sku, member, "PUT", {"quantity": 1, "unitId": pack["id"]})

        def team():
            mine = next(row for row in api(group_path, member)["members"] if row["isMe"])
            return {row["unitId"]:row["quantity"] for row in mine["items"] if row["productId"] == sku}

        for group_mode in (False, True):
            p = tab(390, member, group if group_mode else None)
            p.goto(base)
            if group_mode:
                expect(p.get_by_test_id("group-shopping-mode")).to_have_text("Đang mua cho nhóm")
            button = card(p).locator(".v2-pick")
            expect(button).to_be_enabled()
            expect(button).not_to_have_attribute("data-in-basket", "true")
            path = group_path + "/items/" + sku if group_mode else cart_path
            with p.expect_response(lambda r:r.request.method == "PUT" and r.url.endswith(path)) as result:
                button.click()
            assert result.value.ok and result.value.request.post_data_json["unitId"] == box["id"]
            expect(button).to_have_attribute("data-in-basket", "true")
            expect(button).to_have_text(re.compile(r"1"))
            assert personal() == {pack["id"]:1, box["id"]:1}
            assert team() == ({pack["id"]:1, box["id"]:1} if group_mode else {pack["id"]:1})
            p.context.close()
        api(group_path + "/cancel", owner, "POST", {})
        print(f"PASS {version}: real API adds the box only in personal and group baskets; existing multipack retained.")
    assert not errors, errors
