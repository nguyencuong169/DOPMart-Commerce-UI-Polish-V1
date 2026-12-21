import os,re
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright,expect
# Run against disposable seed data via standalone V1:5181, V3:5183 and V43:5185 previews.
db=urlsplit(os.environ["DATABASE_URL"])
assert db.hostname == "127.0.0.1" and db.path.startswith("/dopmart_qa_")
r=Path(os.environ['PREVIEW'])
with sync_playwright() as w:
 b=w.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox','--disable-dev-shm-usage'])
 for w in (390,1440):
  p=b.new_page(viewport={'width':w,'height':900},has_touch=w<600,reduced_motion='reduce')
  p.goto('http://127.0.0.1:5181/products')
  grid=p.locator('#catalog-results')
  expect(grid.locator('.commerce-combo-card').first).to_be_visible()
  measurements=grid.locator('.commerce-product-card').evaluate_all("""cards=>cards.slice(0,5).map(card=>{
   const r=card.getBoundingClientRect(), a=card.querySelector('.product-media').getBoundingClientRect();
   return {kind:card.classList.contains('commerce-combo-card')?'combo':'single',row:Math.round(r.top),artY:Math.round(a.top-r.top),height:Math.round(a.height)};
  })""")
  print('row metrics',w,measurements,flush=True)
  groups={}
  for card in measurements: groups.setdefault(card['row'],[]).append(card)
  for row in groups.values():
   if len({c['kind'] for c in row})==2:
    assert max(c['artY'] for c in row)-min(c['artY'] for c in row)<=2,row
    assert max(c['height'] for c in row)-min(c['height'] for c in row)<=2,row
  p.goto('http://127.0.0.1:5181/products?category=combo')
  combo=p.locator('.commerce-combo-card').filter(has_text=re.compile('Tỉnh Táo Đầu Ca')).first
  expect(combo).to_be_visible()
  assert combo.locator('.commerce-units-tag--contents').count()==0
  images=combo.locator('.commerce223-combo-slot img')
  expect(images).to_have_count(3)
  assert len(set(images.evaluate_all("imgs=>imgs.map(i=>i.getAttribute('src'))")))==2
  art=images.evaluate_all("""imgs=>imgs.map(i=>({src:i.getAttribute('src'),w:i.getBoundingClientRect().width,h:i.getBoundingClientRect().height}))""")
  twins=[i for i in art if sum(f['src']==i['src'] for f in art)>1]
  assert len(twins)==2 and abs(twins[0]['w']-twins[1]['w'])<2 and abs(twins[0]['h']-twins[1]['h'])<2, twins
  p.goto('http://127.0.0.1:5183/products?q=tỉnh%20táo%20đầu%20ca')
  combo=p.locator('.commerce-combo-card').filter(has_text=re.compile('Tỉnh Táo Đầu Ca')).first
  expect(combo).to_be_visible()
  expect(combo.locator('.commerce223-combo-slot img')).to_have_count(3)
  assert len(set(combo.locator('.commerce223-combo-slot img').evaluate_all("imgs=>imgs.map(i=>i.getAttribute('src'))")))==2
  assert combo.locator('.commerce-units-tag--contents').count()==0
  p.goto('http://127.0.0.1:5183/')
  stage=p.locator('.v2-stage-card[data-kind="combo"]').filter(has=p.get_by_role('link',name=re.compile('Xem.*Tỉnh Táo Đầu Ca'))).first
  expect(stage).to_be_visible()
  expect(stage.locator('.v2-card-slot img')).to_have_count(3)
  assert len(set(stage.locator('.v2-card-slot img').evaluate_all("imgs=>imgs.map(i=>i.getAttribute('src'))")))==2
  assert stage.locator('.v2-card-title-group > p').count()==0
  p.goto('http://127.0.0.1:5185/#combo')
  combo=p.locator('.combo-grid .shop-card').filter(has_text=re.compile('Tỉnh Táo Đầu Ca')).first
  expect(combo).to_be_visible()
  expect(combo.locator('.ensemble .ground-pack img')).to_have_count(3)
  assert len(set(combo.locator('.ensemble .ground-pack img').evaluate_all("imgs=>imgs.map(i=>i.getAttribute('src'))")))==2
  assert combo.locator('.combo-parts').count()==0
  print('PASS real repeated packs V1 V3 V43',w,flush=True)
  p.close()
 b.close()
