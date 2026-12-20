"""Admin order controls regression on a local, throwaway seeded Admin/API.

Set DOP_GROUP_PARITY_FIXTURE=1, DATABASE_URL, CHROME, DOP_QA_STAFF_EMAIL,
and DOP_QA_STAFF_PASSWORD. Confirms/cancels demo orders in that fixture only.
Use DOP_ORDER_ACTION_OUTPUT to choose the optional screenshot directory.
"""
import os,json,re
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
base='http://127.0.0.1:5174';api='http://127.0.0.1:3000/api'
out=Path(os.environ.get('DOP_ORDER_ACTION_OUTPUT','/tmp/dop-orders-hardening-actions'));out.mkdir(exist_ok=True)
assert os.environ.get('DOP_GROUP_PARITY_FIXTURE')=='1'
assert re.fullmatch(r'postgresql://[^@]+@127\.0\.0\.1:\d+/dopmart_qa_[a-z_]+',os.environ['DATABASE_URL'])
with sync_playwright() as p:
 browser=p.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox'])
 pg=browser.new_page(viewport={'width':1440,'height':900});pg.set_default_timeout(8000)
 pg.goto(base+'/login')
 pg.locator('input[type=email]').fill(os.environ['DOP_QA_STAFF_EMAIL']);pg.locator('input[type=password]').fill(os.environ['DOP_QA_STAFF_PASSWORD']);pg.locator('button[type=submit]').click();pg.wait_for_url(base+'/')
 staff=pg.evaluate('localStorage.dopmart_access');auth={'Authorization':'Bearer '+staff}
 def read(path):
  response=pg.request.get(api+path,headers=auth)
  assert response.ok,response.text()
  return response.json()
 def current(order_id):return read('/admin/orders/'+order_id)
 def inv():
  item=next(x for x in read('/admin/products') if x['id']=='sku-04990')['inventory']
  return {'quantity':item['quantity'],'held':item['reservedQuantity']}
 def row(id):return pg.locator(f'[data-order-id="{id}"]:visible')
 pg.goto(base+'/orders?scope=backlog')
 writes=[]
 pg.on('request',lambda r:writes.append((r.url,r.post_data_json)) if r.method=='PATCH' and '/admin/orders/' in r.url else None)
 stock=inv()
 target='demo-order-confirmed'
 def command(where,label): where.get_by_role('button',name=label,exact=True).click()
 def confirm(title):return pg.get_by_role('dialog',name=title,exact=True)
 def patch_click(dlg,label,id):
  with pg.expect_response(lambda r:r.request.method=='PATCH' and '/admin/orders/'+id in r.url) as res:command(dlg,label)
  return res.value
 command(row(target),'Chuyển sang đang giao')
 dlg=confirm('Chuyển đơn sang đang giao?')
 expect(dlg).to_contain_text(target);expect(dlg).to_contain_text(current(target)['recipient']);expect(dlg).to_contain_text('Tiền COD')
 expect(dlg).to_contain_text('không thể hủy đơn')
 pg.screenshot(path=out/'confirm-shipping-1440.jpg')
 command(dlg,'Quay lại')
 expect(dlg).to_have_count(0);expect(row(target).get_by_role('button',name='Chuyển sang đang giao')).to_be_focused()
 assert not writes and current(target)['status']=='confirmed' and inv()==stock
 command(row(target),'Chuyển sang đang giao')
 assert patch_click(dlg,'Chuyển sang đang giao',target).ok
 expect(row(target)).to_contain_text('Đang giao')
 assert current(target)['status']=='shipping' and inv()==stock
 assert writes[-1][1]['expectedStatus']=='confirmed'

 # Confirm the same guard inside the mobile receipt, preserve it on cancel and update status after confirm.
 pg.set_viewport_size({'width':390,'height':844})
 complete='demo-order-shipping'
 command(row(complete),'Xem đơn & biên lai')
 panel=pg.get_by_role('dialog').filter(has=pg.get_by_text('Lịch sử xử lý đơn hàng',exact=True))
 command(panel,'Xác nhận đã giao')
 modal=confirm('Xác nhận đã giao đơn?')
 expect(modal).to_contain_text(complete)
 expect(modal).to_contain_text('trừ tồn')
 pg.screenshot(path=out/'confirm-delivered-390.jpg')
 pg.keyboard.press('Escape')
 expect(modal).to_have_count(0);expect(panel.get_by_role('button',name='Xác nhận đã giao')).to_be_focused()
 assert len(writes)==1 and current(complete)['status']=='shipping' and inv()==stock
 command(panel,'Xác nhận đã giao')
 assert patch_click(modal,'Xác nhận đã giao',complete).ok
 expect(panel.locator('.r80-status-stamp')).to_contain_text('Đã giao')
 assert current(complete)['completedAt'] and inv()=={'quantity':stock['quantity']-6,'held':stock['held']-6}
 pg.keyboard.press('Escape')
 expect(panel).to_have_count(0)

 # If another operator confirms a pending order while a cancellation is being reviewed,
 # cancellation would still be legal from the new DB status but must not reuse the stale review.
 stale='demo-order-pending'
 command(row(stale),'Hủy đơn')
 cancel=confirm('Xác nhận hủy đơn')
 expect(cancel.get_by_role('button',name='Giữ đơn')).to_be_visible()
 expect(cancel.get_by_role('button',name='Hủy đơn')).to_be_visible()
 other=pg.request.patch(api+'/admin/orders/'+stale,headers=auth,data={'status':'confirmed','expectedStatus':'pending'})
 assert other.ok,other.text()
 before_conflict=inv()
 response=patch_click(cancel,'Hủy đơn',stale)
 assert response.status==409 and response.json()['code']=='ORDER_STATE_CHANGED',response.text()
 assert inv()==before_conflict and current(stale)['status']=='confirmed'
 expect(row(stale)).to_contain_text('Đã xác nhận')
 expect(pg.get_by_text(re.compile('Danh sách đã tải lại'))).to_be_visible()
 invalid=pg.request.patch(api+'/admin/orders/'+stale,headers=auth,data={'status':'cancelled','expectedStatus':'bad'})
 assert invalid.status==400 and inv()==before_conflict
 command(row(stale),'Hủy đơn')
 command(cancel,'Giữ đơn')
 assert current(stale)['status']=='confirmed' and inv()==before_conflict
 command(row(stale),'Hủy đơn')
 assert patch_click(cancel,'Hủy đơn',stale).ok
 expect(row(stale)).to_have_count(0)
 assert current(stale)['status']=='cancelled' and inv()=={'quantity':before_conflict['quantity'],'held':before_conflict['held']-6}
 pg.wait_for_timeout(200)
 focus=pg.evaluate("document.activeElement?.tagName+'#'+(document.activeElement?.id||'')")
 texts=pg.get_by_role('status').all_text_contents()
 assert focus.startswith('H2#'),focus
 expect(pg.get_by_role('status').filter(has_text='Đã cập nhật đơn '+stale+': Đã hủy')).to_be_visible()
 print(json.dumps({'successFocusAfterRowDisappears':focus,'successStatusTexts':texts,'staleButLegalStatusConflict':409,'retainedStatus':'confirmed','actualMutations':[x[1] for x in writes], 'finalStock':inv()},ensure_ascii=False),flush=True)
 pg.screenshot(path=out/'after-cancel-backlog-390.jpg')
 # An offline drawer can be inspected but may not issue an outdated receipt.
 pg.add_init_script('window.printCalls=0;window.print=()=>window.printCalls++')
 pg.reload()
 shipping='demo-order-confirmed'
 command(row(shipping),'Xem đơn & biên lai')
 fresh=pg.get_by_role('dialog')
 print_button=fresh.get_by_role('button',name='In biên lai 80mm')
 expect(print_button).to_be_enabled()
 pattern='**/api/admin/orders/worklist?*'
 pg.route(pattern,lambda r:r.fulfill(status=503,json={'message':'QA unavailable'}))
 pg.evaluate("window.dispatchEvent(new Event('focus'))")
 expect(fresh.get_by_test_id('order-receipt-stale')).to_be_visible()
 expect(print_button).to_be_disabled()
 expect(fresh.get_by_role('button',name='Xác nhận đã giao',exact=True)).to_be_disabled()
 pg.unroute(pattern)
 fresh.get_by_role('button',name='Làm mới chi tiết').click()
 expect(fresh.get_by_test_id('order-receipt-stale')).to_have_count(0)
 expect(print_button).to_be_focused()
 assert pg.evaluate('window.printCalls')==0
 print('PASS: stale receipt blocked until inline refresh; completed mutations announce status and restore focus.')
 # A 503 may arrive before or after the server commits. Reconcile with reads only.
 pg.keyboard.press('Escape')
 expect(fresh).to_have_count(0)
 uncertain_patch='**/api/admin/orders/'+shipping
 fail_after_commit=False
 uncertain_attempts=[]
 before_uncertain=inv()
 def throw_uncertain_response(route):
  if route.request.method!='PATCH':
   route.continue_();return
  uncertain_attempts.append(route.request.post_data_json)
  if fail_after_commit:
   actual=route.fetch()
   assert actual.ok,actual.text()
  route.fulfill(status=503,json={'message':'QA write response unavailable'})
 pg.route(uncertain_patch,throw_uncertain_response)
 def complete_from_list():
  command(row(shipping),'Xác nhận đã giao')
  command(confirm('Xác nhận đã giao đơn?'),'Xác nhận đã giao')
 complete_from_list()
 expect(pg.get_by_role('status').filter(has_text='Trạng thái chưa khớp')).to_be_visible()
 expect(row(shipping)).to_contain_text('Đang giao')
 assert current(shipping)['status']=='shipping' and inv()==before_uncertain
 assert len(uncertain_attempts)==1
 fail_after_commit=True
 complete_from_list()
 expect(pg.get_by_role('status').filter(has_text=re.compile('Đã đối chiếu.*Đã giao'))).to_be_in_viewport()
 expect(row(shipping)).to_have_count(0)
 assert len(uncertain_attempts)==2
 assert current(shipping)['status']=='completed'
 assert len([x for x in current(shipping)['statusHistory'] if x['status']=='completed'])==1
 assert inv()=={'quantity':before_uncertain['quantity']-6,'held':before_uncertain['held']-6}
 pg.unroute(uncertain_patch)
 print('PASS: uncertain write before/after commit reconciles without automatically retrying PATCH.')
 # Long IDs and account names must not push the status outside a 320 px card.
 narrow='qa-long-id-without-spaces-abcdefghijklmnopqrstuvwxyz'
 narrow_order={**read('/admin/orders/'+shipping),'id':narrow,'status':'pending',
  'recipient':'Người nhận mẫu','customer':{'name':'Tài khoản thử nghiệm '+narrow},'channel':'DOP App'}
 pg.keyboard.press('Escape')
 pg.set_viewport_size({'width':320,'height':720})
 pg.route(pattern,lambda route: route.fulfill(json={
  'rows':[narrow_order],'counts':{'pending':1},'scopeTotal':1,'backlogCount':1,
  'total':1,'page':1,'pageSize':20,'totalPages':1,'filteredTotal':str(narrow_order['total']),
 }))
 pg.goto(base+'/orders')
 card=row(narrow);expect(card).to_be_visible()
 badge=card.locator('.m-order-top .tag-pos');expect(badge).to_have_text('Chờ duyệt')
 assert badge.bounding_box()['x']+badge.bounding_box()['width'] <= card.bounding_box()['x']+card.bounding_box()['width']
 assert card.locator('.m-order-identity').evaluate('el => el.scrollWidth <= el.clientWidth')
 pg.screenshot(path=out/'long-id-status-320.jpg')
 print('PASS: a long order ID keeps its full status badge within the 320 px card.')
 browser.close()
