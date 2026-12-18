"""Check the shelf add-to-cart icon against DOP-Mart.htm and use both controls."""
import os
import re
from urllib.parse import urlparse
from playwright.sync_api import expect, sync_playwright
from v43_detail_fixtures import root, assets, products, shots

reference=os.environ["V43_HTML_REFERENCE"]
before=os.getenv("V43_OLD_URL")
for url in (reference,before):
    if url: assert urlparse(url).hostname in ("localhost","127.0.0.1","::1")
shots.mkdir(parents=True,exist_ok=True)
measure="""button=>{
 const icon=button.querySelector('svg'),use=icon.querySelector('use'),box=button.getBoundingClientRect();
 return {shape:use.getAttribute('href'),path:document.querySelector(use.getAttribute('href')+' path').getAttribute('d'),
  iconWidth:icon.getBoundingClientRect().width,width:box.width,height:box.height,
  decoration:getComputedStyle(button,'::before').content}
}"""
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ["CHROME"],args=["--no-sandbox","--disable-dev-shm-usage"])
    for width,height in ((1440,900),(390,844),(320,568)):
        mobile=width<800
        writes=[]
        values={}
        sources=[("html",reference),("after",root)]
        if before and mobile and width==390:sources.append(("before",before))
        for name,url in sources:
            p=browser.new_page(viewport={"width":width,"height":height},has_touch=mobile,reduced_motion="reduce")
            if name!="html":
                p.add_init_script("localStorage.setItem('dop_customer_access_token','local-test-token')")
                p.route(re.compile(r"/api/products(\?.*)?$"),lambda r:r.fulfill(json=products))
                p.route("**/api/categories",lambda r:r.fulfill(json=[{"id":"drinks","name":"Đồ uống"},{"id":"candy","name":"Kẹo"}]))
                p.route("**/uploads/products/**",lambda r:r.fulfill(path=assets/urlparse(r.request.url).path.lstrip("/")))
                p.route("**/api/commerce/cart**",lambda r:(writes.append((r.request.url,r.request.post_data_json)),r.fulfill(json={})) if r.request.method=="PUT" else r.fulfill(json=[]))
            p.goto(url+("#san-pham" if name=="html" else "/#san-pham"),wait_until="domcontentloaded")
            card=p.locator(".shelf-grid .item").first
            expect(card).to_be_visible()
            if not mobile:card.locator(".shop-card-link").hover()
            button=card.locator(".touch-cart" if mobile else ".cart-add")
            expect(button).to_be_visible()
            values[name]=button.evaluate(measure) if name!="before" else None
            if mobile and width==390:
                card.evaluate("""async el=>Promise.allSettled([...el.parentElement.querySelectorAll('.main-pack img')].map(img=>img.decode()))""")
                p.evaluate("document.fonts.ready")
                p.screenshot(path=str(shots/f"shelf-cart-icon-{name}.png"),animations="disabled")
            if name=="after":
                expect(button).to_have_accessible_name(re.compile("Thêm .* vào giỏ"))
                n=1
                if not mobile:
                    card.get_by_role("button",name=re.compile("^Tăng ")).click()
                    n=2
                button.tap() if mobile else button.click()
                expect(p.locator("#toast")).to_contain_text("Đã thêm")
                assert len(writes)==1 and writes[0][1]["quantity"]==n,writes
            p.close()
        a,r=values["after"],values["html"]
        assert a["shape"]==r["shape"]=="#add-cart" and a["path"]==r["path"],values
        assert a["width"]>=44 and a["height"]>=44,values
        if mobile:
            assert a["decoration"]==r["decoration"]=="none" and abs(a["iconWidth"]-r["iconWidth"])<1,values
        print(f"PASS {width}×{height}: reference glyph and cart action ({'touch, 1 item' if mobile else 'desktop, 2 items'})",flush=True)
    browser.close()
