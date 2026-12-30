"""Real browser receipts after cancellation. Run only with the marketplace demo QA stack."""
import json
import os
from pathlib import Path
from urllib.parse import urlsplit
from uuid import uuid4

from playwright.sync_api import expect, sync_playwright

assert os.environ.get('DOP_MARKETPLACE_INBOX_FIXTURE') == '1'
database = urlsplit(os.environ['DATABASE_URL'])
assert database.hostname == '127.0.0.1' and database.path.startswith('/dopmart_qa_')
report = Path(os.environ['DOP_DEMO_ACCOUNT_REPORT']).read_text()
assert 'DB: ' + database.path[1:] + '.' in report
SHOP = 'gian-hang-demo-tu-giao'
SELLER = ('demo-seller-poca-68', 'demo-seller-poca-68-unit')
DOP = ('sku-04990', 'unit-04990-pack')
PROMOS = {'code': 'DOP10', 'sellerVoucherCodes': {SHOP: 'XECHIEU2K'}}
TOTAL = 'Tổng phần đơn không hủy'

with sync_playwright() as p:
    http = p.request.new_context(base_url='http://127.0.0.1:3000/api/')
    browser = p.chromium.launch(executable_path=os.environ['CHROME'], args=['--no-sandbox'])

    def call(path, token=None, method='GET', body=None, expected=200):
        res = http.fetch(path, method=method, data=body,
                         headers={'Authorization': 'Bearer ' + token} if token else {})
        assert (res.ok if expected == 200 else res.status == expected), (path, res.status, res.text())
        return res.json()

    def account():
        credentials = {'email': uuid4().hex + '@example.test', 'password': 'QA-' + uuid4().hex}
        call('customer/register', method='POST', body={**credentials, 'name': 'Khách thử hủy đơn'})
        return call('customer/login', method='POST', body=credentials)['token']

    owner_email = 'customer03@dopmart.vn'
    owner_pw = next(line.split('`')[3] for line in report.splitlines() if '`' + owner_email + '`' in line)
    owner = call('customer/login', method='POST', body={'email': owner_email, 'password': owner_pw})['token']
    staff = call('auth/login', method='POST', body={'email': os.environ['ADMIN_EMAIL'],
                                                   'password': os.environ['ADMIN_PASSWORD']})['accessToken']

    def add(prefix, token, line):
        sku, unit = line
        call(prefix + '/' + sku, token, 'PUT', {'unitId': unit, 'quantity': 1})

    def place(prefix, token, promos=PROMOS):
        quote = call(prefix + '/quote', token, 'POST', promos)
        return call(prefix + '/checkout', token, 'POST', {
            **promos, 'reviewToken': quote['reviewToken'], 'expectedTotal': quote['total'], 'key': uuid4().hex,
            'recipient': 'Khách thử', 'phone': '0900000000', 'address': 'Tầng 2 thử nghiệm', 'payment': 'cod',
        })

    def act(order, side, status, former, expected=200):
        path, token = 'admin/orders/' + order['id'], staff
        if side == 'seller':
            part = next(x for x in order['sellerOrders'] if x['partnerStoreId'] == SHOP)
            path, token = 'seller/orders/' + part['id'], owner
        call(path, token, 'PATCH', {'status': status, 'expectedStatus': former}, expected)

    def view(context, version, order, group=None):
        page = context.new_page()
        if version == 'v43':
            route = '#tham-gia/' + group['inviteCode'] if group else '#don-hang/' + order['id']
            page.goto('http://127.0.0.1:5175/' + route)
        else:
            route = '/group-order/' + group['inviteCode'] + '?ui=' + version if group else '/orders?ui=' + version + '&order=' + order['id']
            page.goto('http://127.0.0.1:5173' + route)
            expect(page.locator('html')).to_have_attribute('data-storefront-design', version)
        return page

    def amount(page, label, value):
        value_row = page.get_by_text(label, exact=True).filter(visible=True).first.locator('..')
        expect(value_row).to_contain_text(value, timeout=15000)

    for version in ('v1', 'v3', 'v43'):
        if os.environ.get('DOP_CANCELLATION_UI') not in (None, version):
            continue
        buyer = account()
        ctx = browser.new_context(viewport={'width': 1440 if version == 'v1' else 390, 'height': 900}, reduced_motion='reduce')
        ctx.add_init_script("localStorage.setItem('dop_customer_access_token'," + json.dumps(buyer) + ")")

        for line in (DOP, SELLER):
            add('commerce/cart', buyer, line)
        personal = place('commerce', buyer)
        page = view(ctx, version, personal)
        expect(page.get_by_role('heading', name='Theo dõi theo bên bán' if version == 'v43' else 'Phần đơn theo từng bên bán')).to_be_visible()
        expect(page.get_by_text(TOTAL, exact=True)).to_have_count(0)
        act(personal, 'dop', 'confirmed', 'pending')
        act(personal, 'dop', 'shipping', 'confirmed')
        if version == 'v43':
            page.goto('http://127.0.0.1:5175/#trang-chu')
        bell = page.locator('[data-action-label="Thông báo"]').filter(visible=True).first
        bell.click()
        act(personal, 'seller', 'cancelled', 'pending')
        rows = page.locator('.notification-row').filter(has_text='Đã hủy một phần đơn hàng').filter(has_text=personal['id'][-8:])
        expect(rows).to_have_count(1, timeout=15000)
        expect(rows).to_contain_text('Quầy Xế Chiều Demo đã hủy và không thu tiền')
        rows.get_by_role('link').click()
        act(personal, 'seller', 'cancelled', 'pending', 409)
        brief = call('commerce/notifications', buyer)['items']
        cancels = [notice for notice in brief if notice['kind'] == 'order_fulfillment_cancelled'
                   and notice['href'] == '/orders?order=' + personal['id']]
        assert len(cancels) == 1
        page.reload()
        amount(page, 'Tổng lúc đặt', '70.630')
        amount(page, TOTAL, '63.630')
        if version in ('v1', 'v3'):
            expect(page.get_by_text('Tổng ưu đãi sản phẩm lúc đặt', exact=True).first).to_be_visible()
            expect(page.get_by_text('Ưu đãi sản phẩm · DOP10', exact=True)).to_have_count(0)
            expect(page.get_by_text('Giảm lúc đặt', exact=False).filter(has_text='XECHIEU2K').first).to_be_visible()
        if version == 'v3':
            page.emulate_media(forced_colors='active')
            assert page.evaluate("matchMedia('(forced-colors: active)').matches")
            amount(page, TOTAL, '63.630')
            page.emulate_media(forced_colors='none')
        act(personal, 'dop', 'completed', 'shipping')
        page.reload()
        amount(page, TOTAL, '63.630')
        assert next(o for o in call('commerce/orders', buyer) if o['id'] == personal['id'])['status'] == 'completed'
        page.close()

        for line in (DOP, SELLER):
            add('commerce/cart', buyer, line)
        cancelled = place('commerce', buyer)
        act(cancelled, 'seller', 'cancelled', 'pending')
        act(cancelled, 'dop', 'cancelled', 'pending')
        page = view(ctx, version, cancelled)
        amount(page, 'Giá trị đơn trước khi hủy', '70.630')
        expect(page.get_by_text(TOTAL, exact=True)).to_have_count(0)
        expect(page.get_by_text('Không cần thanh toán.', exact=True).first).to_be_visible()
        page.close()

        room = call('commerce/group-orders', buyer, 'POST', {'name': 'Nhóm thử hủy phần DOP', 'durationMinutes': 30})
        prefix = 'commerce/group-orders/' + room['id']
        # A second participant is not required for this monetary scenario; one member orders from both sides.
        for line in (DOP, SELLER):
            add(prefix + '/items', buyer, line)
        call(prefix + '/ready', buyer, 'POST', {})
        group_order = place(prefix, buyer)
        page = view(ctx, version, group_order, room)
        expect(page.get_by_text(TOTAL, exact=True)).to_have_count(0)
        act(group_order, 'dop', 'cancelled', 'pending')
        act(group_order, 'seller', 'confirmed', 'pending')
        act(group_order, 'seller', 'shipping', 'confirmed')
        page.reload()
        if version in ('v1', 'v3'):
            costs = page.locator('.gs-placed-cost-detail')
            expect(costs).to_be_visible()
            costs.locator('summary').click()
            expect(costs).to_have_attribute('open', '')
        amount(page, 'Tổng lúc đặt', '70.630')
        amount(page, TOTAL, '7.000')
        act(group_order, 'seller', 'completed', 'shipping')
        page.reload()
        amount(page, TOTAL, '7.000')
        assert call(prefix, buyer)['order']['status'] == 'completed'
        ctx.close()
        print('PASS', version, 'personal & group receipts: no cancellation, partial, full and completed remainder', flush=True)
    browser.close()
