"""Admin mobile drawer and nested confirmation keyboard regression on a disposable DB."""
import os
import re
from playwright.sync_api import expect, sync_playwright

assert re.fullmatch(r'postgresql://[^@]+@127\.0\.0\.1:\d+/dopmart_qa_[a-z_]+', os.environ['DATABASE_URL'])
BASE = 'http://127.0.0.1:5174'
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ['CHROME'], args=['--no-sandbox'])
    p = browser.new_page(viewport={'width': 375, 'height': 812}, has_touch=True, reduced_motion='reduce')
    p.set_default_timeout(8500)
    p.goto(BASE + '/login')
    p.get_by_label('Email quản trị').fill('tu.anh.admin@dopmart.vn')
    p.get_by_label('Mật khẩu truy cập').fill(os.environ['PASS_QA'])
    p.locator('button[type=submit]').click()
    p.wait_for_url(BASE + '/')
    p.goto(BASE + '/orders?scope=backlog')
    expect(p.get_by_role('heading', name='Đơn hàng', exact=True, level=1)).to_be_visible()
    drawer = p.locator('#pos-mobile-admin-navigation')
    active_drawer = p.get_by_role('dialog', name='Điều hướng Admin DOP Mart', exact=True)
    launcher = p.get_by_role('button', name='Mở menu điều hướng đầy đủ', exact=True)
    close = drawer.get_by_role('button', name='Đóng menu', exact=True)
    brand = drawer.get_by_role('button', name='Đóng / mở menu trái', exact=True)
    account = drawer.get_by_role('button', name='Mở menu tài khoản', exact=True)
    content = p.locator('.pos-main')

    def show_menu():
        launcher.focus()
        p.keyboard.press('Enter')
        expect(active_drawer).to_be_visible()
        expect(active_drawer).to_have_attribute('aria-modal', 'true')
        expect(close).to_be_focused()
        assert content.evaluate('(el) => el.inert')
        assert not drawer.evaluate('(el) => el.inert')

    def assert_dismissed():
        expect(active_drawer).to_have_count(0)
        expect(launcher).to_be_focused()
        assert drawer.evaluate('(el) => el.inert')
        assert not content.evaluate('(el) => el.inert')

    launcher.focus()
    for _ in range(8):
        p.keyboard.press('Tab')
        assert not drawer.evaluate('(el) => el.contains(document.activeElement)')
    for dismiss in ('escape', 'button', 'backdrop'):
        show_menu()
        if dismiss == 'escape':
            p.keyboard.press('Shift+Tab')
            expect(brand).to_be_focused()
            p.keyboard.press('Shift+Tab')
            expect(account).to_be_focused()
            p.keyboard.press('Tab')
            expect(brand).to_be_focused()
            p.keyboard.press('/')
            expect(brand).to_be_focused()
            p.keyboard.press('Escape')
        elif dismiss == 'button':
            close.click()
        else:
            p.mouse.click(363, 60)
        assert_dismissed()

    show_menu()
    drawer.get_by_role('button', name='Đơn hàng', exact=True).click()
    assert_dismissed()
    show_menu()
    drawer.get_by_role('button', name='Phiếu nhập kho', exact=True).click()
    p.wait_for_url(BASE + '/receipts')
    expect(active_drawer).to_have_count(0)
    expect(p.get_by_role('heading', name='Phiếu nhập kho', exact=True, level=1)).to_be_focused()
    assert not content.evaluate('(el) => el.inert')

    show_menu()
    account.click()
    drawer.get_by_role('menuitem', name='Đăng xuất').click()
    confirm_logout = p.get_by_role('dialog', name='Kết thúc phiên làm việc?', exact=True)
    expect(confirm_logout).to_be_visible()
    expect(active_drawer).to_have_count(0)
    confirm_logout.get_by_role('button', name='Hủy', exact=True).click()
    assert_dismissed()

    p.set_viewport_size({'width': 860, 'height': 900})
    show_menu()
    p.set_viewport_size({'width': 861, 'height': 900})
    expect(active_drawer).to_have_count(0)
    expect(p.get_by_role('heading', name='Phiếu nhập kho', exact=True, level=1)).to_be_focused()
    assert not drawer.evaluate('(el) => el.inert') and not content.evaluate('(el) => el.inert')
    p.set_viewport_size({'width': 390, 'height': 844})
    expect(launcher).to_be_visible()
    assert drawer.evaluate('(el) => el.inert')
    print('PASS closed/open mobile menu, two-way Tab trap, three dismissals, same and new route, logout-cancel, 860→861.', flush=True)

    p.goto(BASE + '/orders?scope=backlog')
    row = p.locator('[data-order-id="demo-order-shipping"]:visible')
    row.get_by_role('button', name='Xem đơn & biên lai').click()
    parent = p.get_by_role('dialog', name=re.compile('^Đơn demo-order-shipping'))
    delivery = parent.get_by_role('button', name='Xác nhận đã giao')
    writes = []
    p.on('request', lambda req: writes.append(req.url) if '/api/admin/orders/' in req.url and req.method == 'PATCH' else None)
    for via in ('button', 'escape'):
        delivery.click()
        confirm = p.get_by_role('dialog', name='Xác nhận đã giao đơn?', exact=True)
        expect(confirm).to_be_visible()
        if via == 'button':
            confirm.get_by_role('button', name='Quay lại', exact=True).click()
        else:
            p.keyboard.press('Escape')
        expect(confirm).to_have_count(0)
        expect(parent).to_be_visible()
        expect(delivery).to_be_focused()
    assert not writes, writes
    p.keyboard.press('Escape')
    expect(parent).to_have_count(0)
    expect(row.get_by_role('button', name='Xem đơn & biên lai')).to_be_focused()
    assert not writes, writes
    print('PASS delivery confirmation returns to exact parent button via Escape and Quay lại; no PATCH.', flush=True)
    browser.close()
