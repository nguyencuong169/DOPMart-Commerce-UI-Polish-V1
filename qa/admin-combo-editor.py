"""Admin Combo browser/DB regression. Run only with a seeded disposable API/DB."""
import os
import re
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo
from playwright.sync_api import sync_playwright, expect
from admin_module_actions import open_module_action

assert re.fullmatch(r"postgresql://[^@]+@127\.0\.0\.1:\d+/dopmart_qa_[a-z_]+", os.environ["DATABASE_URL"])
base = os.environ.get("ADMIN_BASE", "http://127.0.0.1:5174")
api = os.environ.get("API_BASE", "http://127.0.0.1:3000/api")
id_ = "combo-demo-nang-luong"
code = "CB-NANG-LUONG-2"
out = Path(os.environ.get("COMBO_QA_IMAGES", "/tmp/dop-admin-combo-after"))
out.mkdir(exist_ok=True, parents=True)
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ["CHROME"], args=["--no-sandbox"])
    page = browser.new_page(viewport={"width": 1440, "height": 900}, timezone_id="America/Los_Angeles")
    page.set_default_timeout(9000)
    page.goto(base + "/login")
    page.locator("input[type=email]").fill(os.environ["ADMIN_EMAIL"])
    page.locator("input[type=password]").fill(os.environ["ADMIN_PASSWORD"])
    page.locator("button[type=submit]").click()
    page.wait_for_url(base + "/")
    auth = {"Authorization": "Bearer " + page.evaluate("localStorage.dopmart_access")}
    def fetch(path, method="GET", data=None, status=200):
        response = page.request.fetch(api + path, headers=auth, method=method, data=data)
        assert response.status == status, (response.status, response.text())
        return response.json()
    def shot(name):
        page.screenshot(path=out / (name + ".png"), animations="disabled")
    def vn(value):
        return datetime.fromisoformat(value.replace("Z", "+00:00")).astimezone(ZoneInfo("Asia/Ho_Chi_Minh")).date().isoformat()
    def expect_save(id_, payload, confirm=None):
        with page.expect_response(lambda r: r.request.method == "PUT" and r.url.endswith("/admin/combos/" + id_)) as sent:
            page.get_by_role("button", name="Lưu thay đổi", exact=True).click()
            if confirm:
                page.get_by_role("dialog", name="Xác nhận lưu Combo").get_by_role("button", name=confirm, exact=True).click()
        assert sent.value.ok, sent.value.text()
        assert sent.value.request.post_data_json == payload, sent.value.request.post_data_json
        return sent.value.json()

    page.goto(base + "/combos")
    row = page.get_by_role("region", name="Bảng danh sách combo").get_by_role("row").filter(has_text=code)
    form = page.locator("#combo-create-form")
    panel = page.locator("#combo-admin-panel")
    expect(row).to_be_visible()
    shot("combo-list-desktop")
    original = fetch("/admin/combos/" + id_)
    page.set_viewport_size({"width": 375, "height": 812})
    card = page.locator(".mobile-cards-list .m-order-card:visible").filter(has_text=code)
    expect(card).to_be_visible()
    assert card.get_by_role("button").all_text_contents() == ["Chi tiết", "Sửa"]
    shot("combo-list-mobile")
    card.get_by_role("button", name="Chi tiết").click()
    expect(panel.get_by_role("button", name="Xoá Combo")).to_be_visible()
    expect(panel.get_by_role("button", name="Tắt bán")).to_be_visible()
    shot("combo-detail-mobile")
    panel.get_by_role("button", name="Sửa Combo").click()
    expect(panel).to_be_focused()
    page.keyboard.press("Escape")
    expect(panel).to_have_count(0)
    expect(card.get_by_role("button", name="Chi tiết")).to_be_focused()

    open_module_action(page, "Tạo Combo")
    pickers = form.get_by_role("combobox")
    expect(pickers).to_have_count(2)
    assert pickers.first.input_value() == pickers.last.input_value() == ""
    shot("combo-create-mobile")
    pickers.first.fill("sku-00058")
    expect(form.get_by_role("option").first).to_contain_text("đơn vị bán = 4")
    page.keyboard.press("Escape")
    expect(form).to_be_visible()
    page.keyboard.press("Escape")
    expect(form).to_have_count(0)

    for width in (320, 375, 768, 1440):
        page.set_viewport_size({"width": width, "height": 900})
        open_module_action(page, "Tạo Combo")
        expect(form).to_be_visible()
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), width
        assert panel.evaluate("(el) => el.scrollWidth <= el.clientWidth + 1"), width
        assert form.evaluate("(el) => el.scrollWidth <= el.clientWidth + 1"), width
        page.keyboard.press("Escape")
        expect(form).to_have_count(0)

    row.get_by_role("button", name="Sửa", exact=True).click()
    assert re.sub(r"\D", "", form.locator(".combo-price-total").inner_text()) == "53400"
    expect(form.get_by_label("Ngày bắt đầu")).to_have_value(vn(original["startDate"]))
    expect(form.get_by_label("Ngày kết thúc")).to_have_value(vn(original["endDate"]))
    expect(panel.get_by_role("button", name="Lưu thay đổi")).to_be_disabled()
    shot("combo-edit-desktop")
    updated_name = original["name"] + " QA"
    form.get_by_label("Tên Combo").fill(updated_name)
    saved = expect_save(id_, {"name": updated_name})
    for key in ("comboPrice", "startDate", "endDate", "dailyHours", "items", "quantitySold", "quantityLimit"):
        assert saved[key] == original[key], key
    expect(form).to_have_count(0)
    page.reload()
    expect(row).to_contain_text(updated_name)
    row.get_by_role("button", name="Sửa", exact=True).click()
    date = "2028-01-15"
    form.get_by_label("Ngày kết thúc").fill(date)
    changed = expect_save(id_, {"endDate": date + "T23:59:59+07:00"})
    assert changed["startDate"] == original["startDate"]
    assert changed["comboPrice"] == 53400

    row.get_by_role("button", name="Sửa", exact=True).click()
    form.get_by_role("button", name="Tính lại theo từng món").click()
    panel.get_by_role("button", name="Lưu thay đổi").click()
    confirm = page.get_by_role("dialog", name="Xác nhận lưu Combo")
    expect(confirm).to_contain_text("Đổi từ giá cố định")
    confirm.get_by_role("button", name="Hủy", exact=True).click()
    assert fetch("/admin/combos/" + id_)["comboPrice"] == 53400
    new_price = int(re.sub(r"\D", "", form.locator(".combo-price-total").inner_text()))
    converted = expect_save(id_, {"comboPrice": new_price, "items": [
        {"productId": item["productId"], "qty": item["qty"], "discountPct": 0} for item in original["items"]
    ]}, "Xác nhận")
    assert converted["comboPrice"] == 60700
    assert all(item["discountPct"] == 0 for item in converted["items"])

    open_module_action(page, "Tạo Combo")
    form.get_by_label("Tên Combo").fill("QA Combo mới")
    for i, sku in enumerate(("sku-00058", original["items"][0]["productId"])):
        pickers.nth(i).fill(sku)
        form.get_by_role("option").filter(has_text=sku).first.click()
    form.get_by_role("button", name="+ Thêm sản phẩm thành phần").click()
    expect(pickers.nth(2)).to_be_focused()
    form.get_by_role("button", name="Xóa dòng 3").click()
    expect(pickers).to_have_count(2)
    expect(pickers.nth(1)).to_be_focused()
    with page.expect_response(lambda r: r.request.method == "POST" and r.url.endswith("/admin/combos")) as created:
        panel.get_by_role("button", name="Lưu & mở bán", exact=True).click()
    assert created.value.ok, created.value.text()
    creation = created.value.json()
    assert len(creation["items"]) == 2 and creation["comboPrice"] > 0
    page.reload()
    new_row = page.get_by_role("region", name="Bảng danh sách combo").get_by_role("row").filter(has_text=creation["code"])
    new_row.get_by_role("button", name="Xem chi tiết", exact=True).click()
    panel.get_by_role("button", name="Tắt bán", exact=True).click()
    expect(panel.get_by_role("button", name="Bật bán", exact=True)).to_be_visible()
    panel.get_by_role("button", name="Bật bán", exact=True).click()
    expect(panel.get_by_role("button", name="Tắt bán", exact=True)).to_be_visible()
    panel.get_by_role("button", name="Xoá Combo").click()
    confirm = page.get_by_role("dialog", name="Xác nhận xóa combo")
    confirm.get_by_role("button", name="Hủy", exact=True).click()
    assert fetch("/admin/combos/" + creation["id"])["isActive"]
    panel.get_by_role("button", name="Xoá Combo").click()
    confirm.get_by_role("button", name="Xác nhận", exact=True).click()
    expect(panel).to_have_count(0)
    expect(new_row).to_have_count(0)
    assert not fetch("/admin/combos/" + creation["id"])["isActive"]
    search = page.get_by_placeholder("Tìm combo, sản phẩm hoặc SKU…")
    search.fill("khong-co-ma-combo-qa")
    expect(page.get_by_text("Không có combo khớp bộ lọc")).to_be_visible()
    page.get_by_role("button", name="Bỏ bộ lọc").click()
    expect(row).to_be_visible()
    route = "**/api/admin/combos"
    page.route(route, lambda request: request.fulfill(status=503, json={"message": "Không tải được Combo QA"}))
    page.reload()
    expect(page.get_by_role("button", name="↻ Thử tải lại")).to_be_visible()
    page.unroute(route)
    page.get_by_role("button", name="↻ Thử tải lại").click()
    expect(row).to_be_visible()
    browser.close()
print("PASS: actual browser and disposable DB, legacy rename, Vietnam date, explicit repricing, create/toggle/archive, focus and 4 widths")
