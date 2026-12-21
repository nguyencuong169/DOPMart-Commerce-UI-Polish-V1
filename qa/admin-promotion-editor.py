"""Admin Promotions regression with real Chromium/API and a disposable database."""
import os,re
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
assert re.fullmatch(r'postgresql://[^@]+@127\.0\.0\.1:\d+/dopmart_qa_[a-z_]+',os.environ['DATABASE_URL'])
base='http://127.0.0.1:5174';api='http://127.0.0.1:3000/api'
out=Path(os.environ.get('PROMOTION_QA_OUTPUT','/tmp/dop-promo-after'));out.mkdir(exist_ok=True)
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox'])
 def login(timezone,width=1440,email=None):
  page=b.new_page(viewport={'width':width,'height':900 if width>800 else 844},timezone_id=timezone)
  page.goto(base+'/login')
  page.locator('input[type=email]').fill(email or os.environ['DOP_QA_STAFF_EMAIL'])
  page.locator('input[type=password]').fill(os.getenv('DOP_QA_SECOND_STAFF_PASSWORD', os.environ['DOP_QA_STAFF_PASSWORD']) if email else os.environ['DOP_QA_STAFF_PASSWORD'])
  page.locator('button[type=submit]').click()
  page.wait_for_url(base+'/')
  return page
 vn=login('Asia/Ho_Chi_Minh')
 tokyo=login('Asia/Tokyo',390,'hung.cuong.admin@dopmart.vn')
 auth={'Authorization':'Bearer '+vn.evaluate('localStorage.dopmart_access')}
 def get(path):
  resp=vn.request.get(api+path,headers=auth)
  assert resp.ok,resp.text()
  return resp.json()
 def find(code):
  return next(a for a in get('/admin/promotions') if a['code']==code)
 payload=dict(kind='percent',value=12,minimum=120000,active=True,quantityLimit=40,startsAt='2026-12-19T17:00:35.988Z',endsAt='2030-12-20T17:00:30.123Z')
 res=vn.request.put(api+'/admin/promotions/QA-VOUCHER',headers=auth,data=payload)
 assert res.ok,res.text()
 def search(page,term):
  page.locator('.pos-topbar input, header input, input[type=search]').filter(visible=True).first.fill(term)
 def row(page,code):
  return page.locator('tr.promo-row:visible, #mobilePromoList .m-promo-card:visible').filter(has_text=code)
 def open_screen(page):
  page.goto(base+'/promotions')
  expect(page.locator('tr.promo-row:visible, #mobilePromoList .m-promo-card:visible').first).to_be_visible()
 def edit(page,code):
  row(page,code).get_by_role('button',name=re.compile('^Sửa( mã)?$')).click()
  expect(page.locator('#editPromoValue')).to_be_visible()
 def save(page):
  page.get_by_role('button',name='Lưu thay đổi',exact=True).click()
  expect(page.locator('#voucher-editor')).not_to_be_visible()
 open_screen(vn)
 vn.screenshot(path=out/'01-Khuyen-mai-desktop.png',animations='disabled')
 open_screen(tokyo)
 search(tokyo,'QA-VOUCHER')
 expect(row(tokyo,'QA-VOUCHER')).to_contain_text('00:00')
 tokyo.screenshot(path=out/'02-Voucher-lich-mobile.png',animations='disabled')
 edit(tokyo,'QA-VOUCHER')
 assert tokyo.locator('#editPromoStart').input_value()=='2026-12-20T00:00'
 expect(tokyo.get_by_text('Lịch áp dụng · Giờ Việt Nam (UTC+7).',exact=False)).to_be_visible()
 value=tokyo.get_by_role('spinbutton',name='Mức giảm (%)',exact=True)
 value.fill('0')
 tokyo.locator('#editPromoQuantityLimit').fill('41')
 tokyo.get_by_role('button',name='Lưu thay đổi',exact=True).click()
 expect(tokyo.get_by_role('alert').filter(has_text='Nhập phần trăm nguyên từ 1 đến 100.')).to_be_visible()
 expect(value).to_be_focused()
 assert find('QA-VOUCHER')['quantityLimit']==40
 tokyo.screenshot(path=out/'03-Form-voucher-mobile.png',animations='disabled')
 value.fill('12')
 with tokyo.expect_request(lambda req: req.method=='PATCH' and req.url.endswith('/admin/promotions/QA-VOUCHER')) as saved:
  save(tokyo)
 assert saved.value.post_data_json['changes']=={'quantityLimit':41}
 a=find('QA-VOUCHER')
 assert a['value']==12 and a['quantityLimit']==41
 assert a['startsAt']==payload['startsAt'] and a['endsAt']==payload['endsAt']
 print('Timezone/validation: Tokyo form uses 00:00 Vietnam; input 0 rejected; quota-only PATCH preserved exact start/end.',flush=True)
 # A opens a draft, then B pauses the same voucher, so A cannot revert B's action.
 open_screen(vn);search(vn,'QA-VOUCHER');edit(vn,'QA-VOUCHER')
 row(tokyo,'QA-VOUCHER').get_by_role('button',name='Tạm dừng',exact=True).click()
 expect(row(tokyo,'QA-VOUCHER').get_by_role('button',name='Bật lại',exact=True)).to_be_visible()
 assert find('QA-VOUCHER')['active'] is False
 vn.locator('#editPromoMin').fill('123000')
 with vn.expect_response(lambda r: r.request.method=='PATCH' and r.url.endswith('/admin/promotions/QA-VOUCHER')) as conflict:
  vn.get_by_role('button',name='Lưu thay đổi',exact=True).click()
 assert conflict.value.status==409
 expect(vn.get_by_role('alert').filter(has_text='Mã đã thay đổi ở phiên khác')).to_be_visible()
 a=find('QA-VOUCHER')
 assert a['active'] is False and a['minimum']==120000
 vn.screenshot(path=out/'04-Phien-ban-thay-doi-desktop.png',animations='disabled')
 vn.get_by_role('button',name='Tải lại mã',exact=True).click()
 expect(vn.locator('#editPromoMin')).to_have_value('120000')
 vn.locator('#editPromoMin').fill('123000')
 vn.locator('#editPromoStart').fill('2026-12-20T10:15')
 save(vn)
 a=find('QA-VOUCHER')
 assert a['active'] is False and a['minimum']==123000
 assert a['startsAt']=='2026-12-20T03:15:00.000Z' and a['endsAt']==payload['endsAt']
 print('Two admins: stale edit rejected; reload + intentional edits saved while voucher stayed paused.',flush=True)
 search(vn,'');vn.get_by_role('button',name=re.compile('Ưu đãi trong combo')).click()
 expect(vn.get_by_role('link',name='Quản lý combo bán')).to_be_visible()
 bill=vn.get_by_role('button',name='Bill 80mm',exact=True).first
 bill.click()
 close=vn.get_by_role('button',name='Đóng',exact=True)
 expect(close).to_be_visible()
 vn.evaluate('() => { window.__prints = 0; window.print = () => { window.__prints++; }; }')
 vn.get_by_role('button',name='In tem Combo 80mm',exact=True).click()
 assert vn.evaluate('window.__prints')==1
 vn.screenshot(path=out/'05-Tem-combo-co-nut-dong.png',animations='disabled')
 close.click()
 expect(close).not_to_be_visible()
 expect(bill).to_be_focused()
 bill.click();vn.keyboard.press('Escape');expect(close).not_to_be_visible()
 print('Combo footer close/print trigger and Escape + focus restoration verified.',flush=True)
 for w,h in [(320,568),(375,667),(390,844),(768,844),(1440,900)]:
  tokyo.set_viewport_size({'width':w,'height':h})
  edit(tokyo,'QA-VOUCHER')
  assert tokyo.evaluate('document.documentElement.scrollWidth <= innerWidth'),w
  assert tokyo.locator('#voucher-editor').evaluate('el => el.scrollWidth <= el.clientWidth + 1'),w
  assert tokyo.locator('#editPromoStart').bounding_box()['height']>=44,w
  expect(tokyo.get_by_role('button',name='Lưu thay đổi',exact=True)).to_be_in_viewport()
  expect(tokyo.get_by_role('button',name='Đóng bảng',exact=True)).to_be_in_viewport()
  tokyo.keyboard.press('Escape')
  expect(tokyo.locator('#voucher-editor')).not_to_be_visible()
 print('Responsive checks: no overflow, 44px date field, reachable Save at 320/375/390/768/1440px.',flush=True)
 b.close()
