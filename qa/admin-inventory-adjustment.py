"""Test recovered stock adjustments and movement worklist on a canonical disposable DB."""
import os,re,subprocess,json
from concurrent.futures import ThreadPoolExecutor
from urllib.request import Request,urlopen
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
from admin_module_actions import open_module_action
assert re.fullmatch(r"postgresql://[^@]+@127\.0\.0\.1:\d+/dopmart_qa_[a-z_]+",os.environ["DATABASE_URL"])
base='http://127.0.0.1:5174';api='http://127.0.0.1:3000/api'
sku='sku-04990'; reason='QA kiểm kê mất phản hồi'
out=Path(os.environ.get('INVENTORY_QA_OUTPUT','/tmp/dop-admin-stock-after'));out.mkdir(exist_ok=True)
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox'])
    page=b.new_page(viewport={'width':1440,'height':900})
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
    def current():
        item=next(x for x in get('/admin/products') if x['id']==sku)['inventory']
        return item['quantity'],item['reservedQuantity']
    page.goto(base+'/inventory?sku='+sku)
    expect(page.get_by_role('tab',name='Tồn hiện tại')).to_have_attribute('aria-selected','true')
    open=page.locator('#pos-module-action-adjust-inventory')
    expect(open).to_be_enabled()
    page.screenshot(path=out/'01-Ton-kho-desktop.png',animations='disabled')
    page.set_viewport_size({'width':390,'height':844})
    open_module_action(page, 'Điều chỉnh tồn kho')
    modal=page.get_by_role('dialog',name='Điều chỉnh tồn kho')
    expect(modal).to_be_visible()
    qty=modal.get_by_label(re.compile('Số lượng điều chỉnh'))
    qty.fill('-2')
    modal.get_by_label('Lý do điều chỉnh').fill(reason)
    submit=modal.get_by_role('button',name='Cập nhật tồn kho',exact=True)
    expect(submit).to_be_enabled()
    before,held=current()
    assert before-held>=4
    req=page.request.post(api+'/admin/inventory/'+sku+'/movements',headers=auth,data={'delta':-(before-held+1),'reason':'QA ngưỡng giữ'})
    assert req.status==409 and current()==(before,held)
    pattern='**/api/admin/inventory/'+sku+'/movements'
    writes=[]
    page.on('request',lambda r: writes.append(r.post_data_json) if r.method=='POST' and '/admin/inventory/'+sku+'/movements' in r.url else None)
    def lose_success(route):
        res=route.fetch()
        assert res.ok,(res.status,res.text())
        route.fulfill(status=503,json={'message':'Mất phản hồi QA sau khi lưu'})
    page.route(pattern,lose_success)
    submit.click()
    expect(modal.get_by_text('Chưa xác nhận được kết quả',exact=False)).to_be_visible()
    expect(qty).to_be_disabled()
    assert current()==(before-2,held)
    page.screenshot(path=out/'02-Doi-chieu-mobile.png',animations='disabled')

    page.unroute(pattern)
    page.reload()
    page.get_by_role('button',name='Đối chiếu điều chỉnh',exact=True).click()
    expect(modal).to_be_visible()
    expect(qty).to_have_value('-2')
    modal.get_by_role('button',name='Thử lại cùng điều chỉnh',exact=True).click()
    expect(modal).to_have_count(0)
    assert current()==(before-2,held)
    assert len(writes)==2 and writes[0]==writes[1] and len(writes[0]['operationId'])==32
    assert len([m for m in get('/admin/inventory/movements') if m['reason']==reason])==1
    assert page.request.post(api+'/admin/inventory/'+sku+'/movements',headers=auth,
        data={**writes[0],'delta':-3}).status==409
    assert current()==(before-2,held)
    # A stale operation that never committed must not use the now-different count.
    rejected=page.request.post(api+'/admin/inventory/'+sku+'/movements',headers=auth,
        data={**writes[0],'operationId':'1'*32,'reason':'QA stale intent'})
    assert rejected.status==409 and rejected.json()['code']=='INVENTORY_CHANGED'
    assert current()==(before-2,held)
    # Concurrent duplicate against the actual transaction and immutable stock ledger.
    payload={**writes[0],'operationId':'2'*32,'delta':-1,'reason':'QA concurrent',
        'expected':{'quantity':before-2,'reservedQuantity':held}}
    def duplicate():
        request=Request(api+'/admin/inventory/'+sku+'/movements',method='POST',
            data=json.dumps(payload).encode(),headers={**auth,'Content-Type':'application/json'})
        with urlopen(request) as response:
            return json.load(response)
    with ThreadPoolExecutor(max_workers=2) as pool:
        one=pool.submit(duplicate)
        two=pool.submit(duplicate)
        assert one.result()['id']==two.result()['id']
    assert current()==(before-3,held)
    assert len([m for m in get('/admin/inventory/movements') if m['reason']=='QA concurrent'])==1
    audit_count=subprocess.check_output(['psql',os.environ['DATABASE_URL'],'-At','-c',
        "SELECT count(*) FROM \"AuditLog\" WHERE action='STOCK_ADJUST:sku-04990'"],text=True).strip()
    assert audit_count=='2',audit_count
    print(f'PASS: {before} -> {before-2} after lost response and reload, holds stayed {held}; concurrent replay and stale guard verified')
    # Seed only the disposable history with a balanced set of paired movements.
    sql="""INSERT INTO "StockMovement"(id,"productId",delta,reason,"createdAt")
SELECT 'inventory-window-qa-'||i,'sku-04990',CASE WHEN i%2=0 THEN 1 ELSE -1 END,
CASE WHEN i=1 THEN 'QA giao dich cu chinh xac' ELSE 'QA giao dich moi hon' END,now()-make_interval(mins=>205-i)
FROM generate_series(1,104) i;"""
    subprocess.run(['psql',os.environ['DATABASE_URL'],'-v','ON_ERROR_STOP=1','-c',sql],check=True,capture_output=True)
    saved_id=subprocess.check_output(['psql',os.environ['DATABASE_URL'],'-At','-c',
      '''SELECT id FROM "StockMovement" WHERE reason='QA giao dich cu chinh xac' '''],text=True).strip()
    assert saved_id=='inventory-window-qa-1'
    page.reload()
    page.get_by_role('tab',name='Lịch sử nhập/xuất').click()
    pane=page.get_by_role('tabpanel',name='Lịch sử nhập/xuất')
    pane.get_by_label('Thời gian').select_option('all')
    page.locator('input.pos-search').first.fill('QA giao dich cu chinh xac')
    expect(pane.get_by_text('QA giao dich cu chinh xac',exact=True).filter(visible=True)).to_be_visible()
    found=get('/admin/inventory/movements/worklist?q=qa%20giao%20dich%20cu%20chinh%20xac')
    assert found['total']==1 and found['rows'][0]['id']==saved_id
    assert not any(m['id']==saved_id for m in get('/admin/inventory/movements'))
    page.screenshot(path=out/'03-Lich-su-tim-thay-mobile.png',animations='disabled')
    page.locator('input.pos-search').first.fill('')
    nav=pane.get_by_role('navigation',name='Phân trang lịch sử tồn kho')
    expect(nav).to_contain_text('Trang 1')
    nav.get_by_role('button',name='Sau ›').click()
    expect(nav).to_contain_text('Trang 2')
    rows=get('/admin/inventory/movements/worklist')
    next_rows=get('/admin/inventory/movements/worklist?page=2')
    assert rows['total']>100 and len(rows['rows'])==20
    assert not ({m['id'] for m in rows['rows']} & {m['id'] for m in next_rows['rows']})
    assert page.request.get(api+'/admin/inventory/movements/worklist?page=0',headers=auth).status==400
    assert page.request.get(api+'/admin/inventory/movements/worklist?from=not-a-date',headers=auth).status==400
    assert page.request.get(api+'/admin/inventory/movements/worklist').status==401
    for width in (320,375,390,768,1440):
        page.set_viewport_size({'width':width,'height':844})
        expect(nav).to_be_visible()
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    print('PASS: searching across 100+ movements, server pagination/validation and five layouts')
    b.close()
