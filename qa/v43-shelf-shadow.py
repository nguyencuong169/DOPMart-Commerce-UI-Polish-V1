"""Shelf shadow: a short contact + ambient shadow centred on the measured foot (replaced the HTML's long left band)."""
import re
import os
from urllib.parse import urlparse
from playwright.sync_api import expect, sync_playwright
from v43_detail_fixtures import root, products, assets, shots

reference=os.environ["V43_HTML_REFERENCE"]
before=os.getenv("V43_OLD_URL")
for url in (reference,before):
    if url: assert urlparse(url).hostname in ("localhost","127.0.0.1","::1")
measure="""card=>{
 const shade=card.querySelector('.pair>.shade'),pair=shade.parentElement;
 const css=getComputedStyle(shade),style=getComputedStyle(pair);
 const anchorX=shade.offsetLeft+shade.offsetWidth*.5;
 const anchorY=shade.offsetTop+shade.offsetHeight*.5;
 const pack=card.querySelector('.ground-pack');
 return {paint:css.backgroundImage,filter:css.filter,transform:css.transform,
  height:shade.offsetHeight/pair.offsetHeight,span:shade.offsetWidth/pair.offsetWidth,
  after:getComputedStyle(shade,'::after').content,
  footX:pack?Math.abs(anchorX-pair.offsetWidth/2-(parseFloat(style.getPropertyValue('--floor-x'))/100-.5)*pack.offsetWidth):null,
  footY:pack?Math.abs(anchorY-pair.offsetHeight*parseFloat(style.getPropertyValue('--floor-y'))/100):null,
  echo:!!card.querySelector('.pack-reflection'),
  floorWidth:parseFloat(style.getPropertyValue('--floor-width'))
 };
}"""
shots.mkdir(parents=True,exist_ok=True)
catalog=[*products,*[{**p,"id":f"shelf-shadow-{i}","name":"Thử "+p["name"]} for i,p in enumerate(products*2)]]
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ["CHROME"],args=["--no-sandbox","--disable-dev-shm-usage"])
    for w,h in ((1440,900),(390,844),(320,568)):
        data={}
        for label,url in [("html",reference),("after",root)]+([("before",before)] if before and w!=320 else []):
            p=browser.new_page(viewport={"width":w,"height":h},has_touch=w<800,reduced_motion="reduce")
            if label!="html":
                p.route(re.compile(r"/api/products(\?.*)?$"),lambda r:r.fulfill(json=catalog))
                p.route("**/api/categories",lambda r:r.fulfill(json=[{"id":"drinks","name":"Đồ uống"},{"id":"candy","name":"Kẹo"}]))
                p.route("**/uploads/products/**",lambda r:r.fulfill(path=assets/urlparse(r.request.url).path.lstrip("/")))
            p.goto(url+("#san-pham" if label=="html" else "/#san-pham"),wait_until="domcontentloaded")
            cards=p.locator(".shelf-grid .item")
            expect(cards.first).to_be_visible()
            p.evaluate("document.fonts.ready")
            data[label]=[]
            for n in range(4):
                card=cards.nth(n)
                if label!="html":
                    card.locator(".ground-art-window img").first.evaluate("img=>img.decode()")
                    # Cards dropped the mirror reflection (0d0aec9); only the detail stage keeps it.
                    expect(card.locator(".pack-reflection")).to_have_count(0)
                    # The reflection used to appear only after the foot was measured; wait for that measurement instead.
                    card.evaluate("""c=>new Promise(done=>{let last='',same=0;const t=setInterval(()=>{
                      const v=getComputedStyle(c.querySelector('.pair')).getPropertyValue('--floor-width')+'|'+c.querySelector('.pair>.shade').offsetWidth;
                      same=v===last?same+1:0;last=v;if(same>=3){clearInterval(t);done()}},50)})""")
                data[label].append(card.evaluate(measure))
            if w!=320:p.screenshot(path=str(shots/f"shelf-shadow-{w}-{label}.png"),animations="disabled")
            if label=="after" and w>=800:
                p.emulate_media(reduced_motion="no-preference")
                card=cards.first
                card.locator(".shop-card-link").hover()
                expect(card.locator(".shade")).to_have_css("scale","1.12 1.1")
                p.mouse.move(0,0)
                expect(card.locator(".shade")).to_have_css("scale","none")
            p.close()
        for a in data["after"]:
            # Two layers (dark contact + light ambient), no rotation, light blur.
            assert a["paint"].count("radial-gradient")==2 and a["transform"]=="none" and a["filter"]=="blur(2px)",a
            # Width follows the measured foot: clamp(85%, 36% + floor * 150%, 150%) of the pair.
            expected_span=min(1.5,max(.85,.36+a["floorWidth"]*1.5))
            assert abs(a["height"]-.15)<.014 and abs(a["span"]-expected_span)<.03,(a,expected_span)
            assert a["after"]=="none" and not a["echo"],a
            # Core sits just below the foot (in front of the pack), never more than ~10px off.
            assert a["footX"]<2 and a["footY"]<11,a
        print(f"PASS {w}×{h}: short two-layer shadow under the API image foot",flush=True)
    browser.close()
