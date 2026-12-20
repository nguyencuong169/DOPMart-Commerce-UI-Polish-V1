"""Real Admin stream and fixed receipt actions on a seeded disposable fixture.

Run with DATABASE_URL, CHROME, and the DOP_QA_STAFF_* test credentials (two
staff accounts with order access). Use the canonical UTC setup for the seed.
"""
import os
import re
import time
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

assert re.fullmatch(r"postgresql://[^@]+@127\.0\.0\.1:\d+/dopmart_qa_[a-z_]+", os.environ["DATABASE_URL"])
base = "http://127.0.0.1:5174"
api = "http://127.0.0.1:3000/api"
out = Path(os.environ.get("DOP_ORDER_LIVE_OUTPUT", "/tmp/dop-admin-orders-live-after"))
out.mkdir(parents=True, exist_ok=True)
order_id = "demo-order-confirmed"

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ["CHROME"], args=["--no-sandbox"])
    context = browser.new_context(viewport={"width": 1440, "height": 900}, timezone_id="Asia/Ho_Chi_Minh")
    page = context.new_page()
    page.set_default_timeout(8000)
    page.goto(base + "/login")
    password = os.environ["DOP_QA_STAFF_PASSWORD"]
    page.locator("input[type=email]").fill(os.environ["DOP_QA_STAFF_EMAIL"])
    page.locator("input[type=password]").fill(password)
    page.locator("button[type=submit]").click()
    page.wait_for_url(base + "/")
    first_token = page.evaluate("localStorage.dopmart_access")

    second_session = browser.new_context()
    logged = second_session.request.post(api + "/auth/login", data={
        "email": os.environ["DOP_QA_SECOND_STAFF_EMAIL"], "password": password,
    })
    assert logged.ok, logged.text()
    second_token = logged.json()["accessToken"]
    assert first_token != second_token
    headers = {"Authorization": "Bearer " + second_token}

    def set_status(id_, status, expected):
        response = second_session.request.patch(api + "/admin/orders/" + id_, headers=headers,
                                                data={"status": status, "expectedStatus": expected})
        assert response.ok, response.text()

    with page.expect_response(lambda r: "/admin/notifications/events" in r.url and r.ok):
        page.goto(base + "/orders?scope=backlog")
    row = page.locator(f'[data-order-id="{order_id}"]:visible')
    expect(row).to_contain_text("Đã xác nhận")
    row.get_by_role("button", name="Xem đơn & biên lai").click()
    panel = page.get_by_role("dialog", name="Đơn " + order_id, exact=True)
    stamp = panel.locator(".r80-status-stamp")
    expect(stamp).to_contain_text("Đã xác nhận")

    print_action = panel.get_by_role("button", name="In biên lai 80mm")
    ship_action = panel.get_by_role("button", name="Chuyển sang đang giao")
    body = panel.get_by_role("region", name="Nội dung đơn và biên lai")
    for width, height in ((1440,900),(768,900),(390,844),(375,812),(320,568)):
        page.set_viewport_size({"width": width, "height": height})
        expect(print_action).to_be_in_viewport(ratio=1)
        expect(ship_action).to_be_in_viewport(ratio=1)
        close = panel.get_by_role("button", name="Đóng chi tiết đơn")
        expect(close).to_be_in_viewport(ratio=1)
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), width
        assert panel.evaluate("el => el.scrollWidth <= el.clientWidth + 1"), width
        if width in (1440, 390):
            page.screenshot(path=out / f"receipt-{width}-top.png", animations="disabled")
        initial_y = print_action.bounding_box()["y"]
        body.evaluate("el => el.scrollTo(0, el.scrollHeight)")
        if width <= 390:
            assert body.evaluate("el => el.scrollTop > 0"), width
        assert abs(print_action.bounding_box()["y"] - initial_y) < 1, width
        expect(close).to_be_in_viewport(ratio=1)
        if width == 390:
            page.screenshot(path=out / "receipt-390-scrolled.png", animations="disabled")
        body.evaluate("el => el.scrollTo(0, 0)")
    page.set_viewport_size({"width": 390, "height": 844})

    started = time.monotonic()
    set_status(order_id, "shipping", "confirmed")
    expect(stamp).to_contain_text("Đang giao", timeout=3500)
    expect(row).to_contain_text("Đang giao")
    ms = round((time.monotonic() - started) * 1000)
    print(f"Two admins: list and open receipt updated in {ms} ms", flush=True)

    # This completion leaves the backlog; the separate detail read must still
    # update the open receipt, without closing it or resetting the scope.
    set_status(order_id, "completed", "shipping")
    expect(row).to_have_count(0, timeout=3500)
    expect(stamp).to_contain_text("Đã giao", timeout=3500)
    assert "scope=backlog" in page.url
    expect(print_action).to_be_in_viewport(ratio=1)
    page.keyboard.press("Escape")
    expect(panel).to_have_count(0)
    expect(page.get_by_role("heading", name="Danh sách đơn")).to_be_focused()

    # Explicitly break the authenticated SSE connection in a separate page.
    # A silent HTTP fallback should still update a foreground worklist.
    fallback = page.context.new_page()
    fallback.route("**/api/admin/notifications/events", lambda req: req.abort())
    fallback.goto(base + "/orders?scope=backlog")
    pending = fallback.locator('[data-order-id="demo-order-pending"]:visible')
    expect(pending).to_contain_text("Chờ duyệt")
    # Let the initial focus/catch-up reads finish before the second admin writes.
    fallback.wait_for_timeout(1200)
    set_status("demo-order-pending", "confirmed", "pending")
    expect(pending).to_contain_text("Đã xác nhận", timeout=17500)
    browser.close()
print("PASS: existing stream, detail outside the current list, network fallback, fixed footer at 5 sizes")
