"""Receipt print regression on the seeded local, throwaway Admin fixture.

Start the Admin/API against a disposable loopback DB seeded with prisma/ddl.sql
and dml.sql. Provide DOP_GROUP_PARITY_FIXTURE=1, DATABASE_URL, CHROME,
DOP_QA_STAFF_EMAIL and DOP_QA_STAFF_PASSWORD. Requires Playwright and Poppler's
pdfinfo/pdftotext. Outputs go to DOP_RECEIPT_PDF_OUTPUT or /tmp/dop-orders-receipt-proof.
This checks the browser's print pipeline, not a physical thermal printer.
"""
from pathlib import Path
from subprocess import check_output
from playwright.sync_api import sync_playwright, expect
import os
import re
assert os.environ['DOP_GROUP_PARITY_FIXTURE']=='1'
assert re.fullmatch(r'postgresql://[^@]+@127\.0\.0\.1:\d+/dopmart_qa_[a-z_]+',os.environ['DATABASE_URL'])
base='http://127.0.0.1:5174'
out=Path(os.environ.get('DOP_RECEIPT_PDF_OUTPUT','/tmp/dop-orders-receipt-proof'));out.mkdir(parents=True,exist_ok=True)
order_api='**/api/admin/orders/worklist?*'
def mock_receipts(route):
 query=route.request.url
 if 'qa-receipt-group' in query:
  legacy='qa-receipt-group-legacy' in query
  orderid='qa-receipt-group-legacy' if legacy else 'qa-receipt-group'
  group=dict(id='qa-room',name='Nhóm đồng nghiệp QA',memberCount=3,
             allocationSource='unavailable' if legacy else 'snapshot',
             memberAllocations=None if legacy else [
               dict(customerName='Minh QA',items=[dict(productName='Red Bull QA',unitName='Lon',quantity=2)]),
               dict(customerName='An QA',items=[dict(productName='Combo QA',unitName='gói',quantity=1,
                 components=[dict(productName='Bánh QA',unitName='Gói',quantity=2)])])])
  row=dict(id=orderid,status='completed',payment='cod',createdAt='2026-12-17T17:12:00.000Z',
           subtotal=50000,shippingFee=0,total=50000,recipient='Khách QA',address='Bàn QA',phone='0900000000',
           channel='DOP App',partialFulfillment=True,groupOrder=group,
           items=[dict(id='qa-row',productId='sku',productNameAtSale='Red Bull QA',unitName='Lon',quantity=2,unitPrice=12000),
                  dict(id='qa-combo-row',productId='qa-banh',productNameAtSale='Bánh QA',unitName='Gói',quantity=2,unitPrice=13000,sourceComboId='qa-combo')],
           combos=[dict(comboId='qa-combo',name='Combo QA',quantity=1,unitPrice=26000)])
  route.fulfill(json=dict(rows=[row],counts=dict(completed=1),total=1,scopeTotal=1,page=1,pageSize=20,totalPages=1,filteredTotal='50000',backlogCount=0))
  return
 if 'qa-receipt-empty' in query or 'qa-receipt-comboonly' in query:
  combo='qa-receipt-comboonly' in query
  row=dict(id='qa-receipt-comboonly' if combo else 'qa-receipt-empty',
           status='completed',payment='cod',createdAt='2026-12-17T17:12:00.000Z',
           subtotal=None,shippingFee=None,total=50000,recipient='  ',address='  ',phone='  ',
           items=[],combos=[dict(comboId='legacy',name='Combo đã lưu',quantity=1,unitPrice=50000)] if combo else [])
  route.fulfill(json=dict(rows=[row],counts=dict(completed=1),total=1,scopeTotal=1,page=1,pageSize=20,totalPages=1,filteredTotal='50000',backlogCount=0))
  return
 if 'qa-receipt-long' not in query:
  route.continue_();return
 items=[dict(id=f'line-{i}',productId='qa-long',productNameAtSale=f'Món QA {i:02} – Gói dài tiếng Việt & <gói> cần đóng',unitName='Lốc 6 lon',unitMultiplier=6,quantity=1,unitPrice=12000,sourceComboId='combo-qa' if i==1 else None) for i in range(1,49)]
 subtotal=12000*len(items)
 row=dict(id='qa-receipt-long',status='cancelled',payment='cod',subtotal=subtotal,discount=25100,merchandiseDiscount=12000,shippingDiscount=0,shippingFee=0,promotionCode='QA25',total=subtotal-25100,recipient='Khách mẫu tiếng Việt & <không HTML>',address='  /  '.join(['Đường trắc nghiệm giao dài thật nhiều dòng tới A'*2]*4),phone='0900000000',channel='Chưa xác định',createdAt='2026-12-18T13:05:00.000Z',items=items,combos=[dict(comboId='combo-qa',name='Combo QA',quantity=1,unitPrice=12000)])
 route.fulfill(json=dict(rows=[row],counts=dict(cancelled=1),total=1,scopeTotal=1,page=1,pageSize=20,totalPages=1,filteredTotal='0',backlogCount=0))
def open_receipt(p,orderid):
 expect(p.locator('#ordersBody tr:visible, .m-order-card:visible').first).to_be_visible()
 p.locator('input.pos-search').fill(orderid)
 row=p.locator('#ordersBody tr:visible, .m-order-card:visible').filter(has_text=orderid)
 button=row.get_by_role('button',name='Xem đơn & biên lai')
 expect(button).to_be_visible()
 if p.viewport_size['width'] <= 860:
  for action in row.get_by_role('button').all():
   size=action.bounding_box()
   # Chromium can report 43.99997 for a CSS 44px target under fractional transforms.
   assert size and min(size['width'],size['height'])>=43.98,(p.viewport_size,action.inner_text(),size)
 button.click()
 expect(p.locator('.receipt-80mm')).to_contain_text(orderid)
 assert p.evaluate('document.documentElement.scrollWidth <= innerWidth')
 if p.viewport_size['width'] <= 860:
  for action in p.get_by_role('dialog',name='Đơn '+orderid,exact=True).get_by_role('button').all():
   size=action.bounding_box()
   # Chromium can report 43.99997 for a CSS 44px target under fractional transforms.
   assert size and min(size['width'],size['height'])>=43.98,(p.viewport_size,action.inner_text(),size)
def check_pdf(p,w,tag,expected_snippets,min_pages=1,exact_pages=None,missing_amounts=False):
 print_button=p.get_by_role('button',name='In biên lai 80mm')
 before=p.evaluate('window.printCalls')
 print_button.click()
 assert p.evaluate('window.printCalls')==before+1
 root=p.locator('#order-receipt-print-root')
 expect(root).to_have_count(1)
 assert not root.locator('script, img, button, input').count()
 p.emulate_media(media='print')
 assert p.evaluate("getComputedStyle(document.querySelector('#app')).display")=='none'
 assert root.evaluate("el=>getComputedStyle(el.querySelector('.r80-title')).visibility")=='visible'
 pdf=out/f'{tag}-{w}-80mm.pdf'
 p.pdf(path=pdf,prefer_css_page_size=True,print_background=False,display_header_footer=False)
 info=check_output(['pdfinfo',pdf],text=True)
 width=float(re.search(r'Page size:\s*(\d+(?:\.\d+)?)\s*x',info)[1])
 pages=int(re.search(r'Pages:\s*(\d+)',info)[1]);assert pages>=min_pages
 if exact_pages: assert pages==exact_pages,pages
 assert abs(width-226.77)<1,(width,info)
 text=check_output(['pdftotext','-layout',pdf,'-'],text=True)
 (out/f'{tag}-{w}-80mm.txt').write_text(text)
 contents=[' '.join(page.split()) for page in text.split('\f') if page.strip()]
 title='PHIẾU THANH TOÁN PHẦN DOP MART' if tag.startswith('group-') else 'PHIẾU THANH TOÁN BÁN LẺ'
 assert len(contents)==pages and title in contents[0],(pages,contents)
 alltext=' '.join(contents)
 for phrase in expected_snippets: assert phrase in alltext,(phrase,alltext)
 forbidden_snippets=['Lịch sử xử lý đơn hàng','In biên lai 80mm','Quầy vận hành','Đóng chi tiết đơn','Chờ xác nhận /']
 if missing_amounts:
  forbidden_snippets += ['Tạm tính:', 'Phí giao hàng:', 'Miễn phí','Chi tiết thành phần và sản phẩm lẻ bên dưới.']
 for forbidden in forbidden_snippets:
  assert forbidden not in alltext,forbidden
 p.emulate_media(media='screen')
 if root.count(): p.evaluate("window.dispatchEvent(new Event('afterprint'))")
 expect(root).to_have_count(0)
 print(tag,w,width,'pt',pages,'page(s)',flush=True)
with sync_playwright() as play:
 b=play.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox'])
 for w,h in [(1440,900),(768,900),(390,844),(375,812),(320,720)]:
  p=b.new_page(viewport={'width':w,'height':h},timezone_id='Asia/Ho_Chi_Minh',locale='vi-VN')
  p.set_default_timeout(8000)
  p.add_init_script('window.printCalls=0;window.print=()=>window.printCalls++')
  p.goto(base+'/login');p.locator('input[type=email]').fill(os.environ['DOP_QA_STAFF_EMAIL']);p.locator('input[type=password]').fill(os.environ['DOP_QA_STAFF_PASSWORD']);p.locator('button[type=submit]').click();p.wait_for_url(base+'/')
  # SPA navigation deliberately keeps Dashboard's older print CSS loaded.
  if w <= 860:
   p.get_by_role('button',name='Mở menu điều hướng đầy đủ',exact=True).click()
   nav=p.get_by_role('dialog',name='Điều hướng Admin DOP Mart',exact=True)
  else:
   nav=p.locator('aside')
  nav.get_by_role('button',name='Đơn hàng',exact=True).first.click()
  p.wait_for_url(base+'/orders')
  open_receipt(p,'demo-order-shipping')
  expect(p.locator('.receipt-80mm')).to_contain_text('Lốc 6 lon')
  expect(p.locator('.r80-foot-status')).to_contain_text('Đơn đang giao.')
  p.screenshot(path=out/f'shipping-{w}-screen.jpg')
  check_pdf(p,w,'shipping',['demo-order-shipping','Lốc 6 lon','Đơn đang giao.','Ngày / giờ đặt (VN):'],exact_pages=1)
  p.keyboard.press('Escape')
  p.route(order_api,mock_receipts)
  open_receipt(p,'qa-receipt-long')
  expect(p.locator('.receipt-80mm')).to_contain_text('Đã hủy. Không cần thanh toán.')
  expect(p.locator('.receipt-80mm')).to_contain_text('Ưu đãi chưa phân loại')
  p.screenshot(path=out/f'cancelled-long-{w}-screen.jpg')
  check_pdf(p,w,'cancelled-long',['qa-receipt-long','Đã hủy. Không cần thanh toán.','GIÁ TRỊ TRƯỚC KHI HỦY','Ưu đãi chưa phân loại','13.100đ','12.000đ','550.900đ','Món QA 01','Món QA 48','Trong combo','Lốc 6 lon','18/12/2026 · 20:05'],min_pages=2)
  for kind, message in [('empty','Chưa có dòng hàng được lưu.'),('comboonly','Chưa có chi tiết thành phần được lưu.')]:
   p.keyboard.press('Escape')
   open_receipt(p,'qa-receipt-'+kind)
   receipt=p.locator('.receipt-80mm')
   expect(receipt.locator('.r80-meta-row').filter(has_text='Khách hàng:')).to_contain_text('Chưa có thông tin')
   expect(receipt.locator('.r80-empty-items')).to_have_text(message)
   expect(receipt.get_by_text('Tạm tính:',exact=True)).to_have_count(0)
   expect(receipt.get_by_text('Phí giao hàng:',exact=True)).to_have_count(0)
   expect(receipt.locator('.r80-grand-total')).to_contain_text('50.000đ')
   p.screenshot(path=out/f'legacy-{kind}-{w}-screen.jpg')
   check_pdf(p,w,'legacy-'+kind,[message,'Chưa có thông tin','Chưa có địa chỉ giao hàng','50.000đ','18/12/2026 · 00:12'],exact_pages=1,missing_amounts=True)
  for legacy in [False,True]:
   p.keyboard.press('Escape')
   orderid='qa-receipt-group-legacy' if legacy else 'qa-receipt-group'
   open_receipt(p,orderid)
   row=p.locator('#ordersBody tr:visible, .m-order-card:visible').filter(has_text=orderid)
   expect(row.get_by_text('Đơn nhóm',exact=True)).to_be_visible()
   expect(row).to_contain_text('Nhóm đồng nghiệp QA')
   receipt=p.locator('.receipt-80mm')
   expect(receipt).to_contain_text('3 thành viên')
   expect(receipt).to_contain_text('Chia món theo thành viên')
   expect(receipt.locator('.r80-grand-total')).to_contain_text('50.000đ')
   if legacy:
    expect(receipt).to_contain_text('Chưa có dữ liệu chia món đã lưu')
    expected=['Nhóm đồng nghiệp QA','Chưa có dữ liệu chia món đã lưu','50.000đ']
   else:
    for phrase in ['Minh QA','An QA','Bánh QA','2 Lon','2 Gói','1 gói']:
     expect(receipt).to_contain_text(phrase)
    expected=['Nhóm đồng nghiệp QA','Minh QA','An QA','Bánh QA','2 Lon','2 Gói','1 gói','50.000đ']
   p.screenshot(path=out/f'group-{legacy}-{w}-screen.jpg')
   check_pdf(p,w,'group-'+str(legacy),expected)
  p.close()
 b.close()
