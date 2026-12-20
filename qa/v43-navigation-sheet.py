"""Menu layout, modal behavior and section continuity against a local read-only API fixture."""
import os
from urllib.parse import urlparse

from playwright.sync_api import expect, sync_playwright

from v43_detail_fixtures import assets, products as catalog, root, shots

products = [
    *[{**product, "units": [dict(unit, oldPrice=18000) if unit["isDefault"] else unit for unit in product["units"]]}
      if product["id"] == "sku-04990" else product for product in catalog],
    {"id": "fixture-combo", "name": "Combo Sữa và Kẹo", "unit": "Combo", "category": "combo",
     "price": 15000, "inventory": {"availableQuantity": 4},
     "comboItems": [{"productId": "sku-00355", "qty": 1}, {"productId": "sku-03188", "qty": 1}]},
]
categories = [{"id": "drinks", "name": "Đồ uống"}, {"id": "candy", "name": "Kẹo"}, {"id": "combo", "name": "Combo"}]
shots.mkdir(parents=True, exist_ok=True)

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ["CHROME"], args=["--no-sandbox", "--disable-dev-shm-usage"])
    for width, height, reduced in [(1440, 900, False), (1024, 640, True), (390, 844, True), (320, 568, True)]:
        mobile = width <= 800
        page = browser.new_page(viewport={"width": width, "height": height}, has_touch=mobile,
                                reduced_motion="reduce" if reduced else "no-preference")
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        def respond(request):
            path = urlparse(request.request.url).path
            result = ({"/api/products": products, "/api/categories": categories,
                       "/api/commerce/profile": {"name": "Tài khoản kiểm thử", "email": "qa@example.invalid"},
                       "/api/customer/login": {"token": "fixture-token"}}).get(path, [])
            request.fulfill(json=result)

        page.route("**/api/**", respond)
        page.route("**/uploads/**", lambda r: r.fulfill(path=assets / urlparse(r.request.url).path.lstrip("/"))
                   if (assets / urlparse(r.request.url).path.lstrip("/")).is_file() else r.fulfill(status=404))
        # Since the app bar, phones also open the menu from the account button.
        opener = page.get_by_role("button", name="Tài khoản và tiện ích", exact=True)
        dialog = page.get_by_role("dialog", name="Menu", exact=True)
        active = dialog.locator(".menu-list [aria-current=page]")

        def open_menu():
            opener.click()
            expect(dialog).to_be_visible()
            expect(dialog.get_by_role("heading", name="Menu", exact=True)).to_be_focused()
            expect(dialog.get_by_role("heading", name="Mua sắm")).to_be_visible()
            expect(dialog.get_by_role("heading", name="Tiện ích")).to_be_visible()
            expect(dialog.get_by_role("heading", name="Cá nhân")).to_be_visible()
            expect(dialog.locator(".menu-brand use")).to_have_attribute("href", "#logo")
            assert dialog.locator(".menu-section").evaluate_all("(els)=>els.map(el=>el.dataset.brandLetter).join('')") == "DOP"
            assert dialog.evaluate("el=>el.scrollWidth<=el.clientWidth")
            assert dialog.locator(".menu-section h3").evaluate_all("""async els => {
              const faces = await document.fonts.load('700 28px "Dancing Script"', els.map(el => el.textContent).join(' '));
              return faces.length > 0 && faces.every(face => face.status === 'loaded')
                && els.every(el => {
                  const title = getComputedStyle(el);
                  const item = getComputedStyle(el.parentElement.querySelector('button'));
                  const line = getComputedStyle(el, '::after');
                  return parseFloat(line.width) >= 60 && parseFloat(line.height) >= 7
                    && line.maskImage !== 'none' && line.backgroundColor !== title.color
                    && title.fontFamily.includes('Dancing Script') && title.textTransform === 'none'
                    && !item.fontFamily.includes('Dancing Script')
                    && parseFloat(title.fontSize) >= 1.7 * parseFloat(item.fontSize);
                });
            }""")

        def close_menu():
            page.keyboard.press("Escape")
            expect(dialog).to_have_count(0)
            expect(opener).to_be_focused()

        page.goto(root + "/#san-pham")
        open_menu()
        expect(active).to_have_attribute("aria-label", "Sản phẩm")
        if mobile:
            assert dialog.evaluate("""el => {
              const list = el.querySelector('.menu-list');
              const [first, second] = list.querySelectorAll('.menu-section');
              const boxes = [...first.querySelectorAll('button')].map(b=>b.getBoundingClientRect());
              return boxes.every(b=>b.height>=50&&b.width>=44)
                && boxes[1].left-boxes[0].right>=11 && boxes[2].top-boxes[0].bottom>=7
                && second.getBoundingClientRect().top-first.getBoundingClientRect().bottom>=21;
            }""")
            last = dialog.get_by_role("button", name="Đăng ký", exact=True)
            last.scroll_into_view_if_needed()
            assert last.evaluate("""b => {
              const footer = b.closest('#drawer').querySelector('.dialog-foot').getBoundingClientRect();
              return b.getBoundingClientRect().bottom <= footer.top;
            }""")
            dialog.locator(".dialog-content").evaluate("el=>el.scrollTop=0")
        if not mobile:
            dialog.evaluate("el=>Promise.all(el.getAnimations().map(a=>a.finished))")
            rect = dialog.bounding_box()
            assert abs(rect["x"] + rect["width"] / 2 - width / 2) <= 1, rect
            assert 0 < height - rect["y"] - rect["height"] <= 24 and rect["width"] < width * .85, rect
            assert dialog.evaluate("el=>getComputedStyle(el.querySelector('.menu-list')).gridTemplateColumns.split(' ').length") == 3
            assert dialog.locator(".menu-section").evaluate_all("""els=>els.every(section=>{
                const mark = getComputedStyle(section,'::before');
                const buttons = [...section.querySelectorAll('button')];
                return mark.backgroundClip === 'text' && mark.webkitTextStrokeWidth === '1px'
                    && mark.pointerEvents === 'none'
                    && buttons.every(button=>button.getBoundingClientRect().height >= 48);
            })""")
            for _ in range(23):
                page.keyboard.press("Tab")
                assert dialog.evaluate("el=>el.contains(document.activeElement)")
            page.mouse.click(width - 7, 100)
            expect(dialog).to_have_count(0)
            expect(opener).to_be_focused()
            open_menu()
        if width in (1440,390):
            page.evaluate("document.fonts.ready")
            page.screenshot(path=str(shots / f"navigation-{width}.png"), animations="disabled")
        close_menu()
        expect(page.locator("#viewport")).to_have_attribute("data-view", "shelf")
        page.goto(root + "/#khuyen-mai")
        expect(page.locator("#stage>.screen:last-child .shop-heading h1")).to_have_text("Khuyến mãi")
        page.locator(".shop-card-link").filter(has_text="Red Bull").first.click()
        expect(page.locator("#stage>.screen:last-child h1")).to_have_text("Red Bull")
        open_menu()
        expect(active).to_have_attribute("aria-label", "Khuyến mãi")
        close_menu()
        page.locator(".return-list-heading").click()
        expect(page.locator("#viewport")).to_have_attribute("data-view","shop")
        page.goto(root + "/#combo")
        page.get_by_text("Combo Sữa và Kẹo", exact=True).first.click()
        expect(page.locator("#viewport")).to_have_attribute("data-view","combo")
        open_menu()
        expect(active).to_have_attribute("aria-label", "Combo")
        close_menu()
        page.locator("#topbar .cart-trigger").click()
        expect(page.locator("#drawer[open]")).to_be_visible()
        expect(page.locator("#drawer[open]")).not_to_have_class("navigation-panel")
        page.keyboard.press("Escape")
        page.goto(root + "/")
        open_menu()
        expect(dialog.get_by_role("button", name="Trang chủ")).to_have_attribute("aria-current", "page")
        expect(dialog.get_by_role("button", name="Thông báo")).to_have_count(0)
        for label in ("Đăng nhập", "Đăng ký"):
            expect(dialog.get_by_role("button", name=label, exact=True)).to_be_visible()
        for label in ("Tài khoản", "Sổ địa chỉ"):
            expect(dialog.get_by_role("button", name=label, exact=True)).to_have_count(0)
        if width in (1440, 390):
            def select(label):
                open_menu()
                dialog.get_by_role("button", name=label, exact=True).click()

            close_menu()
            for slug, label in [("san-pham-moi", "Sản phẩm mới"), ("ban-chay", "Sản phẩm bán chạy"),
                                ("gioi-thieu", "Giới thiệu & Hỏi đáp")]:
                page.goto(root + "/#" + slug)
                expect(page.locator("#stage>.screen:last-child h1")).to_have_text(
                    "Giới thiệu DOP Mart" if slug == "gioi-thieu" else label)
                open_menu()
                expect(active).to_have_attribute("aria-label", label)
                close_menu()

            page.goto(root + "/")
            for label, title in [
                ("Voucher", "Voucher"), ("Đặt hàng nhóm", "Đặt hàng nhóm"),
                ("Rao vặt văn phòng", "Rao vặt văn phòng"),
                ("Gian hàng liên kết", "Gian hàng liên kết"),
                ("Chia sẻ", "Chia sẻ"),
            ]:
                select(label)
                target = page.get_by_role("dialog", name=title, exact=True)
                expect(target).to_be_visible()
                if label == "Rao vặt văn phòng":
                    expect(target.get_by_role("button", name="Đăng tin mới")).to_be_visible()
                if label == "Gian hàng liên kết":
                    expect(target.get_by_role("button", name="Xem Bếp Nhà Mây")).to_be_visible()
                if label == "Chia sẻ":
                    expect(target.get_by_role("textbox", name="Nội dung chia sẻ")).to_have_value(
                        "Trang chủ · DOP Mart\n" + root + "/")
                page.keyboard.press("Escape")
                expect(target).to_have_count(0)
                page.wait_for_function("location.hash === ''")

            select("Tìm món")
            expect(page.locator("#query")).to_be_focused()
            page.keyboard.press("Escape")
            expect(page.locator("#drawer")).to_have_count(0)
            page.goto(root + "/")
            select("Đăng ký")
            expect(page.locator("#viewport")).to_have_attribute("data-view", "register")
            select("Đơn của tôi")
            expect(page.locator("#viewport")).to_have_attribute("data-view", "login")
            page.evaluate("localStorage.setItem('dop_customer_access_token','fixture-token')")
            page.goto(root + "/")
            open_menu()
            for label in ("Đăng nhập", "Đăng ký"):
                expect(dialog.get_by_role("button", name=label, exact=True)).to_have_count(0)
            close_menu()
            for label in ("Tài khoản", "Sổ địa chỉ", "Yêu thích", "Đơn của tôi"):
                select(label)
                target = page.get_by_role("dialog", name=label, exact=True)
                expect(target).to_be_visible()
                if label == "Tài khoản":
                    expect(target.get_by_text("Tài khoản kiểm thử", exact=True)).to_be_visible()
                page.keyboard.press("Escape")
                expect(target).to_have_count(0)
            page.goto(root + "/")
            select("Tài khoản")
            page.get_by_role("button", name="Đăng xuất", exact=True).click()
            expect(page.locator("#drawer")).to_have_count(0)
            open_menu()
            expect(dialog.get_by_role("button", name="Đăng nhập", exact=True)).to_be_visible()
            expect(dialog.get_by_role("button", name="Tài khoản", exact=True)).to_have_count(0)
        assert not errors, errors
        page.close()
        print(f"PASS {width}×{height}: navigation placement, focus, modal close, route selection, modal behavior and session visibility")
