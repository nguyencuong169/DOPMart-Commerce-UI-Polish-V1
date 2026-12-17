"""Browser regression: canonical and legacy packaging scales without changing DB paths."""
import copy
import os
import re
from urllib.parse import urlparse

from playwright.sync_api import expect, sync_playwright

from v43_detail_fixtures import assets, root, shots
from v43_seed_art_fixtures import payload, sql

ids = ('sku-00355', 'sku-00058', 'sku-00362', 'sku-13828', 'sku-07617')
rows = {r['id']: copy.deepcopy(r) for r in payload['/api/products'] if r['id'] in ids}
photos = [
    (ids[0], 'box.webp', 'Hộp 180ml', .76),
    (ids[1], 'box.webp', 'Hộp 180ml', .76),
    (ids[2], 'box.webp', 'Hộp 110ml', .60),
    (ids[3], 'packshot.webp', 'Lốc 4 hộp', .84),
    (ids[4], 'pack.webp', 'Lốc 6 lon', .92),
]
for sku, photo, unit, edge in photos:
    # Use the price for the represented sale unit, not the default cover price.
    seeded_unit=re.search(rf"'unit-[^']+',\s*'{sku}',\s*'{re.escape(unit)}',\s*\d+,\s*(\d+)",sql)
    assert seeded_unit, (sku,unit)
    rows[sku].update(imagePath=f'/uploads/products/{sku}/{photo}', unit=unit,price=int(seeded_unit[1]))
response = {'/api/products': list(rows.values()), '/api/categories': [{'id':'drinks','name':'Đồ uống'}]}

def sku_hash(s):
    h=2166136261
    for b in s.encode():
        h=((h^b)*16777619)&0xffffffff
    return 1000+h

def configure(p):
    p.route('**/api/**', lambda r:r.fulfill(json=response.get(urlparse(r.request.url).path,[])))
    p.route('**/uploads/**', lambda r:r.fulfill(path=assets/urlparse(r.request.url).path.lstrip('/')))

measure = """(img)=>{
  const win=img.closest('.ground-art-window').getBoundingClientRect(), r=img.getBoundingClientRect();
  const cvs=document.createElement('canvas'); const s=cvs.width=cvs.height=192;
  const ctx=cvs.getContext('2d'); ctx.drawImage(img,0,0,s,s);
  const a=ctx.getImageData(0,0,s,s).data; let minX=s,minY=s,maxX=0,maxY=0;
  for(let y=0;y<s;y++) for(let x=0;x<s;x++) if(a[(y*s+x)*4+3]>=12){
    minX=Math.min(minX,x);minY=Math.min(minY,y);maxX=Math.max(maxX,x+1);maxY=Math.max(maxY,y+1)
  }
  const w=(maxX-minX)*r.width/s,h=(maxY-minY)*r.height/s;
  return {edge:Math.max(w,h)/win.width, shape:(r.width/r.height)/(img.naturalWidth/img.naturalHeight)};
}"""

before=os.getenv('V43_OLD_URL')
if before: assert urlparse(before).hostname in ('localhost','127.0.0.1','::1')
shots.mkdir(parents=True,exist_ok=True)
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox'])
    for w,h in [(2048,1043),(1440,900),(390,844),(320,568)]:
        for label,url in [('after',root)]+([('before',before)] if before and w in (1440,390) else []):
            p=b.new_page(viewport={'width':w,'height':h},reduced_motion='reduce')
            configure(p)
            for sku,photo,unit,edge in photos:
                p.goto(f'{url}/#mon-db-{sku_hash(sku)}')
                img=p.locator('.detail-stage .ground-art-window img').first
                expect(img).to_have_attribute('src',re.compile(re.escape('/'+sku+'/'+photo)+r'$'))
                img.evaluate('img=>img.decode()')
                expect(img).not_to_have_class(re.compile('ground-raw'))
                actual=img.evaluate(measure)
                assert abs(actual['shape']-1)<.02,(w,sku,actual)
                if label=='after':
                    assert abs(actual['edge']-edge)<.023,(w,sku,actual,edge)
                print(f'{label} {w}px {sku}: {actual["edge"]:.3f}',flush=True)
                if sku in (ids[0],ids[2],ids[3],ids[4]) and w in (1440,390):
                    p.screenshot(path=str(shots/f'{sku}-{w}-{label}.png'),animations='disabled')
            p.close()
        p=b.new_page(viewport={'width':w,'height':h},reduced_motion='reduce')
        p.add_init_script("CanvasRenderingContext2D.prototype.getImageData=()=>{throw new DOMException('QA: pixel reads unavailable','SecurityError')}")
        configure(p)
        for sku,photo,unit,edge in photos:
            p.goto(f'{root}/#mon-db-{sku_hash(sku)}')
            img=p.locator('.detail-stage .ground-art-window img').first
            expect(img).to_be_visible()
            img.evaluate('img=>img.decode()')
            expect(img).to_have_class(re.compile('ground-raw'))
            span={ids[0]:186,ids[1]:187,ids[2]:172,ids[3]:172,ids[4]:172}[sku]
            scale=float(img.evaluate("i=>getComputedStyle(i).scale"))
            assert abs(scale-(edge*192/span))<.0001,(w,sku,scale)
            assert img.evaluate("i=>i.naturalWidth")>0
        p.close()
        print(f'PASS {w}x{h}: known assets keep calibrated fallback when pixels cannot be read',flush=True)
