"""Run with the built dual storefront and an isolated local QA API."""
import os
import re
import uuid
from playwright.sync_api import expect, sync_playwright

assert re.fullmatch(r'postgresql://[^@]+@127\.0\.0\.1:\d+/dopmart_qa_[a-z_]+', os.environ['DATABASE_URL'])
root = 'http://127.0.0.1:3000'
code = 'REFRESH' + uuid.uuid4().hex[:8].upper()
user = dict(name='Khách thử', email=uuid.uuid4().hex+'@example.test', password=uuid.uuid4().hex)

with sync_playwright() as pw:
    api = pw.request.new_context(base_url=root+'/api/', fail_on_status_code=True)
    staff = api.post('auth/login', data=dict(email=os.environ['DOP_QA_STAFF_EMAIL'],
                     password=os.environ['DOP_QA_STAFF_PASSWORD'])).json()['accessToken']
    api.post('customer/register', data=user)
    token = api.post('customer/login', data=user).json()['token']

    def activate(active):
        api.put('admin/promotions/'+code, headers={'Authorization':'Bearer '+staff},
                data=dict(kind='fixed', minimum=0, value=1000, active=active))

    activate(True)
    api.put('commerce/saved-vouchers/'+code, headers={'Authorization':'Bearer '+token})
    browser = pw.chromium.launch(executable_path=os.environ['CHROME'], args=['--no-sandbox'])
    for version in ('v1', 'v3'):
        activate(True)
        page = browser.new_page()
        page.goto(root+'/?ui='+version)
        page.evaluate("token => localStorage.setItem('dop_customer_access_token', token)", token)
        with page.expect_response(lambda r: r.url.endswith('/commerce/saved-vouchers')) as initial:
            page.goto(root+'/account?ui='+version)
        assert initial.value.json() == [{'promotionCode':code, 'status':'available'}]
        activate(False)
        page.locator('a[href*="tab=vouchers"]:visible').first.click()
        expect(page.get_by_role('button', name='Tạm dừng '+code)).to_be_disabled()
        expect(page.get_by_role('button', name='Bỏ lưu '+code)).to_be_enabled()
        page.close()
        print('PASS wallet refresh', version)
    # V43 runs on its own origin, but shares the customer's wallet.
    v43 = 'http://127.0.0.1:5175/'
    page = browser.new_page(viewport={'width':390, 'height':844})
    page.goto(v43)
    page.evaluate("token => localStorage.setItem('dop_customer_access_token', token)", token)
    page.goto(v43+'#vi-voucher')
    page.reload()
    card = page.locator('.customer-wallet-card').filter(has_text=code)
    expect(card.get_by_text('Tạm dừng', exact=True)).to_be_visible()
    expect(card.get_by_role('button')).to_have_count(1)
    expect(card.get_by_role('button', name='Bỏ lưu '+code)).to_be_enabled()
    print('PASS paused voucher V43')
    browser.close()
