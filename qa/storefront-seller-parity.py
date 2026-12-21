"""Compare shared seller cart data and stylesheet isolation on built UIs only.

Use a disposable demo API, the combined Storefront preview (5173), and V43 (5175).
Separate page contexts explicitly choose the UI being tested; ordering never changes UI.
"""
import json
import os
import uuid
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright, expect

assert os.environ.get('DOP_SELLER_PARITY_FIXTURE') == '1'
assert urlsplit(os.environ['DATABASE_URL']).hostname == '127.0.0.1'
assert urlsplit(os.environ['DATABASE_URL']).path.startswith('/dopmart_qa_')
DOP_SKU = ('sku-04990', 'unit-04990-pack', 1)
SELLER_SKU = ('demo-seller-poca-68', 'demo-seller-poca-68-unit', 1)
STORE = 'gian-hang-demo-tu-giao'
STORE_NAME = 'Quầy Xế Chiều Demo'
SHIP_LABELS = ['DOP Mart', STORE_NAME]

with sync_playwright() as p:
    api = p.request.new_context(base_url='http://127.0.0.1:3000/api/')
    def request(path, method='GET', data=None, token=None):
        headers = {'Authorization': 'Bearer ' + token} if token else {}
        result = api.fetch(path.lstrip('/'), method=method, headers=headers, data=data)
        assert result.ok, (path, result.status, result.text())
        return result.json()

    account = dict(email=uuid.uuid4().hex + '@example.test', name='Khách thử dùng chung ba UI',
                   password='fixture-' + uuid.uuid4().hex)
    request('customer/register', 'POST', account)
    token = request('customer/login', 'POST', account)['token']
    for sku, unit, n in (DOP_SKU, SELLER_SKU):
        request('commerce/cart/' + sku, 'PUT', {'unitId': unit, 'quantity': n}, token)
    quote = request('commerce/quote', 'POST',
                    {'code':'DOP10', 'sellerVoucherCodes':{STORE:'XECHIEU2K'}}, token)
    assert [row['total'] for row in quote['sellerOrders']] == [63630, 7000]
    assert quote['total'] == 70630
    browser = p.chromium.launch(executable_path=os.environ['CHROME'],
                               args=['--no-sandbox','--disable-dev-shm-usage'])
    for ui, route, css_prefix in [
        ('v1', 'http://127.0.0.1:5173/cart?ui=v1', '/assets/'),
        ('v3', 'http://127.0.0.1:5173/cart?ui=v3', '/assets-v3/'),
        ('v43','http://127.0.0.1:5175/#gio-hang', '/assets/'),
    ]:
        for width in (320, 390, 1440):
            view = browser.new_context(viewport={'width':width,'height':880}, reduced_motion='reduce')
            view.add_init_script("localStorage.setItem('dop_customer_access_token',"+json.dumps(token)+")")
            page = view.new_page()
            errors, assets = [], []
            page.on('pageerror', lambda e: errors.append(str(e)))
            page.on('response', lambda r: assets.append((r.url,r.status)) if r.request.resource_type == 'stylesheet' else None)
            page.goto(route, wait_until='domcontentloaded')
            if ui == 'v43':
                expect(page.locator('.cart-basket .v43-seller-heading')).to_have_text(SHIP_LABELS,timeout=15000)
            else:
                expect(page.locator('html')).to_have_attribute('data-storefront-design',ui,timeout=15000)
                expect(page.locator('#cart-view')).to_contain_text(STORE_NAME,timeout=15000)
                expect(page.locator('#cart-view')).to_contain_text('DOP Mart')
            expect(page.get_by_text('Lốc 6 lon',exact=False).first).to_be_visible()
            expect(page.get_by_text('Gói 68g',exact=False).first).to_be_visible()
            assert urlsplit(page.url).netloc == urlsplit(route).netloc
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth+2')
            assert assets and all(urlsplit(url).netloc == urlsplit(route).netloc
                                  and urlsplit(url).path.startswith(css_prefix) and status<400
                                  for url,status in assets), (ui,assets)
            tokens = page.evaluate("() => ['--v2-stage-yellow','--reference-banner-ink'].map(k => !!getComputedStyle(document.documentElement).getPropertyValue(k).trim())")
            assert tokens == [ui == 'v3', ui == 'v43'], (ui,tokens)
            assert not errors, (ui,errors)
            cart = request('commerce/cart',token=token)
            assert sorted((r['productId'],r['unitId'],r['quantity']) for r in cart) == sorted((DOP_SKU,SELLER_SKU))
            checked = request('commerce/quote', 'POST',
                              {'code':'DOP10','sellerVoucherCodes':{STORE:'XECHIEU2K'}},token)
            assert checked['reviewToken'] == quote['reviewToken']
            print(f'PASS {ui} {width}px: same authenticated cart, exact units, seller split, shared quote, only its CSS',flush=True)
            view.close()
    browser.close()
