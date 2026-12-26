"""Browser/API QA: run on a disposable fixture after admin-receipt-cost-impact.py."""
import json, os, re
from datetime import datetime, timedelta, timezone
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

assert re.fullmatch(r'postgresql://[^@]+@127\.0\.0\.1:\d+/dopmart_qa_[a-z_]+', os.environ['DATABASE_URL'])
f=json.loads(Path(os.environ['RECEIPT_QA_FIXTURE']).read_text()); out=Path(os.environ['RECEIPT_QA_OUTPUT']); out.mkdir(exist_ok=True,parents=True)
base='http://127.0.0.1:5174'; api='http://127.0.0.1:3000/api'; code='sku-04990'
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'])
 page=b.new_page(viewport={'width':1440,'height':900},locale='vi-VN',timezone_id='Asia/Ho_Chi_Minh'); problems=[];page.on('pageerror',lambda e:problems.append(str(e)))
 page.goto(base+'/login');page.locator('input[type=email]').fill(os.environ['DOP_QA_STAFF_EMAIL']);page.locator('input[type=password]').fill(os.environ['DOP_QA_STAFF_PASSWORD']);page.locator('button[type=submit]').click();page.wait_for_url(base+'/')
 auth={'Authorization':'Bearer '+page.evaluate('localStorage.dopmart_access')}; now=datetime.now(timezone.utc); params={'from':(now-timedelta(days=1)).isoformat(),'to':(now+timedelta(days=1)).isoformat(),'format':'workbook-data'}
 def get(path,params=params):
  r=page.request.get(api+'/admin/'+path,headers=auth,params=params);assert r.ok,r.text();return r.json()
 result=get('reports/sku');rev=get('reports/revenue'); sku=next(r for r in result['rows'] if r['productId']==code)
 assert sku['quantity']=='30' and sku['originalCost']=='300000' and sku['adjustment']=='60000' and sku['cost']=='360000' and sku['net']=='345000' and sku['profit']=='-15000',sku
 assert result['summary']['net']==str(rev['summary']['completedOrderNetMerchandiseRevenue']);assert result['summary']['cost']==str(rev['summary']['completedOrderCogs']);assert result['summary']['revenueReconciled']
 result2=get('reports/sku',{**params,'q':'Red Bull'});assert result2['summary']==result['summary'] and any(r['productId']==code for r in result2['rows'])
 detail=get('reports/sku/'+code,{k:v for k,v in params.items() if k!='format'});line=next(r for r in detail['rows'] if r['orderId']==f['orderId']);a=line['adjustments'][0];assert a['receiptId']==f['receiptId'] and a['amount']=='60000' and a['reason']=='Nhập sai đơn giá theo hóa đơn'
 assert page.request.get(api+'/admin/reports/sku',params=params).status==401
 page.goto(base+'/reports?period=today');page.get_by_role('tab',name='Đối soát SKU').click();expect(page.get_by_text('Tổng tiền hàng theo SKU khớp báo cáo doanh thu toàn kỳ.',exact=False)).to_be_visible()
 for w,h in [(1440,900),(768,900),(375,812)]:
  page.set_viewport_size({'width':w,'height':h});page.locator('#reports-tab-sku').scroll_into_view_if_needed();expect(page.get_by_text('Đối soát giá vốn theo SKU',exact=True)).to_be_visible();assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1');page.screenshot(path=out/f'sku-{w}.png',animations='disabled')
  btn=page.get_by_role('button',name='Chi tiết SKU Red Bull').filter(visible=True);btn.click();drawer=page.get_by_role('dialog',name='Red Bull');expect(drawer).to_be_visible();expect(drawer.get_by_text('Nhập sai đơn giá theo hóa đơn')).to_be_visible();assert drawer.evaluate('(e)=>e.scrollWidth<=e.clientWidth+2');page.screenshot(path=out/f'sku-detail-{w}.png',animations='disabled');page.keyboard.press('Escape');expect(drawer).not_to_be_visible();expect(btn).to_be_focused()
 search=page.get_by_role('textbox',name='Tìm tên sản phẩm hoặc mã SKU…');search.fill('sku-04990');expect(page.get_by_text('1 kết quả',exact=True)).to_be_visible();search.fill('');expect(page.get_by_text('4 kết quả',exact=True)).to_be_visible()
 page.get_by_role('combobox',name='Trạng thái đối soát').select_option('incomplete');expect(page.get_by_text('Không có SKU khớp bộ lọc và kỳ báo cáo.')).to_be_visible();page.get_by_role('combobox',name='Trạng thái đối soát').select_option('all')
 expect(page.get_by_role('button',name='Chi tiết SKU Red Bull').filter(visible=True)).to_be_visible()
 with page.expect_download() as download:page.get_by_role('button',name='Xuất Excel',exact=True).filter(visible=True).click()
 assert download.value.suggested_filename.startswith('doi-soat-sku-')
 page.get_by_role('button',name='Chi tiết SKU Red Bull').filter(visible=True).click();drawer=page.get_by_role('dialog',name='Red Bull');expect(drawer.get_by_role('link',name=f['reference'])).to_be_visible();drawer.get_by_role('link',name=f['reference']).click();expect(page.get_by_role('dialog',name='Phiếu nhập '+f['reference'])).to_be_visible();expect(page.get_by_text('Đơn '+f['orderId'],exact=False)).to_be_visible()
 page.goto(base+'/reports?period=today&tab=sku');page.get_by_role('button',name='Chi tiết SKU Red Bull').filter(visible=True).click();drawer=page.get_by_role('dialog',name='Red Bull');drawer.get_by_role('link',name='Xem đơn').click();page.wait_for_url(re.compile(r'.*/orders\?order='));expect(page.get_by_role('dialog')).to_be_visible();assert not problems,problems;b.close()
print('PASS SKU actual API totals, signed ledger, pre-filter summary, authentication, 1440/768/375, keyboard focus, empty filter, XLSX and exact receipt/order routes')
