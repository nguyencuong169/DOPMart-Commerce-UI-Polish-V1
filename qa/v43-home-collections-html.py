"""Compare homepage tour geometry and motion with the supplied DOP-Mart.htm."""
import os
from urllib.parse import urlparse
from playwright.sync_api import expect, sync_playwright
from v43_detail_fixtures import root, products, assets, shots

reference=os.environ["V43_HTML_REFERENCE"]
before=os.getenv("V43_OLD_URL")
for url in (reference,before):
    if url: assert urlparse(url).hostname in ("127.0.0.1","localhost","::1")
catalog=[]
for i,p in enumerate(products*3):
    sku=p["id"] if i<4 else "new-fixture-"+str(i)
    catalog.append(dict(p,id=sku,isNew=i<6,homeShelf=("new" if i<6 else "sale"),oldPrice=p["price"]+4000,
        units=[dict(u,oldPrice=u["price"]+4000) for u in p["units"]]))
for i in range(6):
    count=i%3+2
    catalog.append(dict(id="tour-combo-"+str(i),name=["Combo Sữa","Combo Giờ Nghỉ","Combo Cả Nhóm"][i%3],
        unit="Combo",category="combo",price=23000+i*1000,inventory={"availableQuantity":9},
        comboItems=[{"productId":p["id"],"qty":1} for p in products[:count]]))
cats=[{"id":"drinks","name":"Đồ uống"},{"id":"candy","name":"Kẹo"},{"id":"combo","name":"Combo"}]

probe="""(()=>{
 window.homeMotion=[];
 const native=Element.prototype.animate;
 Element.prototype.animate=function(frames,options){
   if(this.matches('.tour-row .shop-card'))
      homeMotion.push({frames,options});
   return native.call(this,frames,options);
 };
})();"""
measure="""stage=>{
 const track=stage.querySelector('.tour-window'),panel=track.querySelector('.tour-panel:not([hidden])');
 const row=panel.querySelector('.tour-row');
 const card=row.querySelector('.shop-card:not([inert])');
 const css=getComputedStyle(panel), rect=el=>el.getBoundingClientRect();
 const pack=card.querySelector('.shop-art'), art=rect(pack), group=card.querySelector('.ensemble');
 const floor=card.querySelector('.shade'), s=getComputedStyle(floor);
 return {shown:+css.getPropertyValue('--shown'),rows:+css.getPropertyValue('--rows')||1,
   width:rect(card).width,track:rect(track).width,art:art.height,
   combo:group?[rect(group).width,rect(group).height]:null,
   shade:[s.opacity,s.filter,s.transform,getComputedStyle(floor,'::after').content, s.height],
   shadowRatio:rect(floor).height/rect(floor.parentElement).height,
   reflection:!!card.querySelector('.pack-reflection'),
   headingClear:rect(stage.querySelector('.tour-heading')).top>=rect(document.querySelector('#topbar')).bottom-1,
   noX:document.documentElement.scrollWidth===innerWidth};
}"""
def configure(page):
    page.route("**/api/**",lambda r:r.fulfill(json={"/api/products":catalog,"/api/categories":cats}.get(urlparse(r.request.url).path,[])))
    page.route("**/uploads/**",lambda r:r.fulfill(path=assets/urlparse(r.request.url).path.lstrip("/"))
        if (assets/urlparse(r.request.url).path.lstrip("/")).is_file() else r.fulfill(status=404))
def stage(page, url, label):
    page.goto(url+("#trang-chu" if label=="html" else "/#trang-chu"),wait_until="domcontentloaded")
    tour=page.locator(".tour-stage")
    expect(tour.locator(".tour-row .shop-card").first).to_be_attached()
    page.evaluate("document.fonts.ready")
    tour.locator("[role=tab]").first.evaluate("el=>el.click()")
    expect(tour.locator("[role=tab]").first).to_have_attribute("aria-selected","true")
    page.wait_for_function("document.querySelector('#viewport').classList.contains('tour-pinned')")
    return tour

shots.mkdir(parents=True,exist_ok=True)
tabs=["new","deals","combo"]
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ["CHROME"],args=["--no-sandbox","--disable-dev-shm-usage"])
    for w,h in [(1440,900),(390,844),(320,568),(844,390),(1024,640)]:
        values={}
        for label,url in [("html",reference),("after",root)]+([("before",before)] if before and w in (1440,390) else []):
            p=browser.new_page(viewport={"width":w,"height":h},has_touch=w<900,reduced_motion="reduce")
            if label!="html":configure(p)
            errs=[]
            p.on("pageerror",lambda e:errs.append(str(e)))
            tour=stage(p,url,label)
            values[label]=[]
            for i,key in enumerate(tabs):
                tab=tour.locator("[role=tab]").nth(i)
                tab.evaluate("el=>el.click()")
                expect(tab).to_have_attribute("aria-selected","true")
                expect(tour.locator(".tour-panel:not([hidden])")).to_have_count(1)
                if label!="html":
                    tour.locator(".tour-panel:not([hidden]) .shop-card:not([inert])").first.evaluate(
                        """async el=>Promise.allSettled([...el.closest('.tour-row').querySelectorAll('img')].map(img=>img.decode()))""")
                p.mouse.move(0,0)
                values[label].append(tour.evaluate(measure))
                if w in (1440,390):
                    p.screenshot(path=str(shots/f"homepage-tour-{w}-{label}-{key}.png"),animations="disabled")
            assert not errs,errs
            p.close()
        for key,actual,ref in zip(tabs,values["after"],values["html"]):
            print(f"GEOMETRY {w}×{h} {key}: {actual['shown']}×{actual['rows']}; frame {actual['art']:.1f}px (HTML {ref['art']:.1f}px)",flush=True)
            assert actual["noX"] and actual["shown"]==ref["shown"] and actual["rows"]==ref["rows"]
            for k in ("width","track"):
                assert abs(actual[k]-ref[k])<=1.25,(key,k,actual,ref)
            # V43 reserves the shared toolbar on short landscape screens; the
            # HTML does not, so artwork fits the remaining height instead.
            compact_landscape=w<=960 and h<=500 and w>h
            if compact_landscape:
                assert 0<actual["art"]<=ref["art"] and actual["headingClear"],(key,actual,ref)
            else:
                assert abs(actual["art"]-ref["art"])<=1.25,(key,actual,ref)
                if key=="combo":
                    assert all(abs(a-b)<=1.25 for a,b in zip(actual["combo"],ref["combo"])),(actual,ref)
            assert actual["shade"][:4]==ref["shade"][:4],(key,actual,ref)
            assert abs(actual["shadowRatio"]-ref["shadowRatio"])<.025,(key,actual,ref)
        if w not in (1440,390):continue
        motion={}
        for label,url in [("html",reference),("after",root)]:
            p=browser.new_page(viewport={"width":w,"height":h},has_touch=w<900)
            if label=="after":configure(p)
            p.add_init_script(probe)
            tour=stage(p,url,label)
            for i,key in enumerate(tabs[1:],1):
                p.evaluate("homeMotion=[]")
                tour.locator("[role=tab]").nth(i).evaluate("el=>el.click()")
                expect(tour.locator("[role=tab]").nth(i)).to_have_attribute("aria-selected","true")
                p.wait_for_function("homeMotion.length>0")
                motion[label,key]=p.evaluate("homeMotion")
                if label=="after":
                    expect(tour.locator(".tour-title .ink-shape").first).to_be_attached()
                p.wait_for_timeout(550)
            if w==1440:
                p.evaluate("homeMotion=[]")
                old= tour.locator(".tour-panel:not([hidden]) .tour-row").evaluate("el=>el.style.transform")
                p.evaluate("window.scrollBy({top:400,behavior:'instant'})")
                p.wait_for_function("(old)=>document.querySelector('.tour-panel:not([hidden]) .tour-row').style.transform!==old",arg=old)
                assert p.evaluate("homeMotion")==[]
            p.close()
        for key in tabs[1:]:
            assert motion["after",key]==motion["html",key],motion
        print(f"PASS {w}×{h}: exact card timings on tabs; no extra desktop entry during row slide",flush=True)
    browser.close()
