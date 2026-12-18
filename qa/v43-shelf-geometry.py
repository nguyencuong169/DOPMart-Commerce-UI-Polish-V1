"""Measure size against the attached HTML, not against a copy of V43 CSS."""
import re
import os
from urllib.parse import urlparse
from playwright.sync_api import expect, sync_playwright
from v43_detail_fixtures import assets, products, root, shots

variants = [
    {**p, "id": f"shelf-geometry-{i}", "name": p["name"]}
    for i,p in enumerate(products * 3)
]
viewports = [(320,568),(390,844),(640,900),(800,1000),(568,320),(844,390),
             (1024,768),(1440,900),(2560,1304)]
reference = os.environ["V43_HTML_REFERENCE"]
old = os.environ.get("V43_OLD_URL")
for url in (reference,old):
    if url: assert urlparse(url).hostname in ("localhost","127.0.0.1","::1")

measure = """grid=>{
 const css=getComputedStyle(grid), card=grid.querySelector('.item');
 const box=el=>el.getBoundingClientRect();
 const g=box(grid), c=box(card), a=box(card.querySelector('.shop-art'));
 const title=box(card.querySelector('strong')), price=box(card.querySelector('.price-line'));
 const imageOnly=!!card.querySelector('.main-pack img') && title.height===0;
 const filter=box(document.querySelector('.shelf-heading .shop-filters'));
 const button=box(document.querySelector('.shelf-heading .shop-filters button'));
 const header=box(document.querySelector('#topbar'));
 return {
  cols:+css.getPropertyValue('--cols'),rows:+css.getPropertyValue('--rows'),
  x:g.left,y:g.top,gridWidth:g.width,
  cardWidth:c.width,cardHeight:c.height, artWidth:a.width,artHeight:a.height,
  captionGap:(imageOnly?price.top:title.top)-a.bottom,titleHidden:imageOnly,priceBottom:price.bottom,firstCardBottom:c.bottom,
  categoryBottom:filter.bottom,tapWidth:button.width,tapHeight:button.height,header:header.height,
  overflow:document.documentElement.scrollWidth-innerWidth
 };
}"""
def route_api(page):
    page.route(re.compile(r"/api/products(\?.*)?$"),lambda route:route.fulfill(json=variants))
    page.route("**/api/categories",lambda route:route.fulfill(json=[
        {"id":"drinks","name":"Đồ uống"},{"id":"candy","name":"Kẹo"}]))
    page.route("**/uploads/products/**",lambda route:route.fulfill(
        path=assets/urlparse(route.request.url).path.lstrip("/"),content_type="image/webp"))

shots.mkdir(parents=True,exist_ok=True)
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ["CHROME"],args=["--no-sandbox","--disable-dev-shm-usage"])
    for width,height in viewports:
        result={}
        for label,url in [("html",reference),("after",root)]+([("before",old)] if old and width in (390,1440) else []):
            page=browser.new_page(viewport={"width":width,"height":height},has_touch=width<900,reduced_motion="reduce")
            errors=[]
            page.on("pageerror",lambda event:errors.append(str(event)))
            if label!="html":route_api(page)
            page.goto(url+("#san-pham" if label=="html" else "/#san-pham"),wait_until="domcontentloaded")
            cards=page.locator(".shelf-grid .item")
            expect(cards.first).to_be_visible(timeout=12000)
            page.evaluate("document.fonts.ready")
            page.mouse.move(0,0)
            if width in (390,1440):
                cards.first.evaluate("""async card=>Promise.allSettled(
                     [...card.closest('.shelf-grid').querySelectorAll('.item')].slice(0,8)
                     .flatMap(card=>[...card.querySelectorAll('.main-pack img')]).map(img=>img.decode()))""")
                page.screenshot(path=str(shots/f"shelf-size-{width}-{label}.png"),animations="disabled")
            result[label]=page.locator(".shelf-grid").evaluate(measure)
            if label=="after":
                assert result[label]["titleHidden"],result
                expect(page.get_by_role("group",name="Loại sản phẩm")).to_have_attribute("data-orientation","horizontal")
                if width==390:
                    filters=page.locator(".shop-filters")
                    filters.get_by_role("button",name="Đồ uống",exact=True).click()
                    expect(filters.get_by_role("button",name="Đồ uống",exact=True)).to_have_attribute("aria-pressed","true")
                    expect(cards).to_have_count(9)
            assert not errors,errors
            page.close()
        a,r=result["after"],result["html"]
        if width>=1200 and height>=600 and width/height>1.1:
            assert (a["cols"],a["rows"])==(6 if width>=1600 else 5,2),result
            assert abs(a["cardWidth"]*a["cols"]-a["gridWidth"])<=1,result
            assert a["artHeight"] <= a["cardWidth"] + 1 and a["captionGap"]>0,result
        else:
            assert (a["cols"],a["rows"])==(r["cols"],r["rows"]),result
            for k in ("x","y","gridWidth","cardWidth","cardHeight","artWidth","artHeight","captionGap"):
                assert abs(a[k]-r[k])<=1,(width,height,k,result)
        assert a["overflow"]<=0 and a["tapWidth"]>=44 and a["tapHeight"]>=44,result
        assert a["priceBottom"]<=a["firstCardBottom"]+1,result
        assert a["categoryBottom"]<=a["y"]+2,result
        print(f"PASS {width}×{height}: {a['cols']}×{a['rows']}, card {a['cardWidth']:.1f}×{a['cardHeight']:.1f}px, image {a['artHeight']:.1f}px",flush=True)
    browser.close()
