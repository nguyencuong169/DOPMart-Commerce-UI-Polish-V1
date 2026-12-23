"""Check all 2/3/4-pack compositions against the supplied HTML, with actual API photos."""
import os
from urllib.parse import urlparse
from playwright.sync_api import expect,sync_playwright
from v43_detail_fixtures import root,assets,products,shots,row

reference=os.environ["V43_HTML_REFERENCE"]
before=os.getenv("V43_OLD_URL")
for url in (reference,before):
    if url: assert urlparse(url).hostname in ("127.0.0.1","localhost","::1")

milk,bull,short_milk,jelly=products
poca=row("sku-23352","Poca bắp xóc bơ","Gói 54g","packshot.webp",12500,"snacks")
snack=row("sku-12880","Oishi bí đỏ","Gói 68g","packshot.webp",11000,"snacks")
fallback=row("sku-fixture-alpha","Snack không có preset","Gói 40g","alpha.webp",8500,"snacks")
fallback["imagePath"]="/uploads/products/fixture/alpha.webp"
groups=[
    ("Nghỉ giữa giờ",[snack,bull]),
    ("Bữa xế văn phòng",[milk,jelly,poca]),
    ("Chia cùng team",[bull,fallback,short_milk,jelly]),
    ("Trà chiều",[milk,bull]),
    ("Giòn vị chanh",[poca,jelly]),
    ("Hẹn cuối giờ",[bull,poca,milk]),
]
catalog=[{**p,"homeShelf":"new"} for p in [*products,poca,snack,fallback]]
for i,(name,items) in enumerate(groups):
    catalog.append(dict(id="combo-shape-"+str(i),name=name,unit="Combo",category="combo",price=18000+5000*i,
        inventory={"availableQuantity":8},comboItems=[{"productId":p["id"],"qty":1} for p in items]))
cats=[{"id":k,"name":n} for k,n in [('drinks','Đồ uống'),('candy','Kẹo'),('snacks','Snack'),('combo','Combo')]]

probe="""(()=>{
 window.comboMotion=[];
 const native=Element.prototype.animate;
 Element.prototype.animate=function(frames,options){
   const a=native.call(this,frames,options);
   if(this.matches('.combo-grid .shop-art,.tour-panel .shop-card'))
     comboMotion.push({options,frames});
   return a;
 };
})()"""
measure="""group=>{
 const groupBox=group.getBoundingClientRect(), parts=[...group.querySelectorAll(':scope > .pack')];
 const box=part=>part.getBoundingClientRect();
 const percent=(value,scale)=>100*value/scale;
 const rows=parts.map(p=>{
    const r=box(p), css=getComputedStyle(p), img=p.querySelector('img');
    return {left:percent(r.left-groupBox.left,groupBox.width),right:percent(groupBox.right-r.right,groupBox.width),
      base:percent(groupBox.bottom-r.bottom,groupBox.height),z:+css.zIndex,
      ratio:r.width/r.height,cssRatio:parseFloat(css.getPropertyValue('--art-ratio')),
      drawRatio:img?img.getBoundingClientRect().width/img.getBoundingClientRect().height:null,
      natural:img?img.naturalWidth/img.naturalHeight:null,
      echo:!!p.querySelector('.pack-reflection'),src:img?.currentSrc};
 });
 const shade=group.querySelector('.shade');
 const filter=getComputedStyle(shade,'::after').content;
 return {parts:rows,shadow:filter,art:groupBox.height,track:groupBox.width};
}"""
expected=[
    # Each tuple is the anchored edge (or centre), reference percentage from
    # the ensemble edge, sole elevation, and front/back layer.
    [("right",39,0,2),("left",54,11,1)],
    [("right",51,0,2),("center",50,19,1),("left",51,0,2)],
    [("right",49,0,2),("left",23,25,1),("left",42,0,2),("right",2,14,1)],
]

def configure(page):
    page.route("**/api/**",lambda r:r.fulfill(json={"/api/products":catalog,"/api/categories":cats}.get(urlparse(r.request.url).path,[])))
    def artwork(req):
        path=urlparse(req.request.url).path
        f=assets/path.lstrip("/")
        if "fixture/alpha" in path:f=assets/"uploads/products/sku-03188/packshot.webp"
        req.fulfill(path=f) if f.is_file() else req.fulfill(status=404)
    page.route("**/uploads/**",artwork)

def scene(page,url,kind,source):
    delim="#" if source=="html" else "/#"
    page.goto(url+delim+("trang-chu" if kind=="home" else "combo"),wait_until="domcontentloaded")
    if kind=="home":
        tab=page.locator("#tour-tab-4")
        panel=page.locator("#tour-panel-4")
        expect(panel.locator(".ensemble").first).to_be_attached()
        tab.evaluate("el=>el.click()")
        expect(tab).to_have_attribute("aria-selected","true")
    else:
        panel=page.locator(".combo-grid")
    expect(panel.locator(".ensemble").first).to_be_visible()
    return panel

shots.mkdir(parents=True,exist_ok=True)
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ["CHROME"],args=["--no-sandbox","--disable-dev-shm-usage"])
    for w,h in [(1440,900),(390,844),(320,568),(844,390)]:
        for kind in ["home","catalog"]:
            sources=[("html",reference),("after",root)]+([("before",before)] if before and w in (1440,390) and kind=="home" else [])
            for label,url in sources:
                p=browser.new_page(viewport={"width":w,"height":h},has_touch=w<900,reduced_motion="reduce")
                if label!="html":configure(p)
                panel=scene(p,url,kind,label)
                p.evaluate("document.fonts.ready")
                data=[]
                for i,slots in enumerate(expected):
                    group=panel.locator(".ensemble").nth(i)
                    expect(group.locator(":scope > .pack")).to_have_count(len(slots))
                    if label!="html":
                        group.evaluate("el=>Promise.allSettled([...el.querySelectorAll('img')].map(i=>i.decode()))")
                    data.append(group.evaluate(measure))
                    if label=="before":continue
                    for part,(edge,point,height,z) in zip(data[-1]["parts"],slots):
                        resolved=(part["left"]+100-part["right"])/2 if edge=="center" else part[edge]
                        if label=="html":
                            assert abs(resolved-point)<.9 and abs(part["base"]-height)<.9 and part["z"]==z,(w,kind,label,i,part,slots)
                        if label=="after":
                            assert min(part["left"],part["right"],part["base"])>-1,(w,kind,i,part)
                            assert part["left"]+part["right"]<90,(w,kind,i,part)
                            assert abs(part["ratio"]-part["cssRatio"])<.025,(w,kind,i,part)
                            assert "/uploads/products/" in part["src"] and abs(part["natural"]-part["drawRatio"])<.04,(w,kind,i,part)
                    if label=="after":
                        parts=data[-1]["parts"]
                        centers=[(part["left"]+100-part["right"])/2 for part in parts]
                        assert centers[0]<50<centers[1],(w,kind,i,centers)
                        if len(parts)==3:assert abs(centers[2]-50)<1
                        if len(parts)==4:assert centers[2]<50<centers[3]
                        if len(parts)>=3:assert min(parts[0]["base"],parts[1]["base"])>max(part["base"] for part in parts[2:])
                    assert data[-1]["shadow"]=="none"
                p.mouse.move(0,0)
                if w in (1440,390) and kind=="home":
                    p.screenshot(path=str(shots/f"combo-composition-{w}-{label}.png"),animations="disabled")
                if label=="after" and w==1440:
                    p.emulate_media(reduced_motion="no-preference")
                    card=panel.locator(".shop-card").first
                    card.locator(".shop-card-link").hover()
                    expect(card.locator(".ensemble")).to_have_css("scale","1")
                    expect(card.locator(".ensemble > .pack").nth(0)).to_have_css("translate","none")
                    expect(card.locator(".ensemble > .pack").nth(1)).to_have_css("translate","none")
                p.close()
            print(f"PASS {w}×{h} {kind}: all 2/3/4 slots, pack aspect, contact shadow",flush=True)
        samples={}
        for label,url in [("html",reference),("after",root)]:
            p=browser.new_page(viewport={"width":w,"height":h},has_touch=w<900)
            if label=="after":configure(p)
            p.add_init_script(probe)
            scene(p,url,"catalog",label)
            p.wait_for_function("comboMotion.length>=2")
            samples[label]=p.evaluate("comboMotion.slice(0,2)")
            p.close()
        assert samples["html"]==samples["after"],samples
        print(f"PASS {w}×{h}: combo catalog entry matches HTML",flush=True)
    browser.close()
