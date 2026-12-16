"""Check that V43 headings share the signature without branding product names."""
import os
from urllib.parse import urlparse

from playwright.sync_api import expect, sync_playwright

from v43_detail_fixtures import assets, products, root, shots

categories = [{"id": "drinks", "name": "Đồ uống"}, {"id": "candy", "name": "Kẹo"},
              {"id": "combo", "name": "Combo"}]
catalog = [{**product, "isNew": True} for product in products] + [
    {"id": "fixture-combo", "name": "Combo Sữa và Kẹo", "unit": "Combo", "category": "combo",
     "price": 15000, "inventory": {"availableQuantity": 4},
     "comboItems": [{"productId": "sku-00355", "qty": 1}, {"productId": "sku-03188", "qty": 1}]},
]
catalog[1]["units"] = [dict(unit, oldPrice=18000) if unit["isDefault"] else unit for unit in catalog[1]["units"]]
shots.mkdir(parents=True, exist_ok=True)

def assert_signature(title):
    expect(title).to_be_visible()
    assert title.evaluate("""el => {
        const line = getComputedStyle(el, '::after');
        return line.maskImage !== 'none' && parseFloat(line.width) >= 60 && parseFloat(line.height) >= 7;
    }""")

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ["CHROME"], args=["--no-sandbox", "--disable-dev-shm-usage"])
    for width, height in [(1440, 900), (1024, 640), (390, 844), (320, 568), (844, 390)]:
        page = browser.new_page(viewport={"width": width, "height": height}, reduced_motion="reduce")
        page.route("**/api/**", lambda r: r.fulfill(json={
            "/api/products": catalog, "/api/categories": categories,
        }.get(urlparse(r.request.url).path, [])))
        page.route("**/uploads/**", lambda r: r.fulfill(path=assets / urlparse(r.request.url).path.lstrip("/"))
                   if (assets / urlparse(r.request.url).path.lstrip("/")).is_file() else r.fulfill(status=404))
        for slug, title, filename in [
            ("", ".hero h1", "home"), ("khuyen-mai", ".shop-heading h1", "deals"),
            ("combo", ".shop-heading h1", "combo"), ("dang-nhap", ".content-heading h1", "login"),
            ("dang-ky", ".content-heading h1", "register"), ("gioi-thieu", ".content-heading h1", "about"),
            ("san-pham", ".shelf-heading h1", "shelf"),
        ]:
            page.goto(root + "/" + ("#" + slug if slug else ""))
            target = page.locator("#stage>.screen:last-child " + title)
            assert_signature(target)
            page.evaluate("document.fonts.ready")
            if not slug:
                assert page.locator(".tour-title").evaluate("el=>getComputedStyle(el,'::after').maskImage!=='none'")
                assert page.locator(".hero").evaluate("""el => {
                  const inner = el.querySelector('.hero-actions').getBoundingClientRect();
                  return inner.bottom <= el.getBoundingClientRect().bottom + 1;
                }""")
            if slug == "san-pham":
                # Category changes update text in place. The stroke stays with the title
                # and cannot overlap the filter controls on narrow screens.
                page.goto(root + "/#san-pham?category=drinks")
                expect(target).to_have_text("Đồ uống")
                assert_signature(target)
                assert page.locator(".shelf-heading").evaluate("""el=>{
                    const title = el.querySelector('h1').getBoundingClientRect();
                    const filter = el.querySelector('.shop-filters button').getBoundingClientRect();
                    const overlaps = title.left < filter.right && title.right > filter.left
                        && title.top < filter.bottom && title.bottom > filter.top;
                    return !overlaps && title.top >= el.getBoundingClientRect().top - 1;
                }""")
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")
            if width in (1440, 390) and filename in ("home", "shelf", "combo", "login"):
                page.screenshot(path=str(shots / f"signature-{filename}-{width}.png"), animations="disabled")
        page.locator(".shop-card-link").filter(has_text="Red Bull").first.click()
        detail = page.get_by_role("heading", name="Red Bull", exact=True)
        expect(detail).to_be_visible()
        assert detail.evaluate("el=>getComputedStyle(el,'::after').maskImage==='none'")
        for slug, name in [("gio-hang", "Giỏ hàng"), ("dat-hang-nhom", "Đặt hàng nhóm"), ("voucher", "Voucher")]:
            page.goto(root + "/#" + slug)
            assert_signature(page.get_by_role("dialog", name=name, exact=True).get_by_role("heading", name=name, exact=True))
            page.keyboard.press("Escape")
            expect(page.locator("#drawer")).to_have_count(0)
        print(f"PASS {width}×{height}: page signatures, catalog filter clearance and unchanged product titles")
        page.close()
