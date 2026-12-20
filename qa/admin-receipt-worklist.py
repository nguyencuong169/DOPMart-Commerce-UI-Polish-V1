"""Test recovery and receipt search with a disposable canonical UTC DB."""
import os,re,subprocess
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
assert re.fullmatch(r'postgresql://[^@]+@127\.0\.0\.1:\d+/dopmart_qa_[a-z_]+',os.environ['DATABASE_URL'])
base='http://127.0.0.1:5174';api='http://127.0.0.1:3000/api'
out=Path(os.environ.get('RECEIPT_QA_OUTPUT','/tmp/dop-admin-receipts-after'));out.mkdir(exist_ok=True)
sku='sku-04990'; reference='QA-PN-DOI-CHIEU'
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox'])
    page=browser.new_page(viewport={'width':1440,'height':900})
    page.goto(base+'/login')
    page.locator('input[type=email]').fill(os.environ['DOP_QA_STAFF_EMAIL'])
    page.locator('input[type=password]').fill(os.environ['DOP_QA_STAFF_PASSWORD'])
    page.locator('button[type=submit]').click()
    page.wait_for_url(base+'/')
    auth={'Authorization':'Bearer '+page.evaluate('localStorage.dopmart_access')}
    def get(path):
        r=page.request.get(api+path,headers=auth)
        assert r.ok,(r.status,r.text())
        return r.json()
    def stock():
        return next(x for x in get('/admin/products') if x['id']==sku)
    page.goto(base+'/receipts?create=1&sku='+sku)
    expect(page.get_by_role('combobox',name='Sản phẩm',exact=True)).to_have_value(sku)
    page.get_by_label('Mã phiếu',exact=True).fill(reference)
    page.get_by_label('Nhà cung cấp',exact=True).fill('Nhà cung cấp QA')
    page.get_by_role('combobox',name='Đơn vị nhập',exact=True).select_option(label='Lốc 6 lon (x6)')
    page.get_by_label(re.compile('^Số lượng')).fill('2')
    page.get_by_label(re.compile('^Giá nhập/')).fill('72000')
    expect(page.get_by_text('2 Lốc 6 lon = 12 đơn vị cơ sở')).to_be_visible()
    page.screenshot(path=out/'01-Lap-phieu-desktop.png',animations='disabled')
    before=stock()
    expect(page.get_by_role('button',name='Lưu phiếu nháp',exact=True)).to_be_enabled()
    page.get_by_role('button',name='Lưu phiếu nháp',exact=True).click()
    expect(page.get_by_text('Đã lưu phiếu nháp '+reference,exact=False)).to_be_visible()
    draft=next(r for r in get('/admin/inventory/receipts') if r['reference']==reference)
    assert draft['status']=='DRAFT' and stock()['inventory']['quantity']==before['inventory']['quantity']
    assert draft['items'][0]['multiplier']==6 and draft['items'][0]['unitCost']==72000
    page.set_viewport_size({'width':390,'height':844})
    card=page.locator('.pos-mobile-card:visible').filter(has_text=reference)
    pattern='**/api/admin/inventory/receipts/'+draft['id']+'/confirm'
    detail_pattern='**/api/admin/inventory/receipts/'+draft['id']
    writes=[]
    def drop_ack(req):
        response=req.fetch()
        assert response.ok,(response.status,response.text())
        writes.append(response.json()['id'])
        req.fulfill(status=503,json={'message':'QA mất phản hồi khi xác nhận'})
    def unavailable(req):
        req.fulfill(status=503,json={'message':'QA chưa đọc được phiếu'})
    page.route(pattern,drop_ack)
    page.route(detail_pattern,unavailable)
    card.get_by_role('button',name='Xác nhận nhập',exact=True).click()
    page.get_by_role('dialog',name='Xác nhận nhập kho').get_by_role('button',name='Xác nhận',exact=True).click()
    expect(page.get_by_text('Chưa xác minh được phiếu '+reference,exact=False)).to_be_visible()
    expect(card.get_by_text('Chờ đối chiếu',exact=True)).to_be_visible()
    expect(card.get_by_role('button',name='Xác nhận nhập',exact=True)).to_be_disabled()
    expect(page.get_by_role('button',name='Đọc lại trạng thái')).to_be_enabled()
    committed=get('/admin/inventory/receipts/'+draft['id'])
    after=stock()
    q=before['inventory']['quantity']; n=q+12
    expected=(q*before['costPrice']+144000+n//2)//n
    assert committed['status']=='CONFIRMED' and after['inventory']['quantity']==n
    assert before['inventory']['reservedQuantity']==after['inventory']['reservedQuantity']
    assert after['costPrice']==expected
    assert next(u for u in before['units'] if u['name']=='Lốc 6 lon')['price']==next(u for u in after['units'] if u['name']=='Lốc 6 lon')['price']
    page.screenshot(path=out/'02-Cho-doi-chieu-mobile.png',animations='disabled')
    page.unroute(detail_pattern)
    page.get_by_role('button',name='Đọc lại trạng thái').click()
    expect(page.get_by_text('Đã đối chiếu: phiếu '+reference+' đã ghi kho.',exact=False)).to_be_visible()
    expect(card.get_by_text('Đã ghi kho',exact=True)).to_be_visible()
    assert writes==[draft['id']]
    assert stock()['inventory']['quantity']==n
    assert len([m for m in get('/admin/inventory/movements') if m.get('receiptId')==draft['id']])==1
    page.screenshot(path=out/'03-Phieu-da-doi-chieu-mobile.png',animations='disabled')
    page.unroute(pattern)

    # Response loss with a healthy detail read reconciles without operator input.
    ref2='QA-PN-DOI-CHIEU-TU-DONG'
    create=page.request.post(api+'/admin/inventory/receipts',headers=auth,
        data={'reference':ref2,'supplierName':'QA','items':[{'productId':sku,'quantity':1,'unitCost':15000}]})
    assert create.ok,create.text()
    id2=create.json()['id']
    pattern2='**/api/admin/inventory/receipts/'+id2+'/confirm'
    page.route(pattern2,drop_ack)
    page.reload()
    second=page.locator('.pos-mobile-card:visible').filter(has_text=ref2)
    second.get_by_role('button',name='Xác nhận nhập',exact=True).click()
    page.get_by_role('dialog',name='Xác nhận nhập kho').get_by_role('button',name='Xác nhận',exact=True).click()
    expect(page.get_by_text('Đã đối chiếu: phiếu '+ref2+' đã ghi kho.',exact=False)).to_be_visible()
    assert writes==[draft['id'],id2] and stock()['inventory']['quantity']==n+1
    page.unroute(pattern2)
    print(f'PASS: draft unchanged; confirm +12 once, exact cost {expected}, manual/auto read-only reconciliation.')
    sql="""INSERT INTO "StockReceipt"(id,reference,"supplierName","createdBy","createdAt")
SELECT 'qa-receipt-window-'||i,'QA-PN-CU-'||i,CASE WHEN i=1 THEN 'QA NCC phieu cu doc nhat' ELSE 'Nhà cung cấp test' END,'seed-staff-1',CASE WHEN i=1 THEN date_trunc('month',now())-interval '2 days' ELSE now()-make_interval(mins=>200-i) END
FROM generate_series(1,105) i;"""
    subprocess.run(['psql',os.environ['DATABASE_URL'],'-v','ON_ERROR_STOP=1','-c',sql],check=True,capture_output=True)
    old=get('/admin/inventory/receipts/qa-receipt-window-1')
    assert old['reference']=='QA-PN-CU-1'
    latest=get('/admin/inventory/receipts')
    assert len(latest)==100 and all(r['id']!=old['id'] for r in latest)
    page.reload()
    expect(page.locator('.pos-mobile-card:visible').filter(has_text=ref2)).to_be_visible()
    page.locator('input.pos-search').first.fill(old['supplierName'])
    expect(page.get_by_text('Không có phiếu nhập khớp với từ khóa và thời gian đã chọn.',exact=True).filter(visible=True)).to_be_visible()
    page.get_by_role('button',name='Tất cả thời gian',exact=True).click()
    expect(page.locator('.pos-mobile-card:visible').filter(has_text=old['reference'])).to_be_visible()
    page.screenshot(path=out/'04-Tim-thay-phieu-cu-mobile.png',animations='disabled')
    full=get('/admin/inventory/receipts/worklist')
    assert full['total']>=107 and len(full['rows'])==20
    page.locator('input.pos-search').first.fill('')
    nav=page.get_by_role('navigation',name='Phân trang phiếu nhập',exact=True)
    expect(nav).to_contain_text('Trang 1')
    nav.get_by_role('button',name='Sau ›').click()
    expect(nav).to_contain_text('Trang 2')
    for w in (320,375,390,768,1440):
        page.set_viewport_size({'width':w,'height':900})
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'),w
        expect(nav).to_be_visible()
    assert page.request.get(api+'/admin/inventory/receipts/worklist?page=0',headers=auth).status==400
    assert page.request.get(api+'/admin/inventory/receipts/worklist').status==401
    print('PASS: older receipt visible using all-time search, with stable paging and five viewports.')
    browser.close()
