"""Check artwork-led paint, cached WebP themes, CORS fallback, and interruption in Chromium."""
import colorsys
import io
import os
import re
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread
from urllib.parse import urlparse
from PIL import Image, ImageDraw
from playwright.sync_api import expect, sync_playwright
from v43_detail_fixtures import root, assets, products, row, shots, choose_unit

def wrapper(light):
    f=io.BytesIO()
    img=Image.new("RGBA",(112,112))
    pen=ImageDraw.Draw(img)
    pen.rectangle((22,10,90,102), fill="#f5f5f2" if light else "#16b35a")
    pen.rectangle((30,56,80,70), fill="#1565cf" if light else "#168448")
    img.save(f,format="WEBP",lossless=True)
    return f.getvalue()

def channel(x):
    x/=255
    return x/12.92 if x<=.04045 else ((x+.055)/1.055)**2.4
def luminance(rgb):
    return sum(x*channel(c) for x,c in zip((.2126,.7152,.0722),rgb))
def contrast(a,b):
    first,second=sorted([luminance(a),luminance(b)])
    return (second+.05)/(first+.05)

catalog_fixture=[
    {**product,"units":[{**unit,"imagePath":"/uploads/products/fixture-green/fixture.webp"} if unit["multiplier"]==3 else unit
                          for unit in product["units"]]}
    if product["id"]=="sku-04990" else product
    for product in products
]
extras=[
    row("sku-00334","Lotte Xylitol việt quất","Hũ 55.1g","studio-product.webp",28000,"candy"),
    row("sku-00341","Lotte Xylitol chanh bạc hà","Hũ 55.1g","studio-product.webp",28000,"candy"),
    row("sku-00457","Lotte Xylitol dâu bạc hà","Hũ 55.1g","studio-product.webp",28000,"candy"),
    row("sku-07617","Red Bull Extra","Lon 250ml","can.webp",12000),
    row("fixture-green","Bao bì xanh","Gói 40g","fixture.webp",12000,"candy"),
    row("fixture-rename","Red Bull · Mẫu kiểm màu","Gói 40g","fixture.webp",12000,"candy"),
    row("fixture-white","Bao bì trắng","Gói 40g","fixture.webp",12000,"candy"),
    row("fixture-slow","Bao bì tải chậm","Gói 40g","fixture.webp",12000,"candy"),
    row("fixture-cors","Bao bì không cấp CORS","Gói 40g","fixture.webp",12000,"candy"),
]
class NoCorsImage(BaseHTTPRequestHandler):
    def do_GET(self):
        body=wrapper(False)
        self.send_response(200)
        self.send_header("Content-Type","image/webp")
        self.send_header("Content-Length",str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def log_message(self,*args):
        pass

# Real cross-origin image load (displayable, but intentionally canvas-tainted).
image_host=ThreadingHTTPServer(("127.0.0.1",0),NoCorsImage)
Thread(target=image_host.serve_forever,daemon=True).start()
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.environ["CHROME"],args=["--no-sandbox","--disable-dev-shm-usage"])
    for width,height,motion in [(1440,900,"no-preference"),(390,844,"no-preference"),(390,844,"reduce")]:
        page=browser.new_page(viewport={"width":width,"height":height},reduced_motion=motion,has_touch=width<800)
        errors=[]
        page.on("pageerror",lambda err:errors.append(str(err)))
        page.route(re.compile(r"/api/products(\?.*)?$"),lambda r:r.fulfill(json=catalog_fixture+extras))
        page.route("**/api/categories",lambda r:r.fulfill(json=[{"id":"drinks","name":"Đồ uống"},{"id":"candy","name":"Kẹo"}]))
        page.add_init_script("""(()=>{
            window.ledSamples=[];
            const source=Object.getOwnPropertyDescriptor(HTMLImageElement.prototype,'src');
            window.Image=new Proxy(window.Image,{construct(Native,args){
                const img=new Native(...args);
                Object.defineProperty(img,'src',{
                    get(){return source.get.call(img)},
                    set(url){
                        window.ledSamples.push(url);
                        if(url.includes('fixture-slow'))setTimeout(()=>source.set.call(img,url),1100);
                        else source.set.call(img,url);
                    }
                });
                return img;
            }});
        })()""")
        def pack(r):
            path=urlparse(r.request.url).path
            if "fixture-" in path:
                if "fixture-slow" in path:
                    r.fulfill(body=wrapper(True),content_type="image/webp");return
                if "fixture-cors" in path and urlparse(r.request.url).netloc==urlparse(root).netloc:
                    r.fulfill(status=302,headers={"location":f"http://127.0.0.1:{image_host.server_port}{path}"})
                    return
                r.fulfill(body=wrapper("fixture-white" in path),content_type="image/webp")
            else:
                file=assets/path.lstrip("/")
                r.fulfill(path=file) if file.is_file() else r.fulfill(status=404)
        page.route("**/uploads/products/**",pack)
        page.goto(root+"/#san-pham")
        routes={}
        def open_card(name):
            page.goto(root+"/#san-pham")
            card=page.get_by_role("button",name=re.compile("^"+re.escape(name)+","))
            expect(card).to_have_count(1)
            card.locator(".main-pack img").evaluate("img=>img.decode()")
            expect(page.locator(".spatial-ghost-art")).to_have_count(0)
            card.click()
            expect(page.locator(".screen:last-child h1")).to_contain_text(name)
            expect(page.locator(".spatial-ghost-art")).to_have_count(0)
            page.wait_for_function("!document.querySelector('#stage>.screen:last-child .surface').dataset.bgWave")
            routes[name]=page.url
            if "không cấp CORS" not in name:
                expect(screen).to_have_attribute("data-detail-palette","artwork")
                expect(screen.locator(".detail-bg-current")).to_have_count(0)
        screen=page.locator(".screen:last-child")
        def variable(key):
            return screen.evaluate("(el,key)=>el.style.getPropertyValue(key)",key)
        def sample_contrast(minimum=7):
            # Keep the grid exactly in place while sampling paint beneath the text.
            title=screen.locator(".product-intro h1")
            label=screen.locator(".detail-category")
            if not label.is_visible():label=title  # phones drop the category eyebrow
            fg=label.evaluate(r"e=>getComputedStyle(e).color.match(/\d+/g).slice(0,3).map(Number)")
            label_box=label.bounding_box()
            title_box=title.bounding_box()
            sheet=page.add_style_tag(content=".detail-polished .product-intro{visibility:hidden!important}")
            img=Image.open(io.BytesIO(page.screenshot())).convert("RGB")
            sheet.evaluate("el=>el.remove()")
            for box in (title_box,label_box):
                xs=[int(box["x"]+box["width"]*i/4) for i in range(4)]
                ys=[int(box["y"]+box["height"]*i/4) for i in range(4)]
                for x in xs:
                    for y in ys:
                        assert contrast(fg,img.getpixel((x,y)))>minimum,(fg,img.getpixel((x,y)),width,page.url)

        def accent_snapshot(expected_hue=None):
            colors=screen.evaluate("""el=>{
                const c=el.querySelector('.purchase-btn'),badge=el.querySelector('.detail-amount'),face=el.querySelector('.depth-face');
                const style=getComputedStyle(c);
                return {fill:style.backgroundColor,ink:style.color,badge:getComputedStyle(badge).backgroundColor,
                    edge:getComputedStyle(face,'::before').color,stroke:getComputedStyle(face).webkitTextStrokeColor};
            }""")
            assert colors["fill"]==colors["badge"]==colors["edge"],colors
            fill=list(map(int,re.findall(r"\d+",colors["fill"])))
            ink=list(map(int,re.findall(r"\d+",colors["ink"])))
            assert contrast(ink,fill)>=4.5,colors
            if expected_hue is not None:
                hue=colorsys.rgb_to_hls(*(v/255 for v in fill))[0]*360
                assert abs((hue-expected_hue+540)%360-180)<2,(colors,hue,expected_hue)
            return colors
        def assert_hue(low,high):
            expect(screen).to_have_attribute("data-detail-palette","artwork")
            hue=int(re.match(r"hsl\((\d+)",variable("--dp-bg-inner")).group(1))
            assert low<=hue<=high,(hue,low,high,page.url)
            return accent_snapshot(hue)
        names=[
            ("Red Bull",30,50,"red-bull"),
            ("Red Bull Extra",30,55,"red-bull-extra"),
            ("Kẹo dẻo Zoo Jelly",47,67,"zoo"),
            ("Lotte Xylitol việt quất",295,330,"blueberry"),
            ("Lotte Xylitol chanh bạc hà",126,158,"lime"),
            ("Lotte Xylitol dâu bạc hà",331,359,"strawberry"),
        ]
        for name,low,high,slug in names:
            open_card(name)
            assert_hue(low,high)
            assert screen.locator(":scope > .surface").evaluate("(x)=>getComputedStyle(x).backgroundImage.includes('radial-gradient')")
            expect(screen.locator(".detail-studio, .detail-led-glow")).to_have_count(0)
            sample_contrast()
            if motion=="no-preference":page.screenshot(path=str(shots/f"{width}-common-{slug}.png"))
        open_card("Red Bull")
        amber=accent_snapshot()
        choose_unit(screen,"Lốc 3 lon")
        sale_unit=assert_hue(139,154) # same SKU, different photo
        assert sale_unit["fill"]!=amber["fill"] and sale_unit["stroke"]!=amber["stroke"]
        open_card("Bao bì xanh")
        green_accent=assert_hue(139,154)
        green=variable("--dp-bg-inner")
        sample_contrast()
        open_card("Red Bull · Mẫu kiểm màu")
        assert assert_hue(139,154)==green_accent # different name, same photographed colors
        assert green==variable("--dp-bg-inner")
        open_card("Bao bì trắng")
        expect(screen).to_have_attribute("data-detail-backdrop","light-fixed")
        assert screen.locator(".purchase-btn").evaluate("(x)=>getComputedStyle(x).backgroundColor")==screen.locator(".detail-amount").evaluate("(x)=>getComputedStyle(x).backgroundColor")
        accent_snapshot(213)
        sample_contrast(4.5)
        open_card("Bao bì không cấp CORS")
        expect(screen).to_have_attribute("data-detail-palette","category")
        accent_snapshot(325)
        expect(screen.locator(".detail-stage img")).to_be_visible()
        assert screen.locator(".detail-stage img").evaluate("im=>im.complete&&im.naturalWidth>0")
        open_card("Kẹo dẻo Zoo Jelly")
        # The standalone-wave test owns the frame timing/interruption contract.
        # Here verify that settled artwork and the accent agree after each turn.
        for name in ("Lotte Xylitol việt quất","Lotte Xylitol chanh bạc hà"):
            screen.locator(".direction.next").click()
            expect(screen.locator("h1")).to_have_text(name)
            expect(page.locator("#stage>.screen")).to_have_count(1)
            expect(page.locator("[data-site-reveal]")).to_have_count(0)
            assert screen.locator(".purchase-btn").evaluate("(x)=>getComputedStyle(x).backgroundColor")==screen.locator(".detail-amount").evaluate("(x)=>getComputedStyle(x).backgroundColor")
        assert_hue(126,158)
        expect(page.locator("#stage>.screen")).to_have_count(1)
        if width<800:
            touch=page.context.new_cdp_session(page)
            touch.send("Input.dispatchTouchEvent",{"type":"touchStart","touchPoints":[{"x":260,"y":190}]})
            touch.send("Input.dispatchTouchEvent",{"type":"touchMove","touchPoints":[{"x":165,"y":190}]})
            touch.send("Input.dispatchTouchEvent",{"type":"touchEnd","touchPoints":[]})
            expect(screen.locator("h1")).to_have_text("Lotte Xylitol dâu bạc hà")
            assert_hue(331,359)
        page.evaluate("(route)=>location.hash=new URL(route).hash",routes["Bao bì xanh"])
        assert_hue(139,154)
        assert page.evaluate("ledSamples.filter(path=>path.includes('fixture-green')).length")<=1
        # A cold direct link with a slow canvas fetch may paint category color first,
        # but must not restart or hard-replace the product scene when color arrives.
        open_card("Bao bì tải chậm")
        page.reload()
        expect(screen.locator("h1")).to_have_text("Bao bì tải chậm")
        page.locator("#stage>.screen:last-child").evaluate("(el)=>el.dataset.testStay='same'")
        expect(screen).to_have_attribute("data-detail-palette","artwork")
        expect(screen).to_have_attribute("data-test-stay","same")
        expect(screen).to_have_attribute("data-detail-backdrop","light-fixed")
        expect(page.locator("#stage>.screen")).to_have_count(1)
        expect(page.locator(".detail-bg-current")).to_have_count(0)
        assert not errors,errors
        page.close()
        print(f"PASS {width}×{height} {motion}: artwork, synced accent/rim, contrast, WebP, CORS, cache, and adjacent accents")
image_host.shutdown()
