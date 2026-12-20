"""V43 visual/regression fixtures. Run on the local static build, never a live API.
BASE_URL=http://127.0.0.1:5190 CHROME=/path/to/chromium python tests/ui/polish-visual.py mobile
Profiles: mobile (390×844), 320 (320×568), desktop (1440×900).
Optional: CAPTURES=3,39,51,56; ARTIFACT_DIR=...; MOTION=1 (captures 56/57 in flight).
"""
from playwright.sync_api import sync_playwright, expect
from pathlib import Path
from urllib.parse import urlparse
from datetime import datetime, timedelta, timezone
import re,os,json,sys,time
sku="sku-04990"
unit={"id":"unit-can","name":"Lon 250ml","price":12500,"multiplier":1,"isDefault":True}
product={"id":sku,"name":"Red Bull","category":"drinks","unit":"Lon 250ml","price":12500,"inventory":{"availableQuantity":60},"units":[unit]}
cases=["pending","confirmed","shipping","delivered","cancelled"]
line={"productId":sku,"unitId":"unit-can","unitName":"Lon 250ml","unitPrice":12500,"quantity":2,"unitMultiplier":1,"productNameAtSale":"Red Bull"}
orders=[{"id":"fixture-"+s,"status":s,"subtotal":25000,"shippingFee":0,"discount":0,"total":25000,
         "createdAt":"2026-12-18T08:00:00.000Z","items":[line],"combos":[],"address":"Tầng 5 · Phòng thử",
         "recipient":"Khách Demo","phone":"0900000000"} for s in cases]
profile={"name":"Khách Demo","email":"demo@example.test","phone":"0900000000"}
address={"id":"address-test","recipient":"Khách Demo","phone":"0900000000","address":"Tầng 5 · Phòng thử","isDefault":True,"label":"Văn phòng"}
room={"id":"room-fixture","inviteCode":"edge-fixture","name":"Nhóm Demo","status":"LOCKED","isOwner":True,"isMember":True,
      "members":[{"id":"member","name":"Khách Demo","isMe":True,"readyAt":"2026-12-18T07:00:00Z","items":[line]}],
      "expiresAt":(datetime.now(timezone.utc)+timedelta(minutes=20)).isoformat()}
base=os.environ.get('BASE_URL','http://127.0.0.1:5190').rstrip('/')
assert urlparse(base).hostname in ('127.0.0.1','localhost','::1'), 'Use the local static V43 build only.'
repo=Path(__file__).resolve().parents[4]
uploads=repo/'apps/api/uploads'
device=sys.argv[1]
assert device in ('desktop','mobile','320')
W,H=(1440,900) if device=='desktop' else ((320,568) if device=='320' else (390,844))
out=Path(os.environ.get('ARTIFACT_DIR','/tmp/v43-polish/results'))/device;out.mkdir(parents=True,exist_ok=True)
now=datetime.now(timezone.utc)
tstamp=now.isoformat()
def item(id,name,category,unit,price,file,shelf,old=None):
 row=dict(id='sku-'+id,name=name,category=category,unit=unit,price=price,imagePath=f'uploads/products/sku-{id}/{file}',
          desc=f'{name}, món ngon cho giờ nghỉ tại văn phòng.',inventory={'quantity':60,'availableQuantity':60},
          homeShelf=shelf,bestSellerRank=1,active=True,isFeatured=True)
 if old: row['oldPrice']=old
 return row
product=item('04990','Red Bull','drinks','Lon 250ml',12500,'can.webp','new')
units=[dict(unit,imagePath='uploads/products/sku-04990/can.webp'),dict(id='unit-pack',name='Lốc 6 lon',price=70700,multiplier=6,isDefault=False,imagePath='uploads/products/sku-04990/pack.webp')]
product['units']=units
rows=[
 product,item('07617','Red Bull Extra','drinks','Lon 250ml',15900,'can.webp','best'),
 item('00362','TH true MILK ít đường','drinks','Hộp 110ml',6700,'box.webp','best'),
 item('00355','TH true MILK ít đường','drinks','Hộp 180ml',9200,'box.webp','new'),
 item('03188','Kẹo dẻo Zoo Jelly','candy','Gói 100g',10700,'packshot.webp','sale',13000),
 item('09943','Bánh gạo ICHI','snacks','Gói 100g',18000,'studio-product.webp','sale',21500),
 item('27990','Kẹo dẻo Boom dâu','candy','Gói 52,5g',10300,'studio-product.webp','new'),
 item('27983','Kẹo dẻo Boom nho','candy','Gói 52,5g',10300,'studio-product.webp','new'),
 item('26191','Bánh gạo Orion An tảo biển','snacks','Gói 111,3g',22500,'packshot.webp','best'),
]
combo=dict(id='combo-preview',name='Chia cùng team',category='combo',unit='Combo',price=39800,oldPrice=43000,
 desc='Cùng đồng nghiệp nghỉ giữa giờ với nước uống và bánh gạo.',inventory={'availableQuantity':12},
 comboItems=[{'productId':sku,'qty':2},{'productId':'sku-09943','qty':1}])
rows.append(combo)
choices=[dict(id='drinks',name='Đồ uống'),dict(id='snacks',name='Snack'),dict(id='candy',name='Bánh kẹo')]
offer=dict(code='DOP10',kind='percent',value=10,minimum=30000,startsAt=None,endsAt=None,
 status='available',isNew=True,ownUses=0,saved=True)
offers=[offer,dict(offer,code='GIAM5K',kind='fixed',value=5000,minimum=50000,saved=False)]
cart=[dict(line,id=sku+':unit-can',product=product,checked=True),
      dict(line,id=sku+':unit-pack',unitId='unit-pack',unitName='Lốc 6 lon',unitPrice=70700,unitMultiplier=6,quantity=1,product=product,checked=True)]
room.update(total=25000,itemCount=2,items=[line])
room['members'][0]['customer']={'name':'Khách Demo'}
open_room=dict(room,id='room-open',inviteCode='dang-mo',status='OPEN')
open_room['members']=[dict(room['members'][0],readyAt=None),dict(id='member-2',isMe=False,customer={'name':'Đồng nghiệp Demo'},items=[])]
invite=dict(open_room,id='room-invite',inviteCode='moi-tham-gia',isMember=False,isOwner=False)
quote=dict(subtotal=95700,total=95700,shippingFee=0,discount=0,reviewToken='fixture-only',items=cart)
quote_group=dict(quote,subtotal=25000,total=25000,items=[line])
notices={"items":[{"id":"fixture-notice","kind":"ORDER","title":"Đơn minh họa đang được giao","body":"Cửa hàng đang giao đơn đến văn phòng.","href":"#don-hang/fixture-shipping","createdAt":tstamp,"readAt":None}],"unreadCount":1}
params={}
def handler(route):
 req=route.request
 path=urlparse(req.url).path
 if path.startswith('/uploads/'):
  asset=(uploads/path.removeprefix('/uploads/')).resolve()
  if asset.is_relative_to(uploads.resolve()) and asset.is_file(): return route.fulfill(path=str(asset))
  return route.fulfill(status=404,body='')
 path=path.removeprefix('/api')
 if path.endswith('/events'): return route.fulfill(status=200,content_type='text/event-stream',body='')
 if req.method=='POST' and path.endswith('/quote'):return route.fulfill(json=quote_group if 'group-orders' in path else quote)
 if req.method not in ('GET','HEAD') and '/cart' in path:
  if params.get('reject'):return route.fulfill(status=409,json={'message':'Món này vừa hết hàng.'})
  return route.fulfill(json=cart)
 if req.method not in ('GET','HEAD'):return route.fulfill(status=405,json={})
 dense = params.get('dense')
 merchandise = [dict(row, oldPrice=round(row['price']*1.3), homeShelf=dense, units=[dict(u,oldPrice=round(u['price']*1.3)) for u in row.get('units',[])]) for row in rows if 'comboItems' not in row]
 bundles = [dict(combo,id=f'combo-dock-{i}',name=f'Chia cùng team {i}') for i in range(1,9)]
 data={
 '/products':merchandise+bundles if dense else rows,'/categories':choices,'/promotions':offers,'/commerce/cart':[] if params.get('empty') else cart,
 '/commerce/profile':profile,'/commerce/addresses':[address],'/commerce/wishlist':[{'productId':sku},{'productId':'sku-09943'}],
 '/commerce/orders':orders,'/commerce/notifications':notices,'/commerce/notification-preferences':{'news':False,'promotions':True},
 '/commerce/voucher-catalog':{'offers':offers,'signedIn':True},
 '/commerce/saved-vouchers':[{'promotionCode':'DOP10'},{'promotionCode':'GIO-NGHI'}],
 '/commerce/group-orders':[dict(room,id='history-1',name='Đơn nhóm mẫu',status='ORDERED',order={'id':'fixture-delivered','status':'delivered','total':25000})],
 '/commerce/group-orders/invite/edge-fixture':room,'/commerce/group-orders/room-fixture':room,
 '/commerce/group-orders/invite/dang-mo':open_room,'/commerce/group-orders/room-open':open_room,
 '/commerce/group-orders/invite/moi-tham-gia':invite,
 }.get(path,[])
 return route.fulfill(json=data)

selected=set(map(int,os.environ.get('CAPTURES',','.join(map(str,range(1,57)))).split(',')))
manifest={}
fails={}
with sync_playwright() as p:
 browser=p.chromium.launch(executable_path=os.getenv('CHROME'),args=['--no-sandbox','--disable-dev-shm-usage'] + (['--no-zygote','--single-process'] if os.getenv('CHROME') else []))
 page=browser.new_page(viewport={'width':W,'height':H},device_scale_factor=1,reduced_motion='no-preference' if os.environ.get('MOTION')=='1' else 'reduce',has_touch=device!='desktop',is_mobile=device!='desktop')
 page.set_default_timeout(6500)
 page.route(re.compile(re.escape(base)+r'/(?:uploads/|api(?:/|$))'),handler)
 page.add_init_script("""if (!location.search.includes('guest=1')) localStorage.setItem('dop_customer_access_token','preview-fixture'); else localStorage.removeItem('dop_customer_access_token');""")
 errors=[]
 page.on('pageerror',lambda error:errors.append(str(error)))
 dw='#drawer[open]'; dh=dw+' [data-drawer-title]'; gp='#v43-group-checkout-page'
 section='#stage .screen:last-child'
 serial=0
 def go(slug='',*,guest=False,demo=False):
  global serial
  serial+=1
  page.goto(f'{base}/?gallery={serial}'+('&guest=1' if guest else '')+('&demo=1' if demo else '')+'#'+slug,wait_until='domcontentloaded')
 def navigate_and_open(slug,where,expected=None,guest=False,demo=False):
  go(slug,guest=guest,demo=demo)
  target=page.locator(where).first
  expect(target).to_be_visible()
  if expected: expect(target).to_contain_text(expected)
 def capture(n, title, task):
  if n not in selected: return
  params.clear()
  before=len(errors)
  try:
   task()
   page.evaluate("""async()=>{
     document.activeElement?.blur(); await document.fonts.ready
     const visible=[...document.images].filter(i=>{const r=i.getBoundingClientRect();return r.width&&r.height&&r.top<innerHeight&&r.bottom>0})
     await Promise.race([Promise.allSettled(visible.map(i=>i.decode())),new Promise(r=>setTimeout(r,2200))]);
     await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))
   }""")
   assert not errors[before:],errors[before:]
   name=f'{n:02d}.png'
   page.screenshot(path=str(out/name),animations='allow' if n in (56,57) and os.environ.get('MOTION')=='1' else 'disabled',timeout=12000)
   if os.environ.get('GATE','1')=='1': validate(n)
   manifest[n]=title
   print(device,'PASS',n,title,flush=True)
  except Exception as e:
   fails[n]=str(e).split("Call log:")[0]
   print(device,'FAIL',n,title,fails[n],flush=True)

 def validate(n):
  if n in (3,55) and W<=560:
   compact=page.locator('.shelf-compact-select')
   expect(compact.locator('.shelf-filter-trigger')).to_have_text('Lọc')
   expect(compact.get_by_role('combobox',name='Lọc theo danh mục')).to_be_visible()
   filters=compact.bounding_box()
   assert 44<=filters['width']<=94 and filters['height']>=44,filters
   tab=page.locator('.app-tabbar [aria-current="page"]')
   expect(tab.locator('.tab-icon')).to_be_visible()
   assert tab.evaluate("el=>getComputedStyle(el).backgroundColor")=='rgba(0, 0, 0, 0)'
   buttons=page.locator('.app-tabbar button').evaluate_all("(els)=>els.map(el=>[el.offsetWidth,el.offsetHeight,el.innerText])")
   assert len(buttons)==4 and all(w>=44 and h>=44 and label for w,h,label in buttons),buttons
   labels=page.locator('.app-tabbar .tab-label').evaluate_all("""els=>els.map(el=>{
    const range=document.createRange();range.selectNodeContents(el);
    return [el.textContent,range.getClientRects().length,Math.round(range.getBoundingClientRect().width),el.parentElement.clientWidth]
   })""")
   assert all(rows==1 and textWidth<=buttonWidth-2 for _,rows,textWidth,buttonWidth in labels),labels
  if n in (3,55) and W>=1200:
   expect(page.locator('.shelf-compact-select')).to_be_hidden()
   expect(page.locator('.shelf-heading .shop-filters [aria-pressed=true]')).to_be_visible()
  if n==3 and W<=560:
   actual=page.locator('.shelf-grid').evaluate("""el=>{
    const nav=document.querySelector('.app-tabbar').getBoundingClientRect(),
     head=document.querySelector('.shelf-links').getBoundingClientRect();
    const cards=[...el.querySelectorAll(':scope>.shop-card')].slice(0,6);
    return cards.map(card=>{const a=card.querySelector('.shop-art').getBoundingClientRect(), b=card.querySelector('.touch-cart').getBoundingClientRect();
     return [Math.round(a.height),Math.round(a.top-head.bottom),Math.round(nav.top-b.bottom),card.querySelector('.shop-card-link').getAttribute('aria-label')]
    });
   }""")
   assert len(actual)==6 and all(h>=(94 if W>350 else 63) and top>=0 and bottom>=0 and name for h,top,bottom,name in actual),actual
  if n==51 and W<740:
   x=page.locator('.hero-switch').evaluate('el=>el.getBoundingClientRect().right')
   assert abs(x-W)<=1,f'Arrows end at {x}px, expected {W}px'
  if n==12:
   dimensions=page.locator(".combo-lineup .part-image .pack").evaluate_all("(packs) => packs.map(p=>p.offsetHeight)")
   assert min(dimensions) >= (180 if W>800 else 130 if W>350 else 95),dimensions
   expect(page.locator('.combo-detail .combo-lineup .combo-part')).to_have_count(2)
   expect(page.locator('.combo-detail .combo-lineup .part-value')).to_have_count(0)
   expect(page.locator('.combo-detail [data-act=combo-info]')).to_be_visible()
   expect(page.locator('.combo-detail .purchase-btn')).to_be_visible()
  if n==13:
   expect(page.locator('#drawer .breakdown')).to_contain_text('23.100')
   expect(page.locator('#drawer')).to_contain_text('39.800')
  if n in (19,20,21,22,26,27,28,29,30):
   sel='#drawer .dialog-head h2' if n<23 else '#group-page-title'
   title=page.locator(sel)
   expect(title).to_be_visible()
   assert title.evaluate("el=>getComputedStyle(el).fontFamily.split(',')[0].trim()")=='Be',f'Non-functional display font on stage {n}'
  if n==24 and W<600:
   join=page.get_by_role('button',name='Xem nhóm',exact=True)
   join.scroll_into_view_if_needed()
   assert join.evaluate("""el=>{const r=el.getBoundingClientRect(),hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height*.75);return el.contains(hit)}"""),'Tab bar covers group form action'
  if n in (22,30):
   expect(page.locator('#drawer .dialog-foot .btn.main' if n==22 else '.group-page-footer .btn.main')).to_be_visible()
  if n==7:
   expect(page.locator('.v43-ticket-usage',has_text='Chưa dùng')).to_have_count(0)
  if n==35:
   expect(page.locator('.customer-wallet-notice')).to_contain_text('Không kiểm tra được một số mã')
   expect(page.locator('.customer-wallet-title')).to_have_count(2)
   expect(page.locator('.customer-wallet-list')).to_contain_text('GIO-NGHI')
  if n==40:
   expect(page.locator('[data-order-id="fixture-shipping"]').get_by_role('button',name='Theo dõi đơn')).to_be_visible()
   shipped=page.locator('[data-order-id="fixture-delivered"]')
   expect(shipped.get_by_role('button',name='Mua lại')).to_have_class(re.compile(r'\bmain\b'))
  if n==47:
   expect(page.get_by_role('heading',name='Không tìm thấy đơn',exact=True)).to_have_count(1)
  if n in (16,54):
   expect(page.locator('.faq-search-box input')).to_have_attribute('placeholder','Tìm câu hỏi')
  if n==52:
   expect(page.get_by_role('combobox',name='Sắp xếp')).to_contain_text('Đề xuất')
  if n==53:
   expect(page.get_by_role('button',name='Tạo tin mẫu',exact=True)).to_have_count(1)
  if n in (14,17,18,48,49):
   sel='.auth-page .content-heading h1' if n in (17,18) else '#drawer [data-drawer-title]'
   assert page.locator(sel).evaluate("el=>getComputedStyle(el).fontFamily.split(',')[0].trim()")=='Be'
  if n in (56,57):
   expect(page.locator('#toast')).to_be_hidden()
   expect(page.locator('#live')).to_contain_text('Đã thêm')
   expect(page.locator('#topbar .cart-trigger .cart-count')).to_have_text('4')
   if os.environ.get('MOTION')=='1':
    expect(page.locator('.v43-cart-flight').first).to_have_count(0,timeout=1600)
  if n==58:
   expect(page.locator('#toast')).to_be_visible()
   expect(page.locator('.v43-cart-flight')).to_have_count(0)
  if n==59:
   h=page.locator('.shelf-links').evaluate('el=>el.getBoundingClientRect().bottom')
   boxes=page.locator('.shelf-grid .shop-card').evaluate_all('(cards)=>cards.map(c=>c.getBoundingClientRect().top)')
   assert abs(boxes[6]-h)<=2,(boxes,h)
  if n==51 and W<600:
   gap=page.evaluate("""() => {const hero=document.querySelector('.hero.salty');return hero.querySelector('.showcase').getBoundingClientRect().left-hero.querySelector('.copy p').getBoundingClientRect().right}""")
   assert gap >= 8,f'Hero copy and pack overlap or have no gutter: {gap}'
  if n==39:
   panel=page.locator('.v43-inbox[data-open=true]')
   expect(panel.get_by_role('heading',name='Thông báo',exact=True)).to_be_visible()
   expect(panel.locator('.notification-row .notification-unread-label.sr')).to_have_text('Chưa đọc')
   expect(panel.get_by_role('button',name='Cài đặt thông báo',exact=True)).to_be_visible()
   page.keyboard.press('Escape')
   expect(page.locator('.v43-inbox-trigger')).to_be_focused()
 def direct(n,title,slug,where=dh,expected=None, guest=False,demo=False):
  capture(n,title,lambda:navigate_and_open(slug,where,expected,guest,demo))
 def click(selector):
  page.locator(selector).filter(visible=True).first.click()
 def label(text,scope=dw):
  page.locator(scope).get_by_role('button',name=text,exact=True).first.click()
 def wait_title(title):
  expect(page.locator(dh)).to_have_text(title)
 def open_product(pack=False):
  go('san-pham')
  page.locator('.shop-card-link').filter(has_text='Red Bull').first.click()
  expect(page.locator('.screen.detail .product-intro h1')).to_have_text('Red Bull')
  if pack:
   select=page.locator('.sale-unit-select select')
   if select.is_visible():select.select_option(label=next(x for x in select.locator('option').all_inner_texts() if 'Lốc 6 lon' in x))
   else:page.locator('.sale-unit-options').get_by_role('button',name=re.compile('Lốc 6 lon')).click()
   expect(page.locator('.screen.detail .current-price')).to_contain_text('70.700')
 def product_info():
  open_product()
  action=page.locator('.screen.detail [data-act=product-info]').filter(visible=True)
  if action.count():
   action.first.click()
   expect(page.locator(dh)).to_be_visible()
  else:
   expect(page.locator('.detail-full-description')).to_be_visible()
 def open_combo(info=False):
  go('combo')
  page.locator('.shop-card-link').filter(has_text='Chia cùng team').first.click()
  expect(page.locator('.screen.combo-detail .product-intro h1')).to_have_text('Chia cùng team')
  if info:
   click('.screen.combo-detail [data-act=combo-info]')
   expect(page.locator(dh)).to_be_visible()
 def search():
  go('')
  click('#topbar [data-act=find]')
  page.locator(dw).get_by_role('searchbox',name='Tìm món').fill('Red Bull')
  expect(page.locator('#results')).to_contain_text('Red Bull')
 def menu():
  go('')
  click('#topbar [data-act=menu]')
  expect(page.locator('#drawer.navigation-panel[open]')).to_be_visible()
 def notification():
  go('san-pham')
  click('.v43-inbox-trigger')
  expect(page.locator('.notification-scroll')).to_contain_text('Đơn minh họa')
 def empty():
  params['empty']=True
  navigate_and_open('gio-hang','.cart-empty-stage','Giỏ hàng còn trống')
 def personal_payment():
  navigate_and_open('nhan-hang','#checkout')
  page.locator(dw).get_by_role('button',name=re.compile('thanh toán',re.I)).filter(visible=True).last.click()
  expect(page.locator('.payment-review')).to_be_visible()
 def group_payment():
  navigate_and_open('dat-nhom/edge-fixture/nhan-hang','#v43-group-delivery')
  for k,v in [('name','Khách Demo'),('phone','0900000000'),('office','Tầng 5 · Bàn A12')]:
   page.locator(f'#v43-group-delivery [name={k}]').fill(v)
  label('Kiểm tra tổng tiền',gp)
  expect(page.locator('#group-page-title')).to_have_text('Thanh toán')
 def edit_address():
  navigate_and_open('so-dia-chi','.customer-address-card')
  label('Sửa')
  expect(page.locator('#live-address-recipient')).to_be_visible()
 def demo_order():
  go('san-pham',guest=True,demo=True);click('#topbar [data-act=find]')
  page.locator(dw).get_by_role('searchbox',name='Tìm món').fill('ca phe sua')
  page.locator('#results [data-act=quick-add]:enabled').first.click()
  page.keyboard.press('Escape')
  click('#topbar [data-act=cart]')
  label('Tiếp tục')
  page.locator('#checkout [name=name]').fill('Khách Demo')
  page.locator('#checkout [name=office]').fill('Tầng 5 · Bàn A12')
  label('Đến thanh toán')
  label('Xác nhận đơn thử')
  expect(page.locator(dw).get_by_text('Đã tạo đơn thử',exact=True)).to_be_visible()
 def ad_form():
  navigate_and_open('rao-vat','.v43-classifieds')
  label('Tạo tin mẫu')
  expect(page.locator('#new-ad')).to_be_visible()
 direct(1,'Trang chủ','', '.hero .copy h1')
 direct(2,'Trang chủ · Hàng sản phẩm','', '.home-collections .tour-stage')
 # Scroll the homepage shelf to its own viewport.
 if 2 in manifest:
  page.locator('.home-collections').evaluate("e=>window.scrollTo(0,e.getBoundingClientRect().top+scrollY-70)")
  page.wait_for_timeout(250)
  page.screenshot(path=str(out/'02.png'),animations='disabled')
 direct(3,'Danh mục sản phẩm','san-pham','.screen.shelf .shop-card','Red Bull')
 direct(4,'Sản phẩm mới','san-pham-moi','.screen.shelf .shelf-heading h1')
 direct(5,'Khuyến mãi','khuyen-mai','.promo-list-grid .shop-card')
 direct(6,'Sản phẩm bán chạy','ban-chay','.screen.shop .shop-card')
 direct(7,'Kho Voucher','voucher','.v43-ticket-grid','DOP10')
 direct(8,'Danh mục Combo','combo','.combo-catalog .shop-card','Chia cùng team')
 capture(9,'Chi tiết sản phẩm · Lon',open_product)
 capture(10,'Chi tiết sản phẩm · Lốc 6 lon',lambda:open_product(True))
 capture(11,'Thông tin sản phẩm',product_info)
 capture(12,'Chi tiết Combo',open_combo)
 capture(13,'Thành phần Combo',lambda:open_combo(True))
 capture(14,'Tìm kiếm sản phẩm',search)
 capture(15,'Menu điều hướng',menu)
 direct(16,'Giới thiệu và Hỏi đáp','gioi-thieu','.faq')
 direct(17,'Đăng nhập','dang-nhap','.auth-card',guest=True)
 direct(18,'Đăng ký','dang-ky','.auth-card',guest=True)
 direct(19,'Giỏ hàng có món','gio-hang','.cart-lines','Red Bull')
 capture(20,'Giỏ hàng trống',empty)
 direct(21,'Nhận hàng cá nhân','nhan-hang','#checkout')
 capture(22,'Thanh toán cá nhân',personal_payment)
 capture(23,'Xác nhận đơn thử',demo_order)
 direct(24,'Đặt hàng nhóm','dat-hang-nhom','.v43-hub-split','Tạo nhóm mới')
 direct(25,'Lịch sử đơn nhóm','lich-su-nhom','.v43-hub .history-row','Đơn nhóm mẫu')
 direct(26,'Lời mời tham gia nhóm','tham-gia/moi-tham-gia',gp,'Tham gia')
 direct(27,'Phòng nhóm đang mở','tham-gia/dang-mo',gp,'Nhóm Demo')
 direct(28,'Phòng nhóm đã chốt','tham-gia/edge-fixture',gp,'Nhóm Demo')
 direct(29,'Nhận hàng nhóm','dat-nhom/edge-fixture/nhan-hang','#v43-group-delivery')
 capture(30,'Thanh toán nhóm',group_payment)
 direct(31,'Tổng quan tài khoản','tai-khoan','.customer-greeting','Khách Demo')
 direct(32,'Thông tin cá nhân','ho-so','#live-profile')
 direct(33,'Sổ địa chỉ','so-dia-chi','.customer-address-card')
 capture(34,'Sửa địa chỉ',edit_address)
 direct(35,'Ví voucher','vi-voucher',dh,'Ví voucher')
 direct(36,'Sản phẩm yêu thích','yeu-thich',dh,'Yêu thích')
 direct(37,'Phương thức thanh toán','phuong-thuc-thanh-toan','.customer-payment-card')
 direct(38,'Cài đặt thông báo','cai-dat-thong-bao','button[role=switch]')
 capture(39,'Hộp thông báo',notification)
 direct(40,'Danh sách đơn hàng','don-hang',dh,'Đơn của tôi')
 for n,slug,label_ in [(41,'pending','Chờ xác nhận'),(42,'confirmed','Đã xác nhận'),(43,'shipping','Đang giao'),(44,'delivered','Đã giao'),(45,'cancelled','Đã hủy')]:
  direct(n,'Chi tiết đơn · '+label_,f'don-hang/fixture-{slug}', '.customer-order-hero')
 direct(46,'Mua lại đơn hàng','don-hang/fixture-delivered/mua-lai','.rebuy-lines')
 direct(47,'Không tìm thấy đơn','don-hang/khong-ton-tai',dh,'Không tìm thấy đơn')
 direct(48,'Gian hàng liên kết','gian-hang','.partner-list',demo=True)
 direct(49,'Rao vặt văn phòng','rao-vat','.v43-classifieds',demo=True)
 capture(50,'Tạo tin mẫu',lambda:(go('rao-vat',guest=True,demo=True),expect(page.locator('.v43-classifieds')).to_be_visible(),
                                  label('Tạo tin mẫu'),expect(page.locator('#new-ad')).to_be_visible()))
 def advanced_filters():
  go('san-pham')
  click('#topbar [data-act=find]')
  click('#drawer [data-act=catalog-list-filters]')
  expect(page.locator('#shelf-list-filters')).to_be_visible()
 def classified_mine():
  navigate_and_open('rao-vat','.v43-classifieds',demo=True)
  page.locator('.v43-classifieds').get_by_role('tab',name='Tin của tôi').click()
  expect(page.locator('.v43-classifieds').get_by_role('tab',name='Tin của tôi')).to_have_attribute('aria-selected','true')
 def faq_open():
  navigate_and_open('gioi-thieu','.faq')
  page.locator('.faq-trigger').first.click()
  expect(page.locator('.faq-trigger').first).to_have_attribute('aria-expanded','true')
 def select_category():
  go('san-pham')
  select=page.locator('.shelf-compact-select select')
  if select.is_visible():select.select_option(label='Đồ uống')
  else:page.locator('.shelf-heading .shop-filters').get_by_role('button',name='Đồ uống',exact=True).click()
  expect(page.locator('.shelf-heading h1')).to_have_text('Đồ uống')
 direct(51,'Trang chủ · Slide Giờ nghỉ','gio-nghi','.hero .copy h1')
 capture(52,'Bộ lọc danh mục',advanced_filters)
 capture(53,'Rao vặt · Tin của tôi',classified_mine)
 capture(54,'Giới thiệu · Mở câu hỏi',faq_open)
 capture(55,'Danh mục · Đồ uống',select_category)

 def toast_case():
  go('san-pham')
  page.locator('.shop-card-link').filter(has_text='Red Bull').first.click()
  expect(page.locator('.screen.detail .product-intro h1')).to_have_text('Red Bull')
  b=page.locator('.screen.detail .purchase-btn').filter(visible=True).first
  b.click()
  if os.environ.get('BASELINE_TOAST'):
   expect(page.locator('#toast')).to_be_visible(timeout=2800)
  else:
   expect(page.locator('#live')).to_contain_text('Đã thêm',timeout=2800)
   if os.environ.get('MOTION')=='1':
    flight=page.locator('.v43-cart-flight').first
    expect(flight).to_be_attached(timeout=650)
    flight.evaluate("el=>el.getAnimations().forEach(a=>a.updatePlaybackRate(.35))")

 capture(56,'Thêm vào giỏ',toast_case)
 def catalog_add():
  go('san-pham')
  btn=page.locator('.shop-card').first.locator('.touch-cart')
  expect(btn).to_be_visible()
  btn.click()
  expect(page.locator('#live')).to_contain_text('Đã thêm',timeout=2800)
  if os.environ.get('MOTION')=='1':
   flight=page.locator('.v43-cart-flight').first
   expect(flight).to_be_attached(timeout=650)
   flight.evaluate("el=>el.getAnimations().forEach(a=>a.updatePlaybackRate(.42))")
 capture(57,'Ảnh từ danh mục bay vào giỏ',catalog_add)
 def add_failure():
  params['reject']=True
  go('san-pham')
  page.locator('.shop-card-link').filter(has_text='Red Bull').first.click()
  page.locator('.screen.detail .purchase-btn').filter(visible=True).first.click()
  expect(page.locator('#toast')).to_be_visible(timeout=2800)
 capture(58,'Thêm giỏ thất bại',add_failure)
 def next_shelf():
  go('san-pham')
  page.locator('.shelf .pages button').nth(1).click()
  expect(page.locator('.shelf .pages button').nth(1)).to_have_attribute('aria-pressed','true')
 capture(59,'Danh mục · Trang thứ hai',next_shelf)
 def use_promotion_shortcut(title):
  dock=page.get_by_role('navigation',name='Mục chính')
  dock.get_by_role('button',name='Khuyến mãi',exact=True).click()
  dock.get_by_role('link',name=title,exact=True).click()

 def promotion_menu():
  go('san-pham')
  if os.environ.get('GATE','1')=='0': return
  dock=page.get_by_role('navigation',name='Mục chính')
  toggle=dock.get_by_role('button',name='Khuyến mãi',exact=True)
  expect(toggle).to_have_attribute('aria-expanded','false')
  toggle.focus()
  page.keyboard.press('Enter')
  expect(toggle).to_have_attribute('aria-expanded','true')
  expect(page.locator('.shelf-heading h1')).to_have_text('Sản phẩm')
  offers=dock.get_by_role('link',name='Món giảm giá',exact=True)
  wallet=dock.get_by_role('link',name='Voucher',exact=True)
  expect(offers).to_be_visible()
  expect(wallet).to_be_visible()
  flyout=dock.locator('#tab-promotions')
  assert flyout.evaluate('''e=>{
   const b=e.getBoundingClientRect(), dock=e.parentElement.getBoundingClientRect();
   return b.left>=0&&b.right<=innerWidth&&b.top>=0&&b.bottom<=dock.top;
  }'''),'Shortcut menu is off screen'
  page.keyboard.press('Tab')
  expect(offers).to_be_focused()
  page.keyboard.press('Escape')
  expect(toggle).to_be_focused()
  expect(toggle).to_have_attribute('aria-expanded','false')
  expect(page.locator('.shelf-heading h1')).to_have_text('Sản phẩm')
  toggle.click()
  page.locator('.shelf-heading h1').click()
  expect(toggle).to_have_attribute('aria-expanded','false')
  use_promotion_shortcut('Voucher')
  expect(page.get_by_role('heading',name='Voucher',exact=True)).to_be_visible()
  expect(toggle).to_have_attribute('aria-current','page')
  expect(toggle).to_have_attribute('aria-expanded','false')
  use_promotion_shortcut('Món giảm giá')
  expect(page.get_by_role('heading',name='Khuyến mãi',exact=True)).to_be_visible()
  expect(toggle).to_have_attribute('aria-expanded','false')
  toggle.click()
  expect(offers).to_have_attribute('aria-current','page')

 def shadow_direction(selector):
  assert page.locator(selector+' .shop-card .pair > .shade').first.evaluate('''e=>{
   const style=getComputedStyle(e,'::after');
   const transform=new DOMMatrixReadOnly(style.transform==='none'?'matrix(1,0,0,1,0,0)':style.transform);
   const right=Number.parseFloat(style.right);
   return style.content!=='none'&&Math.abs(transform.b)<.001&&right>e.offsetWidth*.45
    && Number.parseFloat(style.width)>=Math.min(70,e.closest('.shop-art').clientWidth*.42) && Number.parseFloat(style.height)>=e.offsetHeight*.95
    && Number.parseFloat(style.opacity)>=.95;
  }'''),'Expected a pronounced horizontal cast extending left of the foot'

 def offers_visual():
  dense_grid('khuyen-mai','.promo-list-grid')
  if os.environ.get('GATE','1')=='0': return
  shadow_direction('.promo-list-grid')
  nav=page.get_by_role('navigation',name='Khuyến mãi',exact=True)
  assert nav.evaluate('''nav=>{
   const h=nav.closest('.shop-heading'), r=h.getBoundingClientRect(), box=nav.getBoundingClientRect();
   return Math.abs(box.right-r.right)<2&& [...nav.querySelectorAll('a')].every(a=>
    getComputedStyle(a).borderTopWidth==='0px'&&a.offsetHeight>=44);
  }'''),'Offers/Voucher controls should be borderless and aligned right'
  nav.get_by_role('link',name='Voucher',exact=True).click()
  expect(page.get_by_role('heading',name='Voucher',exact=True)).to_be_visible()
  page.locator('.v43-voucher-toolbar').get_by_role('link',name='Món giảm giá').click()
  expect(page.get_by_role('heading',name='Khuyến mãi',exact=True)).to_be_visible()

 def best_shadow():
  dense_grid('ban-chay','.screen.shop .shop-grid')
  if os.environ.get('GATE','1')=='1': shadow_direction('.screen.shop .shop-grid')

 def combo_title():
  dense_grid('combo','.combo-grid')
  if os.environ.get('GATE','1')=='0': return
  expect(page.locator('.combo-count-pill')).to_have_count(0)
  assert page.locator('.combo-heading h1').evaluate('''e=>{
   const h=e.parentElement;
   return Math.abs(e.getBoundingClientRect().left-h.getBoundingClientRect().left-parseFloat(getComputedStyle(h).paddingLeft))<1;
  }'''),'Combo H1 must start at the content edge'

 def dock_visual():
  go('san-pham')
  dock=page.get_by_role('navigation',name='Mục chính')
  expect(dock.get_by_role('button',name='Sản phẩm',exact=True)).to_have_attribute('aria-current','page')
  if os.environ.get('GATE','1')=='0': return
  bb=dock.bounding_box()
  assert abs(bb['x'])<=1 and abs(bb['width']-W)<=1 and abs(bb['y']+bb['height']-H)<=1,bb
  skin=page.locator('.shelf-filter-trigger').evaluate("e=>{const c=getComputedStyle(e);return [c.borderTopWidth,c.backgroundColor]}")
  assert skin==['0px','rgba(0, 0, 0, 0)'],skin
  # Single persistent indicator: moves right, then returns across tabs without being remounted.
  indicator=dock.locator('.tab-indicator')
  indicator.evaluate('''e=>{
   window.dockTransitions=0;
   e.addEventListener('transitionrun',event=>{if(event.propertyName==='transform')window.dockTransitions++});
   return new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
  }''')
  for index,(name,heading) in enumerate([('Sản phẩm','Sản phẩm'),('Khuyến mãi','Khuyến mãi'),('Combo','Combo'),('Đặt hàng nhóm','Đặt hàng nhóm'),('Sản phẩm','Sản phẩm')]):
   button=dock.get_by_role('button',name=name,exact=True)
   if index:
    if name=='Khuyến mãi': use_promotion_shortcut('Món giảm giá')
    else: button.click()
    expect(page.get_by_role('heading',name=heading,exact=True)).to_be_visible()
   expect(button).to_have_attribute('aria-current','page')
   active_count=dock.locator('[aria-current=page]')
   expect(active_count).to_have_count(1)
   if index:
    durations=indicator.evaluate("e=>getComputedStyle(e).transitionDuration")
    if os.environ.get('MOTION')=='1':
     assert durations not in ('0s','0s, 0s'),durations
     page.wait_for_function("expected=>window.dockTransitions===expected",arg=index,timeout=1800)
     button.evaluate('''e=>new Promise(resolve=>{
      const mark=e.parentElement.querySelector('.tab-indicator');
      Promise.allSettled(mark.getAnimations().map(a=>a.finished)).then(resolve);
     })''')
    else: assert durations=='0s',durations
   x=indicator.bounding_box()['x']+indicator.bounding_box()['width']/2
   b=button.bounding_box()
   assert abs(x-b['x']-b['width']/2)<1,(x,b)
  page.go_back(wait_until='domcontentloaded')
  expect(dock.get_by_role('button',name='Đặt hàng nhóm',exact=True)).to_have_attribute('aria-current','page')

 def dense_grid(slug,grid):
  params['dense']='best' if slug=='ban-chay' else 'sale'
  navigate_and_open(slug,grid+' .shop-card')
  expect(page.locator(grid+' .shop-card').nth(5)).to_be_attached()
  if os.environ.get('GATE','1')=='0' or W>560: return
  def metrics():
   return page.locator(grid).evaluate('''grid=>{
     const nav=document.querySelector('.app-tabbar').getBoundingClientRect();
     const cards=[...grid.querySelectorAll(':scope>.shop-card')];
     return cards.slice(0,6).map(card=>{
      const c=card.getBoundingClientRect(), a=card.querySelector('.shop-art').getBoundingClientRect();
      const btn=card.querySelector('.touch-cart'), b=btn.getBoundingClientRect();
      return [Math.round(c.x),Math.round(c.top),Math.round(a.height),Math.round(nav.top-b.bottom),b.width,
       Math.max(0,...[...card.querySelector('.price-line').children].filter(e=>e.offsetWidth).map(e=>e.getBoundingClientRect().right-c.right))]
     })
   }''')
  data=metrics()
  assert len({c[0] for c in data})==2 and len({c[1] for c in data})==3,data
  assert all(h>=(100 if W>350 else 63) and gap>=0 and hit>=44 and over<1 for _,_,h,gap,hit,over in data),data
  last=page.locator(grid+' .shop-card .touch-cart').last
  last.evaluate("e=>e.scrollIntoView({block:'center',behavior:'instant'})")
  assert last.evaluate('''e=>{
   const r=e.getBoundingClientRect(), h=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
   return e.contains(h)
  }'''),'Last add-to-cart is covered or unreachable'
  if slug=='combo': page.locator('.combo-scroll').evaluate('e=>e.scrollTop=0')
  else: page.evaluate('window.scrollTo(0,0)')

 def follow_bottom_nav():
  go('')
  tabbar=page.get_by_role('navigation',name='Mục chính')
  for label,heading in [('Sản phẩm','Sản phẩm'),('Khuyến mãi','Khuyến mãi'),
                        ('Combo','Combo'),('Đặt hàng nhóm','Đặt hàng nhóm')]:
   tab=tabbar.get_by_role('button',name=label,exact=True)
   if label=='Khuyến mãi': use_promotion_shortcut('Món giảm giá')
   else: tab.click()
   expect(page.get_by_role('heading',name=heading,exact=True)).to_be_visible()
   expect(tab).to_have_attribute('aria-current','page')
 capture(60,'Thanh dưới · Bốn đích điều hướng',follow_bottom_nav)
 if W<=560: capture(61,'Thanh sát đáy · Chỉ dấu trượt và Lọc không viền',dock_visual)
 capture(62,'Khuyến mãi · Lưới nhiều sản phẩm',lambda:dense_grid('khuyen-mai','.promo-list-grid'))
 capture(63,'Bán chạy · Lưới nhiều sản phẩm',lambda:dense_grid('ban-chay','.screen.shop .shop-grid'))
 capture(64,'Combo · Lưới nhiều gói',lambda:dense_grid('combo','.combo-grid'))
 if W<=560: capture(65,'Lối tắt Khuyến mãi mở từ thanh đáy',promotion_menu)
 capture(66,'Khuyến mãi · Lối tắt và hướng bóng',offers_visual)
 capture(67,'Bán chạy · Hướng bóng 9 giờ',best_shadow)
 capture(68,'Combo · Tiêu đề căn trái',combo_title)

 def cast_card(locator):
  expect(locator.first).to_be_visible()
  if os.environ.get('GATE','1')=='0': return
  assert locator.evaluate_all('''els=>els.filter(e=>e.offsetWidth).every(e=>{
   const after=getComputedStyle(e,'::after'), r=Number.parseFloat(after.right);
   const t=new DOMMatrixReadOnly(after.transform==='none'?'matrix(1,0,0,1,0,0)':after.transform);
   return after.content==='""'&&after.backgroundImage.includes('radial')&&Math.abs(t.b)<.01
     && r>=e.offsetWidth*.36 && parseFloat(after.width)>e.closest('.shop-art').clientWidth*.27;
  })'''),'Visible product cards must carry the softened left cast'
 def home_cast():
  go('')
  expect(page.locator('.tour-stage .shop-card').first).to_be_attached()
  page.locator('.home-collections').evaluate("e=>window.scrollTo(0,e.getBoundingClientRect().top+scrollY-50)")
  cast_card(page.locator('.tour-panel:not([hidden]) .shop-card .shade'))
 def shelf_cast(slug):
  navigate_and_open(slug,'.shelf-grid .shop-card')
  cast_card(page.locator('.shelf-grid .shop-card .shade'))
 def combo_cast():
  dense_grid('combo','.combo-grid')
  cast_card(page.locator('.combo-grid .shop-card .shade'))
 def thumbnail_shadow(locator):
  expect(locator.first).to_be_visible()
  if os.environ.get('GATE','1')=='0':return
  assert locator.first.evaluate('''el=>{
   const s=getComputedStyle(el,'::before');
   return s.content==='""'&&s.backgroundImage.includes('radial')&&s.pointerEvents==='none'&&parseFloat(s.right)>0
  }'''),'Product thumbnail card needs a scaled left cast'
 def suggestions_shadow():
  navigate_and_open('gio-hang','.cart-suggest-item .item-photo-slot')
  thumb=page.locator('.cart-suggest-item .item-photo-slot')
  thumb.first.scroll_into_view_if_needed()
  thumbnail_shadow(thumb)
  assert page.locator('.cart-lines .item-photo-slot').first.evaluate("e=>getComputedStyle(e,'::before').content==='none'")
 def saved_shadow():
  navigate_and_open('yeu-thich','.v43-wish-row .item-photo-slot')
  thumbnail_shadow(page.locator('.v43-wish-row .item-photo-slot'))
 def search_shadow():
  search()
  thumbnail_shadow(page.locator('#results .search-item .item-photo-slot'))
 def store_shadow():
  navigate_and_open('gian-hang','.v43-spotlight-item .item-photo-slot',demo=True)
  thumb=page.locator('.v43-spotlight-item .item-photo-slot')
  thumb.first.scroll_into_view_if_needed()
  thumbnail_shadow(thumb)
 def detail_control():
  open_product()
  cast=page.locator('.detail-stage .detail-cast-shadow')
  expect(cast).to_be_visible()
  angle=cast.evaluate("e=>new DOMMatrixReadOnly(getComputedStyle(e).transform).b")
  assert abs(angle-(0 if W>=801 else .5))<.01,angle
  assert page.locator('.detail-stage .shade').first.evaluate("e=>getComputedStyle(e,'::after').content==='none'")
 def combo_detail_control():
  open_combo()
  expect(page.locator('.combo-detail .combo-part').first).to_be_visible()
  assert page.locator('.combo-detail .combo-part .part-image').first.evaluate("e=>getComputedStyle(e,'::before').transform==='none'")
 capture(69,'Trang chủ · Bóng trên các thẻ sản phẩm',home_cast)
 capture(70,'Danh mục · Bóng 9 giờ',lambda:shelf_cast('san-pham'))
 capture(71,'Sản phẩm mới · Bóng 9 giờ',lambda:shelf_cast('san-pham-moi'))
 capture(72,'Combo · Bóng 9 giờ',combo_cast)
 capture(73,'Giỏ hàng · Chỉ thẻ gợi ý có bóng',suggestions_shadow)
 capture(74,'Yêu thích · Thẻ ảnh thu nhỏ',saved_shadow)
 capture(75,'Tìm kiếm · Thẻ ảnh thu nhỏ',search_shadow)
 capture(76,'Gian hàng · Thẻ gợi ý',store_shadow)
 capture(77,'Đối chứng · Chi tiết sản phẩm',detail_control)
 capture(78,'Đối chứng · Chi tiết Combo',combo_detail_control)
 def recommendations_shadow():
  navigate_and_open('tai-khoan','.customer-product-row .item-photo-slot')
  thumb=page.locator('.customer-product-row .item-photo-slot')
  thumb.first.scroll_into_view_if_needed()
  thumbnail_shadow(thumb)
 capture(79,'Tài khoản · Gợi ý sản phẩm',recommendations_shadow)
 page.goto('about:blank')
 page.unroute_all(behavior='wait')
 browser.close()
(out/'manifest.json').write_text(json.dumps({'screens':manifest,'failures':fails},ensure_ascii=False,indent=2))

if fails: raise SystemExit(1)
