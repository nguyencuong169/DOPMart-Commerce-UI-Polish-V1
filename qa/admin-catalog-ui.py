"""Product list/detail/editor smoke on a seeded disposable Admin/API.
Use fixture environment from qa/admin-product-xlsx.py and an isolated PRODUCT_IMAGES_ROOT.
"""
import os
import re
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

assert os.environ.get("DOP_DISPOSABLE_XLSX_QA") == "1"
assert re.fullmatch(r"postgresql://[^@]+@127\.0\.0\.1:\d+/dopmart_qa_[a-z_]+", os.environ["DATABASE_URL"])
assert os.environ["PRODUCT_IMAGES_ROOT"].startswith("/tmp/dopmart-product-image-qa.")
BASE = "http://127.0.0.1:5174"
API = "http://127.0.0.1:3000/api"
NAME = "QA form sản phẩm " + os.urandom(3).hex()

with sync_playwright() as runner:
    browser = runner.chromium.launch(executable_path=os.environ["CHROME"], args=["--no-sandbox"])
    page = browser.new_page(viewport={"width": 1440, "height": 900})
    page.set_default_timeout(9000)
    page.goto(BASE + "/login")
    page.locator('input[type=email]').fill(os.environ["DOP_QA_STAFF_EMAIL"])
    page.locator('input[type=password]').fill(os.environ["DOP_QA_STAFF_PASSWORD"])
    page.locator('button[type=submit]').click()
    page.wait_for_url(BASE + "/")
    token = page.evaluate("localStorage.dopmart_access")
    page.goto(BASE + "/products")
    rows = page.locator(".catalog-product-row:visible, .m-prod-card:visible")
    expect(rows.first).to_be_visible()

    def visible_row(query):
        page.locator("input.pos-search:visible").fill(query)
        row = rows.filter(has_text=query)
        expect(row).to_have_count(1)
        return row

    def close(locator):
        page.keyboard.press("Escape")
        expect(locator).to_have_count(0)

    def product(sku=None):
        response = page.request.get(API + "/admin/products", headers={"Authorization": "Bearer " + token})
        assert response.ok, response.text()
        match = [r for r in response.json() if r["id"] == sku] if sku else [r for r in response.json() if r["name"] == NAME]
        assert len(match) == 1
        return match[0]

    form = page.locator("#rpFormView")
    detail = page.locator("#rpDetailView")
    for width,height in [(1440,900),(768,1024),(375,812),(320,568)]:
        page.set_viewport_size({"width":width,"height":height})
        row = visible_row("sku-04990")
        entry = row.locator(".prod-open")
        entry.focus()
        page.keyboard.press("Enter")
        expect(detail.get_by_role("heading",name="Quy cách bán")).to_be_visible()
        expect(detail.get_by_text("Lốc 6 lon",exact=True)).to_be_visible()
        stock = detail.get_by_role("region",name=re.compile("^Tồn kho"))
        for label in ["Khả dụng", "Tồn vật lý", "Đang giữ", "Định mức"]:
            expect(stock.get_by_text(label,exact=True)).to_be_visible()
        panel = page.get_by_role("dialog")
        assert panel.locator(".pos-panel-foot button.pos-btn--primary").count() == 1
        close(detail)
        expect(entry).to_be_focused()
        row.locator(".prod-open").click()
        panel.get_by_role("button",name="Chỉnh sửa SKU",exact=True).click()
        expect(form).to_be_visible()
        expect(form.locator("#product-stock")).not_to_be_editable()
        expect(form.locator("#product-price")).to_be_editable()
        assert form.evaluate("(e) => e.scrollWidth <= e.clientWidth")
        footer = panel.get_by_role("button",name="Lưu sản phẩm",exact=True)
        initial_y = footer.bounding_box()["y"]
        form.locator(".product-upload-actions").scroll_into_view_if_needed()
        assert abs(footer.bounding_box()["y"] - initial_y) < 1
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        if width <= 768:
            assert footer.bounding_box()["height"] >= 44
        close(form)
    print("PASS four widths: list, detail, editor, no overflow; keyboard opens and restores focus; footer stays visible.")

    page.set_viewport_size({"width":1440,"height":900})
    page.get_by_role("button",name=re.compile("Thêm sản phẩm")).click()
    form.locator("#product-name").fill(NAME)
    form.locator("#product-category").select_option("drinks")
    form.locator("#product-unit").fill("Lon")
    form.locator("#product-cost").fill("10000")
    form.get_by_role("button",name="115%",exact=True).click()
    expect(form.locator("#product-price")).to_have_value("11500")
    form.locator("#product-stock").fill("7")
    form.get_by_role("button",name="+ Thêm đơn vị",exact=True).click()
    unit = form.locator(".uom-admin-row")
    unit.get_by_role("textbox",name="Tên đơn vị bổ sung 1").fill("Lốc 6")
    unit.locator('input[type=number]').nth(0).fill("6")
    unit.locator('input[type=number]').nth(1).fill("65000")
    image = Path("apps/api/uploads/products/sku-04990/can.webp").resolve()
    form.locator(".upload-field-bottom input[type=file]").set_input_files(image)
    expect(form.locator(".upload-preview img[src^='blob:']")).to_be_visible()
    panel = page.get_by_role("dialog")
    panel.get_by_role("button",name="Lưu sản phẩm",exact=True).click()
    expect(form).to_have_count(0)
    created = product()
    sku = created["id"]
    assert created["imagePath"]
    assert created["inventory"]["quantity"] == 7
    assert {(unit["multiplier"],unit["price"]) for unit in created["units"]} == {(1,11500),(6,65000)}

    visible_row(sku).get_by_role("button",name="Sửa",exact=True).click()
    form.locator("#product-name").fill(NAME + " sửa")
    form.locator(".uom-admin-row").get_by_role("button",name="Bỏ",exact=True).click()
    form.get_by_role("button",name="Bỏ ảnh sản phẩm",exact=True).click()
    panel.get_by_role("button",name="Lưu sản phẩm",exact=True).click()
    expect(form).to_have_count(0)
    page.reload()
    updated=product(sku)
    assert updated["name"] == NAME + " sửa" and updated["inventory"]["quantity"] == 7
    assert len(updated["units"]) == 1 and updated["imagePath"] is None

    visible_row(sku).locator(".prod-open").click()
    panel.get_by_role("button",name="Ngừng bán",exact=True).click()
    confirm = page.get_by_role("dialog",name="Ngừng bán sản phẩm?")
    confirm.get_by_role("button",name="Hủy",exact=True).click()
    assert product(sku)["active"] is True
    panel.get_by_role("button",name="Ngừng bán",exact=True).click()
    confirm.get_by_role("button",name="Xác nhận",exact=True).click()
    expect(detail).to_have_count(0)
    archived = product(sku)
    assert archived["active"] is False and archived["inventory"]["quantity"] == 7
    print("PASS create, 115% price suggestion, add/remove pack and image, reload, cancel/confirm archive; inventory retained.")
    browser.close()
