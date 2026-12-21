"""Excel and paste in the three owner consoles; local disposable demo only."""
import json
import os
from pathlib import Path
from tempfile import TemporaryDirectory
from urllib.parse import urlsplit
from openpyxl import load_workbook
from playwright.sync_api import sync_playwright, expect

assert os.environ.get('DOP_MARKETPLACE_INBOX_FIXTURE') == '1'
database=urlsplit(os.environ['DATABASE_URL'])
assert database.hostname=='127.0.0.1' and database.path.startswith('/dopmart_qa_')
report=Path(os.environ['DOP_DEMO_ACCOUNT_REPORT']).read_text()
assert 'DB: '+database.path[1:]+'.' in report
email='customer03@dopmart.vn'
password=next(line.split('`')[3] for line in report.splitlines() if '`'+email+'`' in line)
headers=['Mã hệ thống (để trống khi tạo mới)','Tên sản phẩm','Danh mục','Đơn vị','Giá bán (VND)','Giá gốc (VND)','Thương hiệu','Mô tả']

with sync_playwright() as p, TemporaryDirectory() as tmp:
    api=p.request.new_context(base_url='http://127.0.0.1:3000/api/')
    auth=api.post('customer/login',data={'email':email,'password':password})
    assert auth.ok,auth.status
    token=auth.json()['token']
    def seller_products():
        res=api.get('seller',headers={'Authorization':'Bearer '+token})
        assert res.ok
        return res.json()['products']
    browser=p.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox','--disable-dev-shm-usage'])
    versions=[('v1','http://127.0.0.1:5173/my-store?ui=v1',1440,'/assets/'),
              ('v3','http://127.0.0.1:5173/my-store?ui=v3',390,'/assets-v3/'),
              ('v43','http://127.0.0.1:5175/#gian-hang-cua-toi',320,'/assets/')]
    for version,url,width,assets in versions:
        ctx=browser.new_context(viewport={'width':width,'height':900},reduced_motion='reduce')
        ctx.add_init_script('localStorage.setItem("dop_customer_access_token",'+json.dumps(token)+')')
        page=ctx.new_page()
        css=[]
        errors=[]
        page.on('response',lambda r: css.append(urlsplit(r.url).path) if r.request.resource_type=='stylesheet' else None)
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.goto(url)
        page.get_by_role('button',name='Sản phẩm & tồn kho').click()
        page.get_by_role('button',name='Nhập nhanh',exact=True).click()
        panel=page.get_by_role('region',name='Nhập nhanh sản phẩm')
        expect(panel).to_be_visible()
        name='Trà mơ '+version.upper()
        with page.expect_download() as capture:
            panel.get_by_role('button',name='Tải mẫu tạo mới').click()
        path=Path(tmp)/(version+'.xlsx')
        capture.value.save_as(path)
        wb=load_workbook(path)
        ws=wb.worksheets[0]
        assert [c.value for c in ws[1]]==headers
        ws.append([None,name,'Đồ uống','Chai',19000,22000,'Thử','Dữ liệu thử'])
        wb.save(path)
        panel.locator('input[type=file]').set_input_files(path)
        expect(panel.get_by_role('list',name='Các dòng nhập')).to_contain_text('Tạo nháp',timeout=12000)
        assert not any(x['name']==name for x in seller_products())
        panel.get_by_role('button',name='Xác nhận lưu nháp').click()
        expect(panel).to_have_count(0,timeout=12000)
        expect(page.locator('strong').filter(has_text=name)).to_be_visible()
        old=next(x for x in seller_products() if x['name']==name)
        code=old['id']
        assert code.startswith('SELLER-')
        assert old['active'] is False and old['inventory']['quantity']==0 and old['price']==19000
        page.get_by_role('button',name='Nhập nhanh',exact=True).click()
        with page.expect_download() as saved_update:
            panel.get_by_role('button',name='Tải danh sách cập nhật').click()
        path=Path(tmp)/(version+'-update.xlsx')
        saved_update.value.save_as(path)
        sheet=load_workbook(path).worksheets[0]
        update_head=list(next(sheet.values))
        assert update_head[0]=='Mã hệ thống (giữ nguyên khi cập nhật)'
        exported=next(row for row in sheet.iter_rows(min_row=2,values_only=True) if row[0]==code)
        assert exported[1]==name
        paste=panel.get_by_role('textbox',name='Hoặc dán bảng từ Excel (có hàng tiêu đề)')
        row='\t'.join([exported[0],name,'Đồ uống','Chai','21000','','',''])
        paste.fill('\t'.join(headers)+'\n'+row)
        panel.get_by_role('button',name='Xem trước',exact=True).click()
        expect(panel.get_by_role('alert')).to_contain_text('mẫu tạo mới phải để trống mã')
        paste.fill('\t'.join(update_head)+'\n'+row+'\n'+row)
        panel.get_by_role('button',name='Xem trước',exact=True).click()
        expect(panel.get_by_text('Cùng một sản phẩm có nhiều dòng cập nhật. Giữ lại một dòng.',exact=True)).to_have_count(2,timeout=12000)
        expect(panel.get_by_role('button',name='Xác nhận lưu nháp')).to_be_disabled()
        paste.fill('\t'.join(update_head)+'\n'+row)
        panel.get_by_role('button',name='Xem trước',exact=True).click()
        expect(panel.get_by_role('list',name='Các dòng nhập')).to_contain_text('Cập nhật nháp',timeout=12000)
        panel.get_by_role('button',name='Xác nhận lưu nháp').click()
        expect(panel).to_have_count(0,timeout=12000)
        current=next(x for x in seller_products() if x['id']==code)
        assert current['id']==old['id'] and current['units'][0]['id']==old['units'][0]['id']
        assert current['price']==21000 and current['oldPrice']==22000 and current['inventory']['quantity']==0 and current['active'] is False
        assert css and all(path.startswith(assets) for path in css),css
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+2')
        assert not errors,errors
        ctx.close()
        print('PASS',version,'Excel download/upload, paste preview errors, draft create/update, stable unit & stock, isolated CSS',flush=True)
    browser.close()
