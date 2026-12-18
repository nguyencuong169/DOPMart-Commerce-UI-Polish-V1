"""Verify catalog hold notices stay outside the fixed filters with real packshot assets."""
import os
import re
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import expect,sync_playwright
from v43_detail_fixtures import products,row,assets,root
shots=Path(os.getenv('V43_CLOUD_SHOTS','/tmp/dop-v43-held-cloud'))
shots.mkdir(parents=True,exist_ok=True)
milk={**products[0], 'inventory':{'quantity':5,'availableQuantity':0}}
xyl=row('sku-00334','Xylitol việt quất','Hũ 55.1g','studio-product.webp',27400,'candy')
xyl['inventory']={'quantity':5,'availableQuantity':0}
data=[milk,xyl,*products[1:]] + [{**products[1],'id':f'fixture-{i}','name':f'Món thử {i}'} for i in range(16)]
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--no-zygote'])
 for width,height in [(320,568),(390,844),(844,390),(1366,768),(1440,900),(1920,1080)]:
  page=b.new_page(viewport={'width':width,'height':height},has_touch=width<=844,reduced_motion='reduce')
  page.route('**/api/**',lambda r:r.fulfill(json=data if '/products' in r.request.url else [{'id':'drinks','name':'Đồ uống'},{'id':'candy','name':'Kẹo'}] if '/categories' in r.request.url else []))
  page.route('**/uploads/**',lambda r:r.fulfill(path=assets/urlparse(r.request.url).path.lstrip('/')))
  page.goto(root+'/#san-pham')
  expect(page.locator('.stock-cloud')).to_have_count(2,timeout=10000)
  named_cards=page.locator('.shelf-grid .shop-card-link').filter(has=page.locator('.main-pack img'))
  assert named_cards.count()>=5
  assert not named_cards.locator('strong:visible').count()
  expect(page.get_by_role('button',name=re.compile(r'^Red Bull,'))).to_have_count(1)
  page.evaluate("""async()=>{await document.fonts.ready;await Promise.all([...document.querySelectorAll('.shelf-grid img')].map(i=>i.decode().catch(()=>{})));await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));}""")
  boxes=page.locator('.stock-cloud').evaluate_all("""nodes=>nodes.map(n=>{
   const bar=document.querySelector('.shelf-links').getBoundingClientRect();
   const roof=n.querySelector('path:nth-of-type(3)').getBoundingClientRect();
   const copy=n.querySelector('.status-copy').getBoundingClientRect();
   return {name:n.innerText,roof:roof.top,copy:copy.toJSON(),bottom:roof.bottom,left:roof.left,right:roof.right,bar:bar.bottom,clearance:Number((roof.top-bar.bottom).toFixed(1))};})""")
  assert all(box['clearance']>=1 and 0<=box['left']<box['right']<=width for box in boxes),boxes
  assert boxes[0]['right']<boxes[1]['left'],boxes
  assert all('đang bị giữ chỗ' in box['name'] and box['copy']['top']>box['bar'] and box['copy']['bottom']<box['bottom'] and box['left']<box['copy']['left']<box['copy']['right']<box['right'] for box in boxes),boxes
  heading=page.locator('.stock-cloud .status-heading').first
  assert heading.evaluate("e=>getComputedStyle(e,'::before').animationName")=='none'
  if width==390:
   page.emulate_media(reduced_motion='no-preference')
   assert heading.evaluate("e=>getComputedStyle(e,'::before').animationIterationCount")=='1'
   assert page.locator('.stock-cloud .status-copy').first.evaluate("e=>getComputedStyle(e).animationName")=='none'
   page.emulate_media(reduced_motion='reduce')
  if width in (390,1440):
   crop={'x':0,'y':0,'width':width,'height':520} if width==1440 else None
   page.screenshot(path=str(shots/f'v43-held-cloud-{width}.png'),animations='disabled',clip=crop)
  if width==390:
   # Broken artwork must not turn an otherwise available tile into an unlabeled icon.
   page.route('**/sku-04990/can.webp',lambda r:r.fulfill(status=404,body='Fixture: missing artwork'))
   page.reload()
   red_bull=page.get_by_role('button',name=re.compile(r'^Red Bull,'))
   expect(red_bull.locator('.main-pack .api-pack-empty')).to_be_visible()
   expect(red_bull.locator('strong')).to_have_text('Red Bull')
   expect(red_bull.locator('strong')).to_be_visible()
  print(f'PASS {width}×{height}: no duplicate text labels; complete held notices under the fixed filters',flush=True)
  page.close()
