"""Run after db:setup on disposable PostgreSQL. Never use real API accounts."""
import json
from collections import Counter
import os
from pathlib import Path
import re
from urllib.request import Request, urlopen

assert os.environ.get('DOP_CATALOG_DEMO_QA') == '1'
api = 'http://127.0.0.1:3000'

def get(path, port=3000, body=None, token=None):
    headers = {'Content-Type': 'application/json'}
    if token:
        headers['Authorization'] = 'Bearer ' + token
    with urlopen(Request(f'http://127.0.0.1:{port}'+path, headers=headers,
                         data=None if body is None else json.dumps(body).encode()), timeout=10) as res:
        return json.load(res)

products = get('/api/products?availableOnly=1')
ids = {row['id'] for row in products}
for port in (5173,5174,5175):
    assert {row['id'] for row in get('/api/products?availableOnly=1', port)} == ids, port
assert get('/api/categories') and get('/api/promotions')
assert any(row['category']=='combo' for row in products)
ordinary = {p['id']:p for p in products if p['category'] != 'combo'}
groups = {shelf: {p['id'] for p in ordinary.values() if p['homeShelf'] == shelf}
          for shelf in ('new','sale','best')}
assert all(groups.values()), groups
assert all(a.isdisjoint(b) for i,a in enumerate(groups.values()) for b in list(groups.values())[i+1:])
assert [u['multiplier'] for u in ordinary['sku-00362']['units']] == [1,4]
assert [u['multiplier'] for u in ordinary['sku-04990']['units']] == [1,6]
for p in ordinary.values():
    u = min(p['units'], key=lambda unit: unit['multiplier'])
    assert u['multiplier'] == 1
    path = u.get('imagePath') or p['imagePath']
    with urlopen(api+'/'+path.lstrip('/'),timeout=10) as res:
        assert res.headers.get_content_type().startswith('image/') and res.read(10)
    for pack in p['units'][1:]:
        assert 1 < pack['multiplier'] and pack['price'] < u['price']*pack['multiplier']
accounts = re.findall(r'\| ([A-Z_]+) \| `([^\n`]+)` \| `([^\n`]+)` \|',
                      Path('TEST_LOGIN_ACCOUNTS.generated.md').read_text())
assert len(accounts) == 6
for role,email,password in accounts:
    result = get('/api/customer/login' if role=='CUSTOMER' else '/api/auth/login',
                 body={'email':email,'password':password})
    assert 'accessToken' in result or 'token' in result, role
    if role=='SUPER_ADMIN':
        orders = get('/api/admin/orders', token=result['accessToken'])
        assert isinstance(orders,list)
        counts = Counter(o['status'] for o in orders)
        assert counts == {'completed': 7, 'pending': 1, 'confirmed': 1, 'shipping': 1, 'cancelled': 1}, counts
print(f'4 ports, {len(ordinary)} SKUs, {len(accounts)} logins; distinct shelves:', {k:len(v) for k,v in groups.items()})

if os.getenv('CHROME'):
    from playwright.sync_api import expect, sync_playwright
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.environ['CHROME'], args=['--no-sandbox'])
        for width in (1440, 390):
            page = browser.new_page(viewport={'width':width,'height':900}, reduced_motion='reduce')
            page.goto('http://127.0.0.1:5173/')
            official = []
            for shelf in ('new', 'sale', 'best'):
                cards = page.locator(f'#{shelf}-shelf article.product-card:not(.loading) a.product-media[href*="id="]')
                expect(cards.first).to_be_attached()
                official.append(set(cards.evaluate_all('(els)=>els.map(el=>new URL(el.href).searchParams.get("id"))')))
            assert all(a.isdisjoint(b) for i,a in enumerate(official) for b in official[i+1:])
            prototype = []
            for slug in ('san-pham-moi','khuyen-mai','ban-chay'):
                page.goto('http://127.0.0.1:5175/#'+slug)
                cards = page.locator('.shop-card-link[data-act="detail"]')
                expect(cards.first).to_be_attached()
                prototype.append(set(cards.evaluate_all('(els)=>els.map(el=>el.dataset.id)')))
            assert all(a.isdisjoint(b) for i,a in enumerate(prototype) for b in prototype[i+1:])
            page.close()
        browser.close()
    print('Storefront and V43 render separate New/Sales/Best shelves at 1440 px and 390 px')
