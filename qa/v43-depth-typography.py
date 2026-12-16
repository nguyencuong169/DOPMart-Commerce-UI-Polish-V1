"""Check the clean ProductDetail, two shadows, and a single reduced-motion-aware liquid-glass breath."""
import os
from urllib.parse import urlparse
from playwright.sync_api import expect, sync_playwright
from v43_detail_fixtures import root, assets, products, row, shots

products=[
    *products,
    row("sku-12880","Oishi bí đỏ","Gói 68g","packshot.webp",11000,"snacks"),
    row("sku-00341","Lotte Xylitol chanh bạc hà","Hũ 55.1g","studio-product.webp",30600,"candy"),
]
shots.mkdir(parents=True, exist_ok=True)
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ["CHROME"],args=["--no-sandbox","--disable-dev-shm-usage"])
    for width,height,motion in [(1440,900,"no-preference"),(390,844,"no-preference"),(390,844,"reduce"),(320,568,"no-preference")]:
        page=browser.new_page(viewport=dict(width=width,height=height),has_touch=width<800,reduced_motion=motion)
        errors=[]
        page.on("pageerror",lambda error:errors.append(str(error)))
        page.route("**/api/products?*",lambda r:r.fulfill(json=products))
        page.route("**/api/categories",lambda r:r.fulfill(json=[{"id":"drinks","name":"Đồ uống"},{"id":"candy","name":"Kẹo"},{"id":"snacks","name":"Snack"}]))
        page.route("**/uploads/products/**",lambda r:r.fulfill(path=assets/urlparse(r.request.url).path.lstrip("/")) if (assets/urlparse(r.request.url).path.lstrip("/")).is_file() else r.fulfill(status=404))
        screen=page.locator("#stage>.screen:last-child")
        shell=screen.locator(".detail-stage")
        surface=screen.locator('.surface')
        layer=screen.locator(".detail-depth")
        ink=shell.locator(".detail-depth-ink")
        pack=shell.locator(".feature>.pack")
        cast=shell.locator(".detail-cast-shadow")
        def settled():
            page.wait_for_function("!document.querySelector('[data-site-reveal]')")
            expect(page.locator("#stage>.screen")).to_have_count(1)
            expect(page.locator(".detail-bg-current,.spatial-ghost-art")).to_have_count(0)
        def open_card(name,tag):
            page.goto(root+"/?qa-clean="+tag+"#san-pham")
            card=page.locator(".shelf-grid .shop-card-link").filter(has_text=name).first
            card.locator(".main-pack img").evaluate("img=>img.decode()")
            card.click()
            settled()
            expect(screen.locator("h1")).to_contain_text(name)
        measured=set()
        outlines={}
        for name,lines,tag in [
            ("Red Bull",["RED","BULL"],"red-bull"),
            ("TH true MILK",["TRUE","MILK"],"milk"),
            ("Zoo Jelly",["ZOO","JELLY"],"zoo"),
        ]:
            open_card(name,tag)
            expect(ink.locator("span")).to_have_text(lines)
            measured.update(ink.locator(".depth-face").evaluate_all("xs=>xs.map(x=>getComputedStyle(x).fontSize)"))
            expect(layer).to_have_attribute("aria-hidden","true")
            pack.locator("img").evaluate("img=>img.decode()") if pack.locator("img").count() else pack.evaluate("im=>im.decode()")
            expect(shell.locator(".detail-studio,.detail-led-glow,.studio-core,.studio-beam")).to_have_count(0)
            assert surface.evaluate("x=>getComputedStyle(x).backgroundImage").count("gradient")==1
            assert surface.evaluate("x=>getComputedStyle(x,'::after').backgroundImage")=="none"
            assert shell.locator(".shade").evaluate("x=>getComputedStyle(x).filter")=="blur(5px)"
            assert cast.evaluate("x=>parseFloat(getComputedStyle(x).filter.slice(5))>0")
            assert pack.evaluate("x=>getComputedStyle(x,'::after').content")=="none"
            assert pack.evaluate("x=>getComputedStyle(x).animationName")=="none"
            assert ink.locator(".depth-face").first.evaluate("x=>getComputedStyle(x).backgroundClip.split(',').every(v=>v.trim()==='text')")
            layers=ink.locator("span").first.evaluate("""x=>({
                scale:getComputedStyle(x).scale,
                stroke:parseFloat(getComputedStyle(x.querySelector('.depth-face')).webkitTextStrokeWidth),
                outline:getComputedStyle(x.querySelector('.depth-face')).webkitTextStrokeColor,
                bevelStroke:getComputedStyle(x.querySelector('.depth-face'),'::after').webkitTextStrokeWidth,
                ink:getComputedStyle(x.querySelector('.depth-face')).color,
                relief:getComputedStyle(x.querySelector('.depth-face'),'::before').filter,
                edge:getComputedStyle(x.querySelector('.depth-face'),'::before').color,
                glass:getComputedStyle(x.querySelector('.depth-face'),'::after').filter,
                fill:getComputedStyle(x.querySelector('.depth-face')).backgroundImage,
                badge:getComputedStyle(x.closest('.detail-stage').querySelector('.detail-amount')).backgroundColor,
                width:x.querySelector('.depth-face').getBoundingClientRect().width,
                available:x.closest('.detail-stage').getBoundingClientRect().width,
                animation:getComputedStyle(x.querySelector('.depth-face'),'::after').animationName,
                count:getComputedStyle(x.querySelector('.depth-face'),'::after').animationIterationCount,
                tint:getComputedStyle(x).getPropertyValue('--depth-pack-tint')
            })""")
            assert layers["scale"]=="none" and 1.2<=layers["stroke"]<=2 and layers["bevelStroke"]=="0px" and "dop-depth-relief" in layers["relief"] and layers["edge"]==layers["badge"] and layers["width"]<=layers["available"]+1,layers
            assert "dop-depth-glass-rim" in layers["glass"] and layers["fill"].count("gradient")==3,layers
            assert layers["animation"]==("none" if motion=="reduce" else "depth-breath") and layers["count"]=="1",layers
            assert layers["tint"].startswith("hsl(") and layers["ink"]=="rgba(0, 0, 0, 0)",layers
            outlines[tag]=layers["outline"]
            if tag=="milk":
                assert shell.locator(".shade").evaluate("x=>getComputedStyle(x).opacity")=="0.24"
                assert float(cast.evaluate("x=>getComputedStyle(x).opacity"))<.35
            assert page.evaluate("document.documentElement.scrollWidth===innerWidth && document.documentElement.scrollHeight<=innerHeight+1")
            page.mouse.move(4,4)
            page.screenshot(path=str(shots/f"{width}-clean-{tag}.png"))
        assert len(set(outlines.values()))==3,outlines
        open_card("Oishi bí đỏ","oishi")
        measured.update(ink.locator(".depth-face").evaluate_all("xs=>xs.map(x=>getComputedStyle(x).fontSize)"))
        assert len(measured)==1, measured
        assert screen.evaluate("""el=>{
            const b=getComputedStyle(el.querySelector('.detail-amount'))
            const c=getComputedStyle(el.querySelector('.purchase-btn'))
            const edge=getComputedStyle(el.querySelector('.depth-face'),'::before')
            const lum=(color)=>color.match(/[0-9]+/g).slice(0,3).map(v=>v/255)
                .map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4)
                .reduce((acc,v,i)=>acc+v*[.2126,.7152,.0722][i],0)
            const colors=[lum(c.backgroundColor),lum(c.color)].sort((a,b)=>b-a)
            return c.backgroundColor===b.backgroundColor && c.backgroundColor===edge.color &&
                c.color===b.color && (colors[0]+.05)/(colors[1]+.05)>=4.5
        }""")
        page.screenshot(path=str(shots/f"{width}-clean-oishi.png"))
        open_card("Xylitol chanh","xylitol")
        page.mouse.move(4,4)
        page.wait_for_function("""() => {
          const stage = document.querySelector(".detail-stage");
          const center = el=>{const r=el.getBoundingClientRect();return r.left+r.width/2};
          return Math.abs(center(stage.querySelector(".ground-pack"))-center(stage)) < .15;
        }""")
        expect(ink.locator("span")).to_have_text(["LOTTE","XYLITOL"])
        page.evaluate("document.fonts.ready")
        geometry=shell.evaluate("""stage=>{
            const center=r=>r.left+r.width/2
            const axis=center(stage.querySelector('.ground-pack').getBoundingClientRect())
            const lines=[...stage.querySelectorAll('.depth-face')]
            return {
                offset:lines.map(line=>center(line.getBoundingClientRect())-axis),
                width:lines.map(line=>line.getBoundingClientRect().width),
                available:stage.clientWidth,
                natural:lines[1].offsetWidth,
                size:lines.map(line=>getComputedStyle(line).fontSize),
            }
        }""")
        assert geometry["natural"]>geometry["available"] and max(geometry["width"])<=geometry["available"],geometry
        assert max(map(abs,geometry["offset"]))<1 and set(geometry["size"])==measured,geometry
        page.screenshot(path=str(shots/f"{width}-clean-xylitol.png"))
        page.emulate_media(forced_colors="active")
        expect(layer).to_be_hidden()
        expect(screen.locator("h1")).to_be_visible()
        assert not errors,errors
        page.close()
        print(f"PASS {width}×{height} {motion}: clean backdrop, two shadows, stable layered art")
