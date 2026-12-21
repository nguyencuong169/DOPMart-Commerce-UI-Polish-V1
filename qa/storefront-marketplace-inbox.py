"""Three simultaneous roles and real browser notifications for V1, V3 and V43.
Requires the built storefront preview, V43 preview, Admin and a local disposable API."""
import json
import os
from pathlib import Path
import re
import uuid
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright, expect

assert os.environ.get('DOP_MARKETPLACE_INBOX_FIXTURE') == '1'
database = urlsplit(os.environ['DATABASE_URL'])
assert database.hostname == '127.0.0.1' and database.path.startswith('/dopmart_qa_')
account_report=Path(os.environ['DOP_DEMO_ACCOUNT_REPORT']).read_text()
assert 'DB: '+database.path[1:]+'.' in account_report
shop='gian-hang-demo-tu-giao'
shop_name='Quầy Xế Chiều Demo'
seller_sku='demo-seller-poca-68'
seller_unit='demo-seller-poca-68-unit'
dop_sku='sku-04990'
dop_unit='unit-04990-pack'
out=Path(os.environ.get('DOP_MARKETPLACE_INBOX_SHOTS','/tmp/dop-marketplace-inbox-shots'))
out.mkdir(parents=True,exist_ok=True)
variants=[('v1','http://127.0.0.1:5173/?ui=v1',1440),('v3','http://127.0.0.1:5173/?ui=v3',390),('v43','http://127.0.0.1:5175/',390)]
with sync_playwright() as p:
    api=p.request.new_context(base_url='http://127.0.0.1:3000/api/')
    def request(path,method='GET',body=None,token=None):
        res=api.fetch(path.lstrip('/'),method=method,data=body,headers={'Authorization':'Bearer '+token} if token else {})
        assert res.ok,(path,res.status,res.text())
        return res.json()
    def customer(name):
        auth={'email':uuid.uuid4().hex+'@example.test','password':'Fixture-'+uuid.uuid4().hex}
        request('customer/register','POST',dict(auth,name=name))
        return request('customer/login','POST',auth)['token']
    seller_email='customer03@dopmart.vn'
    seller_password=next(l.split('`')[3] for l in account_report.splitlines() if ('`'+seller_email+'`') in l)
    seller=request('customer/login','POST',{'email':seller_email,'password':seller_password})['token']
    credentials=request('auth/login','POST',{'email':os.environ['ADMIN_EMAIL'],'password':os.environ['ADMIN_PASSWORD']})
    admin=credentials['accessToken']
    staff=request('auth/session',token=admin)
    browser=p.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox','--disable-dev-shm-usage'])
    def page_for(role,auth,width,url):
        c=browser.new_context(viewport={'width':width,'height':880},reduced_motion='reduce')
        values={'dop_customer_access_token':auth} if role!='admin' else {
            'dopmart_access':admin,'dopmart_refresh':credentials['refreshToken'],'dopmart_staff':json.dumps(staff)}
        c.add_init_script('Object.entries('+json.dumps(values)+').forEach(([k,v])=>localStorage.setItem(k,v))')
        pg=c.new_page()
        with pg.expect_response(lambda r: '/notifications/events' in r.url and r.status==200,timeout=25000):
            pg.goto(url,wait_until='domcontentloaded')
        return c,pg
    def open_bell(pg,role):
        trigger='.notification-trigger' if role=='admin' else '[data-action-label="Thông báo"]'
        pg.locator(trigger).filter(visible=True).first.click()
        rows='.notification-item' if role=='admin' else '.notification-row'
        return pg.locator(rows).filter(visible=True)
    def notices(token,is_admin=False):
        return request(('admin' if is_admin else 'commerce')+'/notifications',token=token)['items']
    for version,url,width in variants:
        buyer=customer('Khách thử '+version.upper())
        cb,bp=page_for('buyer',buyer,width,url)
        cs,sp=page_for('seller',seller,width,url)
        ca,ap=page_for('admin',admin,1440,'http://127.0.0.1:5174/orders')
        bp.bring_to_front()
        browser_buyer=open_bell(bp,'buyer')
        sp.bring_to_front()
        browser_seller=open_bell(sp,'seller')
        ap.bring_to_front()
        browser_admin=open_bell(ap,'admin')
        for sku,unit in [(dop_sku,dop_unit),(seller_sku,seller_unit)]:
            request('commerce/cart/'+sku,'PUT',{'unitId':unit,'quantity':1},buyer)
        promos={'code':'DOP10','sellerVoucherCodes':{shop:'XECHIEU2K'}}
        q=request('commerce/quote','POST',promos,buyer)
        order=request('commerce/checkout','POST',dict(promos,recipient='Khách ba vai '+version.upper(),
                       address='Tầng 2 thử nghiệm',phone='0900000000',payment='cod',
                       key=uuid.uuid4().hex,reviewToken=q['reviewToken'],expectedTotal=q['total']),buyer)
        assert order['total']==70630 and order['status']=='pending'
        part=next(row for row in order['sellerOrders'] if row['partnerStoreId']==shop)
        tag=order['id'][-8:]
        expect(browser_buyer.filter(has_text=tag).first).to_contain_text('Đã đặt hàng',timeout=8000)
        # Seller should only receive the one corresponding payload, not the customer phone/address.
        sr=browser_seller.filter(has=sp.locator('a[href*="'+part['id']+'"]'))
        expect(sr).to_contain_text('Gian hàng có đơn mới',timeout=8000)
        assert not re.search('Tầng 2|0900000000|DOP Mart',sr.inner_text())
        dr=browser_admin.filter(has_text=tag)
        expect(dr).to_contain_text('phần đơn DOP Mart',timeout=8000)
        dr.get_by_role('link',name='Xem đơn').click()
        expect(ap.get_by_test_id('dop-order-partial')).to_be_visible(timeout=10000)
        admin_row=request('admin/orders/'+order['id'],token=admin)
        assert [x['productId'] for x in admin_row['items']]==[dop_sku]
        assert admin_row['total']==63630
        start=urlsplit(sp.url)
        sr.locator('a').click()
        seller_row=sp.locator('#seller-part-'+part['id'])
        expect(seller_row).to_have_attribute('aria-current','true',timeout=10000)
        expect(seller_row).to_contain_text('Đậu phộng')
        expect(seller_row).not_to_contain_text('Red Bull')
        assert urlsplit(sp.url).netloc == start.netloc
        def act(label):
            seller_row.get_by_role('button',name=label,exact=True).click()
            seller_row.get_by_role('button',name='Xác nhận',exact=True).click()
        act('Xác nhận đơn')
        act('Bắt đầu giao')
        expect(seller_row).to_contain_text('Đang giao')
        expect(browser_buyer.filter(has_text=shop_name+' đang giao')).to_contain_text(tag,timeout=8000)
        for target,last in [('confirmed','pending'),('shipping','confirmed')]:
            request('admin/orders/'+order['id'],'PATCH',{'status':target,'expectedStatus':last},admin)
        both=browser_buyer.filter(has_text='đang giao').filter(has_text=tag)
        expect(both).to_have_count(2,timeout=8000)
        assert {n['title'] for n in notices(buyer) if n['kind']=='order_fulfillment_shipping'}=={
            shop_name+' đang giao','DOP Mart đang giao'}
        bp.screenshot(path=str(out/f'Buyer-{version}-{width}.png'),animations='disabled')
        sp.screenshot(path=str(out/f'Seller-{version}-{width}.png'),animations='disabled')
        if version=='v3':ap.screenshot(path=str(out/'Admin-DOP-only-1440.png'),animations='disabled')
        both.filter(has_text=shop_name+' đang giao').locator('a').click()
        expect(bp).to_have_url(re.compile(re.escape(order['id'])),timeout=8000)
        expect(seller_row.get_by_role('button',name='Xác nhận đã giao')).to_be_visible()
        act('Xác nhận đã giao')
        expect(seller_row).to_contain_text('Đã giao')
        expect(seller_row).not_to_contain_text('0900000000')
        request('admin/orders/'+order['id'],'PATCH',{'status':'completed','expectedStatus':'shipping'},admin)
        final=request('commerce/orders',token=buyer)[0]
        assert final['status']=='completed' and set(x['status'] for x in final['sellerOrders'])=={'completed'}
        cb.close();cs.close();ca.close()
        print('PASS',version,'3 sessions: buyer two separate departure notices, seller focused own lines, Admin DOP-only panel, both delivered.',flush=True)
    browser.close()
