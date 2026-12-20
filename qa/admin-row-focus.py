"""Responsive Admin record-action focus regression, using a disposable seed."""
import json
import os
import re
from playwright.sync_api import expect, sync_playwright

assert re.fullmatch(r'postgresql://[^@]+@127\.0\.0\.1:\d+/dopmart_qa_[a-z_]+', os.environ['DATABASE_URL'])
BASE = 'http://127.0.0.1:5174'


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ['CHROME'], args=['--no-sandbox'])
    page = browser.new_page(viewport={'width': 1440, 'height': 900})
    page.set_default_timeout(8500)
    page.goto(BASE + '/login')
    page.get_by_label('Email quản trị').fill('tu.anh.admin@dopmart.vn')
    page.get_by_label('Mật khẩu truy cập').fill(os.environ['PASS_QA'])
    page.locator('button[type=submit]').click()
    page.wait_for_url(BASE + '/')
    writes = []
    page.on('request', lambda req: writes.append(req.url) if '/api/admin/' in req.url and req.method in ('POST', 'PUT', 'PATCH', 'DELETE') else None)

    def settle(width):
        page.set_viewport_size({'width': width, 'height': 568 if width <= 860 else 900})
        page.wait_for_function("(w) => innerWidth === w && Boolean(document.querySelector('.pos-shell--mobile')) === (w<=860)", arg=width)
        page.evaluate("() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))")

    def action_of(prefix):
        return page.locator(f'[data-admin-row-focus^="{prefix}:"]:visible').first

    def assert_return(key, dialog):
        page.keyboard.press('Escape')
        expect(dialog).not_to_be_visible()
        target = page.locator(f'[data-admin-row-focus={json.dumps(key)}]:visible')
        expect(target).to_have_count(1)
        expect(target).to_be_focused()
        expect(target).to_be_in_viewport()

    # Every paired desktop/mobile action opens its existing workflow.
    scenarios = [
        ('/products', 'product:edit', '.product-panel', '#product-name'),
        ('/products', 'product:view', '.product-panel', None),
        ('/products', 'product:stock-in', '[role=dialog]:visible', None),
        ('/combos', 'combo:edit', '#combo-admin-panel', '[placeholder="Nhập tên Combo"]'),
        ('/combos', 'combo:view', '#combo-admin-panel', None),
        ('/categories', 'category:edit', '[role=dialog]:visible', '#category-edit-form input'),
        ('/receipts', 'receipt:view', '[role=dialog]:visible', None),
        ('/customers', 'customer:profile', '[role=dialog]:visible', None),
        ('/customers', 'customer:orders', '[role=dialog]:visible', None),
        ('/orders?scope=backlog', 'order:receipt', '[role=dialog]:visible', None),
        ('/promotions', 'voucher:edit', '#voucher-editor', None),
        ('/promotions', 'voucher:print', '[role=dialog]:visible', None),
        ('/promotions', 'promo-combo:print', '[role=dialog]:visible', None),
    ]
    for path, prefix, dialog_selector, field_selector in scenarios:
        for before, after in ((1440, 375), (375, 1440)):
            settle(before)
            page.goto(BASE + path)
            if prefix == 'promo-combo:print':
                page.get_by_role('button', name=re.compile('Ưu đãi trong combo')).click()
            action = action_of(prefix)
            expect(action).to_be_visible()
            key = action.get_attribute('data-admin-row-focus')
            assert key and key.split(':', 2)[-1]
            action.click()
            dialog = page.locator(dialog_selector)
            expect(dialog).to_be_visible()
            if field_selector:
                field = page.locator(field_selector).first
                field.fill('QA nháp không lưu')
            settle(after)
            expect(dialog).to_be_visible()
            if field_selector:
                expect(field).to_have_value('QA nháp không lưu')
                expect(field).to_be_focused()
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
            assert_return(key, dialog)
        print(f'PASS {prefix}: exact record/action, both directions, without saving.', flush=True)

    # Click the row itself, not the action button.
    settle(1440)
    page.goto(BASE + '/products')
    row = page.locator('tr.catalog-product-row').first
    key = row.locator('[data-admin-row-focus^="product:view:"]').get_attribute('data-admin-row-focus')
    row.locator('td').nth(1).click()
    dialog = page.locator('.product-panel')
    expect(dialog).to_be_visible()
    settle(375)
    assert_return(key, dialog)
    print('PASS row-background entry returns to the same visible product.', flush=True)

    # The mobile view shows fewer rows. Never shift the filter/page just to find a missing origin.
    settle(1440)
    page.goto(BASE + '/products')
    sixth = page.locator('[data-admin-row-focus^="product:edit:"]:visible').nth(5)
    expect(sixth).to_be_visible()
    key = sixth.get_attribute('data-admin-row-focus')
    sixth.click()
    expect(dialog).to_be_visible()
    settle(375)
    expect(page.locator(f'[data-admin-row-focus={json.dumps(key)}]:visible')).to_have_count(0)
    page.keyboard.press('Escape')
    expect(dialog).not_to_be_visible()
    expect(page.get_by_role('heading', name='Sản phẩm', exact=True, level=1)).to_be_focused()
    expect(page.locator('input.pos-search')).to_have_value('')
    assert not writes, writes
    print('PASS absent record falls back to heading without writing or changing filters.', flush=True)
    browser.close()
