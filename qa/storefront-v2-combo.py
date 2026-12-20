"""Combo artboard and shopping regression, disposable Storefront fixture only."""
import json
import os
import re
import uuid
from pathlib import Path
from urllib.parse import parse_qs, urlsplit
from urllib.request import Request, urlopen

from playwright.sync_api import expect, sync_playwright

assert os.environ.get("DOP_STOREFRONT_DESIGN_FIXTURE") == "1"
v1 = os.getenv("DOP_COMBO_V1", "http://127.0.0.1:5173")
v2 = os.getenv("DOP_COMBO_V2", "http://127.0.0.1:5177")
api = os.getenv("DOP_COMBO_API", "http://127.0.0.1:3000") + "/api"
assert all(urlsplit(origin).hostname == "127.0.0.1" for origin in (v1, v2, api))
combo_path = "/products?category=combo"
shots = Path(os.getenv("STOREFRONT_DESIGN_SHOTS", "/tmp/dop-storefront-stage-shots"))
shots.mkdir(parents=True, exist_ok=True)


def req(path, method="GET", body=None, token=None):
    headers = {"Content-Type": "application/json"}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    with urlopen(Request(api + path, data=json.dumps(body).encode() if body else None,
                         method=method, headers=headers), timeout=12) as r:
        return json.load(r)


def init_group_tab(browser, token):
    page = browser.new_page(viewport={"width": 390, "height": 844}, reduced_motion="reduce")
    page.add_init_script("localStorage.setItem('dop_customer_access_token'," + json.dumps(token) + ")")
    return page


with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ["CHROME"],
                                args=["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu"])
    baseline = browser.new_page()
    baseline.goto(v1 + combo_path + "&ui=v1", wait_until="domcontentloaded")
    expect(baseline.locator("#catalog-view .product-grid .commerce-combo-card").first).to_be_visible(timeout=12000)
    expect(baseline.locator(".v2-combo-stage")).to_have_count(0)
    baseline.close()

    for width, height in [(1440, 900), (390, 844), (320, 740)]:
        page = browser.new_page(viewport={"width": width, "height": height}, reduced_motion="reduce")
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.goto(v2 + combo_path + "&ui=v2", wait_until="domcontentloaded")
        stage = page.locator(".v2-combo-stage")
        expect(stage.get_by_role("heading", name="Ghép sẵn, rẻ hơn mua lẻ.")).to_be_visible(timeout=12000)
        expect(stage).to_have_css("background-color", "rgb(31, 122, 58)")
        expect(stage).to_have_css("background-image", "none")
        featured = stage.get_by_role("region", name="Combo nổi bật")
        expect(featured.locator(".commerce223-combo-slot img").first).to_be_visible(timeout=12000)
        combo_id = featured.locator("[data-v2-shelf-sku]").get_attribute("data-v2-shelf-sku")
        name = featured.locator(".product-title").inner_text()
        assert combo_id
        expect(page.locator(f'.product-grid [data-v2-shelf-sku="{combo_id}"]')).to_have_count(0)

        shelf_card = page.locator(".product-grid .commerce-combo-card").first
        expect(shelf_card).to_be_visible(timeout=12000)
        expect(shelf_card).to_have_css("background-image", re.compile(r"linear-gradient\(90deg"))
        expect(shelf_card.locator(".commerce223-combo-slot img").first).to_be_visible()
        caption = shelf_card.locator(".v2-combo-add-caption")
        expect(caption).to_have_text("Thêm combo")
        expect(caption).to_be_visible()
        box = shelf_card.bounding_box()
        action = caption.bounding_box()
        assert action["x"] + action["width"] <= box["x"] + box["width"] + 1
        if width in (390, 1440):
            shelf_card.screenshot(path=shots / f"DOP-Mart-V2-The-Combo-{width}.png", animations="disabled")
        if width != 320:
            page.evaluate("""async()=>{await document.fonts.ready;
                await Promise.allSettled([...document.images].map(i=>{i.loading='eager';return i.decode()}))}""")
            page.screenshot(path=shots / f"DOP-Mart-V2-Combo-{width}.png",
                            full_page=width == 1440, animations="disabled")
        add = featured.get_by_role("button", name=re.compile(r"^Thêm .* vào giỏ hàng|^Thêm .* vào giỏ$"))
        add.click()
        expect(featured.locator(".card-qty-value")).to_have_text("1")
        page.goto(v2 + "/cart", wait_until="domcontentloaded")
        expect(page.locator(".cart25-row").filter(has_text=name)).to_be_visible(timeout=12000)

        page.goto(v2 + combo_path + "&ui=v2", wait_until="domcontentloaded")
        toolbar = page.locator(".v2-catalog-viewbar")
        filter_button = toolbar.get_by_role("button", name="Bộ lọc")
        panel = page.locator("#catalog-filter-panel")
        facet_bar = toolbar.get_by_role("group", name="Lọc combo theo thành phần")
        mobile = width < 768
        if mobile:
            expect(facet_bar).to_have_count(0)
            expect(toolbar.get_by_role("button")).to_have_count(1)
            filter_button.click()
            expect(page.get_by_role("dialog", name="Bộ lọc combo")).to_be_visible()
            ingredient = panel.get_by_role("button", name=re.compile("^Thành phần combo:"))
            ingredient.click()
            options = panel.get_by_role("listbox", name="Thành phần combo").get_by_role("option")
            expect(options.nth(1)).to_be_visible()
            option_name = options.nth(1).inner_text()
            options.nth(1).click()
            expect(ingredient).to_contain_text(option_name)
        else:
            facet = facet_bar.get_by_role("button").nth(1)
            facet.click(timeout=12000)
            expect(facet).to_have_attribute("aria-pressed", "true")
        expect(featured).to_have_count(0)
        selected = parse_qs(urlsplit(page.url).query)["comboWith"][0]
        assert selected
        page.reload(wait_until="domcontentloaded")
        expect(toolbar.get_by_role("group", name="Lọc nhanh")).to_have_count(0)
        expect(panel).to_be_hidden()
        if mobile:
            filter_button.click()
            expect(ingredient).to_contain_text(option_name)
            expect(panel.get_by_role("button", name=re.compile("^Danh mục:"))).to_contain_text("Combo")
        else:
            expect(facet).to_have_attribute("aria-pressed", "true", timeout=12000)
            assert abs(facet.bounding_box()["y"] - filter_button.bounding_box()["y"]) <= 4
            assert toolbar.bounding_box()["height"] < 60
            filter_button.click()
        expect(panel).to_be_visible()
        panel.get_by_role("group", name="Kiểu xem").get_by_role("button", name="Danh sách").click()
        expect(page.locator("#catalog-view")).to_have_attribute("data-view", "list")
        panel.get_by_role("button", name=re.compile(r"^Sắp xếp:")).click()
        panel.get_by_role("option", name="Giá thấp đến cao").click()
        expect(page).to_have_url(re.compile(r"sort=price-asc"))
        page.keyboard.press("Escape")
        expect(filter_button).to_be_focused()
        expect(panel).to_be_hidden()
        expect(page.locator(".product-grid .commerce-combo-card").first).to_be_visible()
        assert parse_qs(urlsplit(page.url).query)["comboWith"] == [selected]
        assert page.evaluate("()=>document.documentElement.scrollWidth<=innerWidth+2")
        assert not errors, errors
        page.close()

    account = {"email": uuid.uuid4().hex + "@example.test", "password": "fixture-" + uuid.uuid4().hex, "name": "QA Combo V2"}
    req("/customer/register", "POST", account)
    token = req("/customer/login", "POST", account)["token"]
    room = req("/commerce/group-orders", "POST", {"name": "QA Combo", "durationMinutes": 30}, token)
    page = init_group_tab(browser, token)
    page.goto(v2 + "/group-order/" + room["inviteCode"] + "?ui=v2", wait_until="domcontentloaded")
    page.get_by_role("link", name="Tiếp tục mua sắm", exact=True).click(timeout=12000)
    expect(page.get_by_test_id("group-shopping-mode")).to_have_text("Đang mua cho nhóm")
    page.goto(v2 + combo_path + "&ui=v2", wait_until="domcontentloaded")
    stage = page.get_by_role("region", name="Combo nổi bật")
    with page.expect_response(lambda r: r.request.method == "PUT" and "/group-orders/" in r.url) as result:
        stage.get_by_role("button", name=re.compile(r"^Thêm .* giỏ nhóm")).click(timeout=12000)
    assert result.value.ok, result.value.text()
    assert not req("/commerce/cart", token=token)
    browser.close()

print("PASS V2 Combo: green stage, 320/390/1440, canonical facets and URL, sorting/list, guest/group cart; V1 unchanged")
