import os,re,subprocess
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
from admin_module_actions import open_module_action
assert re.fullmatch(r'postgresql://[^@]+@127\.0\.0\.1:\d+/dopmart_qa_[a-z_]+',os.environ['DATABASE_URL'])
base='http://127.0.0.1:5174';api='http://127.0.0.1:3000/api'
out=Path(os.getenv('ANNOUNCEMENT_QA_ARTIFACTS', '/tmp/dop-ann-fix-proof'));out.mkdir(exist_ok=True)
root=Path(__file__).resolve().parents[1]
def password(email):
 if os.getenv('PASS_QA'):
  return os.environ['PASS_QA']
 report=(root/'TEST_LOGIN_ACCOUNTS.generated.md').read_text(encoding='utf-8')
 assert 'DB: '+os.environ['DATABASE_URL'].rsplit('/',1)[1]+'.' in report
 return next(line for line in report.splitlines() if f'`{email}`' in line).split('`')[3]
def db(query):
 # Use the API workspace driver and the same disposable DB as the login report.
 return subprocess.check_output(['node','-e',"""
 const client = new (require('pg').Client)({connectionString:process.env.DATABASE_URL});
 (async () => {
   await client.connect();
   try {
     const {rows} = await client.query(process.argv[1]);
     if (rows.length) console.log(Object.values(rows[0])[0]);
   } finally { await client.end(); }
 })().catch(error => { console.error(error.message); process.exitCode = 1; });
 """,query],cwd=root/'apps/api',text=True).strip()
def delivery_counts():
 return (db('select count(*) from "AnnouncementCampaign" where "publishedAt" is not null;'),
         db('select count(*) from "CustomerNotification" where "campaignId" is not null;'))
# Demo data includes an existing publication and its inbox entry.
before_delivery=delivery_counts()
initial_rows=int(db('select count(*) from "AnnouncementCampaign";'))
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox'])
 a=b.new_page(viewport={'width':1440,'height':900}); a.set_default_timeout(6500)
 a.goto(base+'/login');a.locator('input[type=email]').fill('tu.anh.admin@dopmart.vn');a.locator('input[type=password]').fill(password('tu.anh.admin@dopmart.vn'));a.locator('button[type=submit]').click();a.wait_for_url(base+'/')
 login=a.request.post(api+'/auth/login',data={'email':'hung.cuong.admin@dopmart.vn','password':password('hung.cuong.admin@dopmart.vn')})
 assert login.ok,login.text()
 cb={'Authorization':'Bearer '+login.json()['accessToken']}
 path=api+'/admin/announcement-campaigns'
 a.goto(base+'/announcements')
 head=a.get_by_role('heading',name='Danh sách bản tin')
 expect(head).to_be_visible()
 open_module_action(a, 'Tạo thông báo')
 title=a.get_by_label('Tiêu đề',exact=True)
 body=a.get_by_label('Nội dung',exact=True)
 title.fill('Bản tin QA cần tìm lại');body.fill('Nội dung kiểm thử, không gửi.')
 expect(a.get_by_role('article',name='Bản xem trước')).to_contain_text('Bản tin QA cần tìm lại')
 with a.expect_response(lambda x:x.url.endswith('/api/admin/announcement-campaigns') and x.request.method=='POST') as saved:
  a.get_by_role('button',name='Lưu bản nháp',exact=True).click()
 assert saved.value.ok,saved.value.text()
 old=saved.value.json(); assert re.fullmatch('[a-z0-9]+',old['id'])
 expect(a.get_by_text('Đã lưu bản nháp',exact=True)).to_be_visible()
 a.get_by_role('button',name='Chuẩn bị phát hành').click()
 expect(a.get_by_text('Chưa có khách hàng bật nhận loại thông báo này.')).to_be_visible()
 db("""INSERT INTO "CustomerNotificationPreference" ("customerId",news,promotions,"updatedAt") VALUES ('seed-customer-1',true,false,now());""")
 a.get_by_role('button',name='Chuẩn bị phát hành').click()
 dlg=a.get_by_role('dialog',name='Xác nhận phát hành')
 expect(dlg).to_contain_text('1 khách hàng')
 a.screenshot(path=out/'01-Xac-nhan-khong-gui-desktop.png',animations='disabled')
 dlg.get_by_role('button',name='Hủy',exact=True).click()
 expect(dlg).not_to_be_visible()
 a.set_viewport_size({'width':390,'height':844})
 title.fill('Nội dung chưa lưu trên mobile')
 a.get_by_role('button',name='Về danh sách',exact=True).click()
 disc=a.get_by_role('dialog',name='Bỏ thay đổi chưa lưu?')
 expect(disc).to_be_visible()
 a.screenshot(path=out/'02-Bao-ve-ban-nhap-mobile.png',animations='disabled')
 disc.get_by_role('button',name='Hủy',exact=True).click()
 expect(title).to_have_value('Nội dung chưa lưu trên mobile')
 a.set_viewport_size({'width':1440,'height':900})
 a.get_by_role('button',name='Báo cáo',exact=True).click()
 expect(disc).to_be_visible()
 a.screenshot(path=out/'02a-Bao-ve-nhap-khi-bam-menu.png',animations='disabled')
 disc.get_by_role('button',name='Hủy',exact=True).click()
 expect(title).to_have_value('Nội dung chưa lưu trên mobile')
 assert a.url==base+'/announcements'
 a.get_by_role('button',name='Báo cáo',exact=True).click()
 disc.get_by_role('button',name='Bỏ thay đổi',exact=True).click()
 a.wait_for_url(base+'/reports')
 expect(a.get_by_role('button',name='Tin DOP Mart',exact=True)).to_be_enabled()
 with a.expect_response(lambda r:'/announcement-campaigns/worklist?' in r.url and r.ok):
  a.get_by_role('button',name='Tin DOP Mart',exact=True).click()
 a.wait_for_url(base+'/announcements')
 a.get_by_role('button',name='Mở bản nháp: Bản tin QA cần tìm lại').click()
 expect(title).to_have_value('Bản tin QA cần tìm lại')
 title.fill('Nháp chưa lưu khi dùng Back')
 a.go_back()
 expect(disc).to_be_visible()
 a.keyboard.press('Escape')
 expect(title).to_have_value('Nháp chưa lưu khi dùng Back')
 expect(disc).not_to_be_visible()
 a.wait_for_url(base+'/announcements')
 a.go_back()
 expect(disc).to_be_visible()
 disc.get_by_role('button',name='Bỏ thay đổi',exact=True).click()
 a.wait_for_url(base+'/reports')
 expect(a.get_by_role('button',name='Tin DOP Mart',exact=True)).to_be_enabled()
 with a.expect_response(lambda r:'/announcement-campaigns/worklist?' in r.url and r.ok):
  a.get_by_role('button',name='Tin DOP Mart',exact=True).click()
 a.get_by_role('button',name='Mở bản nháp: Bản tin QA cần tìm lại').click()
 expect(title).to_have_value('Bản tin QA cần tìm lại')
 print('Saved data preserved: CTA, sidebar and browser Back cancel/confirm.',flush=True)
 second=a.request.patch(path+'/'+old['id'],headers=cb,data={'kind':'news','title':'Bản tin QA cần tìm lại','body':'Bản đã lưu từ admin B.','revision':old['revision']})
 assert second.ok,second.text()
 db("""INSERT INTO "AnnouncementCampaign"(id,kind,title,body,"updatedAt") SELECT 'qa-new-'||i,'news','Bản tin QA mới '||i,'Không gửi',now()+make_interval(secs=>i) FROM generate_series(1,50)i;""")
 expect(title).to_be_editable()
 body.fill('Nội dung chưa lưu từ admin A.')
 with a.expect_response(lambda x:x.url.endswith('/api/admin/announcement-campaigns/'+old['id']) and x.request.method=='PATCH') as stale:
  a.get_by_role('button',name='Lưu bản nháp').click()
 assert stale.value.status==409,stale.value.status
 a.get_by_role('button',name='Tải lại bản tin').click()
 disc.get_by_role('button',name='Bỏ thay đổi',exact=True).click()
 expect(body).to_have_value('Bản đã lưu từ admin B.')
 a.screenshot(path=out/'03-Tai-lai-ban-nhap-cu-thanh-cong.png',animations='disabled')
 assert a.request.get(path+'/'+old['id'],headers=cb).json()['revision']==second.json()['revision']
 assert a.request.get(path+'/worklist',headers=cb).ok
 denied=a.request.post(api+'/auth/login',data={'email':'ngoc.anh.admin@dopmart.vn','password':password('ngoc.anh.admin@dopmart.vn')})
 assert denied.ok,denied.text()
 no_scope={'Authorization':'Bearer '+denied.json()['accessToken']}
 assert a.request.get(path+'/worklist',headers=no_scope).status==403
 assert a.request.get(path+'/'+old['id'],headers=no_scope).status==403
 assert a.request.get(path+'/worklist').status==401
 assert a.request.get(path+'/'+old['id']).status==401
 assert a.request.get(path+'/worklist?page=0',headers=cb).status==400
 assert a.request.get(path+'/missing-qa-draft',headers=cb).status==404
 a.reload(); expect(head).to_be_visible()
 pagination=a.get_by_role('navigation',name='Phân trang bản tin')
 total=initial_rows+51  # one saved draft plus 50 newer drafts
 pages=(total+19)//20
 rows=a.get_by_role('list',name='Danh sách bản tin').get_by_role('listitem')
 for number in range(1,pages+1):
  expect(pagination).to_contain_text(f'Trang {number} / {pages}')
  expect(rows).to_have_count(min(20,total-20*(number-1)))
  if number<pages:
   pagination.get_by_role('button',name='Sau',exact=False).click()
 search=a.get_by_role('searchbox',name='Tìm bản tin')
 search.fill('khong co qa 998')
 expect(a.get_by_text('Không có bản tin phù hợp với tìm kiếm.')).to_be_visible()
 search.fill('BAN TIN QA CAN TIM LAI')
 old_button=a.get_by_role('button',name='Mở bản nháp: Bản tin QA cần tìm lại')
 expect(old_button).to_be_visible()
 expect(rows).to_have_count(1)
 a.screenshot(path=out/'04-Tim-ban-nhap-cu-khong-dau.png',animations='disabled')
 worklist_route='**/api/admin/announcement-campaigns/worklist?*'
 a.route(worklist_route,lambda route:route.fulfill(status=503,json={'message':'QA unavailable'}))
 a.get_by_role('button',name='Làm mới',exact=True).click()
 expect(a.get_by_text('Không tải được danh sách bản tin.',exact=False)).to_be_visible()
 a.unroute(worklist_route)
 a.get_by_role('button',name='Làm mới',exact=True).click()
 expect(old_button).to_be_visible()
 assert delivery_counts()==before_delivery
 print(f'Recovered draft after 409; search and paging over {total} rows. No new publications or notifications.',flush=True)
 for w,h in [(320,568),(375,667),(390,844),(768,900),(1440,900)]:
  a.set_viewport_size({'width':w,'height':h});assert a.evaluate('document.documentElement.scrollWidth<=innerWidth'),w
  open_module_action(a, 'Tạo thông báo')
  expect(title).to_be_visible();assert a.evaluate('document.documentElement.scrollWidth<=innerWidth'),w
  a.get_by_role('button',name='Về danh sách',exact=True).click();expect(head).to_be_visible()
 print('Responsive document width: 5 widths passed (list + draft).',flush=True)
 b.close()
