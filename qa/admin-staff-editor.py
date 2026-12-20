"""Admin staff creation and navigation checks on a disposable local database."""
import os,re,subprocess
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
from admin_module_actions import open_module_action
assert re.fullmatch(r'postgresql://[^@]+@127\.0\.0\.1:\d+/dopmart_qa_[a-z_]+',os.environ['DATABASE_URL'])
base='http://127.0.0.1:5174'; api='http://127.0.0.1:3000/api'
out=Path(os.getenv('DOP_STAFF_QA_OUTPUT','/tmp/dop-staff-fix-proof'));out.mkdir(exist_ok=True)
def sql(query):
 return subprocess.check_output(['psql',os.environ['DATABASE_URL'],'-AXt','-v','ON_ERROR_STOP=1','-c',query],text=True).strip()
def login_page(p,email):
 p.goto(base+'/login')
 p.locator('input[type=email]').fill(email)
 p.locator('input[type=password]').fill(os.environ['PASS_QA'])
 p.locator('button[type=submit]').click()
 p.wait_for_url(base+'/')
def open_staff(page):
 page.goto(base+'/staff')
 expect(page.get_by_role('heading',name='Danh sách nhân viên')).to_be_visible()
def create_form(page):
 open_module_action(page, 'Tạo nhân viên')
 dlg=page.get_by_role('dialog',name='Tạo tài khoản nhân viên')
 expect(dlg).to_be_visible()
 return dlg
def fill(dlg,name,email):
 dlg.get_by_label('Họ tên').fill(name)
 dlg.get_by_label('Email',exact=True).fill(email)
 dlg.get_by_label('Mật khẩu',exact=False).fill(os.environ['PASS_QA'])
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox'])
 a=b.new_page(viewport={'width':1440,'height':900})
 a.set_default_timeout(9500)
 login_page(a,'tu.anh.admin@dopmart.vn')
 open_staff(a)
 a.screenshot(path=out/'01-Nhan-vien-desktop.png',animations='disabled')
 search=a.locator('input.pos-search:visible').first
 search.fill('tu anh')
 expect(a.get_by_text('Tú Anh',exact=True).filter(visible=True).last).to_be_visible()
 expect(a.get_by_role('combobox',name='Vai trò của Tú Anh')).to_be_disabled()
 expect(a.get_by_role('checkbox',name='Quyền đăng nhập của Tú Anh')).to_be_disabled()
 search.fill('khong co nhan vien qa 847')
 expect(a.get_by_text('Không có nhân viên phù hợp.').filter(visible=True)).to_be_visible()
 search.fill('')
 # Duplicate creation is ordinary validation, not a mutation.
 dlg=create_form(a)
 fill(dlg,'QA không lưu','ngoc.anh.admin@dopmart.vn')
 with a.expect_response(lambda r:r.url.endswith('/api/admin/staff') and r.request.method=='POST') as dupe:
  dlg.get_by_role('button',name='Tạo tài khoản',exact=True).click()
 assert dupe.value.status==409
 expect(dlg.get_by_text('Email này đã có tài khoản. Hãy dùng email khác.')).to_be_visible()
 expect(dlg.get_by_label('Email',exact=True)).to_be_focused()
 expect(dlg.get_by_label('Email',exact=True)).to_have_attribute('aria-invalid','true')
 expect(dlg.get_by_role('button',name='Tạo tài khoản',exact=True)).to_be_disabled()
 expect(dlg.get_by_label('Email',exact=True)).to_have_value('ngoc.anh.admin@dopmart.vn')
 a.screenshot(path=out/'02-Email-trung-ngay-o-nhap.png',animations='disabled')
 fields = [dlg.get_by_label('Họ tên'),dlg.get_by_label('Email',exact=True),dlg.get_by_label('Vai trò'),dlg.get_by_label('Mật khẩu',exact=True)]
 for width,height in [(320,640),(375,812),(390,844),(768,900),(1440,900)]:
  a.set_viewport_size({'width':width,'height':height})
  boxes = [field.bounding_box() for field in fields]
  assert all(box and box['height']>=43.98 for box in boxes),boxes
  assert all(boxes[i]['y']+boxes[i]['height']<boxes[i+1]['y'] for i in range(len(boxes)-1)),boxes
  assert dlg.evaluate('el => el.scrollWidth <= el.clientWidth + 1'),width
  if width==390:
   a.screenshot(path=out/'05-Form-tao-nhan-vien-mobile.png',animations='disabled')
 dlg.get_by_role('button',name='Hủy',exact=True).click()
 expect(dlg).not_to_be_visible()
 a.set_viewport_size({'width':390,'height':844})
 dlg=create_form(a)
 a.screenshot(path=out/'05-Form-tao-nhan-vien-mobile.png',animations='disabled')
 dlg.get_by_role('button',name='Hủy',exact=True).click()
 expect(dlg).not_to_be_visible()
 a.set_viewport_size({'width':1440,'height':900})
 # Disposable employee, normal UI form and access-state controls.
 name='Nhân viên QA đối soát'
 email='qa.nhanvien.doisoat@example.invalid'
 dlg=create_form(a)
 fill(dlg,name,email)
 with a.expect_response(lambda r:r.url.endswith('/api/admin/staff') and r.request.method=='POST' and r.ok) as created:
  dlg.get_by_role('button',name='Tạo tài khoản',exact=True).click()
 staff=created.value.json()
 assert re.fullmatch('[a-z0-9]+',staff['id'])
 search.fill('nhan vien qa doi soat')
 role=a.get_by_role('combobox',name='Vai trò của '+name)
 expect(role).to_have_value('SALES_STAFF')
 role.select_option('WAREHOUSE_STAFF')
 flag=a.get_by_text('Chưa lưu',exact=True).filter(visible=True)
 expect(flag).to_be_visible()
 a.screenshot(path=out/'03-Doi-vai-tro-chua-luu.png',animations='disabled')
 a.get_by_role('button',name='Báo cáo',exact=True).click()
 leave=a.get_by_role('dialog',name='Bỏ thay đổi chưa lưu?')
 expect(leave).to_be_visible()
 a.screenshot(path=out/'06-Canh-bao-chuyen-trang.png',animations='disabled')
 leave.get_by_role('button',name='Hủy',exact=True).click()
 expect(leave).not_to_be_visible()
 expect(role).to_have_value('WAREHOUSE_STAFF')
 expect(flag).to_be_visible()
 assert a.url==base+'/staff'
 a.get_by_role('button',name='Báo cáo',exact=True).click()
 leave.get_by_role('button',name='Bỏ thay đổi',exact=True).click()
 a.wait_for_url(base+'/reports')
 with a.expect_response(lambda r:r.url.endswith('/api/admin/staff') and r.ok):
  a.get_by_role('button',name='Nhân viên',exact=True).click()
 expect(role).to_have_value('SALES_STAFF')
 role.select_option('WAREHOUSE_STAFF')
 a.go_back()
 expect(leave).to_be_visible()
 a.keyboard.press('Escape')
 expect(leave).not_to_be_visible()
 expect(role).to_have_value('WAREHOUSE_STAFF')
 a.wait_for_url(base+'/staff')
 a.go_back()
 expect(leave).to_be_visible()
 leave.get_by_role('button',name='Bỏ thay đổi',exact=True).click()
 a.wait_for_url(base+'/reports')
 with a.expect_response(lambda r:r.url.endswith('/api/admin/staff') and r.ok):
  a.get_by_role('button',name='Nhân viên',exact=True).click()
 expect(role).to_have_value('SALES_STAFF')
 assert sql(f"""SELECT role FROM "Staff" WHERE id='{staff['id']}'""")=='SALES_STAFF'
 # Cancelling browser Back while the create form is dirty preserves what was entered.
 dlg=create_form(a)
 dlg.get_by_label('Họ tên').fill('Bản nháp tạo nhân viên')
 a.go_back()
 expect(leave).to_be_visible()
 expect(dlg).not_to_be_visible()
 leave.get_by_role('button',name='Hủy',exact=True).click()
 expect(dlg.get_by_label('Họ tên')).to_have_value('Bản nháp tạo nhân viên')
 dlg.get_by_role('button',name='Hủy',exact=True).click()
 expect(dlg).not_to_be_visible()
 print('Duplicate email: field-level error and focus. Unsaved role and create form survive cancel via sidebar/browser Back.',flush=True)
 # Save a role intentionally, check scoped persistence and focus.
 role.select_option('WAREHOUSE_STAFF')
 a.get_by_role('button',name='Lưu quyền của '+name).click()
 confirm=a.get_by_role('dialog',name='Lưu quyền truy cập?')
 expect(confirm).to_contain_text('Nhân viên bán hàng → Nhân viên kho')
 a.keyboard.press('Escape')
 expect(confirm).not_to_be_visible()
 assert sql(f"""SELECT role FROM "Staff" WHERE id='{staff['id']}'""")=='SALES_STAFF'
 a.get_by_role('button',name='Lưu quyền của '+name).click()
 expect(confirm).to_be_visible()
 confirm.locator('button.pos-btn--amber').click()
 expect(role).to_have_value('WAREHOUSE_STAFF')
 expect(a.get_by_role('button',name='Lưu quyền của '+name)).to_be_disabled()
 expect(a.locator('#staff-name-'+staff['id'])).to_be_focused()
 assert sql(f"""SELECT role FROM "Staff" WHERE id='{staff['id']}'""")=='WAREHOUSE_STAFF'
 # Both authorized sessions load the same employee. A conflict must never overwrite
 # the committed role, append a false audit entry, or discard another row's draft.
 second=b.new_page(viewport={'width':1440,'height':900})
 second.set_default_timeout(9500)
 login_page(second,'tu.anh.admin@dopmart.vn')
 open_staff(second)
 role.select_option('PRODUCT_MANAGER')
 unrelated=a.get_by_role('combobox',name='Vai trò của Ngọc Anh')
 unrelated.select_option('STORE_MANAGER')
 second_role=second.get_by_role('combobox',name='Vai trò của '+name)
 expect(second_role).to_have_value('WAREHOUSE_STAFF')
 second_role.select_option('SALES_STAFF')
 second.get_by_role('button',name='Lưu quyền của '+name).click()
 second_confirm=second.get_by_role('dialog',name='Lưu quyền truy cập?')
 with second.expect_response(lambda r:'/api/admin/staff/' in r.url and r.request.method=='PATCH') as second_saved:
  second_confirm.get_by_role('button',name='Xác nhận').click()
 assert second_saved.value.ok,second_saved.value.text()
 expect(second_confirm).not_to_be_visible()
 a.get_by_role('button',name='Lưu quyền của '+name).click()
 with a.expect_response(lambda r:'/api/admin/staff/' in r.url and r.request.method=='PATCH') as conflict:
  a.get_by_role('dialog',name='Lưu quyền truy cập?').get_by_role('button',name='Xác nhận').click()
 assert conflict.value.status==409 and conflict.value.json()['code']=='STAFF_ACCESS_CHANGED',conflict.value.text()
 d=a.get_by_role('dialog',name='Quyền truy cập đã thay đổi')
 expect(d).to_contain_text('Thao tác vừa rồi không được lưu.')
 expect(d.get_by_role('button',name='Xác nhận')).to_have_count(0)
 expect(d.get_by_role('button',name='Tải lại quyền')).to_be_focused()
 expect(a.locator('.pos-toast')).not_to_be_visible()
 a.screenshot(path=out/'07-Xung-dot-hai-phien-quan-tri.png',animations='disabled')
 d.get_by_role('button',name='Hủy',exact=True).click()
 expect(role).to_be_disabled()
 a.get_by_role('button',name='Xem xung đột quyền của '+name).click()
 with a.expect_response(lambda r:r.url.endswith('/api/admin/staff/'+staff['id']) and r.request.method=='GET') as loaded:
  d.get_by_role('button',name='Tải lại quyền',exact=True).click()
 assert loaded.value.ok,loaded.value.text()
 expect(d).not_to_be_visible()
 expect(role).to_have_value('SALES_STAFF')
 expect(unrelated).to_have_value('STORE_MANAGER')
 expect(a.locator('#staff-name-'+staff['id'])).to_be_focused()
 assert sql(f"""SELECT role FROM "Staff" WHERE id='{staff['id']}'""")=='SALES_STAFF'
 assert sql(f"""SELECT count(*) FROM "AuditLog" WHERE action='STAFF_ACCESS:{staff['id']}'""")=='2'
 unrelated.select_option('PRODUCT_MANAGER')
 second.close()
 print('Two authorized sessions: stale write rejected; exact reload preserves another draft and restores focus.',flush=True)
 # Verify ordinary sign-in for the employee and role menu without using privileged routes.
 worker=b.new_page(viewport={'width':390,'height':844})
 worker.set_default_timeout(9500);login_page(worker,email)
 assert worker.get_by_role('button',name='Nhân viên',exact=True).count()==0
 search.fill(email)
 for w,h in [(320,640),(375,812),(390,844),(768,900),(1440,900)]:
  a.set_viewport_size({'width':w,'height':h})
  expect(role).to_be_visible()
  assert a.evaluate('document.documentElement.scrollWidth<=innerWidth'),w
  if w==390:
   a.screenshot(path=out/'04-Nhan-vien-mobile.png',animations='disabled')
   touch=role.bounding_box()
   print('Mobile role control height',touch['height'],flush=True)
 toggle=a.get_by_role('checkbox',name='Quyền đăng nhập của '+name)
 toggle.uncheck()
 a.get_by_role('button',name='Lưu quyền của '+name).click()
 confirm=a.get_by_role('dialog',name='Khóa quyền đăng nhập?')
 expect(confirm).to_contain_text('Phiên đăng nhập hiện tại sẽ kết thúc')
 with a.expect_response(lambda r:'/api/admin/staff/' in r.url and r.request.method=='PATCH') as locked:
  confirm.locator('button.pos-btn--coral').click()
 assert locked.value.ok,locked.value.text()
 expect(confirm).not_to_be_visible()
 expect(a.get_by_role('button',name='Lưu quyền của '+name)).to_be_disabled()
 assert sql(f"""SELECT active::text FROM "Staff" WHERE id='{staff['id']}'""")=='false'
 assert sql(f"""SELECT count(*) FROM "StaffSession" WHERE "staffId"='{staff['id']}' AND "revokedAt" IS NULL""")=='0'
 print('Employee creation, own-account disabled, search, role confirmation/cancel/save, focus and lock/revocation passed; 5 viewport widths.',flush=True)
 b.close()
