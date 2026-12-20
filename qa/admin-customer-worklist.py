"""Verify the Admin directory using a fresh canonical UTC disposable DB and fixture SQL."""
import os
import re
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

assert re.fullmatch(r"postgresql://[^@]+@127\.0\.0\.1:\d+/dopmart_qa_[a-z_]+", os.environ["DATABASE_URL"])
base = "http://127.0.0.1:5174"
api = "http://127.0.0.1:3000/api"
out = Path(os.environ.get("DOP_CUSTOMER_WORKLIST_OUTPUT", "/tmp/dop-admin-customers-after"))
out.mkdir(parents=True, exist_ok=True)

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ["CHROME"], args=["--no-sandbox"])
    page = browser.new_page(viewport={"width": 1440, "height": 900}, timezone_id="Asia/Ho_Chi_Minh")
    page.goto(base + "/login")
    page.locator("input[type=email]").fill(os.environ["DOP_QA_STAFF_EMAIL"])
    page.locator("input[type=password]").fill(os.environ["DOP_QA_STAFF_PASSWORD"])
    page.locator("button[type=submit]").click()
    page.wait_for_url(base + "/")
    auth = {"Authorization": "Bearer " + page.evaluate("localStorage.dopmart_access")}

    def get(params=None, status=200, headers=auth, path="/admin/customers/worklist"):
        response = page.request.get(api + path, params=params, headers=headers)
        assert response.status == status, (response.status, response.text())
        return response.json()

    first = get()
    assert first["summary"]["registered"] == first["total"] == 105
    assert first["pageSize"] == len(first["rows"]) == 20
    assert first["totalPages"] == 6
    assert first["summary"]["orderCount"] == 21 and first["summary"]["completedCount"] == 16
    assert sum(first["tierCounts"][t] for t in ("vip", "reg", "under3")) == first["total"]
    last = get({"page":"999"})
    assert last["page"] == 6 and len(last["rows"]) == 5
    assert first["rows"][-1]["id"] < get({"page":"2"})["rows"][0]["id"]
    for query in ("qa-hidden@example.test", "khach qa sau moc 100", "0901 234 568", "+84 901 234 568", "0084 901.234.568"):
        matched = get({"q":query})
        assert matched["total"] == 1 and matched["rows"][0]["id"] == "zz-customer-hidden", (query, matched)
        assert matched["summary"]["registered"] == 105
    rank = get({"q":"qa-rank@example.test"})
    assert rank["rows"][0]["orderCount"] == 10
    assert rank["rows"][0]["completedCount"] == 9
    assert rank["rows"][0]["tier"] == "reg"
    vip = get({"q":"qa-rank@example.test", "tier":"vip"})
    assert vip["total"] == 0 and vip["tierCounts"]["reg"] == 1
    legacy_history = get(path="/admin/customers/aa-customer-ranking/orders")
    assert legacy_history["total"] == 10
    assert {x["status"] for x in legacy_history["rows"]} == {"cancelled", "completed"}
    assert isinstance(get(path="/admin/customers"), list)
    get({"tier":"unknown"}, 400)
    get({"page":"0"}, 400)
    get({"q":"x"*201}, 400)
    get(status=401, headers={})

    page.goto(base + "/customers")
    search = page.locator("input.pos-search")
    nav = page.get_by_role("navigation", name="Phân trang danh sách khách hàng", exact=True)
    expect(nav).to_contain_text("Trang 1 / 6")
    nav.get_by_role("button", name="Sau ›").click()
    expect(nav).to_contain_text("Trang 2 / 6")
    expect(page.get_by_role("heading", name="Danh sách khách hàng")).to_be_focused()
    search.fill("qa-hidden@example.test")
    expect(page.get_by_role("row").filter(has_text="qa-hidden@example.test")).to_be_visible()
    expect(page.get_by_role("region", name="Bảng khách hàng")).to_contain_text("0 đã giao")
    page.screenshot(path=out/"01-Tim-khach-desktop.png", animations="disabled")

    search.fill("qa-rank@example.test")
    row = page.get_by_role("row").filter(has_text="qa-rank@example.test")
    expect(row).to_contain_text("Thân thiết")
    expect(row).to_contain_text("9 đã giao")
    page.screenshot(path=out/"02-Xep-hang-desktop.png", animations="disabled")
    for width in (320, 375, 390, 768):
        page.set_viewport_size({"width": width, "height": 844})
        card = page.locator(".m-cust-card:visible").filter(has_text="qa-rank@example.test")
        expect(card).to_contain_text("10 đơn · 9 đã giao")
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), width
        for button in card.get_by_role("button").all():
            assert button.bounding_box()["height"] >= 43.98, width
        if width == 390:
            page.screenshot(path=out/"03-Xep-hang-mobile.png", animations="disabled")
    page.set_viewport_size({"width": 390, "height": 844})
    card.get_by_role("button", name="Lịch sử đơn").click()
    history = page.get_by_role("dialog", name="Lịch sử đơn", exact=True)
    expect(history.get_by_text("Đã giao", exact=True)).to_have_count(9)
    expect(history.get_by_text("Đã hủy", exact=True)).to_have_count(1)
    page.screenshot(path=out/"04-Lich-su-mobile.png", animations="disabled")
    page.keyboard.press("Escape")
    expect(history).to_have_count(0)
    expect(card.get_by_role("button", name="Lịch sử đơn")).to_be_focused()
    search.fill("+84 901 234 568")
    expect(page.locator(".m-cust-card:visible").filter(has_text="qa-hidden@example.test")).to_be_visible()
    search.fill("khong-ton-tai-customer-qa")
    expect(page.get_by_text("Không tìm thấy khách phù hợp")).to_be_visible()
    page.get_by_role("button", name="Bỏ bộ lọc").click()
    expect(nav).to_contain_text("Trang 1 / 6")
    assert nav.bounding_box()["y"] < page.locator(".m-cust-card:visible").first.bounding_box()["y"]

    route = "**/api/admin/customers/worklist?*"
    page.route(route, lambda r: r.fulfill(status=503, json={"message":"QA failure"}))
    page.get_by_role("button", name="↻ Làm mới").click()
    expect(page.get_by_text("Không tải được danh sách khách hàng.", exact=False)).to_be_visible()
    expect(page.locator(".m-cust-card:visible")).to_have_count(0)
    page.unroute(route)
    page.get_by_role("button", name="↻ Làm mới").click()
    expect(nav).to_contain_text("Trang 1 / 6")
    browser.close()
print("PASS: 105 accounts, pagination, Vietnamese search/phone, delivered tiers, cancelled history, auth, mobile and retry")
