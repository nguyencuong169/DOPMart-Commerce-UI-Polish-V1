from flows import base,folder,sync_playwright,os,sys
def check(b,w,h,mode):
 p=b.new_page(viewport=dict(width=w,height=h),has_touch=w<1000,reduced_motion='reduce')
 p.set_default_timeout(8000)
 errors=[]
 p.on('pageerror',lambda e:errors.append(str(e)))
 def wait(ms=260):p.wait_for_timeout(ms)
 def go(a):
  p.goto('about:blank');p.goto(base+'?demo=1#'+a);p.wait_for_selector('.screen');wait()
 def shot(a):
  wait(140)
  assert p.evaluate('document.documentElement.scrollWidth<=innerWidth+1'),a
  p.screenshot(path=folder/f'{w}-{a}.png')
 def click(s):p.locator(s).first.click();wait()
 def act(s):click('[data-act="'+s+'"]:visible')
 def enter(s,t):p.locator(s).fill(t);p.locator(s).press('Enter');wait()
 def order():
  p.fill('#checkout [name=name]','Nguyệt')
  p.fill('#checkout [name=office]','Quầy lễ tân, tầng 5')
  click('[form=checkout]')
  act('confirm-order')
  wait(680)
  assert 'Đã tạo đơn thử' in p.locator('#drawer').inner_text()
  shot('receipt-'+mode)
 if mode=="keyboard":
  go("")
  cart=p.locator("#topbar [data-act=cart]:visible").first
  cart.focus();p.keyboard.press("Enter");wait(500)
  drawer=p.locator("#drawer")
  assert drawer.is_visible()
  for key in ["Tab"]*10+["Shift+Tab"]*10:
   p.keyboard.press(key)
   assert drawer.evaluate("el=>el.contains(document.activeElement)")
  p.keyboard.press("Escape");wait(500)
  assert not drawer.is_visible()
  assert cart.evaluate("el=>el===document.activeElement")
 if mode=='group':
  go('dat-hang-nhom')
  p.fill('#new-group [name=name]','Bữa xế phòng thiết kế')
  enter('#new-group [name=member]','Nguyệt')
  enter('#teammate','Minh')
  assert p.locator('.team-person').count()==2
  for n in [0,1]:
   click(f'.team-person[data-id="{n}"]')
   act('shop-group')
   click('.shelf-grid .shop-card-link')
   act('buy')
   click('.purchase-line .active-member')
  shot('team')
  assert '2/2' in p.locator('.team-status').inner_text()
  act('lock-team')
  assert p.locator('.team-person').first.is_disabled()
  act('lock-team')
  act('group-cart');shot('team-cart')
  act('checkout');order()
 elif mode=='personal':
  go('trang-chu')
  click('#topbar [data-act=find]');p.fill('#query','không có món này');wait();shot('empty')
  assert 'Chưa tìm thấy' in p.locator('#results').inner_text()
  p.fill('#query','classic');wait();shot('search')
  click('#results .search-item')
  p.go_back();wait(400)
  assert p.input_value('#query')=='classic'
  p.keyboard.press('Escape');wait()
  go('mon-8?ml=500')
  assert '500' in p.locator('.sizes [aria-pressed=true]').inner_text()
  for i in range(5):click('.detail-qty button:last-child')
  act('buy');click('#topbar [data-act=cart]')
  click('.cart-voucher summary');click('.use-code');shot('discount')
  act('checkout');click('[form=checkout]')
  assert p.locator('#checkout [aria-invalid=true]').count()>=2
  order()
  go('don-hang');assert p.locator('.history-row').count()==1
 elif mode=='cases':
  go('tinh-huong');click('[data-case=catalog]')
  assert p.locator('.spin').count()
  wait(800);shot('error');act('reload-catalog');wait(820)
  assert p.locator('.shelf-grid').count()
  for a in ['image','short','out','price','expired','closed','fail-order','unknown']:
   go('tinh-huong');click('[data-case='+a+']')
   if a in ['fail-order','unknown']:
    click('[form=checkout]');act('confirm-order');wait(650)
    assert ('Chưa tạo được đơn' if a=='fail-order' else 'Kiểm tra đơn') in p.locator('#drawer').inner_text()
   shot('case-'+a)
  go('san-pham')
  p.context.set_offline(True)
  click('.shop-card-link');act('buy')
  click('#topbar [data-act=cart]')
  assert p.locator('.qty').count()
  p.context.set_offline(False)
 elif mode=='pages':
  for a in ['san-pham-moi','khuyen-mai','combo','voucher','ban-chay','gioi-thieu','dang-nhap','dang-ky','gian-hang','rao-vat','gio-hang','don-hang','mon-0','combo-2']:
   go(a);shot(a)
  go('san-pham')
  for n in range(1,5):
   click(f'.shop-filters button:nth-child({n+1})')
   assert int(p.locator('.pages').get_attribute('data-count'))==p.locator('.shelf-grid .item').count()
   shot('filter'+str(n))
 elif mode=='stress':
  go('dat-hang-nhom')
  p.fill('#new-group [name=name]','Nhóm đồng nghiệp phòng thiết kế')
  enter('#new-group [name=member]','Nguyễn Thị Ánh Nguyệt')
  for i in range(15):enter('#teammate','Thành viên số '+str(i+1))
  assert p.locator('.team-person').count()==16
  shot('long')
  act('shop-group')
  for i in range(16):
   p.locator('.shelf-grid .touch-cart').nth(i).evaluate('el=>el.click()')
  wait();click('#topbar [data-act=cart]');shot('many')
  assert p.locator('.qty').count()==16
 assert not errors,errors
 print('PASS',w,mode,flush=True)
 p.close()
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.getenv('CHROME'),args=['--no-sandbox'])
 failed=False
 for mode in sys.argv[3:]:
  try:check(b,int(sys.argv[1]),int(sys.argv[2]),mode)
  except Exception as e:failed=True;print('FAIL',mode,str(e)[:250],flush=True);import traceback;traceback.print_exc()
 if failed:sys.exit(1)
