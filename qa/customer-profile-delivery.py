"""Run only on a fresh disposable V1 guest QA database after db:setup."""
import os
import re
import json
import subprocess
from pathlib import Path
from playwright.sync_api import expect, sync_playwright

root = Path(__file__).resolve().parents[1]
db = os.environ['DATABASE_URL']
assert re.fullmatch(r'postgresql://[^@]+@127\.0\.0\.1:\d+/dopmart_qa_guest_[a-z0-9_]+', db)
report = (root / 'TEST_LOGIN_ACCOUNTS.generated.md').read_text(encoding='utf-8')
assert 'DB: ' + db.split('/')[-1] + '.' in report
store = 'http://127.0.0.1:5173'
admin = 'http://127.0.0.1:5174'
email = 'customer01@dopmart.vn'


def login(page, url, account, user, password, submit):
    secret = next(line for line in report.splitlines() if f'`{account}`' in line).split('`')[3]
    page.goto(url)
    page.locator(user).fill(account)
    page.locator(password).fill(secret)
    page.locator(submit).click()
    page.wait_for_url(lambda current: '/login' not in current)


def history():
    script = """
    const client = new (require('pg').Client)({connectionString: process.env.DATABASE_URL});
    (async () => {
      await client.connect();
      try {
        const result = await client.query(
          'SELECT id, recipient, phone, address FROM "Order" WHERE "customerId"=$1 ORDER BY id',
          ['seed-customer-1']);
        console.log(JSON.stringify(result.rows));
      } finally { await client.end(); }
    })();
    """
    return json.loads(subprocess.check_output(['node', '-e', script], cwd=root / 'apps/api', text=True))


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ['CHROME'], args=['--no-sandbox'])
    staff = browser.new_page(viewport={'width': 1440, 'height': 900})
    width = int(os.environ.get('QA_WIDTH', '390'))
    customer = browser.new_page(viewport={'width': width, 'height': 900})
    customer.set_default_timeout(10000)
    staff.set_default_timeout(10000)
    before = history()
    assert before
    login(staff, admin + '/login', 'tu.anh.admin@dopmart.vn', '#email', '#password', '#submitBtn')
    login(customer, store + '/login?ui=v1', email, '#auth-contact', '#auth-pass', '.commerce-auth-submit')
    customer.goto(store + '/account?tab=profile')
    name = 'QA Profile 326'
    customer.locator('#account-prof-name').fill(name)
    customer.locator('#account-prof-phone').fill('0989123456')
    with customer.expect_response(lambda r: r.url.endswith('/profile') and r.request.method == 'PATCH') as update:
        customer.locator('form:has(#account-prof-name) button[type=submit]').click()
    assert update.value.ok
    customer.reload()
    expect(customer.locator('#account-prof-name')).to_have_value(name)
    expect(customer.locator('#account-prof-phone')).to_have_value('0989123456')
    staff.goto(admin + '/customers')
    staff.locator('input.pos-search:visible').first.fill(email)
    expect(staff.get_by_text(name, exact=True).first).to_be_visible()
    print('PASS V1 profile reload and Admin customer search')

    customer.goto(store + '/account?tab=addresses')
    customer.get_by_role('button', name='Thêm địa chỉ', exact=True).click()
    fields = {'name': 'QA Recipient', 'phone': '0911222333', 'street': 'Bàn QA 326'}
    for key, value in fields.items():
        customer.locator('#account-addr-' + key).fill(value)
    with customer.expect_response(lambda r: r.url.endswith('/addresses') and r.request.method == 'POST') as saved:
        customer.get_by_role('button', name='Lưu địa chỉ', exact=True).click()
    assert saved.value.ok
    customer.reload()
    expect(customer.get_by_text(fields['street'], exact=True).first).to_be_visible()
    customer.goto(store + '/checkout?ui=v1')
    customer.locator('#checkout-saved-address').click()
    customer.get_by_role('option', name=fields['street']).click()
    for key, value in fields.items():
        expect(customer.locator('#chk-' + key)).to_have_value(value)
    assert history() == before
    print(f'PASS V1 {width}px saved recipient, phone and address at checkout, {len(before)} historical orders unchanged')
    browser.close()
