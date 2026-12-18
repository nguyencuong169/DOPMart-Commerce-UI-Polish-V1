"""Compare real shelf WAAPI keyframes with the supplied DOP-Mart.htm."""
import re
import os
from urllib.parse import urlparse
from playwright.sync_api import expect,sync_playwright
from v43_detail_fixtures import root,assets,shots,row

shelf_art={
    "snacks":[("42276","Oishi tôm cay đặc biệt","packshot.webp"),("26078","Oishi bắp ngọt","packshot.webp"),
              ("12880","Oishi bí đỏ","packshot.webp"),("12255","Oishi tôm cay","packshot.webp"),
              ("26122","Oishi phô mai","packshot.webp"),("29031","Marine Boy King","packshot.webp"),
              ("23352","Poca bắp xóc bơ","packshot.webp"),("24908","Poca cua tảo biển","packshot.webp")],
    "candy":[("03188","Zoo Jelly","packshot.webp"),("27976","Boom đào","studio-product.webp"),
             ("27990","Boom dâu","studio-product.webp"),("27983","Boom nho","studio-product.webp")],
}
items=[]
for group,count in [("snacks",18),("candy",12)]:
    for i in range(count):
        sku,label,photo=shelf_art[group][i%len(shelf_art[group])]
        item=row(f"fixture-{group}-{i}",label,"Gói 40g",photo,12000+i*100,group)
        item["imagePath"]=f"/uploads/products/sku-{sku}/{photo}"
        items.append(item)
shots.mkdir(parents=True,exist_ok=True)
hook=r"""(()=>{
  window.effects=[];
  const native=Element.prototype.animate;
  Element.prototype.animate=function(frames,options){
    const a=native.call(this,frames,options);
    const card=this.closest('.shelf-grid .item');
    const type=this.matches('.item')?'exit':this.matches('.pair,.ensemble')?'art':
      this.matches('strong')?'title':this.matches('.price-line')?'price':'';
    if(card && type)effects.push({slot:[...card.parentElement.children].indexOf(card),type,options,frames});
    if(this.matches('.shelf>.shelf-links,.shelf>.pages'))
      effects.push({slot:-1,type:this.matches('.pages')?'pages':'heading',options,frames});
    return a;
  };
})()"""
def phase(records,key,fill):
    return [x for x in records if x['type']==key and x['options']['fill']==fill]
def attached_reference(browser,w,h):
    url=os.getenv('V43_HTML_REFERENCE')
    if not url:return None
    page=browser.new_page(viewport=dict(width=w,height=h))
    page.add_init_script(hook)
    page.goto(url+'#san-pham')
    page.wait_for_function("effects.filter(e=>e.type==='art').length>=8")
    entrance=page.evaluate("effects")
    page.evaluate("effects=[];document.querySelector('.shelf .item .shop-card-link').click()")
    page.wait_for_function("effects.filter(e=>e.type==='exit').length>=8")
    exit=page.evaluate("effects")
    page.close()
    return entrance,exit
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ["CHROME"],args=["--no-sandbox","--disable-dev-shm-usage"])
    for w,h,mode in [(1440,900,"no-preference"),(1920,1080,"no-preference"),(390,844,"no-preference"),(390,844,"reduce")]:
        columns=6 if w>=1600 else 5 if w>=1200 else 4
        reference=attached_reference(browser,w,h) if mode!="reduce" and columns==4 else None
        page=browser.new_page(viewport=dict(width=w,height=h),reduced_motion=mode,has_touch=w<800)
        page.add_init_script(hook)
        errors=[]
        page.on("pageerror",lambda e:errors.append(str(e)))
        page.route(re.compile(r"/api/products(\?.*)?$"),lambda r:r.fulfill(json=items))
        page.route("**/api/categories",lambda r:r.fulfill(json=[{"id":"snacks","name":"Snack"},{"id":"candy","name":"Kẹo"}]))
        page.route("**/uploads/products/**",lambda r:r.fulfill(path=assets/urlparse(r.request.url).path.lstrip("/"),content_type="image/webp"))
        page.goto(root+"/#san-pham")
        grid=page.locator(".shelf-grid")
        cards=grid.locator(".item")
        expect(cards).to_have_count(len(items))
        records=page.evaluate("effects")
        def entrances(records,total,filtering=False):
            if mode=="reduce":
                assert records==[],records
                return
            for key in ['art','title','price']:
                batch=phase(records,key,'backwards')
                assert len(batch)==total,(key,len(batch),total)
                if reference:
                    source=phase(reference[0],key,'backwards')
                    assert batch[:8]==source[:8],(key,batch[:8],source[:8])
            art=phase(records,'art','backwards')[:8]
            for i, record in enumerate(art):
                expected=(3-(i%columns)*3/(columns-1))*35+(80 if i>=columns else 0)
                assert abs(record['options']['delay']-expected)<.001,art
            assert all(x['options']['duration']==555 for x in art),art
            for key in ['heading','pages']:
                chrome=phase(records,key,'backwards')
                assert len(chrome)==(0 if filtering else 1),(key,chrome)
                if reference and not filtering: assert chrome==phase(reference[0],key,'backwards')
        entrances(records,len(items))
        page.wait_for_function("!document.querySelector('.shelf').getAnimations({subtree:true}).some(a=>a.id.startsWith('html-shelf-'))")
        page.evaluate("window.scrollTo({top:innerHeight,behavior:'instant'})")
        page.wait_for_function("scrollY>0")
        page.evaluate("window.scrollTo({top:0,behavior:'instant'})")
        assert page.evaluate("effects")==records
        page.evaluate("effects=[]")
        page.locator(".shop-filters").get_by_role("button",name="Snack",exact=True).click()
        expect(cards).to_have_count(18)
        entrances(page.evaluate("effects"),18,True)
        def depart(target,title):
            page.wait_for_function("!document.querySelector('.shelf').getAnimations({subtree:true}).some(a=>a.id.startsWith('html-shelf-'))")
            evidence=target.evaluate("""async element=>{
              window.effects=[];
              const old=document.querySelector('.screen.shelf');
              const stage=document.querySelector('#stage');
              const start=performance.now();
              element.click();
              const instant=stage.lastElementChild!==old;
              const held=old.isConnected;
              if(!instant)await new Promise(resolve=>{
                const ob=new MutationObserver(()=>{
                  if(stage.lastElementChild===old)return;
                  ob.disconnect();resolve();
                });
                ob.observe(stage,{childList:true});
              });
              return {records:effects,held,time:performance.now()-start};
            }""")
            if mode=="reduce":
                assert not evidence['records'],evidence
            else:
                out=phase(evidence["records"],'exit','forwards')
                assert evidence["held"] and evidence["time"]>=430 and len(out)>8,evidence
                for i, record in enumerate(out[:8]):
                    expected=(95 if i<columns else 0)+(3-(i%columns)*3/(columns-1))*34
                    assert abs(record['options']['delay']-expected)<.001,out[:8]
                for key in ['exit','heading','pages']:
                    if reference:
                        assert phase(evidence['records'],key,'forwards')[:8]==phase(reference[1],key,'forwards')[:8]
                assert all(x['frames'][-1]['transform']=='translateY(100vh)' for x in out),out[:8]
            expect(page.locator(title)).to_be_visible()
        depart(cards.first.locator(".shop-card-link"),".detail-stage")
        page.evaluate("effects=[]")
        page.locator(".return-list-heading").click()
        expect(cards).to_have_count(18)
        # Since 6046181 the catalog stays still on Back (the shared product flight lands instead),
        # so no card replays its entrance.
        back=page.evaluate("effects")
        assert not any(x['type'] in ('art','title','price') for x in back),back[:4]
        depart(page.locator("#topbar .brand"),".home-fold")
        assert not errors,errors
        print(f"PASS {w}×{h} {mode}: right-to-left fill, category, no scroll replay, back, exit to Detail and Home",flush=True)
        page.close()
    browser.close()
