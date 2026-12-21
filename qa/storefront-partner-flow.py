"""Partner market browser/API round-trip. Run against a disposable, seeded database only."""
import json,os,re,uuid
from pathlib import Path
from urllib.parse import urlsplit,parse_qs
from playwright.sync_api import expect,sync_playwright
assert os.environ.get("DOP_STOREFRONT_DESIGN_FIXTURE")=='1'
base=os.environ.get('DOP_STOREFRONT_ORIGIN','http://127.0.0.1:3082')
assert urlsplit(base).hostname == '127.0.0.1'
out=Path(os.environ['SUITE'])
store='bep-nha-may'
flow=[]
def payload(x):
 if isinstance(x,list):return x
 return x.get('items',x.get('orders',[]))
def verify(r):
 assert r.ok,(r.url,r.status,r.text()[:450])
 return r.json()
def credentials():
 return dict(name='Kiểm thử Gian hàng',email=uuid.uuid4().hex+'@example.test',password=uuid.uuid4().hex)
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox','--disable-dev-shm-usage'])
 http=pw.request.new_context(base_url=base)
 admin=verify(http.post('/api/auth/login',data=dict(email=os.environ['ADMIN_EMAIL'],password=os.environ['ADMIN_PASSWORD'])))['accessToken']
 AH={'Authorization':'Bearer '+admin}
 for version in ('v1','v2','v3'):
  results=[]
  page=b.new_page(viewport={'width':390 if version=='v3' else 1440,'height':900},reduced_motion='reduce')
  errors=[]; css=[]
  page.on('pageerror',lambda e:errors.append(str(e)))
  page.on('response',lambda r:css.append(urlsplit(r.url).path) if r.request.resource_type=='stylesheet' else None)
  user=credentials();verify(http.post('/api/customer/register',data=user))
  token=verify(http.post('/api/customer/login',data=user))['token']
  H={'Authorization':'Bearer '+token}
  preview=verify(http.get('/api/partner-stores/'+store))
  candidate=next((x for x in preview['previewProducts'] if x['inventory']['availableQuantity']>4 and x.get('units')),None)
  assert candidate,preview
  pid=candidate['id']; name=candidate['name']; unit=min(candidate['units'],key=lambda u:u['multiplier'])
  def state():return verify(http.get('/api/partner-stores/'+store))
  def available():
   res=verify(http.get('/api/products/'+pid))
   return res['inventory']['availableQuantity']
  original=available()
  page.add_init_script("localStorage.setItem('dop_customer_access_token',"+json.dumps(token)+")")
  page.goto(base+'/community?ui='+version,wait_until='domcontentloaded')
  expect(page.locator('html')).to_have_attribute('data-storefront-design',version)
  stall=page.locator('[data-store-id="'+store+'"]')
  expect(stall).to_be_visible(timeout=16000)
  expect(stall.locator('.v2-booth-status')).to_have_text('Đang nhận đơn')
  if version!='v1':
   expect(page.get_by_role('heading',level=1,name='Gian hàng liên kết',exact=True)).to_have_count(1)
   expect(page.locator('.market-banner').get_by_role('searchbox')).to_be_visible()
   expect(page.locator('.market-banner').get_by_role('group',name='Lọc trạng thái gian hàng')).to_be_visible()
   expect(page.get_by_text('SÂN KHẤU GIAN HÀNG LIÊN KẾT',exact=True)).to_have_count(0)
   expect(stall.locator('.market-cards .commerce-product-card').first).to_be_visible()
   contrast=page.locator('.market-banner').evaluate("""el=>{
    const linear=v=>v<=.04045 ? v/12.92 : ((v+.055)/1.055)**2.4;
    const l=c=>c.match(/[0-9.]+/g).slice(0,3).map(Number).reduce((a,v,i)=>a+linear(v/255)*[.2126,.7152,.0722][i],0);
    const a=l(getComputedStyle(el).backgroundColor),b=l(getComputedStyle(el.querySelector('.market-banner-kicker')).color);
    return (Math.max(a,b)+.05)/(Math.min(a,b)+.05);
   }""")
   assert contrast>=4.5,(version,contrast)
   assert page.locator('.market-search').evaluate("e=>getComputedStyle(e).borderRadius")=='14px'

   assert page.locator('[data-store-tone="navy"] .v2-booth-header h3').first.evaluate(
    "e=>getComputedStyle(e).color===getComputedStyle(e.closest('.v2-booth-header')).color")
   if version=='v3':
    expect(stall.locator('.market-cards .commerce-product-card').first).to_have_attribute('data-v2-tone','pack')
    card=stall.locator('.market-cards .commerce-product-card').first
    motion=lambda el: el.evaluate("e=>getComputedStyle(e).animationName")
    assert motion(card)=='none'
    page.emulate_media(reduced_motion='no-preference')
    assert motion(card)=='v3-stage-rise'
    assert motion(page.locator('.market-banner-story'))=='v3-stage-rise'
    if page.evaluate("CSS.supports('animation-timeline:view()')"):
     assert motion(card.locator('.product-media'))=='v3-stage-settle'
    page.emulate_media(reduced_motion='reduce')
    assert motion(card)=='none' and motion(card.locator('.product-media'))=='none'

  for width,height in ((320,568),(390,844),(1440,900)):
   page.set_viewport_size(dict(width=width,height=height))
   assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"),(version,width)
   if width!=320 and os.getenv('DOP_PARTNER_SCREENSHOTS')=='1':
    page.evaluate("""async()=>{await document.fonts.ready;await Promise.allSettled([...document.querySelectorAll('[data-market-dish] img')].map(e=>{e.loading='eager';return e.decode()}))}""")
    page.screenshot(path=str(out/'shots'/(version+'-market-'+str(width)+'.jpg')),type='jpeg',quality=86,full_page=True)
  page.set_viewport_size(dict(width=390 if version=='v3' else 1440,height=900))
  prefix='/assets/' if version=='v1' else '/assets-'+version+'/'
  assert css and all(s.startswith(prefix) for s in css),css
  input=page.get_by_role('searchbox',name='Tìm gian hàng')
  input.fill('bep nha may')
  expect(page.locator('.v2-partner-booth')).to_have_count(1)
  input.clear()
  page.get_by_role('button',name=re.compile('^Chưa nhận đơn')).click()
  expect(page.locator('.v2-partner-booth').first).to_have_attribute('data-store-closed','true')
  assert not any(x.is_enabled() for x in page.locator('.v2-partner-booth [data-market-pick]').all())
  page.get_by_role('button',name=re.compile('^Tất cả')).click()
  stall.get_by_role('link',name='Xem kệ gian hàng').click()
  expect(page).to_have_url(re.compile(r'/products\?store='+store))
  expect(page.locator('#catalog-view .product-card').first).to_be_visible()
  page.go_back(wait_until='domcontentloaded')
  expect(stall).to_be_visible()
  dish=stall.locator('[data-market-dish]').filter(has=page.locator('a').filter(has_text=name))
  expect(dish).to_have_count(1)
  dish.locator('a').filter(has_text=name).click()
  expect(page).to_have_url(re.compile(r'/product\?id='+pid))
  page.go_back(wait_until='domcontentloaded')
  expect(dish).to_be_visible()
  # A store can pause while a customer is looking at the shelf. No reload and no cart write.
  pick=dish.locator('[data-market-pick]')
  assert pick.is_enabled()
  verify(http.patch('/api/admin/partner-stores/'+store+'/status',headers=AH,data=dict(status='PAUSED',expectedStatus='ACTIVE')))
  with page.expect_response(lambda r:r.url.endswith('/api/partner-stores')):
   pick.evaluate("e => e.scrollIntoView({block: 'center'})")
   pick.click()
  expect(stall.locator('.v2-booth-status')).to_have_text('Đang tạm nghỉ')
  expect(pick).to_be_disabled()
  assert not payload(verify(http.get('/api/commerce/cart',headers=H)))
  verify(http.patch('/api/admin/partner-stores/'+store+'/status',headers=AH,data=dict(status='ACTIVE',expectedStatus='PAUSED')))
  page.reload(wait_until='domcontentloaded')
  expect(pick).to_be_enabled()
  # Intercept one catalogue response to simulate a price change between render and click.
  def revised_price(route):
   res=route.fetch()
   listing=res.json()
   for booth in listing:
    for item in booth['previewProducts']:
     if item['id']==pid:
      next(u for u in item['units'] if u['id']==unit['id'])['price']+=1000
   route.fulfill(response=res,json=listing)
  page.route('**/api/partner-stores',revised_price,times=1)
  with page.expect_response(lambda r:r.url.endswith('/api/partner-stores')):
   pick.evaluate("e => e.scrollIntoView({block: 'center'})")
   pick.click()
  expect(stall.get_by_role('status').filter(has_text='vừa thay đổi')).to_be_visible()
  expect(dish.locator('.v2-booth-dish-price,.price-col')).to_contain_text(f"{unit['price']+1000:,}".replace(',','.'))
  expect(pick).to_be_enabled()
  assert not payload(verify(http.get('/api/commerce/cart',headers=H)))
  # If the fresh read fails, retain browsable content but disable ordering until Retry.
  page.route('**/api/partner-stores',lambda route:route.fulfill(status=503,body=''),times=1)
  with page.expect_response(lambda r:r.url.endswith('/api/partner-stores') and r.status==503):
   pick.evaluate("e => e.scrollIntoView({block: 'center'})")
   pick.click()
  expect(pick).to_be_disabled()
  expect(dish).to_be_visible()
  page.locator('.market-stale').get_by_role('button',name='Thử lại').click()
  expect(pick).to_be_enabled()
  assert not payload(verify(http.get('/api/commerce/cart',headers=H)))
  results.append('Tạm nghỉ khi trang đang mở, giá đổi và lỗi mạng đều không ghi giỏ; Thử lại phục hồi')
  with page.expect_response(lambda r:r.request.method=='PUT' and r.url.endswith('/commerce/cart/'+pid)) as put:
   dish.locator('[data-market-pick]').click()
  assert put.value.ok and put.value.request.post_data_json['unitId']==unit['id']
  expect(dish.locator('[data-market-pick]')).to_contain_text('Trong giỏ')
  rows=payload(verify(http.get('/api/commerce/cart',headers=H)))
  assert len(rows)==1 and rows[0]['productId']==pid and rows[0]['unitId']==unit['id'],rows
  results.append('gian hàng → kệ → chi tiết → PUT giỏ đúng quy cách')
  # Read back an actual admin status change. No real database or accounts are used.
  verify(http.patch('/api/admin/partner-stores/'+store+'/status',headers=AH,data=dict(status='PAUSED',expectedStatus='ACTIVE')))
  assert not state()['isOpenNow'] and available()==0
  page.reload(wait_until='domcontentloaded')
  expect(stall.locator('.v2-booth-status')).to_have_text('Đang tạm nghỉ',timeout=14000)
  expect(dish.locator('[data-market-pick]')).to_be_disabled()
  rejected=http.put('/api/commerce/cart/'+pid,headers=H,data=dict(quantity=2,unitId=unit['id']))
  assert rejected.status==409,rejected.text()
  verify(http.patch('/api/admin/partner-stores/'+store+'/status',headers=AH,data=dict(status='ACTIVE',expectedStatus='PAUSED')))
  assert state()['isOpenNow'] and available()==original
  results.append('Admin tạm nghỉ → API 409 và UI khóa, mở lại thì phục hồi')
  page.goto(base+'/cart?ui='+version,wait_until='domcontentloaded')
  expect(page.locator('#cart-view')).to_contain_text(name,timeout=14000)
  page.locator('#cart-view').get_by_role('button',name=re.compile(r'^Thanh toán')).click()
  expect(page.locator('#chk-name')).to_be_visible(timeout=15000)
  page.locator('#chk-name').fill('Kiểm thử Gian hàng')
  page.locator('#chk-phone').fill('0900000000')
  page.locator('#chk-street').fill('Tầng 4, bàn QA')
  if version!='v1':
   page.get_by_role('button',name='Kiểm tra đơn hàng',exact=True).click()
   expect(page.get_by_role('region',name='Kiểm tra đơn hàng')).to_be_visible()
   assert not payload(verify(http.get('/api/commerce/orders',headers=H)))
  with page.expect_response(lambda r:r.request.method=='POST' and r.url.endswith('/commerce/checkout'),timeout=20000) as checkout:
   page.get_by_role('button',name='Xác nhận đặt hàng',exact=True).click()
  obj=verify(checkout.value)
  expect(page).to_have_url(re.compile(r'/orders(?:\?|$)'),timeout=15000)
  orders=payload(verify(http.get('/api/commerce/orders',headers=H)))
  assert len(orders)==1 and orders[0]['id']==obj['id'],orders
  line=orders[0]['items'][0]
  assert orders[0]['payment']=='cod' and orders[0]['subtotal']==unit['price'] and line['productId']==pid,orders[0]
  assert not payload(verify(http.get('/api/commerce/cart',headers=H)))
  assert available()==original-unit['multiplier'],(available(),original,unit)
  results.append('COD đúng giá, đơn về tài khoản, giỏ sạch và tồn đã giữ')
  verify(http.patch('/api/admin/orders/'+obj['id'],headers=AH,data=dict(status='confirmed',expectedStatus='pending')))
  page.reload(wait_until='domcontentloaded')
  updated=payload(verify(http.get('/api/commerce/orders',headers=H)))[0];assert updated['status']=='confirmed'
  expect(page.locator('#orders-view').get_by_text(re.compile('Đã xác nhận',re.I)).first).to_be_visible(timeout=14000)
  results.append('Admin xác nhận → API đơn và giao diện hiển thị xác nhận')
  # Create a temporary owner room then use the same storefront stall in group-shopping mode.
  group=verify(http.post('/api/commerce/group-orders',headers=H,data={'name':'QA Gian hàng '+version}))
  gid='/api/commerce/group-orders/'+group['id']
  page.add_init_script("localStorage.setItem('dop_group_shopping_v1',"+json.dumps(json.dumps(dict(code=group['inviteCode'],target=group['inviteCode'],mode='group')))+")")
  page.goto(base+'/community?ui='+version,wait_until='domcontentloaded')
  add_group=dish.get_by_role('button',name=re.compile(r'^Thêm vào giỏ nhóm:'))
  expect(add_group).to_be_enabled(timeout=16000)
  with page.expect_response(lambda r:r.request.method=='PUT' and r.url.endswith('/items/'+pid)) as groupwrite:
   add_group.click()
  assert groupwrite.value.ok and groupwrite.value.request.post_data_json['unitId']==unit['id']
  room=verify(http.get(gid,headers=H)); assert room['itemCount']==1 and room['total']==unit['price'],room
  assert not payload(verify(http.get('/api/commerce/cart',headers=H)))
  verify(http.post(gid+'/ready',headers=H))
  quote=verify(http.post(gid+'/quote',headers=H,data={}))
  verify(http.patch('/api/admin/partner-stores/'+store+'/status',headers=AH,data=dict(status='PAUSED',expectedStatus='ACTIVE')))
  denied=http.post(gid+'/quote',headers=H,data={})
  assert denied.status==409,(denied.status,denied.text())
  group_order_body=dict(key=uuid.uuid4().hex,recipient='Kiểm thử nhóm',phone='0900000000',address='Tầng 4, bàn QA',payment='cod',expectedTotal=quote['total'],reviewToken=quote['reviewToken'])
  denied=http.post(gid+'/checkout',headers=H,data=group_order_body)
  assert denied.status==409,(denied.status,denied.text())
  assert len(payload(verify(http.get('/api/commerce/orders',headers=H))))==1
  verify(http.patch('/api/admin/partner-stores/'+store+'/status',headers=AH,data=dict(status='ACTIVE',expectedStatus='PAUSED')))
  quote=verify(http.post(gid+'/quote',headers=H,data={}))
  group_order_body.update(expectedTotal=quote['total'],reviewToken=quote['reviewToken'])
  placed=verify(http.post(gid+'/checkout',headers=H,data=group_order_body))
  assert placed['subtotal']==unit['price']
  assert verify(http.get(gid,headers=H))['orderId']==placed['id']
  assert available()==original-2*unit['multiplier']
  results.append('UI thêm vào giỏ nhóm riêng; API từ chối COD khi quầy nghỉ; mở lại đặt đúng đơn nhóm')
  assert not errors,errors
  flow.append(dict(version=version,product=pid,unit=unit['name'],price=unit['price'],order=obj['id'],groupOrder=placed['id'],results=results))
  (out/'partner-flow.json').write_text(json.dumps(flow,ensure_ascii=False,indent=2))
  print(version,'PASS',results,flush=True)
  page.close()
 b.close()
