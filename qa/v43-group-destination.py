"""Regression: slow or failed group verification must not change the selected basket."""
import os,re,json,uuid
from urllib.request import Request,urlopen
from playwright.sync_api import expect,sync_playwright
assert os.environ.get('DOP_GROUP_PARITY_FIXTURE')=='1'
assert re.fullmatch(r'postgresql://[^@]+@127\.0\.0\.1:\d+/dopmart_qa_[a-z_]+',os.environ['DATABASE_URL'])
api_root='http://127.0.0.1:3000/api'
ui='http://127.0.0.1:5175'
sku='sku-04990'
def api(path,token=None,method='GET',body=None):
 headers={'Content-Type':'application/json'}
 if token: headers['Authorization']='Bearer '+token
 with urlopen(Request(api_root+path,method=method,headers=headers,data=json.dumps(body).encode() if body is not None else None),timeout=12) as r:
  return json.load(r)
def make_user(name):
 row={'name':name,'email':uuid.uuid4().hex+'@example.test','password':'qa-'+uuid.uuid4().hex}
 api('/customer/register',method='POST',body=row)
 return api('/customer/login',method='POST',body=row)['token']
host=make_user('QA trưởng nhóm'); peer=make_user('QA thành viên')
g=api('/commerce/group-orders',host,'POST',{'name':'Kiểm tra giữ đúng giỏ','durationMinutes':30})
code=g['inviteCode']; path='/commerce/group-orders/'+g['id']
api('/commerce/group-orders/join',peer,'POST',{'inviteCode':code})
invite='**/api/commerce/group-orders/invite/'+code
def own():
 return next(m['items'] for m in api(path,peer)['members'] if m['isMe'])
def personal():
 return [(r['productId'],r.get('unitId'),r['quantity']) for r in api('/commerce/cart',peer)]
h=2166136261
for c in sku.encode(): h=((h^c)*16777619)&0xffffffff
url=ui+'/#mon-db-'+str(h+1000)
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox','--disable-gpu','--disable-dev-shm-usage'])
 def tab(ready):
  c=b.new_context(viewport={'width':1440,'height':900},reduced_motion='reduce')
  c.add_init_script('localStorage.setItem("dop_customer_access_token",'+json.dumps(peer)+');localStorage.setItem("dop-v43-group-shopping",'+json.dumps(json.dumps({'code':code,'mode':'group'}))+');')
  pg=c.new_page();pg.set_default_timeout(10000)
  stop=[]; flow={'hold':not ready}
  if not ready: pg.route(invite,lambda r:stop.append(r) if flow['hold'] else r.continue_())
  pg.goto(url,wait_until='domcontentloaded')
  expect(pg.get_by_role('heading',name='Red Bull',exact=True)).to_be_visible()
  return pg,stop,flow
 page,stop,flow=tab(False)
 mode=page.get_by_test_id('group-shopping-mode')
 btn=page.locator('.purchase-btn[data-act=buy]')
 expect(mode).to_have_text('Chưa thể thêm món vào nhóm')
 expect(btn).to_contain_text('Thêm vào giỏ nhóm')
 assert stop, 'restore request not held'
 writes=[]
 page.on('request',lambda r:writes.append(r.url) if r.method=='PUT' else None)
 btn.click()
 expect(page.locator('#toast')).to_contain_text('Chưa xác nhận được giỏ nhóm')
 assert not writes and not personal() and not own()
 while stop:stop.pop(0).fulfill(status=503,json={'message':'Fixture outage'})
 expect(mode).to_have_text('Chưa thể thêm món vào nhóm')
 btn.click()
 expect(page.locator('#toast')).to_contain_text('Chưa xác nhận được giỏ nhóm')
 assert not writes and not personal() and not own()
 flow['hold']=False
 while stop:stop.pop(0).fulfill(status=503,json={'message':'Fixture outage'})
 page.reload()
 expect(mode).to_have_text('Đang mua cho nhóm')
 with page.expect_response(lambda r:r.request.method=='PUT' and '/group-orders/' in r.url) as added:
  btn.click()
 assert added.value.ok and len(own())==1 and own()[0]['quantity']==1 and not personal()
 print('PASS: startup and 503 keep group selected without writes; recovery writes group exactly once',flush=True)
 page.context.close()

 page,_,_=tab(True)
 expect(page.get_by_test_id('group-shopping-mode')).to_have_text('Đang mua cho nhóm')
 pending=[]; writes=[]
 page.on('request',lambda r:writes.append(r.url) if r.method=='PUT' else None)
 page.route(invite,lambda r:pending.append(r))
 btn=page.locator('.purchase-btn[data-act=buy]')
 with page.expect_request(lambda r:'/invite/'+code in r.url):
  btn.click()
 assert pending, 'no verification queued'
 page.get_by_role('button',name='Mua cá nhân',exact=True).click()
 expect(page.get_by_test_id('group-shopping-mode')).to_have_count(0)
 for r in pending[:]:r.fulfill(json=api('/commerce/group-orders/invite/'+code,peer))
 expect(page.locator('#toast')).to_contain_text('Giỏ đang chọn đã thay đổi')
 assert not writes and own()[0]['quantity']==1 and not personal()
 page.unroute_all(behavior='ignoreErrors')
 with page.expect_response(lambda r:r.request.method=='PUT' and '/commerce/cart/' in r.url) as added:
  btn.click()
 assert added.value.ok and own()[0]['quantity']==1 and personal()[0][-1]==1
 print('PASS: a switch cancels the delayed group action; the next explicit personal add works',flush=True)
 b.close()
