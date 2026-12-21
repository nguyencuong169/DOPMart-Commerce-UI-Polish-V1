"""Compare the V3 catalog's short-desktop layout with an unmodified build."""
import os
import re
from pathlib import Path
from playwright.sync_api import expect, sync_playwright

assert os.environ.get("DOP_STOREFRONT_DESIGN_FIXTURE") == "1"
assert re.fullmatch(r"postgresql://[^@]+@127\.0\.0\.1:\d+/dopmart_qa_[a-z_0-9]+", os.environ["DATABASE_URL"])
before="http://127.0.0.1:15173"
after="http://127.0.0.1:5178"
shots=Path(os.environ.get("DOP_V3_SHORT_SHOTS","/tmp/dop-v3-short-shots"))
shots.mkdir(parents=True,exist_ok=True)

def capture(page,name):
    page.evaluate("""async()=>{
      await document.fonts.ready;
      const images=[...document.images].filter(i=>i.getBoundingClientRect().top<innerHeight+130);
      images.forEach(i=>i.loading='eager');
      await Promise.race([Promise.allSettled(images.map(i=>i.decode())),new Promise(r=>setTimeout(r,2000))]);
    }""")
    page.screenshot(path=shots/f"{name}.jpg",quality=92,animations="disabled")

def read(page,base,route):
    page.goto(base+route,wait_until="domcontentloaded")
    expect(page.locator("html")).to_have_attribute("data-storefront-design","v3")
    expect(page.locator(".v2-catalog-stage")).to_be_visible()
    expect(page.locator("#catalog-results .commerce-product-card").first).to_be_visible()
    return page.evaluate("""async()=>{await document.fonts.ready;
      const $=s=>document.querySelector(s),
      rect=s=>$(s).getBoundingClientRect(),
      crop=s=>[Math.round(rect(s).width),Math.round(rect(s).height)],
      style=s=>{const c=getComputedStyle($(s));return [c.fontSize,c.fontWeight,c.lineHeight,c.color];};
      return {
        hero:Math.round(rect('.v2-catalog-stage').height),
        heroBottom:Math.round(rect('.v2-catalog-stage').bottom),
        rail:Math.round(rect('.v3-catalog-rail').top),
        railHeight:Math.round(rect('.v3-catalog-rail').height),
        toolbar:crop('.v3-catalog-actions'),
        heading:style('#v2-catalog-title'),
        title:style('#catalog-results .product-title'),
        photo:crop('#catalog-results .product-media'),
        nameTop:Math.round(rect('#catalog-results .product-title').top),
        nameBottom:Math.round(rect('#catalog-results .product-title').bottom),
        priceTop:Math.round(rect('#catalog-results .price-now').top),
        priceBottom:Math.round(rect('#catalog-results .price-now').bottom),
        overflow:document.documentElement.scrollWidth>document.documentElement.clientWidth+1,
      }; }""")

with sync_playwright() as pw:
    chrome=pw.chromium.launch(executable_path=os.environ["CHROME"],
        args=["--no-sandbox","--disable-dev-shm-usage","--disable-gpu"])
    for w,h,compact in ((1366,768,True),(1440,800,True),(1024,768,True),(1440,900,False),(390,844,False),(320,740,False)):
        p=chrome.new_page(viewport={"width":w,"height":h},has_touch=w<600,reduced_motion="reduce")
        errors=[]
        p.on("pageerror",lambda err:errors.append(str(err)))
        route="/products?ui=v3&category=snacks"
        old=read(p,before,route)
        if (w,h) in ((1366,768),(1440,900),(390,844)):capture(p,f"before-{w}")
        new=read(p,after,route)
        if (w,h) in ((1366,768),(1440,900),(390,844)):capture(p,f"after-{w}")
        assert not old["overflow"] and not new["overflow"],(w,h,old,new)
        assert abs(new["rail"]-new["heroBottom"])<=1,new
        if compact:
            assert 70<=old["hero"]-new["hero"]<=180,(w,h,old,new)
            assert new["nameTop"]<old["nameTop"] and new["priceTop"]<old["priceTop"], (old,new)
        else:
            assert old==new,(w,h,old,new)
        for unchanged in ("heading","title","photo","toolbar","railHeight"):
            assert new[unchanged]==old[unchanged],(unchanged,old,new)
        if compact:
            filter_btn=p.locator(".v3-catalog-actions .v2-catalog-filter-toggle")
            filter_btn.click()
            expect(p.get_by_role("dialog",name="Bộ lọc")).to_be_visible()
            p.keyboard.press("Escape")
            expect(filter_btn).to_be_focused()
            p.evaluate("scrollBy(0,650)")
            p.wait_for_function("""()=>Math.abs(document.querySelector('.v3-catalog-rail').getBoundingClientRect().top-document.querySelector('.site-header').getBoundingClientRect().bottom)<2""")
        assert not errors,errors
        print(f"{w}x{h}: hero {old['hero']}→{new['hero']}; first name y={old['nameTop']}→{new['nameTop']}; price y={old['priceTop']}→{new['priceTop']}")
        p.close()
    p=chrome.new_page(viewport={"width":1366,"height":768},reduced_motion="reduce")
    old=read(p,before,"/products?ui=v3&category=combo")
    new=read(p,after,"/products?ui=v3&category=combo")
    assert old==new,(old,new)
    p.goto(after+"/products?ui=v3&q=Trà+sữa+cho+cả+nhóm+vào+chiều+thứ+Sáu",wait_until="domcontentloaded")
    title=p.locator("#v2-catalog-title")
    expect(title).to_contain_text("Trà sữa")
    assert title.evaluate("""e=>{const r=document.createRange();r.selectNodeContents(e);
      const hero=e.closest('.v2-catalog-stage').getBoundingClientRect();
      return [...r.getClientRects()].every(b=>b.top>=hero.top&&b.bottom<=hero.bottom&&b.left>=0&&b.right<=document.documentElement.clientWidth);}""")
    print("Combo hero unchanged; long search title fits")
