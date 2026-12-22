"""Verify the V43 voucher shortcuts on a disposable API/DB and built storefront."""
import json
import os
import re
import uuid
from urllib.request import Request, urlopen
from playwright.sync_api import sync_playwright, expect

assert os.environ.get("DOP_V43_TEMPLATES_FIXTURE") == "1"
API, WEB = "http://127.0.0.1:3000/api", "http://127.0.0.1:5175/"

def req(path, token=None, method="GET", body=None):
    headers = {"Content-Type": "application/json"}
    if token:
        headers["Authorization"] = "Bearer " + token
    with urlopen(Request(API + path, headers=headers, method=method,
                         data=json.dumps(body).encode() if body is not None else None), timeout=20) as result:
        return json.load(result)

user = {"name": "Voucher navigation QA", "email": uuid.uuid4().hex + "@example.test",
        "password": "fixture-" + uuid.uuid4().hex}
req("/customer/register", method="POST", body=user)
token = req("/customer/login", method="POST", body=user)["token"]
req("/commerce/saved-vouchers/DOP10", token, "PUT", {})

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get("CHROME", "/tmp/chromium"),
                                args=["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu"])
    for width, height in [(320, 568), (390, 844), (1440, 900)]:
        context = browser.new_context(viewport={"width": width, "height": height},
                                      has_touch=width < 800, reduced_motion="reduce")
        context.add_init_script("localStorage.setItem('dop_customer_access_token'," + json.dumps(token) + ")")
        page = context.new_page()
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.goto(WEB + "#voucher", wait_until="domcontentloaded")
        root = page.locator("#stage .v43-voucher-page")
        expect(root.get_by_role("heading", name="Voucher", exact=True)).to_be_visible()
        expect(root.locator(".v43-ticket").first).to_be_visible(timeout=20000)
        toolbar = root.get_by_role("group", name="Lối tắt voucher")
        offers = toolbar.get_by_role("link", name="Món giảm giá")
        wallet = toolbar.get_by_role("button", name="Ví voucher")
        expect(offers).to_have_attribute("href", "#khuyen-mai")
        for control in (offers, wallet):
            expect(control).to_be_visible()
            assert control.evaluate("""(el,mobile)=>{
                const r=el.getBoundingClientRect(), s=getComputedStyle(el);
                return r.width>=44 && r.height>=44 && r.left>=0 && r.right<=innerWidth &&
                    parseFloat(s.borderTopWidth)>=1 && s.borderTopStyle==='solid' &&
                    s.backgroundColor!=='rgba(0, 0, 0, 0)' && parseFloat(s.borderRadius)>=22 &&
                    (getComputedStyle(el.querySelector('.ico')).display==='none')===mobile;
            }""", width < 600), (width, control.inner_text())
        page.evaluate("document.fonts.ready")
        assert toolbar.evaluate("""el=>{
            const title=el.closest('header').querySelector('h1').getBoundingClientRect();
            const actions=el.getBoundingClientRect();
            return title.right<=actions.left+1 && el.scrollWidth<=el.clientWidth+1;
        }"""), width
        chips = root.get_by_role("group", name="Trạng thái voucher")
        expect(chips.get_by_role("button")).to_have_count(5)
        assert chips.evaluate("""(el,w)=>{
            const r=el.getBoundingClientRect(), grid=el.closest('.v43-voucher-page').querySelector('.v43-ticket-grid').getBoundingClientRect();
            return el.scrollWidth<=el.clientWidth+1 &&
                [...el.querySelectorAll('button')].every(b=>b.offsetWidth>=44&&b.offsetHeight>=44) &&
                (w>420 || (Math.abs(r.left-grid.left)<1 && Math.abs(r.right-grid.right)<1 && r.height<=46));
        }""", width), width
        assert root.evaluate("(el,w)=>el.scrollWidth<=w+1", width)
        if width >= 800:
            before = offers.evaluate("el=>getComputedStyle(el).backgroundColor")
            offers.hover()
            page.wait_for_timeout(200)
            assert offers.evaluate("el=>getComputedStyle(el).backgroundColor") != before
            page.mouse.move(0, 0)
        # Tab into the first shortcut, then use the visible focus and keyboard.
        page.keyboard.press("Tab")
        for _ in range(40):
            if offers.evaluate("el=>el===document.activeElement"):
                break
            page.keyboard.press("Tab")
        assert offers.evaluate("el=>el===document.activeElement")
        assert offers.evaluate("el=>getComputedStyle(el).outlineStyle==='solid'&&parseFloat(getComputedStyle(el).outlineWidth)>=2")
        page.keyboard.press("Enter")
        expect(page).to_have_url(re.compile(r".*#khuyen-mai$"))
        page.go_back()
        expect(offers).to_be_visible(timeout=12000)
        wallet.click()
        expect(page.locator("#drawer").get_by_role("heading", name="Ví voucher", exact=True)).to_be_visible(timeout=12000)
        expect(page.locator("#drawer .customer-wallet-card")).to_have_count(1)
        page.go_back()
        expect(offers).to_be_visible(timeout=12000)
        chips.get_by_role("button", name="Chưa dùng").click()
        expect(chips.get_by_role("button", name="Chưa dùng")).to_have_attribute("aria-pressed", "true")
        chips.get_by_role("button", name="Tất cả").click()
        expect(chips.get_by_role("button", name="Tất cả")).to_have_attribute("aria-pressed", "true")
        assert not errors, errors
        print(f"{width}×{height}: shortcut appearance, touch size, focus, navigation, Back, filters PASS", flush=True)
        context.close()
    browser.close()
