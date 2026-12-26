"""Browser QA after stock-receipt-cost-adjustment.integration.mjs with DOP_RECEIPT_UI_FIXTURE=1."""
import json, os, re
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

assert re.fullmatch(r'postgresql://[^@]+@127\.0\.0\.1:\d+/dopmart_qa_[a-z_]+', os.environ['DATABASE_URL'])
fixture = json.loads(Path(os.environ['RECEIPT_QA_FIXTURE']).read_text())
out = Path(os.environ['RECEIPT_QA_OUTPUT']); out.mkdir(parents=True, exist_ok=True)
api='http://127.0.0.1:3000/api'; base='http://127.0.0.1:5174'
receipt_id=fixture['receiptId']; reference=fixture['reference']; order_id=fixture['orderId']

with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'])
    page=browser.new_page(viewport={'width':1440,'height':900},locale='vi-VN',timezone_id='Asia/Ho_Chi_Minh')
    problems=[]
    page.on('pageerror',lambda e:problems.append(str(e)))
    page.goto(base+'/login')
    page.locator('input[type=email]').fill(os.environ['DOP_QA_STAFF_EMAIL'])
    page.locator('input[type=password]').fill(os.environ['DOP_QA_STAFF_PASSWORD'])
    page.locator('button[type=submit]').click()
    page.wait_for_url(base+'/')
    auth={'Authorization':'Bearer '+page.evaluate('localStorage.dopmart_access')}
    receipt_url=api+'/admin/inventory/receipts/'+receipt_id
    def current():
        response=page.request.get(receipt_url,headers=auth)
        assert response.ok
        return response.json()
    def adjustment_count():
        response=page.request.get(receipt_url+'/cost-adjustments',headers=auth)
        assert response.ok
        return len(response.json())
    page.goto(base+'/receipts')
    page.get_by_role('button',name='Xem phiếu '+reference,exact=True).filter(visible=True).click()
    page.get_by_role('button',name='Điều chỉnh giá nhập').click()
    panel=page.get_by_role('dialog',name='Điều chỉnh phiếu '+reference)
    expect(panel).to_be_visible()
    panel.get_by_label(re.compile('^Giá nhập mới/')).fill('12000')
    panel.get_by_label(re.compile('^Lý do điều chỉnh')).fill('Nhập sai đơn giá theo hóa đơn')
    preview_button=panel.get_by_role('button',name='Xem tác động')
    preview_button.click()
    modal=page.get_by_role('dialog',name='Xác nhận tác động điều chỉnh')
    expect(modal).to_be_visible()
    expect(modal.get_by_text('Giữ nguyên giá vốn và lợi nhuận đơn cũ.')).to_be_visible()
    expect(modal.get_by_text('60.000',exact=False).first).to_be_visible()
    page.keyboard.press('Escape')
    expect(modal).not_to_be_visible()
    expect(preview_button).to_be_focused()
    assert current()['items'][0]['unitCost']==10000 and adjustment_count()==0
    panel.get_by_role('combobox',name='Nghiệp vụ điều chỉnh').select_option('INVOICE_CORRECTION')
    preview_button.click()
    expect(modal).to_be_visible()
    expect(modal.get_by_text(re.compile(r'\+60[.\s]000')).first).to_be_visible()
    expect(modal.get_by_text(re.compile(r'-60[.\s]000')).first).to_be_visible()
    for width,height in [(1440,900),(768,900),(375,812)]:
        page.set_viewport_size({'width':width,'height':height})
        expect(modal).to_be_visible()
        assert modal.evaluate('(e)=>e.scrollWidth<=e.clientWidth+2')
        assert modal.evaluate('(e)=>{const r=e.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth+1&&r.top>=0&&r.bottom<=innerHeight+1}')
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
        page.screenshot(path=out/f'cost-impact-{width}.png',animations='disabled')
    modal.get_by_role('button',name='Quay lại').click()
    expect(modal).not_to_be_visible()
    assert current()['items'][0]['unitCost']==10000 and adjustment_count()==0
    preview_button.click()
    expect(modal).to_be_visible()
    modal.get_by_role('button',name='Xác nhận lưu').click()
    detail=page.get_by_role('dialog',name='Phiếu nhập '+reference)
    expect(detail).to_be_visible()
    expect(detail.get_by_text('Đơn '+order_id,exact=False)).to_be_visible()
    assert current()['items'][0]['unitCost']==12000 and adjustment_count()==1
    page.screenshot(path=out/'cost-adjustment-history-375.png',animations='disabled')
    detail.get_by_role('button',name='Đóng phiếu').click()
    page.reload()
    page.get_by_role('button',name='Xem phiếu '+reference,exact=True).filter(visible=True).click()
    expect(detail.get_by_text('Đơn '+order_id,exact=False)).to_be_visible()
    page.goto(base+'/reports?period=today')
    expect(page.get_by_text('Điều chỉnh giá vốn hóa đơn',exact=True)).to_be_visible()
    page.set_viewport_size({'width':1440,'height':900})
    expect(page.get_by_text('Điều chỉnh giá vốn hóa đơn',exact=True)).to_be_visible()
    page.screenshot(path=out/'cost-adjustment-report-1440.png',animations='disabled')
    assert not problems,problems
    browser.close()
print('PASS Admin preview, cancel/Escape and focus, 1440/768/375 layout, confirm, reload/history and adjusted revenue report.')
