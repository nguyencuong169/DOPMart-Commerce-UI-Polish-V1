"""Mixed DOP Mart + seller voucher checkout on the three real frontends."""
import json, os, re
from pathlib import Path
from uuid import uuid4
from playwright.sync_api import expect, sync_playwright
assert os.getenv('DOP_VOUCHER_FIXTURE')=='1'
assert re.fullmatch(r'postgresql://[^@]+@127\.0\.0\.1:\d+/dopmart_qa_[a-z_]+',os.environ['DATABASE_URL'])
native='http://127.0.0.1:5175'
out=Path(os.getenv('DOP_V43_CHECKOUT_SHOTS','/tmp/v43-clean-shots'));out.mkdir(exist_ok=True)
store='full-qa-shop'; seller_code='SHOPFULLQA'; invalid='INVALIDFULLQA'
def shot(page,n):
    page.evaluate('document.fonts.ready')
    page.screenshot(path=out/f'{n}.png',animations='disabled')
with sync_playwright() as pw:
    req=pw.request.new_context(base_url='http://127.0.0.1:3000/api/')
    def api(path, auth=None,method='GET',data=None):
        r=req.fetch(path,method=method,data=data,headers={'Authorization':'Bearer '+auth} if auth else {})
        assert r.ok,(path,r.status,r.text())
        return r.json()
    def customer(name):
        data=dict(name=name,email=uuid4().hex+'@example.test',password='Fullqa-'+uuid4().hex)
        api('customer/register',method='POST',data=data)
        return api('customer/login',method='POST',data=data)['token']
    credentials=dict(email=os.environ['DOP_QA_STAFF_EMAIL'],password=os.environ['DOP_QA_STAFF_PASSWORD'])
    buyer, seller=customer('Khách thử đơn tách'),customer('Chủ quầy thử')
    staff=api('auth/login',method='POST',data=credentials)['accessToken']
    api('seller/register',seller,'POST',dict(id=store,name='Quầy QA kiểm thử',operationsContact='Đầu mối thử'))
    api('admin/partner-stores/'+store+'/status',staff,'PATCH',dict(status='ACTIVE',expectedStatus='PENDING'))
    product=api('seller/products',seller,'POST',dict(name='Hũ QA thực phẩm',category='dry',unit='Hũ 150g',price=40000,
          active=True,units=[dict(name='Hũ 150g',multiplier=1,price=40000,isDefault=True)]))
    api('seller/products/'+product['id']+'/stock',seller,'POST',dict(delta=10,reason='Nhập thử',key=str(uuid4())))
    api('seller/vouchers',seller,'POST',dict(code=seller_code,kind='fixed',value=4000,minimum=40000,quantityLimit=5,active=True))
    unit=product['units'][0]['id']
    browser=pw.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox','--disable-dev-shm-usage'])
    for ver in ('v43',):
        api('commerce/cart/'+product['id'],buyer,'PUT',dict(unitId=unit,quantity=1))
        api('commerce/cart/sku-04990',buyer,'PUT',dict(unitId='unit-04990-pack',quantity=1))
        p=browser.new_page(viewport={'width':390,'height':844},reduced_motion='reduce')
        p.set_default_timeout(9000)
        p.add_init_script("localStorage.setItem('dop_customer_access_token',"+json.dumps(buyer)+")")
        p.goto(native+'/#gio-hang')
        box=p.locator('#drawer[open]')
        box.get_by_role('button',name='Tiếp tục',exact=True).click()
        for name,val in [('Người nhận','Khách thử đơn tách'),('Điện thoại','0900000000'),('Điểm nhận tại văn phòng','Tầng 5, bàn QA')]:
            box.get_by_label(name,exact=True).fill(val)
        box.get_by_role('button',name='Đến thanh toán',exact=True).click()
        offers=box.locator('.checkout-offers')
        expect(offers.locator('summary').first).to_contain_text('Ưu đãi')
        expect(offers).not_to_have_attribute('open','')
        expect(box.locator('#voucher-seller-'+store)).not_to_be_visible()
        offers.locator('summary').first.click()
        box.get_by_text('Xem mã khác',exact=True).click()
        box.locator('#live-voucher input').fill('DOP10')
        box.locator('button[form="live-voucher"]').click()
        expect(box.get_by_role('button',name='Gỡ mã DOP10',exact=True)).to_be_visible()
        field=box.locator('#voucher-seller-'+store)
        apply=box.get_by_role('button',name='Áp dụng mã gian hàng',exact=True)
        total=box.locator('.price-row.grand')
        field.fill(seller_code)
        with p.expect_response(lambda r:r.url.endswith('/commerce/quote') and r.request.method=='POST') as quoted: apply.click()
        q=quoted.value.json()
        assert quoted.value.ok and q['total']==99630,q
        assert [(x['partnerStoreId'],x['discount'],x['total']) for x in q['sellerOrders']]==[(None,7070,63630),(store,4000,36000)],q
        expect(total).to_contain_text('99.630')
        offers.locator('summary').first.click()
        expect(offers.locator('summary').first).to_contain_text('2 mã đã áp dụng')
        expect(box.locator('#voucher-seller-'+store)).not_to_be_visible()
        assert p.evaluate('''() => {
          const root = document.querySelector('#drawer[data-page="payment"]');
          const probe = document.createElement('span');
          probe.hidden = true;
          probe.style.background = 'var(--mart)';
          root.append(probe);
          const actual = getComputedStyle(root);
          const expected = getComputedStyle(probe);
          const same = actual.backgroundImage === expected.backgroundImage &&
                       actual.backgroundColor === expected.backgroundColor;
          probe.remove();
          return same;
        }'''), 'Review must keep the original V43 blue drawer background'
        roles = p.evaluate('''() => {
          const drawer=document.querySelector('#drawer[data-page="payment"]');
          return Object.fromEntries(Object.entries({
            order:'.payment-review-order', delivery:'.payment-review-delivery',
            offers:'.checkout-offers', footer:'.dialog-foot',
          }).map(([key,selector])=>[key,getComputedStyle(drawer.querySelector(selector)).backgroundColor]));
        }''')
        assert len({roles['order'],roles['delivery'],roles['offers']}) == 3, roles
        assert roles['offers'] != 'rgba(0, 0, 0, 0)', roles
        contrast = p.evaluate('''() => {
          const root = document.querySelector('#drawer[data-page="payment"]');
          const context = document.createElement('canvas').getContext('2d');
          const luminance = value => {
            context.clearRect(0,0,1,1); context.fillStyle=value; context.fillRect(0,0,1,1);
            const rgb = [...context.getImageData(0,0,1,1).data].slice(0,3).map(n=>n/255)
              .map(n=>n<=.04045?n/12.92:((n+.055)/1.055)**2.4);
            return rgb[0]*.2126+rgb[1]*.7152+rgb[2]*.0722;
          };
          return [
            ['.payment-items .line-text small','.payment-review-order'],
            ['.payment-recipient strong',null],
            ['.checkout-offers summary span','.checkout-offers'],
            ['.dialog-foot .grand b','.dialog-foot'],
            ['.dialog-foot .btn.main','.dialog-foot .btn.main'],
          ].map(([fg,bg])=>{
            const front=luminance(getComputedStyle(root.querySelector(fg)).color);
            const back=luminance(getComputedStyle(bg?root.querySelector(bg):root).backgroundColor);
            return [fg,(Math.max(front,back)+.05)/(Math.min(front,back)+.05)];
          });
        }''')
        assert all(ratio >= 4.5 for _,ratio in contrast), contrast
        # Record the same viewport and data as the baseline, with the card collapsed.
        shot(p,'02-after-390')
        for width in (320,390,768,1440):
            p.set_viewport_size({'width':width,'height':900 if width==1440 else 844})
            assert p.evaluate('document.documentElement.scrollWidth <= innerWidth + 1'),width
            expect(offers.locator('summary').first).to_be_in_viewport()
            if width in (320,1440): shot(p,f'after-{width}')
        p.set_viewport_size({'width':390,'height':844})
        offers.locator('summary').first.click()
        confirm=box.get_by_role('button',name='Xác nhận đặt hàng',exact=True)
        expect(confirm).to_be_enabled()
        field.fill(invalid)
        expect(confirm).to_be_disabled()
        with p.expect_response(lambda r:r.url.endswith('/commerce/quote') and r.request.method=='POST') as rejected: apply.click()
        assert rejected.value.status>=400,rejected.value.text()
        expect(box.locator('.v43-seller-voucher-error')).to_have_text('Mã gian hàng không áp dụng được.')
        expect(confirm).to_be_disabled()
        assert not api('commerce/orders',buyer)
        expect(total).to_contain_text('99.630')
        shot(p,'03-after-error-390')
        box.get_by_role('button',name='Bỏ thay đổi',exact=True).click()
        expect(field).to_have_value(seller_code)
        expect(confirm).to_be_enabled()
        expect(box.locator('.v43-seller-voucher-error')).to_have_count(0)
        expect(total).to_contain_text('99.630')
        # Clearing is an edit: unlock only after a real quote accepts it.
        field.fill('')
        expect(confirm).to_be_disabled()
        with p.expect_response(lambda r:r.url.endswith('/commerce/quote') and r.request.method=='POST') as cleared: apply.click()
        assert cleared.value.ok and cleared.value.json()['total']==103630,cleared.value.text()
        expect(total).to_contain_text('103.630')
        expect(confirm).to_be_enabled()
        field.fill(seller_code)
        with p.expect_response(lambda r:r.url.endswith('/commerce/quote') and r.request.method=='POST') as restored: apply.click()
        assert restored.value.ok and restored.value.json()['total']==99630,restored.value.text()
        expect(confirm).to_be_enabled()
        print('PASS V43 personal: collapsed, responsive, invalid/dirty blocked, discard and reapply restore only reviewed prices',flush=True)
        first=[]
        pattern='**/api/commerce/checkout'
        def lose_response(route):
            first.append(route.request.post_data_json)
            response=route.fetch()
            assert response.ok,response.text()
            route.abort()
        p.route(pattern,lose_response,times=1)
        box.get_by_role('button',name='Xác nhận đặt hàng',exact=True).click()
        retry=box.get_by_role('button',name='Kiểm tra lại lần gửi',exact=True)
        expect(retry).to_be_enabled()
        assert len(api('commerce/orders',buyer))==1
        with p.expect_response(lambda r:r.url.endswith('/commerce/checkout') and r.request.method=='POST') as placed:
            retry.click()
        assert placed.value.ok,placed.value.text()
        data=placed.value.request.post_data_json
        assert len(first)==1 and data==first[0],(first,data)
        assert data['sellerVoucherCodes']=={store:seller_code} and data['expectedTotal']==99630,data
        order=placed.value.json()
        assert len(api('commerce/orders',buyer))==1
        print('PASS V43 retry: lost response, unchanged request and exactly one order',flush=True)
        assert order['total']==99630,order
        pos=api('admin/orders/'+order['id'],staff)
        assert pos['total']==63630,pos
        own=next(o for o in api('seller/orders',seller) if o['orderId']==order['id'])
        assert own['total']==36000 and own['voucherCode']==seller_code, own
        print(f'PASS {ver}: DOP 63.630 + gian 36.000 = COD 99.630; Admin và gian có số đúng phạm vi',flush=True)
        p.close()
    g=api('commerce/group-orders',buyer,'POST',dict(name='Nhóm QA voucher',durationMinutes=30))
    path='commerce/group-orders/'+g['id']
    api('commerce/group-orders/join',seller,'POST',dict(inviteCode=g['inviteCode']))
    api(path+'/items/'+product['id'],buyer,'PUT',dict(unitId=unit,quantity=1))
    api(path+'/items/sku-04990',seller,'PUT',dict(unitId='unit-04990-pack',quantity=1))
    api(path+'/ready',seller,'POST',{})
    api(path+'/ready',buyer,'POST',{})
    p=browser.new_page(viewport={'width':390,'height':844},reduced_motion='reduce')
    p.add_init_script("localStorage.setItem('dop_customer_access_token',"+json.dumps(buyer)+")")
    p.goto(native+'/#tham-gia/'+g['inviteCode'])
    group=p.locator('#v43-group-checkout-page')
    receive=group.get_by_role('heading',name='Nhận hàng',exact=True)
    to_receive=group.get_by_role('button',name='Đến nhận hàng',exact=True)
    expect(receive.or_(to_receive).first).to_be_visible()
    if to_receive.is_visible(): to_receive.click()
    group.get_by_label('Người nhận',exact=True).fill('Khách thử đơn tách')
    group.get_by_label('Số điện thoại',exact=True).fill('0900000000')
    group.get_by_label('Địa chỉ giao hàng').fill('Tầng 5, bàn QA')
    group.get_by_role('button',name='Kiểm tra tổng tiền',exact=True).click()
    expect(group.get_by_text('Thanh toán khi nhận hàng',exact=True)).to_be_visible()
    offers=group.locator('.checkout-offers')
    offers.locator('summary').click()
    field=group.locator('#voucher-seller-'+store)
    ok=group.get_by_role('button',name='Xác nhận đặt hàng (COD)',exact=True)
    apply=group.get_by_role('button',name='Áp dụng mã gian hàng',exact=True)
    field.fill(invalid)
    expect(ok).to_be_disabled()
    with p.expect_response(lambda r:r.url.endswith('/quote') and '/group-orders/' in r.url) as denied: apply.click()
    assert not denied.value.ok,denied.value.text()
    expect(group.locator('.v43-seller-voucher-error')).to_be_visible()
    expect(ok).to_be_disabled()
    group.get_by_role('button',name='Bỏ thay đổi',exact=True).click()
    expect(ok).to_be_enabled()
    field.fill(seller_code)
    with p.expect_response(lambda r:r.url.endswith('/quote') and '/group-orders/' in r.url) as reviewed: apply.click()
    assert reviewed.value.ok and reviewed.value.json()['total']==106700,reviewed.value.text()
    expect(ok).to_be_enabled()
    with p.expect_response(lambda r:r.url.endswith('/checkout') and '/group-orders/' in r.url) as group_order: ok.click()
    assert group_order.value.ok and group_order.value.json()['total']==106700,group_order.value.text()
    print('PASS V43 group: invalid blocked, discard restores confirm, valid quote 106.700 and COD agree',flush=True)
    browser.close()
