"""V43 page and task-shell geometry. Local fixtures only; never submits an order."""
import json
import os
import re
from datetime import datetime, timedelta, timezone
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright, expect

root = os.getenv("V43_URL", "http://127.0.0.1:5175").rstrip("/")
assert urlparse(root).hostname in ("127.0.0.1", "localhost", "::1")
shots = os.getenv("V43_FULL_BLEED_SHOTS")
surface_checks = []

def bounds(locator):
    return locator.evaluate("""el => {
      const box = el.getBoundingClientRect(), css = getComputedStyle(el)
      return [box.left + parseFloat(css.paddingLeft), box.right - parseFloat(css.paddingRight)]
    }""")

def aligned(locator, edge, width, label):
    actual = bounds(locator)
    if any(abs(a-b) > 1 for a,b in zip(actual, [edge, width-edge])):
        surface_checks.append((width, label, actual, edge))

def solid(locator, width):
    expect(locator).to_be_visible()
    assert locator.evaluate("""el => {
      const rect = el.getBoundingClientRect()
      return Math.abs(rect.left) <= 1 && Math.abs(rect.right - document.documentElement.clientWidth) <= 1
    }"""), (width, locator)
    assert locator.page.evaluate("document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1")

def capture(page, label):
    if shots and page.viewport_size["width"] in (390, 1440) and label in ("home", "about", "cart", "voucher", "group"):
        page.evaluate("document.fonts.ready")
        Path(shots).mkdir(parents=True, exist_ok=True)
        page.screenshot(path=str(Path(shots) / f"{page.viewport_size['width']}-{label}.png"), animations="disabled")

def fixtures(route):
    path = urlparse(route.request.url).path
    if path == "/api/commerce/group-orders/invite/full-bleed-fixture":
        room = {"id": "layout-group", "inviteCode": "full-bleed-fixture", "name": "Nhóm demo",
                "status": "OPEN", "isOwner": False, "isMember": False, "members": [],
                "expiresAt": (datetime.now(timezone.utc) + timedelta(minutes=20)).isoformat()}
        return route.fulfill(json=room)
    data = {
        "/api/commerce/profile": {"name": "Khách Demo", "email": "demo@example.test"},
        "/api/commerce/voucher-catalog": {"signedIn": True, "offers": []},
    }.get(path, [])
    route.fulfill(status=200, content_type="application/json", body=json.dumps(data))

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv("CHROME", "/usr/bin/chromium"),
                                 args=["--no-sandbox", "--disable-dev-shm-usage", "--no-zygote", "--single-process"])
    page = browser.new_page(reduced_motion="reduce")
    page.set_default_timeout(15000)
    page.route(re.compile(re.escape(root) + r"/api(?:/|\?|$)"), fixtures)
    page.add_init_script("localStorage.setItem('dop_customer_access_token','full-bleed-fixture')")
    errors = []
    page.on("pageerror", lambda e: print("PAGE ERROR", e) or errors.append(str(e)))
    for width, height in [(320, 568), (390, 844), (768, 1024), (844, 390), (1440, 900), (1920, 1080)]:
        page.set_viewport_size({"width": width, "height": height})
        stage = page.locator("#stage > .screen:last-child")
        def go(slug, selector, api=False):
            page.goto(f"{root}/?layout-fixture={slug}" + ("" if api else "&demo=1") + "#" + slug)
            page.locator(selector).wait_for(state="attached")
        go("", ".screen.home")
        solid(stage, width)
        solid(page.locator(".home-fold").locator(".hero"), width)
        page.evaluate("""() => {
          const probe = document.createElement('span')
          probe.id = 'edge-probe'
          probe.style.paddingInline = 'var(--page-edge)'
          document.body.appendChild(probe)
        }""")
        edge = page.locator("#edge-probe").evaluate("el => parseFloat(getComputedStyle(el).paddingLeft)")
        capture(page, "home")
        for slug, selector in [
            ("san-pham", ".screen.shelf"), ("khuyen-mai", ".screen.shop"),
            ("combo", ".screen.combo-catalog"), ("combo-4", ".screen.combo-detail"),
            ("mon-8", ".screen.detail:not(.combo-detail)"), ("dat-hang-nhom", ".screen.group"),
        ]:
            go(slug, selector)
            solid(stage, width)
        for slug in ("dang-nhap", "dang-ky"):
            go(slug, ".auth-page .auth-card")
            solid(stage, width)
            assert page.locator(".auth-card").bounding_box()["width"] <= 500
        go("gioi-thieu", ".screen.about .content-heading")
        solid(stage, width)
        aligned(page.locator(".screen.about .content-heading"), edge, width, "About")
        capture(page, "about")
        for slug, label in [("gio-hang","cart"),("don-hang","orders"),("rao-vat","ads"),("gian-hang","stores")]:
            go(slug, "#drawer[open] .dialog-head")
            drawer = page.locator("#drawer[open]")
            solid(drawer, width)
            aligned(drawer.locator(".dialog-head"), edge, width, label)
        for slug, label in [("voucher", "voucher"), ("dat-hang-nhom", "group"), ("lich-su-nhom", "history")]:
            go(slug, ".v43-public-hub .content-heading", api=True)
            solid(stage, width)
            aligned(page.locator(".v43-public-hub .content-heading"), edge, width, label)
            capture(page, label)
        go("tham-gia/full-bleed-fixture", "#v43-group-checkout-page", api=True)
        group = page.locator("#v43-group-checkout-page")
        solid(group, width)
        expect(group.locator(".group-page-header")).to_be_visible()
        aligned(group.locator(".group-page-header"), edge, width, "Group room")
        go("tai-khoan", "#drawer[data-customer][open]", api=True)
        drawer = page.locator("#drawer[data-customer][open]")
        solid(drawer, width)
        aligned(drawer.locator(".dialog-head"), edge, width, "Account")
        go("", ".screen.home")
        page.locator("#topbar [data-act=find]").focus()
        page.keyboard.press("Enter")
        search = page.locator("#drawer.search-drawer[open]")
        expect(search).to_be_visible()
        if width >= 1000:
            assert search.bounding_box()["width"] < width
        page.keyboard.press("Escape")
        expect(search).to_have_count(0)
        assert page.locator("#topbar [data-act=find]").evaluate("el => el === document.activeElement")
        if width in (320, 390, 1440):
            page.locator("#topbar [data-act=find]").click()
            search.get_by_role("searchbox", name="Tìm món").fill("ca phe sua")
            search.locator("#results [data-act=quick-add]:enabled").first.click()
            page.keyboard.press("Escape")
            page.locator("#topbar [data-act=cart]").click()
            cart = page.locator("#drawer[open][data-page=cart]")
            solid(cart, width)
            aligned(cart.locator(".dialog-head"), edge, width, "Populated cart")
            capture(page, "cart")
            cart.get_by_role("button", name="Tiếp tục", exact=True).click()
            checkout = page.locator("#drawer[open][data-page=checkout]")
            solid(checkout, width)
            aligned(checkout.locator(".dialog-head"), edge, width, "Delivery")
            checkout.locator("#checkout [name=name]").fill("Khách Demo")
            checkout.locator("#checkout [name=office]").fill("Tầng 5")
            checkout.get_by_role("button", name="Đến thanh toán").click()
            payment = page.locator("#drawer[open][data-page=payment]")
            solid(payment, width)
            aligned(payment.locator(".dialog-head"), edge, width, "Payment")
            page.keyboard.press("Escape")
            expect(payment).to_have_count(0)
        print(f"Checked V43 {width}×{height}", flush=True)
    assert not (errors or surface_checks), {"page errors": errors, "misaligned": surface_checks}
