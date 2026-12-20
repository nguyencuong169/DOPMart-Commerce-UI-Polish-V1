"""Browser regression for the Admin release findings. Requires a disposable seeded DB, API and Admin.
Set DATABASE_URL, PASS_QA and CHROME; run with python qa/admin-release-controls.py.
"""
import os, re, subprocess
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

db = os.environ['DATABASE_URL']
assert re.fullmatch(r'postgresql://[^@]+@127\.0\.0\.1:\d+/dopmart_qa_[a-z_]+', db)
base, api = 'http://127.0.0.1:5174', 'http://127.0.0.1:3000/api'
captures = Path(os.environ.get('DOP_ADMIN_RELEASE_OUTPUT', '/tmp/dop-admin-release-controls'))
captures.mkdir(exist_ok=True)
roles = {'warehouse':'WAREHOUSE_STAFF','sales':'SALES_STAFF','basic':'STAFF',
         'super':'SUPER_ADMIN','store':'STORE_MANAGER','product':'PRODUCT_MANAGER'}
def sql(query):
    return subprocess.check_output(['psql',db,'-AXt','-v','ON_ERROR_STOP=1','-c',query],text=True).strip()
for name, role in roles.items():
    sql(f"""INSERT INTO "Staff"(id,email,name,role,"passwordHash",active)
    SELECT 'qa-{name}','qa-{name}@example.test','QA {name}','{role}',"passwordHash",true
    FROM "Staff" WHERE id='seed-staff-1' ON CONFLICT DO NOTHING""")

states, auth = {}, {}

def login(browser,name,w,h):
    ctx = browser.new_context(viewport={'width':w,'height':h}, is_mobile=w<500,has_touch=w<500,timezone_id='Asia/Ho_Chi_Minh',reduced_motion='reduce',storage_state=states.get(name))
    p=ctx.new_page();p.set_default_timeout(8500)
    if name not in states:
        p.goto(base+'/login')
        p.locator('input[type=email]').fill(f'qa-{name}@example.test')
        p.locator('input[type=password]').fill(os.environ['PASS_QA'])
        with p.expect_response(lambda r:r.url.endswith('/api/auth/login')) as req:
            p.locator('button[type=submit]').click()
        assert req.value.ok, (name, req.value.status, req.value.text())
        auth[name] = {'Authorization':'Bearer '+req.value.json()['accessToken']}
        p.wait_for_url(base+'/')
        states[name] = ctx.storage_state()
    else:
        p.goto(base+'/')
    return ctx,p

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox'])
    for w,h in [(1440,900),(768,1024),(375,812)]:
        ctx,p=login(browser,'super',w,h)
        search=p.locator('input.pos-search')
        p.keyboard.press('/')
        expect(search).to_be_focused()
        search.fill('qa-khong-khop-123')
        expect(p.locator('#stockSection')).to_contain_text('Không có SKU cần chú ý khớp từ khóa')
        p.screenshot(path=captures/f'dashboard-{w}.png',animations='disabled')
        clear=p.get_by_role('button',name='Xóa từ khóa tìm kiếm',exact=True)
        if w<=768: clear.tap() if w<500 else clear.click()
        else: clear.focus(); clear.press('Enter')
        expect(search).to_be_focused()
        expect(search).to_have_value('')
        expect(clear).to_have_count(0)
        expect(p.locator('.dashboard-order-row').first).to_be_visible()
        expect(p.locator('.dashboard-stock-row').first).to_be_visible()
        with p.expect_response(lambda r:'/admin/orders/worklist?' in r.url and r.ok):
            p.goto(base+'/orders')
        with p.expect_response(lambda r:'/admin/orders/worklist?' in r.url and 'demo-order-confirmed' in r.url and r.ok):
            search.fill('demo-order-confirmed')
        p.get_by_role('button',name='Xóa từ khóa tìm đơn',exact=True).click()
        expect(search).to_have_value('')
        expect(search).to_be_focused()
        p.goto(base+'/products')
        p.locator('input.pos-search').fill('sku-00457')
        row=p.locator('.catalog-product-row:visible,.m-prod-card:visible').first
        expect(row).to_contain_text('sku-00457')
        row.get_by_role('button',name=re.compile(r'Nhập \d+')).click()
        dialog=p.get_by_role('dialog',name='NHẬP KHO',exact=True)
        expect(dialog).to_be_visible()
        product = dialog.get_by_role('combobox',name='Sản phẩm')
        expect(product).to_have_value('sku-00457')
        assert product.evaluate('(el) => el.labels.length') == 1
        p.screenshot(path=captures/f'stock-{w}.png',animations='disabled')
        visible_fields=dialog.locator('input.pos-input,textarea.pos-input')
        labeled=visible_fields.evaluate_all('xs => xs.map(x => x.labels.length)')
        assert labeled==[1, 1, 1, 1],(w,labeled)
        count=dialog.get_by_role('spinbutton',name='SỐ LƯỢNG NHẬP')
        cost=dialog.get_by_role('spinbutton',name=re.compile('ĐƠN GIÁ NHẬP'))
        supplier=dialog.get_by_role('textbox',name='NHÀ CUNG CẤP')
        note=dialog.get_by_role('textbox',name='GHI CHÚ')
        dialog.locator('label').filter(has_text='SỐ LƯỢNG NHẬP').click()
        expect(count).to_be_focused()
        for loc,value in [(count,'2'),(cost,'10000'),(supplier,'QA label'),(note,'QA note')]:loc.fill(value)
        assert p.evaluate('document.documentElement.scrollWidth <= innerWidth')
        dlg_cancel=dialog.get_by_role('button',name='Hủy',exact=True)
        dlg_cancel.click()
        expect(dialog).to_have_count(0)
        if w==1440:
            before=int(sql("""SELECT quantity FROM "Inventory" WHERE "productId"='sku-00457'"""))
            row.get_by_role('button',name=re.compile(r'Nhập \d+')).click()
            dialog.get_by_role('spinbutton',name='SỐ LƯỢNG NHẬP').fill('2')
            dialog.get_by_role('spinbutton',name=re.compile('ĐƠN GIÁ NHẬP')).fill('10000')
            dialog.get_by_role('button',name='Xác nhận nhập',exact=True).click()
            expect(dialog).to_have_count(0)
            assert int(sql("""SELECT quantity FROM "Inventory" WHERE "productId"='sku-00457'"""))==before+2
        ctx.close()
        print(f'Dashboard, Orders, stock form {w}x{h} PASS',flush=True)
    for role in roles:
        ctx,p=login(browser,role,1440,900)
        nav=p.locator('.pos-nav').get_by_role('button',name='Combo',exact=True)
        permitted=role in {'super','store','product'}
        expect(nav).to_have_count(int(permitted))
        if role=='warehouse':
            p.screenshot(path=captures/f'warehouse.png',animations='disabled')
        if permitted:
            with p.expect_response(lambda r:r.url.endswith('/api/admin/combos') and r.ok):
                nav.click()
            expect(p.get_by_role('button',name='+ Tạo Combo',exact=True)).to_be_visible()
        else:
            paths=[]
            p.on('request',lambda r:paths.append(r.url) if '/api/admin/combos' in r.url else None)
            p.goto(base+'/combos')
            p.wait_for_url(base+'/')
            expect(p.get_by_role('heading',name='Tổng quan')).to_be_visible()
            expect(p.get_by_role('button',name='+ Tạo Combo',exact=True)).to_have_count(0)
            assert not paths
        res=p.request.get(api+'/admin/combos',headers=auth[role])
        assert res.status==(200 if permitted else 403),(role,res.status)
        ctx.close()
        if role=='warehouse':
            mobile,p=login(browser,role,375,812)
            p.get_by_role('button',name='Mở menu điều hướng đầy đủ').click()
            expect(p.get_by_role('button',name='Đóng menu',exact=True)).to_be_visible()
            expect(p.locator('.pos-nav').get_by_role('button',name='Combo',exact=True)).to_have_count(int(permitted))
            expect(p.locator('.pos-nav').get_by_role('button',name='Tồn kho',exact=True)).to_be_visible()
            p.screenshot(path=captures/f'warehouse-mobile.png',animations='disabled')
            mobile.close()
        print(f'Combo UI, deep link or authorized nav, API check for {role} PASS',flush=True)
