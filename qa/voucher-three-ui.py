"""End-to-end voucher lifecycle on an explicitly disposable local DOP Mart database."""
import os
import re
from pathlib import Path
from uuid import uuid4
from playwright.sync_api import expect, sync_playwright

assert os.environ.get('DOP_VOUCHER_FIXTURE') == '1'
assert re.fullmatch(r'postgresql://[^@]+@127\.0\.0\.1:\d+/dopmart_qa_[a-z_]+', os.environ['DATABASE_URL'])
api_root = 'http://127.0.0.1:3000/api'
web = 'http://127.0.0.1:5173'
v43 = 'http://127.0.0.1:5175'
admin = 'http://127.0.0.1:5174'
code = 'QAX' + uuid4().hex[:7].upper()
out = Path(os.environ.get('DOP_VOUCHER_SHOTS', '/tmp/dop-voucher-shots'))
out.mkdir(exist_ok=True, parents=True)

with sync_playwright() as pw:
    request = pw.request.new_context(base_url=api_root + '/')

    def call(path, method='GET', payload=None, token=None, expected=None):
        response = request.fetch(path, method=method, data=payload,
                                 headers={'Authorization': f'Bearer {token}'} if token else {})
        assert response.status == expected if expected else response.ok, (path, response.status, response.text())
        return response.json()

    def customer(name):
        details = dict(name=name, email=uuid4().hex+'@example.test', password='QaPass'+uuid4().hex)
        call('customer/register', 'POST', details)
        return call('customer/login', 'POST', details)['token']

    auth = dict(email=os.environ['DOP_QA_STAFF_EMAIL'], password=os.environ['DOP_QA_STAFF_PASSWORD'])
    staff = call('auth/login', 'POST', auth)['accessToken']
    staff_buyer = customer('Khách không có quyền')
    terms = dict(code=code, kind='fixed', value=1000, minimum=0, quantityLimit=1, active=True)
    # Red on the old master: it does not offer a create-only Admin endpoint.
    call('admin/promotions', 'POST', terms, staff_buyer, 401)
    created = call('admin/promotions', 'POST', terms, staff, 201)
    assert created['code'] == code
    duplicate = call('admin/promotions', 'POST', {**terms, 'code': code.lower(), 'value': 9900}, staff, 409)
    assert duplicate['code'] == 'PROMOTION_EXISTS'
    assert next(x for x in call('admin/promotions', token=staff) if x['code']==code)['value'] == 1000

    a, b = customer('Khách thử A'), customer('Khách thử B')
    saved_path = 'commerce/saved-vouchers/' + code
    for token in (a, b):
        call('commerce/cart/sku-04990', 'PUT', dict(unitId='unit-04990-can', quantity=1), token)
        call(saved_path, 'PUT', token=token)

    def available():
        return code in {x['code'] for x in call('promotions')}

    def status():
        return next(x['status'] for x in call('commerce/voucher-catalog', token=b)['offers'] if x['code']==code)

    assert available() and status()=='available'
    b_quote = call('commerce/quote', 'POST', {'code': code}, b)
    quote = call('commerce/quote', 'POST', {'code': code}, a)
    assert quote['total'] == 11500 and quote['discount'] == 1000
    address = dict(recipient='Khách kiểm thử', phone='0900000000', address='Tầng 2, địa chỉ thử', payment='cod', code=code)

    def place(token, review, expected=None):
        return call('commerce/checkout', 'POST',
                    {**address, 'key': str(uuid4()), 'expectedTotal': review['total'], 'reviewToken': review['reviewToken']},
                    token, expected)

    browser = pw.chromium.launch(executable_path=os.environ.get('CHROME'), args=['--no-sandbox','--disable-dev-shm-usage'])
    def open_admin_create(page, width):
        if width < 768:
            page.get_by_role('button', name='Tác vụ', exact=True).click()
        page.get_by_role('button', name='Tạo voucher', exact=True).click()
        dialog = page.get_by_role('dialog', name='Tạo voucher')
        expect(dialog).to_be_visible()
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth + 1')
        return dialog

    for width in (375, 1440):
        admin_page = browser.new_page(viewport={'width':width,'height':844})
        admin_page.goto(admin+'/login')
        admin_page.locator('input[type=email]').fill(auth['email'])
        admin_page.locator('input[type=password]').fill(auth['password'])
        admin_page.locator('button[type=submit]').click()
        admin_page.wait_for_url(admin+'/')
        admin_page.goto(admin+'/promotions')
        dialog = open_admin_create(admin_page, width)
        dialog.get_by_label('Mã voucher', exact=True).fill(code.lower())
        dialog.locator('#editPromoValue').fill('15')
        dialog.get_by_role('button',name='Tạo voucher',exact=True).click()
        expect(dialog.get_by_role('alert')).to_have_text('Mã đã tồn tại. Hãy chọn mã khác.')
        expect(dialog.get_by_label('Mã voucher',exact=True)).to_be_focused()
        admin_page.keyboard.press('Escape')
        expect(dialog).not_to_be_visible()
        dialog = open_admin_create(admin_page, width)
        expect(dialog.get_by_label('Mã voucher',exact=True)).to_have_value('')
        ui_code = 'QUI'+uuid4().hex[:7].upper()
        dialog.get_by_label('Mã voucher',exact=True).fill(ui_code.lower())
        dialog.locator('#editPromoValue').fill('15')
        dialog.get_by_role('button',name='Tạo voucher',exact=True).click()
        expect(dialog).not_to_be_visible()
        assert next(p for p in call('admin/promotions',token=staff) if p['code']==ui_code)['value']==15
        admin_page.close()
        print(f'PASS Admin {width}px: case-insensitive duplicate feedback/focus, cancel, clean creation')

    screens = []
    for version in ('v1','v3','v43'):
        context = browser.new_context(viewport={'width':390,'height':844}, reduced_motion='reduce')
        context.add_init_script(f"localStorage.setItem('dop_customer_access_token', {b!r})")
        page = context.new_page()
        wallet = v43+'/#vi-voucher' if version=='v43' else web+'/account?tab=vouchers&ui='+version
        page.goto(wallet)
        card = page.locator('.customer-wallet-card' if version=='v43' else '.customer212-voucher').filter(has_text=code)
        expect(card).to_be_visible()
        expect(card.get_by_role('button', name=re.compile('Chọn mã|Dùng mã|Áp dụng', re.I))).to_be_visible()
        page.screenshot(path=out/f'{version}-available.png', animations='disabled')
        screens.append((version,page,card))

    order = place(a, quote)
    assert order['total']==11500
    assert not available() and status()=='exhausted'
    assert any(x['promotionCode']==code for x in call('commerce/saved-vouchers', token=b))
    call(saved_path, 'DELETE', token=a)
    call(saved_path, 'PUT', token=a, expected=409)
    call('commerce/quote','POST',{'code':code},b,409)
    place(b,b_quote,409)
    assert not call('commerce/orders',token=b)
    for version,page,card in screens:
        page.reload()
        if version in ('v1', 'v3'):
            page.get_by_role('button', name=re.compile('^Hết hiệu lực')).click()
        else:
            page.get_by_label('Trạng thái voucher', exact=True).select_option('expired')
            issuer = page.get_by_label('Bên phát hành', exact=True)
            issuer.select_option('partner')
            expect(card).to_have_count(0)
            issuer.select_option('dop')
        expect(card.get_by_text(re.compile('hết lượt',re.I))).to_be_visible()
        expect(card.get_by_role('button', name='Bỏ lưu '+code)).to_be_enabled()
        expect(card.get_by_role('button', name=re.compile('Chọn mã|Dùng mã|Áp dụng',re.I))).to_have_count(0)
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth + 1')
        page.evaluate('document.fonts.ready')
        page.screenshot(path=out/f'{version}-voucher.png', animations='disabled')
        for width in (320,1440):
            page.set_viewport_size({'width':width,'height':844})
            expect(card.get_by_text(re.compile('hết lượt',re.I))).to_be_visible()
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth + 1'), (version,width)
        page.set_viewport_size({'width':390,'height':844})

    call('admin/orders/'+order['id'], 'PATCH', dict(status='cancelled', expectedStatus='pending'),staff)
    assert available() and status()=='available'
    assert call('commerce/quote','POST',{'code':code},b)['total']==11500
    for version,page,card in screens:
        page.reload()
        expect(card.get_by_role('button', name=re.compile('Chọn mã|Dùng mã|Áp dụng',re.I))).to_be_visible()
        page.screenshot(path=out/f'{version}-restored.png', animations='disabled')
        print(f'PASS {version}: available → exhausted/retained → available after cancellation')
    browser.close()
    print('PASS create-only, duplicate rejected, stale checkout blocked, and quota restored')
