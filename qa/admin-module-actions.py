"""Exercise Admin task placement, focus, route ownership and roles on a disposable seed."""
import io
import json
import os
from pathlib import Path
import re
import subprocess

import openpyxl
from playwright.sync_api import expect, sync_playwright

from admin_module_actions import open_module_action

db = os.environ['DATABASE_URL']
assert re.fullmatch(r'postgresql://[^@]+@127\.0\.0\.1:\d+/dopmart_qa_[a-z_]+', db)
base = 'http://127.0.0.1:5174'
output = Path(os.environ.get('ADMIN_MODULE_QA_OUTPUT', '/tmp/dop-admin-module-actions-proofs'))
output.mkdir(parents=True, exist_ok=True)
def sql(query):
    return subprocess.check_output(['psql', db, '-AXt', '-v', 'ON_ERROR_STOP=1', '-c', query], text=True).strip()
sql("""INSERT INTO "Staff"(id,email,name,role,"passwordHash",active)
SELECT code,code||'@example.test',code,role,(SELECT "passwordHash" FROM "Staff" WHERE id='seed-staff-1'),true
FROM (VALUES ('qa-module-warehouse','WAREHOUSE_STAFF'),('qa-module-sales','SALES_STAFF'),
             ('qa-module-staff','STAFF')) AS f(code,role)""")

actions = {
    '/products': [('Thêm sản phẩm', '#rpFormView'), ('Nhập Excel', '[role=dialog][aria-labelledby="xlsxImportTitle"]')],
    '/combos': [('Tạo Combo', '#combo-create-form')],
    '/categories': [('Thêm danh mục', '#category-edit-form')],
    '/inventory': [('Điều chỉnh tồn kho', '#inventory-adjust-form')],
    '/receipts': [('Tạo phiếu', '#receipt-form-title')],
    '/announcements': [('Tạo thông báo', '#announcement-draft')],
    '/staff': [('Tạo nhân viên', '#staff-create-form')],
}
read_pages = ['/', '/orders', '/customers', '/promotions', '/reports']
launcher = '#pos-module-actions-trigger'
states = {}

def page_for(browser, email, w, h):
    context = browser.new_context(viewport={'width': w, 'height': h}, has_touch=w<=860,
        is_mobile=w<600, storage_state=states.get(email))
    page = context.new_page()
    page.set_default_timeout(8500)
    if email not in states:
        page.goto(base+'/login')
        page.get_by_label('Email quản trị').fill(email)
        page.get_by_label('Mật khẩu truy cập').fill(os.environ['PASS_QA'])
        page.locator('button[type=submit]').click()
        page.wait_for_url(base+'/')
        states[email] = context.storage_state()
    return context, page

def open_page(p, path):
    p.goto(base+path)
    p.wait_for_url(base+path)
    expect(p.get_by_role('heading', level=1)).to_be_visible()
    if path!='/':
        expect(p.locator('.pos-header-actions button:visible,.pos-data-refresh:visible').first).to_be_visible()

def sheet(p):
    return p.get_by_role('dialog', name=re.compile('^Tác vụ:'))

def no_tasks(p):
    expect(p.locator('.pos-module-nav')).to_have_count(0)
    expect(p.locator(launcher)).to_have_count(0)

def test_surface(p, path, tasks, width):
    open_page(p, path)
    tools = p.locator('.pos-header-actions')
    expect(tools.get_by_role('button', name=re.compile('Làm mới')).or_(p.locator('.pos-data-refresh'))).to_be_visible()
    for label, _ in tasks:
        expect(tools.get_by_role('button', name=label, exact=True)).to_have_count(0)
    if not tasks:
        no_tasks(p)
        return
    if width<1260:
        trigger = p.locator(launcher)
        expect(trigger).to_be_visible()
        expect(p.locator('.pos-module-nav')).to_have_count(0)
        trigger.click()
        expect(sheet(p).get_by_role('button').filter(has_not_text='✕')).to_have_text([name for name,_ in tasks])
        p.keyboard.press('Escape')
        expect(sheet(p)).to_have_count(0)
        expect(trigger).to_be_focused()
    else:
        expect(p.locator(launcher)).to_have_count(0)
        expect(p.locator('.pos-module-nav button')).to_have_text([name for name,_ in tasks])
    for label, target in tasks:
        origin = p.locator(launcher) if width<1260 else p.locator('.pos-module-nav').get_by_role('button',name=label,exact=True)
        open_module_action(p,label)
        view=p.locator(target)
        expect(view).to_be_visible()
        expect(sheet(p)).to_have_count(0)
        if path=='/receipts':
            no_tasks(p)
            expect(view).to_be_focused()
            p.get_by_role('button',name=re.compile('Danh sách phiếu')).click()
            expect(origin).to_be_focused()
        elif path=='/announcements':
            no_tasks(p)
            expect(p.get_by_label('Tiêu đề',exact=True)).to_be_focused()
            p.get_by_role('button',name='Về danh sách',exact=True).click()
            expect(p.get_by_role('heading',name='Danh sách bản tin')).to_be_focused()
        else:
            p.keyboard.press('Escape')
            expect(view).to_have_count(0)
            expect(origin).to_be_focused()
        assert p.evaluate('document.documentElement.scrollWidth <= innerWidth')
    print(f'PASS {width}px {path}: task placement, entry, cancel and focus.',flush=True)

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox'])
    admin='tu.anh.admin@dopmart.vn'
    for w,h in [(1440,900),(375,812)]:
        ctx,p=page_for(browser,admin,w,h)
        for path in read_pages:
            test_surface(p,path,[],w)
        for path,tasks in actions.items():
            test_surface(p,path,tasks,w)
        open_page(p,'/products')
        nav=(p.get_by_role('navigation',name='Điều hướng nhanh di động') if w<=860 else p.locator('.pos-nav')).get_by_role('button',name='Đơn hàng',exact=True)
        nav.click()
        p.wait_for_url(base+'/orders')
        no_tasks(p)
        expect(p.locator('.pos-header-actions').get_by_role('button',name='7 ngày',exact=True)).to_be_visible()
        ctx.close()

    # Rail toggle at a desktop breakpoint must not strand a hidden submenu.
    ctx,p=page_for(browser,admin,1024,800)
    test_surface(p,'/products',actions['/products'],1024)
    ctx.close()

    for email,width,permitted,forbidden in [
        ('qa-module-warehouse@example.test',1440,{'/inventory','/receipts'},['/combos']),
        ('qa-module-warehouse@example.test',375,{'/inventory','/receipts'},['/combos']),
        ('ngoc.anh.admin@dopmart.vn',1440,{'/products','/categories','/combos'},['/staff','/announcements']),
        ('hung.cuong.admin@dopmart.vn',375,{'/products','/announcements'},['/staff']),
        ('qa-module-sales@example.test',375,set(),['/inventory','/staff']),
        ('qa-module-staff@example.test',1440,set(),['/staff','/combos']),
    ]:
        ctx,p=page_for(browser,email,width,812)
        if 'warehouse' in email:
            open_page(p,'/products');no_tasks(p)
            expect(p.locator('input.pos-search')).to_be_visible()
        for path in permitted:
            open_page(p,path)
            expect(p.locator(launcher if width<1260 else '.pos-module-nav')).to_be_visible()
        for path in forbidden:
            p.goto(base+path);p.wait_for_url(base+'/');no_tasks(p)
        ctx.close()
    print('PASS role matrix and direct routes; warehouse cannot acquire product import or combo tasks.',flush=True)

    ctx,p=page_for(browser,admin,375,812)
    open_page(p,'/receipts')
    open_module_action(p,'Tạo phiếu')
    p.get_by_label('Nhà cung cấp',exact=True).fill('QA bản nháp không ghi DB')
    p.get_by_role('button',name=re.compile('Danh sách phiếu')).click()
    no_tasks(p)
    expect(p.get_by_role('button',name='Tiếp tục lập phiếu',exact=True)).to_be_focused()
    p.get_by_role('button',name='Tiếp tục lập phiếu',exact=True).click()
    expect(p.get_by_label('Nhà cung cấp',exact=True)).to_have_value('QA bản nháp không ghi DB')
    assert sql("""SELECT count(*) FROM "StockReceipt" WHERE "supplierName"='QA bản nháp không ghi DB'""")=='0'
    print('PASS receipt resume remains in the page; draft is retained locally without writing a receipt.',flush=True)
    ctx.close()

    # Boundary crossing unmounts one task surface without losing the keyboard position.
    ctx,p=page_for(browser,admin,860,900)
    open_page(p,'/products')
    p.locator(launcher).focus()
    p.keyboard.press('Enter')
    expect(sheet(p)).to_be_visible()
    p.set_viewport_size({'width':861,'height':900})
    expect(sheet(p)).to_have_count(0)
    expect(p.locator(launcher)).to_be_focused()
    p.keyboard.press('Tab')
    expect(p.locator('input.pos-search')).to_be_focused()

    # An icon-only rail still exposes names before hover/focus expands it.
    rail=p.locator('.pos-nav')
    expect(rail.get_by_role('button',name='Đơn hàng',exact=True)).to_be_visible()
    assert rail.get_by_role('button',name='Đơn hàng',exact=True).get_attribute('aria-label')=='Đơn hàng'

    p.set_viewport_size({'width':1024,'height':900})
    p.locator(launcher).click()
    sheet(p).get_by_role('button',name='Nhập Excel',exact=True).focus()
    p.set_viewport_size({'width':1440,'height':900})
    expect(sheet(p)).to_have_count(0)
    expect(p.locator('#pos-module-action-import-products')).to_be_focused()
    p.keyboard.press('Tab')
    expect(rail.get_by_role('button',name='Combo',exact=True)).to_be_focused()

    # Do not transfer focus when a task has already launched its own editor.
    open_module_action(p,'Nhập Excel')
    preview=p.get_by_role('dialog',name='Nhập sản phẩm hàng loạt')
    close=preview.get_by_role('button',name='Đóng',exact=True)
    close.focus()
    for width in (860,861,1440):
        p.set_viewport_size({'width':width,'height':900})
        expect(p.locator(launcher)).to_have_count(1 if width<1260 else 0)
        expect(preview).to_be_visible()
        expect(close).to_be_focused()
    p.keyboard.press('Escape')
    expect(preview).to_have_count(0)

    open_page(p,'/receipts')
    open_module_action(p,'Tạo phiếu')
    supplier=p.get_by_label('Nhà cung cấp',exact=True)
    supplier.fill('QA giữ form qua đổi kích thước')
    for width in (860,861,1440):
        p.set_viewport_size({'width':width,'height':900})
        p.wait_for_function("(mobile) => Boolean(document.querySelector('.pos-shell--mobile')) === mobile",arg=width<=860)
        expect(supplier).to_have_value('QA giữ form qua đổi kích thước')
        expect(supplier).to_be_focused()
    ctx.close()
    print('PASS focus at 860→861 and 1024→1440, stable rail name, no focus steal in import or receipt form.',flush=True)

    # Reproduce the lost draft, then close through the opposite responsive surface.
    ctx,p=page_for(browser,admin,1440,900)
    writes=[]
    p.on('request',lambda req: writes.append(req.url) if '/api/admin/' in req.url and req.method in ('POST','PUT','PATCH','DELETE') else None)
    for path,label,task,selector in [
        ('/products','Thêm sản phẩm','create-product','#product-name'),
        ('/combos','Tạo Combo','create-combo','#combo-create-form input.pos-input'),
        ('/categories','Thêm danh mục','create-category','#category-edit-form input'),
        ('/staff','Tạo nhân viên','create-staff','#staff-create-form input[name=name]'),
    ]:
        for start,end in [(1440,375),(375,1440)]:
            p.set_viewport_size({'width':start,'height':900})
            open_page(p,path)
            open_module_action(p,label)
            field=p.locator(selector).first
            field.fill('QA nháp chưa lưu')
            p.set_viewport_size({'width':end,'height':900})
            destination=p.locator(launcher if end<1260 else f'#pos-module-action-{task}')
            expect(destination).to_be_attached()
            expect(field).to_be_visible()
            expect(field).to_have_value('QA nháp chưa lưu')
            expect(field).to_be_focused()
            p.keyboard.press('Escape')
            expect(field).to_have_count(0)
            expect(destination).to_be_focused()
    for start,end in [(1440,375),(375,1440)]:
        p.set_viewport_size({'width':start,'height':900})
        open_page(p,'/products')
        open_module_action(p,'Nhập Excel')
        book=openpyxl.Workbook()
        book.active.title='Nhap san pham'
        book.active.append(['SKU','Tên sản phẩm','Danh mục','Giá bán (VND)'])
        book.active.append([None,'QA Excel giữ xem trước','drinks',12000])
        buf=io.BytesIO()
        book.save(buf)
        excel=p.get_by_role('dialog',name='Nhập sản phẩm hàng loạt')
        excel.locator('input[type=file]').set_input_files({
            'name':'qa-draft.xlsx','mimeType':'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','buffer':buf.getvalue()
        })
        row=excel.get_by_role('row').filter(has_text='QA Excel giữ xem trước')
        expect(row).to_be_visible()
        close=excel.get_by_role('button',name='Đóng',exact=True)
        close.focus()
        p.set_viewport_size({'width':end,'height':900})
        target=p.locator(launcher if end<1260 else '#pos-module-action-import-products')
        expect(target).to_be_attached()
        expect(row).to_be_visible()
        expect(close).to_be_focused()
        p.keyboard.press('Escape')
        expect(excel).to_have_count(0)
        expect(target).to_be_focused()
    p.set_viewport_size({'width':1440,'height':900})
    open_page(p,'/orders')
    p.locator('.pos-nav').get_by_role('button',name='Nhân viên',exact=True).click()
    p.wait_for_url(base+'/staff')
    open_module_action(p,'Tạo nhân viên')
    staff_name=p.locator('#staff-create-form input[name=name]')
    staff_name.fill('QA nháp qua xác nhận')
    p.set_viewport_size({'width':375,'height':900})
    p.evaluate('history.back()')
    leave=p.get_by_role('dialog',name='Bỏ thay đổi chưa lưu?')
    expect(leave).to_be_visible()
    leave.get_by_role('button',name='Hủy',exact=True).click()
    expect(staff_name).to_have_value('QA nháp qua xác nhận')
    expect(staff_name).to_be_focused()
    p.keyboard.press('Escape')
    expect(staff_name).to_have_count(0)
    expect(p.locator(launcher)).to_be_focused()
    assert not writes,writes
    ctx.close()
    print('PASS desktop↔mobile drafts in Product, Combo, Category, Staff and populated Excel preview; close restores focus without any writes.',flush=True)

    # Capture the open mobile sheet and desktop submenu from identical live fixtures.
    for w in (1440,375):
        ctx,p=page_for(browser,admin,w,900 if w==1440 else 812)
        open_page(p,'/products')
        if w==375: p.locator(launcher).click();expect(sheet(p)).to_be_visible()
        p.screenshot(path=output/f'products-actions-{w}.png',animations='disabled')
        ctx.close()
    browser.close()
