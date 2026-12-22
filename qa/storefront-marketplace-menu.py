"""Live local marketplace regression. Run with a DB explicitly seeded for QA."""
import json
import os
import re
from urllib.parse import urlsplit
from uuid import uuid4
from playwright.sync_api import expect, sync_playwright

assert os.environ.get('DOP_MARKETPLACE_ADMIN_FIXTURE') == '1'
db = urlsplit(os.environ['DATABASE_URL'])
assert db.hostname == '127.0.0.1' and db.path.startswith('/dopmart_qa_')
ui = {v: os.environ['DOP_MARKETPLACE_' + v] for v in ('V1', 'V3', 'V43')}
admin_url = os.environ['DOP_MARKETPLACE_ADMIN']
api_url = os.environ['DOP_MARKETPLACE_API']
assert all(urlsplit(url).hostname in ('127.0.0.1', 'localhost') for url in [api_url, admin_url, *ui.values()])
seller_id = 'menu-qa-' + uuid4().hex[:8]
seller_name = 'Quầy Menu QA ' + seller_id[-6:]

with sync_playwright() as p:
    api_context = p.request.new_context(base_url=api_url + '/')
    browser = p.chromium.launch(executable_path=os.environ['DOP_BROWSER'], args=['--no-sandbox', '--disable-dev-shm-usage'])

    def api(path, method='GET', data=None, token=None, expected=None):
        rsp = api_context.fetch(path, method=method, data=data, headers={'Authorization': 'Bearer ' + token} if token else {})
        assert rsp.ok if expected is None else rsp.status == expected, (path, rsp.status, rsp.text())
        return rsp.json()

    def account():
        fields = dict(email=uuid4().hex+'@example.test', password='Fixture-'+uuid4().hex, name='Khách QA')
        api('customer/register', 'POST', fields)
        return api('customer/login', 'POST', fields)['token']

    owner = account()
    buyer = account()
    credentials = dict(email=os.environ['ADMIN_EMAIL'], password=os.environ['ADMIN_PASSWORD'])
    staff = api('auth/login', 'POST', credentials)['accessToken']
    api('seller/register', 'POST', dict(id=seller_id, name=seller_name, operationsContact='QA local'), owner)
    api(f'partner-stores/{seller_id}', expected=404)
    admin = browser.new_page(viewport={'width': 1440, 'height': 900}, reduced_motion='reduce')
    admin.goto(admin_url+'/login')
    admin.locator('#email').fill(credentials['email'])
    admin.locator('#password').fill(credentials['password'])
    admin.locator('#submitBtn').click()
    admin.wait_for_url(admin_url+'/')
    admin.goto(admin_url+'/partner-stores')
    row = admin.locator('tr').filter(has_text=seller_name)
    def action(label, title):
        row.get_by_role('button', name=label, exact=True).click()
        dialog = admin.get_by_role('dialog', name=title, exact=True)
        dialog.get_by_role('button', name='Xác nhận', exact=True).click()
    action('Duyệt mở', 'Duyệt mở gian hàng?')
    expect(row.get_by_role('button',name='Tạm nghỉ',exact=True)).to_be_visible()
    # This browser has loaded the catalog before the seller publishes any product.
    old_v43 = browser.new_page(viewport={'width':390,'height':850},reduced_motion='reduce')
    old_v43.add_init_script("localStorage.setItem('dop_customer_access_token',"+json.dumps(buyer)+")")
    old_v43.goto(ui['V43']+'/#gian-hang')
    expect(old_v43.locator(f'[data-store="{seller_id}"]')).to_contain_text('Chưa có món được niêm yết.')
    start_time = old_v43.evaluate('performance.timeOrigin')
    old_v43.evaluate("location.hash='trang-chu'")
    expect(old_v43).to_have_url(re.compile('#trang-chu'))
    created = {}
    for i in range(9):
        obj = api('seller/products', 'POST', dict(name=f'Món QA {i+1:02}', category='dry', active=True, units=[
            dict(name='Gói QA', price=9000, multiplier=1, isDefault=True),
            dict(name='Lốc QA 6 gói', price=49000, multiplier=6),
        ]), owner)
        created[obj['id']] = obj
        api('seller/products/'+obj['id']+'/stock','POST',dict(delta=2 if i==0 else 20,reason='Nhập hàng mẫu QA',key=uuid4().hex),owner)
    brief = api(f'partner-stores/{seller_id}')
    assert brief['activeProductCount'] == 9 and brief['availableProductCount'] == 9
    assert len(brief['previewProducts']) == 8
    full = api(f'partner-stores/{seller_id}?fullMenu=1')
    assert {x['id'] for x in full['previewProducts']} == set(created)
    ninth = full['previewProducts'][8]
    unit = next(u for u in created[ninth['id']]['units'] if u['multiplier']==1)
    paths = {'V1':'/partner-stores','V3':'/community?tab=shops','V43':'/#gian-hang'}
    views = {}
    for version, path in paths.items():
        if version == 'V43':
            page = old_v43
            page.evaluate("location.hash='gian-hang'")
        else:
            page = browser.new_page(viewport={'width':390,'height':850},reduced_motion='reduce')
            page.add_init_script("localStorage.setItem('dop_customer_access_token',"+json.dumps(buyer)+")")
            page.goto(ui[version]+path)
        booth = page.locator(f'[data-store="{seller_id}"], [data-store-id="{seller_id}"]').first
        expect(booth).to_be_visible(timeout=20000)
        if version == 'V43':
            expect(booth).to_contain_text('Hiện 4 / 9 món')
            booth.get_by_role('button', name='Xem thêm món').click()
            expect(booth.locator('.v43-market-dish')).to_have_count(9)
            dish = booth.locator('.v43-market-dish').filter(has_text=ninth['name'])
            with page.expect_response(lambda r: '/commerce/cart/'+ninth['id'] in r.url and r.request.method=='PUT') as add:
                dish.locator('.v43-market-add').click()
            assert add.value.ok and add.value.request.post_data_json['unitId']==unit['id']
            assert any(line['productId']==ninth['id'] and line['unitId']==unit['id'] for line in api('commerce/cart',token=buyer))
        else:
            shown = 6 if version=='V1' else 4
            expect(booth.locator('[data-market-dish]')).to_have_count(shown)
            expect(booth).to_contain_text(f'Xem trước {shown} / 9 món')
            if version=='V1':
                assert page.locator('#'+page.locator('#v2-office-shops').get_attribute('aria-labelledby')).count()==1
            if version=='V1':
                assert page.get_by_role('group',name='Lọc trạng thái gian hàng').evaluate('e=>e.scrollWidth<=e.clientWidth+1')
        if version == 'V43':
            with page.expect_response(lambda r: '/api/products/'+ninth['id'] in r.url and r.ok):
                dish.locator('.v43-market-product').click()
            expect(page.get_by_role('heading',name=ninth['name'],exact=True)).to_be_visible()
            expect(page.locator('.sale-unit-select select')).to_contain_text('Lốc QA 6 gói')
            assert page.evaluate('performance.timeOrigin')==start_time
            print('PASS V43 opens a newly listed exact product without reloading the shell.',flush=True)
            page.evaluate("location.hash='gian-hang'")
            expect(booth).to_be_visible()
        views[version]=(page,booth)
    action('Tạm nghỉ','Tạm nghỉ nhận đơn?')
    expect(row.get_by_role('button',name='Mở bán',exact=True)).to_be_visible()
    paused=api(f'partner-stores/{seller_id}?fullMenu=1')
    assert not paused['isOpenNow'] and paused['availableProductCount']==0
    for version,(page,booth) in views.items():
        page.reload()
        expect(booth).to_contain_text('Đang tạm nghỉ')
        button = booth.locator('.v43-market-add' if version=='V43' else 'button[aria-label^="Tạm nghỉ"]').first
        expect(button).to_be_disabled()
    action('Mở bán','Mở bán lại gian hàng?')
    expect(row.get_by_role('button',name='Tạm nghỉ',exact=True)).to_be_visible()
    assert api(f'partner-stores/{seller_id}')['isOpenNow']
    for version,(page,booth) in views.items():
        page.reload()
        expect(booth).to_contain_text('Đang nhận đơn')
    # A plain PDP URL from the catalog must not send every pack of the same SKU to checkout.
    v1, _ = views['V1']
    for u in created[ninth['id']]['units']:
        api('commerce/cart/'+ninth['id'], 'PUT', dict(unitId=u['id'], quantity=1), buyer)
    v1.goto(ui['V1']+'/product?id='+ninth['id'])
    base_choice = v1.get_by_role('radio', name=re.compile('^Gói QA'))
    expect(base_choice).to_have_attribute('aria-checked','true')
    v1.get_by_role('button',name='Mua ngay',exact=True).filter(visible=True).first.click()
    expect(v1).to_have_url(re.compile('/checkout'))
    chosen = v1.locator('.checkout25-order-item')
    expect(chosen).to_have_count(1)
    expect(chosen).to_contain_text('Gói QA')
    expect(chosen).not_to_contain_text('Lốc QA')
    print('PASS V1 plain product URL buys only the selected unit even with two units in cart.',flush=True)
    print('PASS admin approval → 9 products, exact 9th SKU/unit quick-add V43, correct preview counts, pause/reopen reflected V1/V3/V43.',flush=True)
    browser.close()
