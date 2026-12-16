"""Check preset paint, cached WebP themes, CORS fallback, and interruption in Chromium."""
import io
import os
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread
from urllib.parse import urlparse
from PIL import Image, ImageDraw
from playwright.sync_api import expect, sync_playwright
from v43_detail_fixtures import root, assets, products, row, shots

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

extras=[
    row("sku-00334","Lotte Xylitol việt quất","Hũ 55.1g","studio-product.webp",28000,"candy"),
    row("sku-00341","Lotte Xylitol chanh bạc hà","Hũ 55.1g","studio-product.webp",28000,"candy"),
    row("sku-00457","Lotte Xylitol dâu bạc hà","Hũ 55.1g","studio-product.webp",28000,"candy"),
    row("fixture-green","Bao bì xanh","Gói 40g","fixture.webp",12000,"candy"),
    row("fixture-white","Bao bì trắng","Gói 40g","fixture.webp",12000,"candy"),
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
        page.route("**/api/products?*",lambda r:r.fulfill(json=products+extras))
        page.route("**/api/categories",lambda r:r.fulfill(json=[{"id":"drinks","name":"Đồ uống"},{"id":"candy","name":"Kẹo"}]))
        page.add_init_script("""(()=>{
            window.ledSamples=[];
            const source=Object.getOwnPropertyDescriptor(HTMLImageElement.prototype,'src');
            window.Image=new Proxy(window.Image,{construct(Native,args){
                const img=new Native(...args);
                Object.defineProperty(img,'src',{
                    get(){return source.get.call(img)},
                    set(url){window.ledSamples.push(url);source.set.call(img,url)}
                });
                return img;
            }});
        })()""")
        def pack(r):
            path=urlparse(r.request.url).path
            if "fixture-" in path:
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
            card=page.locator(".shelf-grid .shop-card-link").filter(has_text=name)
            expect(card).to_have_count(1)
            card.locator(".main-pack img").evaluate("img=>img.decode()")
            expect(page.locator(".spatial-ghost-art")).to_have_count(0)
            card.click()
            expect(page.locator(".screen:last-child h1")).to_contain_text(name)
            expect(page.locator(".spatial-ghost-art")).to_have_count(0)
            page.wait_for_function("!document.querySelector('#stage>.screen:last-child>.surface').dataset.bgWave")
            routes[name]=page.url
        screen=page.locator(".screen:last-child")
        def variable(key):
            return screen.evaluate("(el,key)=>el.style.getPropertyValue(key)",key)
        def wait_paint(key,value):
            page.wait_for_function("([key,value])=>document.querySelector('#stage>.screen:last-child').style.getPropertyValue(key)===value",arg=[key,value],timeout=4500)
        def sample_contrast(minimum=7):
            # Keep the grid exactly in place while sampling paint beneath the text.
            title=screen.locator(".product-intro h1")
            label=screen.locator(".detail-category")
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

        names=[
            ("Red Bull","bull","#16306B","red-bull"),
            ("Zoo Jelly","amber","#0D4B52","zoo"),
            ("Xylitol việt quất","berry","hsl(274, 58%, 22%)","blueberry"),
            ("Xylitol chanh bạc hà","lime","hsl(155, 58%, 22%)","lime"),
            ("Xylitol dâu bạc hà","strawberry","hsl(335, 58%, 22%)","strawberry"),
        ]
        for name,tone,hue,slug in names:
            open_card(name)
            expect(screen).to_have_attribute("data-detail-tone",tone)
            wait_paint("--dp-bg-inner",hue)
            assert screen.locator(":scope > .surface").evaluate("(x)=>getComputedStyle(x).backgroundImage.includes('radial-gradient')")
            expect(screen.locator(".detail-studio, .detail-led-glow")).to_have_count(0)
            assert screen.locator(".shade").evaluate("(x)=>getComputedStyle(x).filter")=="blur(5px)"
            assert screen.locator(".detail-cast-shadow").evaluate("(x)=>getComputedStyle(x).filter")=="blur(14px)"
            sample_contrast()
            if motion=="no-preference":page.screenshot(path=str(shots/f"{width}-backdrop-{slug}.png"))

        open_card("Bao bì xanh")
        try:
            wait_paint("--dp-bg-inner","hsl(150, 58%, 22%)")
        except Exception as error:
            raise AssertionError((variable("--dp-bg-inner"),page.evaluate("ledSamples"),screen.locator(".detail-stage img").get_attribute("src"))) from error
        sample_contrast()
        open_card("Bao bì trắng")
        expect(screen).to_have_attribute("data-detail-backdrop","light-auto")
        assert screen.locator(".purchase-btn").evaluate("(x)=>getComputedStyle(x).backgroundColor")=="rgb(15, 37, 64)"
        sample_contrast(4.5)
        open_card("Bao bì không cấp CORS")
        wait_paint("--dp-bg-inner","hsl(325, 58%, 22%)")
        assert screen.locator(".detail-stage img").evaluate("im=>im.complete&&im.naturalWidth>0")
        open_card("Zoo Jelly")
        # Interrupt an in-flight background wave; only the newest panel remains.
        frames=page.evaluate("""async ()=>{
            const active=()=>document.querySelector('#stage>.screen:last-child');
            const snapshot=()=>[active().dataset.detailTone,active().querySelector('.surface').dataset.bgWave];
            const next=()=>active().querySelector('.direction.next').click();
            next(); await new Promise(r=>requestAnimationFrame(r)); const first=snapshot();
            next(); await new Promise(r=>requestAnimationFrame(r)); return [first,snapshot()];
        }""")
        effect="fade" if motion=="reduce" else "right"
        assert frames==[["berry",effect],["lime",effect]],frames
        wait_paint("--dp-bg-inner","hsl(155, 58%, 22%)")
        expect(page.locator("#stage>.screen")).to_have_count(1)
        page.wait_for_function("!document.querySelector('#stage>.screen:last-child>.surface').dataset.bgWave")
        if width<800:
            # Genuine Chromium touch dispatch exercises the existing left swipe.
            touch=page.context.new_cdp_session(page)
            touch.send("Input.dispatchTouchEvent",{"type":"touchStart","touchPoints":[{"x":260,"y":190}]})
            touch.send("Input.dispatchTouchEvent",{"type":"touchMove","touchPoints":[{"x":165,"y":190}]})
            touch.send("Input.dispatchTouchEvent",{"type":"touchEnd","touchPoints":[]})
            expect(screen).to_have_attribute("data-detail-tone","strawberry")
            wait_paint("--dp-bg-inner","hsl(335, 58%, 22%)")
        # Two visits in the same document must use the cached URL sample.
        page.evaluate("(route)=>location.hash=new URL(route).hash",routes["Bao bì xanh"])
        wait_paint("--dp-bg-inner","hsl(150, 58%, 22%)")
        assert page.evaluate("ledSamples.filter(path=>path.includes('fixture-green')).length")==1
        assert not errors,errors
        page.close()
        print(f"PASS {width}×{height} {motion}: presets, contrast, WebP, CORS, cache, interrupted wave")
image_host.shutdown()
