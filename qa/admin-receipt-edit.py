"""Browser QA on a disposable canonical database only. Requires API and Admin running."""
import os,re
from pathlib import Path
from uuid import uuid4
from playwright.sync_api import sync_playwright,expect
assert re.fullmatch(r'postgresql://[^@]+@127\.0\.0\.1:\d+/dopmart_qa_[a-z_]+',os.environ['DATABASE_URL'])
api='http://127.0.0.1:3000/api'
base='http://127.0.0.1:5174'
sku='sku-04990'
reference='PN-QA-EDIT-'+uuid4().hex[:8]
out=Path(os.environ['RECEIPT_QA_OUTPUT']);out.mkdir(parents=True,exist_ok=True)
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'])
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
    def current():
        return get('/admin/inventory/receipts/'+receipt['id'])
    before=stock()
    response=page.request.post(api+'/admin/inventory/receipts',headers=auth,data={
      'reference':reference,'supplierName':'Nhà cung cấp QA','notes':'Phiếu kiểm thử',
      'items':[{'productId':sku,'quantity':1,'unitCost':12000,'unitName':'Lon 250ml','multiplier':1}]})
    assert response.ok,response.text()
    receipt=response.json()
    page.goto(base+'/receipts')
    page.get_by_role('button',name='Xem phiếu '+reference,exact=True).filter(visible=True).click()
    page.get_by_role('button',name='Sửa phiếu',exact=True).click()
    expect(page.get_by_role('heading',name='Sửa phiếu nhập kho')).to_be_visible()
    expect(page.get_by_label(re.compile('^Giá nhập/'))).to_have_value('12000')
    page.get_by_label(re.compile('^Giá nhập/')).fill('13000')
    page.get_by_label('Nhà cung cấp',exact=True).fill('Nhà cung cấp đã sửa')
    page.screenshot(path=out/'01-sua-phieu-nhap-desktop.png',animations='disabled')
    page.get_by_role('button',name='Danh sách phiếu',exact=False).click()
    dialog=page.get_by_role('dialog',name='Bỏ thay đổi phiếu nháp?')
    expect(dialog).to_be_visible()
    dialog.get_by_role('button',name='Hủy',exact=True).click()
    expect(page.get_by_label(re.compile('^Giá nhập/'))).to_have_value('13000')
    page.get_by_role('button',name='Lưu phiếu nháp',exact=True).click()
    expect(page.get_by_text('Đã lưu phiếu nháp '+reference,exact=False)).to_be_visible()
    assert current()['items'][0]['unitCost']==13000
    assert stock()['inventory']==before['inventory']
    page.locator('tr').filter(has_text=reference).get_by_role('button',name='Xác nhận nhập').click()
    page.get_by_role('dialog',name='Xác nhận nhập kho').get_by_role('button',name='Xác nhận',exact=True).click()
    expect(page.get_by_text('Đã xác nhận phiếu '+reference,exact=False)).to_be_visible()
    after=stock()
    assert after['inventory']['quantity']==before['inventory']['quantity']+1
    page.get_by_role('button',name='Xem phiếu '+reference,exact=True).filter(visible=True).click()
    page.get_by_role('button',name='Điều chỉnh giá nhập').click()
    expect(page.get_by_role('dialog',name='Điều chỉnh phiếu '+reference)).to_be_visible()
    price=page.get_by_label(re.compile('^Giá nhập mới/'))
    expect(price).to_have_value('13000')
    price.fill('15000')
    page.get_by_label(re.compile('^Lý do điều chỉnh')).fill('Nhập nhầm đơn giá')
    page.screenshot(path=out/'02-dieu-chinh-gia-desktop.png',animations='disabled')
    for width in (768,375):
        page.set_viewport_size({'width':width,'height':844})
        panel=page.get_by_role('dialog',name='Điều chỉnh phiếu '+reference)
        assert panel.evaluate('(e)=>e.scrollWidth<=e.clientWidth+2')
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth+1')
        page.screenshot(path=out/f'03-dieu-chinh-{width}.png',animations='disabled')
    page.get_by_role('button',name='Xem tác động').click()
    confirm=page.get_by_role('dialog',name='Xác nhận tác động điều chỉnh')
    expect(confirm).to_be_visible()
    confirm.get_by_role('button',name='Quay lại',exact=True).click()
    assert current()['items'][0]['unitCost']==13000
    page.get_by_role('button',name='Xem tác động').click()
    confirm.get_by_role('button',name='Xác nhận lưu',exact=True).click()
    expect(page.get_by_role('dialog',name='Phiếu nhập '+reference)).to_be_visible()
    assert current()['items'][0]['unitCost']==15000
    corrected=stock()
    assert corrected['inventory']==after['inventory']
    q=before['inventory']['quantity']
    expected=(q*before['costPrice']+15000+(q+1)//2)//(q+1)
    assert corrected['costPrice']==expected,(corrected['costPrice'],expected)
    page.screenshot(path=out/'04-phieu-da-dieu-chinh-mobile.png',animations='disabled')
    page.get_by_role('button',name='Đóng phiếu').click()
    expect(page.get_by_text('Đã điều chỉnh phiếu '+reference,exact=False)).to_be_visible()
    page.reload()
    page.get_by_role('button',name='Xem phiếu '+reference,exact=True).filter(visible=True).click()
    expect(page.get_by_text(re.compile(r'15[.\s]000'),exact=False).first).to_be_visible()
    browser.close()
print('PASS desktop draft edit, cancel, posting, confirmed correction, cancel, mobile and tablet widths, reload, stock/cost reconciliation.')
