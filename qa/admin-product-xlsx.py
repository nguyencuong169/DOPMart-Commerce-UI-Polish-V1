"""Direct .xlsx product import QA. Requires Playwright, openpyxl and xlsxwriter.

Run against fresh local fixture with DOP_DISPOSABLE_XLSX_QA=1, DATABASE_URL,
CHROME, DOP_QA_STAFF_EMAIL, DOP_QA_STAFF_PASSWORD and DOP_QA_SECOND_STAFF_EMAIL.
"""
import io
import os
import re
import zipfile
from pathlib import Path

import openpyxl
import xlsxwriter
from playwright.sync_api import expect, sync_playwright

assert os.environ.get("DOP_DISPOSABLE_XLSX_QA") == "1"
assert re.fullmatch(r"postgresql://[^@]+@127\.0\.0\.1:\d+/dopmart_qa_[a-z_]+", os.environ["DATABASE_URL"])
BASE = "http://127.0.0.1:5174"
API = "http://127.0.0.1:3000/api"
MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
OUT = Path(os.environ.get("DOP_XLSX_QA_OUTPUT", "/tmp/dop-admin-xlsx-preview"))
OUT.mkdir(parents=True, exist_ok=True)
HEADER = ["SKU", "Tên sản phẩm", "Danh mục", "Giá bán (VND)", "Số lượng tồn", "Mô tả"]
MARK = "QA XLSX " + os.urandom(3).hex()


def workbook(rows, shared=False):
    content = io.BytesIO()
    if shared:
        book = xlsxwriter.Workbook(content, {"in_memory": True, "strings_to_formulas": False})
        book.add_worksheet("Ghi chú").write(0, 0, "Không phải sheet sản phẩm")
        sheet = book.add_worksheet("Nhap san pham")
        for index, row in enumerate(rows):
            sheet.write_row(index, 0, row)
        book.close()
    else:
        book = openpyxl.Workbook()
        book.active.title = "Nhap san pham"
        for row in rows:
            book.active.append(row)
        book.save(content)
    with zipfile.ZipFile(content) as archive:
        assert archive.testzip() is None
        assert ("xl/sharedStrings.xml" in archive.namelist()) == shared
    return content.getvalue()


with sync_playwright() as runner:
    browser = runner.chromium.launch(executable_path=os.environ["CHROME"], args=["--no-sandbox"])
    page = browser.new_page(viewport={"width": 1440, "height": 900}, accept_downloads=True)
    page.set_default_timeout(8000)
    page.goto(BASE + "/login")
    page.locator("input[type=email]").fill(os.environ["DOP_QA_STAFF_EMAIL"])
    page.locator("input[type=password]").fill(os.environ["DOP_QA_STAFF_PASSWORD"])
    page.locator("button[type=submit]").click()
    page.wait_for_url(BASE + "/")
    token = page.evaluate("localStorage.dopmart_access")
    auth = {"Authorization": "Bearer " + token}
    page.goto(BASE + "/products")
    page.locator(".catalog-product-row").first.wait_for()

    def products():
        response = page.request.get(API + "/admin/products", headers=auth)
        assert response.ok, response.text()
        return response.json()

    def open_import():
        page.get_by_role("button", name="Nhập Excel").click()
        dialog = page.get_by_role("dialog", name="Nhập sản phẩm hàng loạt")
        expect(dialog).to_be_visible()
        return dialog

    def upload(dialog, content, name="products.xlsx", mime=MIME):
        dialog.locator("input[type=file]").set_input_files({
            "name": name, "mimeType": mime, "buffer": content,
        })

    def close(dialog):
        expect(dialog.get_by_role("button",name="Đóng",exact=True)).to_be_enabled()
        page.keyboard.press("Escape")
        expect(dialog).to_have_count(0)

    def confirm(dialog, cancel=False):
        dialog.get_by_role("button", name="Nhập 1 dòng hợp lệ").click()
        confirm_dialog = page.get_by_role("dialog", name="Xác nhận import", exact=True)
        confirm_dialog.get_by_role("button", name="Hủy" if cancel else "Xác nhận", exact=True).click()
        if not cancel:
            expect(dialog.locator(".xlsx-import-result")).to_be_visible()

    dialog = open_import()
    page.screenshot(path=OUT / "xlsx-after-1440.png")
    expect(dialog.locator("input[type=file]")).to_have_attribute("accept", ".xlsx," + MIME)
    with page.expect_download() as downloaded:
        dialog.get_by_role("button", name="Tải mẫu Excel").click()
    template = Path(downloaded.value.path())
    with zipfile.ZipFile(template) as archive:
        assert archive.testzip() is None
    book = openpyxl.load_workbook(io.BytesIO(template.read_bytes()))
    assert book.sheetnames == ["Nhap san pham", "Danh muc", "Huong dan"]
    assert "CategoryOptions" in book.defined_names
    assert all(row[1] != "combo" for row in book["Danh muc"].iter_rows(min_row=2, values_only=True))
    upload(dialog, template.read_bytes())
    expect(dialog.get_by_role("alert")).to_contain_text("Chưa có dòng sản phẩm")
    book["Nhap san pham"].append([None, MARK + " mẫu", book["Danh muc"]["A2"].value, 12000, 5500,
                                  "Lon", None, None, "Dòng 1\nDòng 2", 8, 4])
    filled = io.BytesIO()
    book.save(filled)

    upload(dialog, b"sku,name\n,a", "products.csv", "text/csv")
    expect(dialog.get_by_role("alert")).to_contain_text("Chỉ hỗ trợ tệp Excel")
    upload(dialog, b"x" * (5 * 1024 * 1024 + 1))
    expect(dialog.get_by_role("alert")).to_contain_text("vượt quá 5 MB")
    upload(dialog, b"sku,name\n,this is not an XLSX")
    expect(dialog.get_by_role("alert")).to_contain_text("Không đọc được tệp Excel")
    upload(dialog, workbook([["Sai tiêu đề"], [42]]))
    expect(dialog.get_by_role("alert")).to_contain_text("Thiếu cột bắt buộc")
    upload(dialog, workbook([HEADER] + [[None, f"Limit {i}", "drinks", 2000] for i in range(501)]))
    expect(dialog.get_by_role("alert")).to_contain_text("tối đa 500 dòng")

    upload(dialog, filled.getvalue())
    confirm(dialog, cancel=True)
    assert all(row["name"] != MARK + " mẫu" for row in products())
    confirm(dialog)
    created = next(row for row in products() if row["name"] == MARK + " mẫu")
    assert created["inventory"]["quantity"] == 4
    assert created["desc"] == "Dòng 1\nDòng 2"
    print("PASS template downloaded, opened, filled and reuploaded; rejects old CSV, bad Excel and 501 rows; cancel writes nothing.")
    close(dialog)

    dialog = open_import()
    upload(dialog, workbook([
        HEADER, ["__EXAMPLE__", "Bỏ qua", "drinks", 1000], [],
        [None, MARK + ' tên "Việt"', "drinks", 14000, 0, "Mô tả\ndòng 2"],
        ["SKU-KHONG-CO", "Dòng bị lỗi", "drinks", 15000],
        [None, "Combo không nhập", "Combo", 10000],
    ], shared=True))
    preview = dialog.get_by_role("region", name="Xem trước dữ liệu Excel")
    expect(preview.get_by_role("row", name=re.compile("Dòng bị lỗi")).get_by_role("cell").first).to_have_text("5", use_inner_text=True)
    expect(preview.get_by_role("row", name=re.compile("Combo không nhập"))).to_contain_text("Combo chỉ quản lý")
    page.screenshot(path=OUT / "xlsx-preview-1440.png")
    confirm(dialog)
    shared = next(row for row in products() if row["name"] == MARK + ' tên "Việt"')
    assert shared["desc"] == "Mô tả\ndòng 2" and shared["inventory"]["quantity"] == 0
    assert all(row["name"] not in ("Dòng bị lỗi", "Combo không nhập") for row in products())
    close(dialog)

    dialog = open_import()
    upload(dialog, workbook([HEADER, [None, "Công thức", "drinks", "=50+50"]]))
    expect(dialog.get_by_text("Ô D2 chứa công thức.", exact=False)).to_be_visible()
    expect(dialog.get_by_role("button", name="Xác nhận import", exact=True)).to_be_disabled()
    close(dialog)
    print("PASS inline/shared Excel strings, actual row numbers, Vietnamese multiline, zero stock, formula/Combo/error rejection.")

    original = next(row for row in products() if row["id"] == "sku-04990")
    dialog = open_import()
    upload(dialog, workbook([HEADER, [original["id"], MARK + " cập nhật", original["category"], 14000]]))
    expect(dialog.get_by_role("button", name="Nhập 1 dòng hợp lệ")).to_be_enabled()
    login = page.request.post(API + "/auth/login", data={
        "email": os.environ["DOP_QA_SECOND_STAFF_EMAIL"], "password": os.environ["DOP_QA_STAFF_PASSWORD"],
    })
    assert login.ok, login.text()
    second = {"Authorization": "Bearer " + login.json()["accessToken"]}
    new_unit = {"name": "Thùng kiểm thử 12 lon", "multiplier": 12, "price": 120000,
                "imagePath": "uploads/products/sku-04990/pack.webp"}
    edited = page.request.patch(API + "/admin/products/" + original["id"], headers=second, data={
        "name": original["name"], "price": original["price"], "category": original["category"],
        "active": original["active"], "units": [*original["units"], new_unit],
    })
    assert edited.ok, edited.text()
    confirm(dialog)
    updated = next(row for row in products() if row["id"] == original["id"])
    assert updated["price"] == 14000 and updated["name"] == MARK + " cập nhật"
    assert updated["inventory"] == original["inventory"]
    assert updated["desc"] == original["desc"]
    unit = next(unit for unit in updated["units"] if unit["multiplier"] == 12)
    assert unit["imagePath"] == new_unit["imagePath"] and unit["price"] == new_unit["price"]
    close(dialog)
    print("PASS concurrent added pack and artwork, stock and blank optional description preserved.")

    for width, height in [(768, 1024), (375, 812), (320, 568)]:
        page.set_viewport_size({"width": width, "height": height})
        page.get_by_role("button", name="Thao tác", exact=True).click()
        dialog = open_import()
        upload(dialog, filled.getvalue())
        expect(dialog.get_by_role("region", name="Xem trước dữ liệu Excel")).to_be_visible()
        assert dialog.evaluate("(node) => node.getBoundingClientRect().width <= innerWidth")
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        region = dialog.get_by_role("region", name="Xem trước dữ liệu Excel")
        assert region.evaluate("(node) => node.scrollWidth <= node.clientWidth")
        assert dialog.get_by_role("button", name="Nhập 1 dòng hợp lệ").evaluate("(node) => node.getBoundingClientRect().height >= 44")
        page.screenshot(path=OUT / f"xlsx-preview-{width}.png")
        close(dialog)
    for width, height in [(1440, 900), (320, 568)]:
        page.set_viewport_size({"width": width, "height": height})
        if width < 860:
            page.get_by_role("button", name="Thao tác", exact=True).click()
        dialog = open_import()
        upload(dialog, workbook([HEADER] + [
            [None, f"QA xem trước dòng {i}", "drinks", 2000] for i in range(24)
        ]))
        action = dialog.get_by_role("button", name="Nhập 24 dòng hợp lệ")
        expect(action).to_be_enabled()
        footer_before = action.bounding_box()["y"]
        scroll_area = dialog.locator(".xlsx-preview-wrap" if width > 780 else ".xlsx-import-body")
        expect(dialog.get_by_text("QA xem trước dòng 23", exact=True)).to_be_attached()
        scroll_area.evaluate("(node) => node.scrollTop = node.scrollHeight")
        assert scroll_area.evaluate("(node) => node.scrollTop > 0")
        assert abs(action.bounding_box()["y"] - footer_before) < 1
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        action.focus()
        page.keyboard.press("Tab")
        assert dialog.evaluate("(node) => node.contains(document.activeElement)")
        close(dialog)
    print("PASS: 1440 / 768 / 375 / 320 widths; no horizontal overflow, 24-row scroll keeps CTA visible, keyboard focus stays in dialog.")
