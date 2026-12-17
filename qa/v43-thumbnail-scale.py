"""Check compact V43 photos, including the narrow viewport and 4-item combos."""
import json, os, re
from pathlib import Path
from urllib.parse import urlparse

from playwright.sync_api import expect, sync_playwright
from v43_detail_fixtures import assets, products, root, shots

combo={'id':'qa-thumb-combo','name':'Combo Đồng Bộ','unit':'Combo','category':'combo','price':41000,
       'inventory':{'availableQuantity':4},'comboItems':[{'productId':p['id'],'qty':1} for p in products]}
categories=[{'id':'drinks','name':'Đồ uống'},{'id':'candy','name':'Kẹo'},{'id':'combo','name':'Combo'}]
data={'/api/products':[*products,combo],'/api/categories':categories}
measure = """i=>{
    const r=i.getBoundingClientRect(), c=document.createElement('canvas'), s=c.width=c.height=120, ctx=c.getContext('2d');
    ctx.drawImage(i,0,0,s,s);const d=ctx.getImageData(0,0,s,s).data;
    let a=s,b=-1;for(let y=0;y<s;y++)for(let x=0;x<s;x++)if(d[(y*s+x)*4+3]>=12){a=Math.min(a,y);b=Math.max(b,y);}
    const h=getComputedStyle(i).objectFit==='contain'?Math.min(r.height,r.width*i.naturalHeight/i.naturalWidth):r.height;
    const slot=i.closest('.item-photo-slot')?.getBoundingClientRect(), photo=i.closest('.photo').getBoundingClientRect();
    return {inkPx:(b-a+1)*h/s,slot:slot?.width,photo:photo.width,ratio:(r.width/r.height)/(i.naturalWidth/i.naturalHeight),
      heightRatio:slot?(b-a+1)*h/s/slot.width:null,
      bottom:r.top+(b+1)*h/s,boxBottom:slot?.bottom||photo.bottom};
}"""

def load(page, url, term):
    page.goto(url+'/#san-pham')
    page.locator('#topbar [data-act=find]:visible').click()
    d=page.locator('#drawer[open]')
    d.get_by_role('searchbox').fill(term)
    return d

before=os.environ.get('V43_OLD_URL')
if before: assert urlparse(before).hostname in ('localhost','127.0.0.1','::1')
shots.mkdir(parents=True,exist_ok=True)
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox'])
    for w,h in [(1440,900),(390,844),(320,568)]:
        for tag,url in [('after',root)]+([('before',before)] if before and w in (1440,390) else []):
            p=b.new_page(viewport={'width':w,'height':h},reduced_motion='reduce')
            p.route('**/api/**',lambda r:r.fulfill(json=data.get(urlparse(r.request.url).path,[])))
            p.route('**/uploads/**',lambda r:r.fulfill(path=assets/urlparse(r.request.url).path.lstrip('/')))
            d=load(p,url,'TH true Milk')
            expect(d.locator('#results .row').filter(has_text='TH true MILK ít đường')).to_have_count(2)
            values=[]
            for sku,edge in [('sku-00355',.76*1.18),('sku-00362',.6*1.18)]:
                im=d.locator(f'#results img[src*="{sku}/"]').first
                expect(im).to_be_visible()
                im.evaluate('i=>i.decode()')
                if tag=='after':
                    expect(im).not_to_have_class(re.compile('ground-raw'))
                info=im.evaluate(measure);values.append(info)
                if tag=='after':
                    assert abs(info['ratio']-1)<.025,(w,sku,info)
                    assert abs(info['heightRatio']-edge)<.04,(w,sku,info,edge)
                    assert info['bottom']<=info['boxBottom']+1.25,(w,sku,info)
            if tag=='after':
                assert values[0]['inkPx']>values[1]['inkPx']*1.20,(w,values)
                add=d.locator('#results button.btnadd').first
                assert add.bounding_box()['width']>=44
                assert p.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
            print(f'{tag} {w}px: '+json.dumps(values),flush=True)
            if w!=320:p.screenshot(path=str(shots/f'thumbnail-search-{w}-{tag}.png'),animations='disabled')
            if tag=='after':
                d.get_by_role('searchbox').fill('Combo Đồng Bộ')
                art=d.locator('#results .combo-photo img')
                expect(art).to_have_count(4)
                for i in range(4):
                    im=art.nth(i)
                    expect(im).to_be_visible()
                    im.evaluate('i=>i.decode()')
                    assert im.evaluate('i=>i.naturalWidth>0')
                assert d.evaluate('e=>e.scrollWidth<=e.clientWidth+1')
                if w!=320:p.screenshot(path=str(shots/f'thumbnail-combo-{w}-after.png'),animations='disabled')
            p.close()
