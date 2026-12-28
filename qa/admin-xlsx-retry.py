"""Verify real XLSX writes when a response is lost. Same disposable env as admin-product-xlsx.py."""
import io
import os
import re
from pathlib import Path

import xlsxwriter
from playwright.sync_api import expect, sync_playwright
from admin_module_actions import open_module_action

assert os.environ.get("DOP_DISPOSABLE_XLSX_QA") == "1"
assert re.fullmatch(r"postgresql://[^@]+@127\.0\.0\.1:\d+/dopmart_qa_[a-z_]+", os.environ["DATABASE_URL"])
BASE = "http://127.0.0.1:5174"
API = "http://127.0.0.1:3000/api"
SUFFIX = "/api/admin/products/import-row"
MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
MARK = "QA mất phản hồi " + os.urandom(4).hex()
NAMES = [MARK + f" dòng {n}" for n in range(2, 5)]
STOCKS = [11, 17, 23]
OUT = Path(os.environ.get("DOP_XLSX_RETRY_OUTPUT", "/tmp/dop-admin-xlsx-retry-preview"))
OUT.mkdir(parents=True, exist_ok=True)

source = io.BytesIO()
with xlsxwriter.Workbook(source, {"in_memory": True}) as workbook:
    sheet = workbook.add_worksheet("Nhap san pham")
    sheet.write_row(0, 0, ["SKU", "Tên sản phẩm", "Danh mục", "Giá bán (VND)", "Số lượng tồn"])
    for index, (name, stock) in enumerate(zip(NAMES, STOCKS), start=1):
        sheet.write_row(index, 0, [None, name, "drinks", 12500, stock])
CONTENT = source.getvalue()


def login(page, email, password=None):
    page.set_default_timeout(12000)
    page.goto(BASE + "/login")
    page.locator("input[type=email]").fill(email)
    page.locator("input[type=password]").fill(password or os.environ["DOP_QA_STAFF_PASSWORD"])
    page.locator("button[type=submit]").click()
    page.wait_for_url(BASE + "/")
    token = page.evaluate("localStorage.dopmart_access")
    assert token
    page.goto(BASE + "/products")
    return token


def assert_products(page, token, expected_ids):
    response = page.request.get(API + "/admin/products", headers={"Authorization": "Bearer " + token})
    assert response.ok, response.text()
    rows = [row for row in response.json() if row["name"] in NAMES]
    assert len(rows) == len(expected_ids), [(r["name"], r["id"]) for r in rows]
    for row in rows:
        index = NAMES.index(row["name"])
        assert expected_ids[index] == row["id"], row["id"]
        assert row["inventory"]["quantity"] == STOCKS[index], row["inventory"]


def open_import(page, *, mobile=False):
    open_module_action(page, "Nhập Excel")
    dialog = page.get_by_role("dialog", name="Nhập sản phẩm hàng loạt", exact=True)
    dialog.locator("input[type=file]").set_input_files({
        "name": "retry.xlsx", "mimeType": MIME, "buffer": CONTENT,
    })
    expect(dialog.get_by_role("button", name="Nhập 3 dòng hợp lệ", exact=True)).to_be_enabled()
    return dialog


def confirm(page, dialog):
    dialog.get_by_role("button", name="Nhập 3 dòng hợp lệ", exact=True).click()
    page.get_by_role("dialog", name="Xác nhận import", exact=True).get_by_role(
        "button", name="Xác nhận", exact=True,
    ).click()


with sync_playwright() as runner:
    browser = runner.chromium.launch(executable_path=os.environ["CHROME"], args=["--no-sandbox"])
    try:
        desktop = browser.new_page(viewport={"width": 1440, "height": 900})
        token = login(desktop, os.environ["DOP_QA_STAFF_EMAIL"])
        dialog = open_import(desktop)
        committed = {}

        def drop_second_reply(route):
            if route.request.method != "POST":
                route.continue_()
                return
            row = route.request.post_data_json["row"]
            upstream = route.fetch(timeout=12000)
            assert upstream.ok, upstream.text()
            committed[row] = upstream.json()
            if row == 3:
                # The real authenticated API created the SKU before this abort.
                route.abort("failed")
            else:
                route.fulfill(response=upstream)

        desktop.route("**" + SUFFIX, drop_second_reply)
        confirm(desktop, dialog)
        retry = dialog.get_by_role("button", name="Thử lại các dòng chưa xác nhận", exact=True)
        expect(retry).to_be_enabled()
        assert set(committed) == {2, 3}, committed
        assert committed[2]["replayed"] is False and committed[3]["replayed"] is False
        expected = [committed[2]["id"], committed[3]["id"]]
        assert_products(desktop, token, expected)
        desktop.screenshot(path=OUT / "xlsx-tam-dung-1440.png")
        desktop.unroute("**" + SUFFIX, drop_second_reply)

        sent = []
        replayed = []

        def watch_request(request):
            if request.method == "POST" and request.url.endswith(SUFFIX):
                sent.append(request.post_data_json["row"])

        def watch_response(response):
            if response.request.method == "POST" and response.url.endswith(SUFFIX):
                replayed.append(response.json())

        desktop.on("request", watch_request)
        desktop.on("response", watch_response)
        retry.click()
        expect(dialog.locator(".xlsx-import-result")).to_contain_text("Hoàn tất")
        assert sent == [3, 4], sent
        assert replayed[0] == {"id": expected[1], "replayed": True}, replayed
        assert replayed[1]["replayed"] is False, replayed
        expected.append(replayed[1]["id"])
        assert_products(desktop, token, expected)
        desktop.screenshot(path=OUT / "xlsx-thu-lai-1440.png")
        print("PASS: first confirmed row not resent, lost reply reconciles original SKU, pending row resumes, stock written once.")

        mobile = browser.new_page(viewport={"width": 375, "height": 812}, has_touch=True)
        mobile_token = login(mobile, os.environ["DOP_QA_SECOND_STAFF_EMAIL"], os.environ.get("DOP_QA_SECOND_STAFF_PASSWORD"))
        assert mobile_token != token
        mobile.reload()
        mobile_dialog = open_import(mobile, mobile=True)
        replayed.clear()
        mobile.on("response", watch_response)
        confirm(mobile, mobile_dialog)
        expect(mobile_dialog.locator(".xlsx-import-result")).to_contain_text("3 đã lưu trước đó")
        assert replayed == [{"id": sku, "replayed": True} for sku in expected], replayed
        assert_products(mobile, mobile_token, expected)
        assert mobile.evaluate("document.documentElement.scrollWidth <= innerWidth")
        expect(mobile_dialog.get_by_role("button", name="Đóng", exact=True)).to_be_enabled()
        mobile.screenshot(path=OUT / "xlsx-doi-soat-375.png", animations="disabled")
        print("PASS: same file reuploaded after reload by another admin on mobile replays all three without duplicates.")
    finally:
        browser.close()
