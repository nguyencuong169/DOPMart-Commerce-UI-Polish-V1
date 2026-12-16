"""Check the clean ProductDetail, directional curtain, and layered choreography."""
import os
from urllib.parse import urlparse
from playwright.sync_api import expect, sync_playwright
from v43_detail_fixtures import root, assets, products, shots

shots.mkdir(parents=True, exist_ok=True)
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ["CHROME"],args=["--no-sandbox","--disable-dev-shm-usage"])
    for width,height,motion in [(1440,900,"no-preference"),(390,844,"no-preference"),(390,844,"reduce")]:
        page=browser.new_page(viewport=dict(width=width,height=height),has_touch=width<800,reduced_motion=motion)
        errors=[]
        page.on("pageerror",lambda error:errors.append(str(error)))
        page.route("**/api/products?*",lambda r:r.fulfill(json=products))
        page.route("**/api/categories",lambda r:r.fulfill(json=[{"id":"drinks","name":"Đồ uống"},{"id":"candy","name":"Kẹo"}]))
        page.route("**/uploads/products/**",lambda r:r.fulfill(path=assets/urlparse(r.request.url).path.lstrip("/")) if (assets/urlparse(r.request.url).path.lstrip("/")).is_file() else r.fulfill(status=404))
        screen=page.locator("#stage>.screen:last-child")
        shell=screen.locator(".detail-stage")
        surface=screen.locator('.surface')
        layer=screen.locator(".detail-depth")
        ink=shell.locator(".detail-depth-ink")
        pack=shell.locator(".feature>.pack")
        cast=shell.locator(".detail-cast-shadow")
        def settled():
            page.wait_for_function("!document.querySelector('#stage>.screen:last-child .surface')?.dataset.bgWave")
            expect(page.locator("#stage>.screen")).to_have_count(1)
            expect(page.locator(".detail-bg-current,.spatial-ghost-art")).to_have_count(0)
        def open_card(name,tag):
            page.goto(root+"/?qa-clean="+tag+"#san-pham")
            card=page.locator(".shelf-grid .shop-card-link").filter(has_text=name).first
            card.locator(".main-pack img").evaluate("img=>img.decode()")
            edge=card.evaluate("""async button=>{
             const read=()=>{
               const surface=document.querySelector('#stage>.screen:last-child .surface[data-bg-wave]');
               return surface&&[surface.dataset.bgWave,surface.parentElement.style.clipPath,!!document.querySelector('.detail-bg-current')];
             };
             return new Promise(resolve=>{
               let timer;
               const finish=value=>{observer.disconnect();clearTimeout(timer);resolve(value)};
               const observer=new MutationObserver(()=>{const value=read();if(value)finish(value)});
               observer.observe(document.getElementById('stage'),{subtree:true,childList:true,attributes:true,attributeFilter:['data-bg-wave']});
               timer=setTimeout(()=>finish(null),3000);
               button.click();
               const value=read();if(value)finish(value);
             });
            }""")
            assert edge and edge[0]==("fade" if motion=="reduce" else "bottom") and edge[2],edge
            if motion=="reduce": assert not edge[1],edge
            else: assert " C " in edge[1],edge
            settled()
            expect(screen.locator("h1")).to_contain_text(name)
        for name,lines,tag in [
            ("Red Bull",["RED","BULL"],"red-bull"),
            ("TH true MILK",["TRUE","MILK"],"milk"),
            ("Zoo Jelly",["ZOO","JELLY"],"zoo"),
        ]:
            open_card(name,tag)
            expect(ink.locator("span")).to_have_text(lines)
            expect(layer).to_have_attribute("aria-hidden","true")
            pack.locator("img").evaluate("img=>img.decode()") if pack.locator("img").count() else pack.evaluate("im=>im.decode()")
            expect(shell.locator(".detail-studio,.detail-led-glow,.studio-core,.studio-beam")).to_have_count(0)
            assert surface.evaluate("x=>getComputedStyle(x).backgroundImage").count("gradient")==1
            assert surface.evaluate("x=>getComputedStyle(x,'::after').backgroundImage")=="none"
            assert shell.locator(".shade").evaluate("x=>getComputedStyle(x).filter")=="blur(5px)"
            assert cast.evaluate("x=>getComputedStyle(x).filter")=="blur(14px)"
            assert pack.evaluate("x=>getComputedStyle(x,'::after').content")=="none"
            assert pack.evaluate("x=>getComputedStyle(x).animationName")=="none"
            assert ink.locator("span").first.evaluate("x=>getComputedStyle(x).backgroundClip")=="text"
            if tag=="milk":
                assert shell.locator(".shade").evaluate("x=>getComputedStyle(x).opacity")=="0.24"
                assert cast.evaluate("x=>getComputedStyle(x).opacity")=="0.14"
            assert page.evaluate("document.documentElement.scrollWidth===innerWidth && document.documentElement.scrollHeight<=innerHeight+1")
            page.mouse.move(4,4)
            page.screenshot(path=str(shots/f"{width}-clean-{tag}.png"))
            if tag=="red-bull":
                b=shell.bounding_box()
                page.mouse.move(b["x"]+b["width"]*.92,b["y"]+b["height"]*.75)
                if width>800:
                    page.wait_for_function("parseFloat(document.querySelector('.detail-stage').style.getPropertyValue('--stage-art-x')) > 3")
                    assert ink.evaluate("x=>parseFloat(getComputedStyle(x).translate)")<-5
                    assert pack.evaluate("x=>parseFloat(getComputedStyle(x).translate)")>3
                    assert float(shell.evaluate("x=>x.style.getPropertyValue('--stage-cast-x')").removesuffix("px"))>2
                    # A live mouse offset must not snap to zero as the old lettering exits.
                    handoff=page.evaluate("""async ()=>{
                      const retiring=document.querySelector('#stage>.screen:last-child');
                      const oldInk=retiring.querySelector('.detail-depth-ink');
                      const x=()=>oldInk.getBoundingClientRect().x;
                      const before=x();
                      retiring.querySelector('.direction.next').click();
                      const immediate=x(), samples=[];
                      await new Promise(done=>{
                       function frame(){
                        const ink=document.querySelector('#stage>.screen:last-child .detail-depth-ink');
                        const style=getComputedStyle(ink);
                        samples.push([Number(style.opacity),getComputedStyle(ink.firstElementChild).fontSize]);
                        if(!ink.closest('.screen').querySelector('.surface').dataset.bgWave)done();
                        else requestAnimationFrame(frame);
                       }
                       requestAnimationFrame(frame);
                      });
                      return {before,immediate,samples}
                    }""")
                    assert abs(handoff["before"]-handoff["immediate"])<.5,handoff
                    samples=handoff["samples"]
                    assert len(samples)>2 and len({x[1] for x in samples})==1,samples
                    assert all(a[0]<=b[0]+.005 for a,b in zip(samples,samples[1:])),samples
                    open_card(name,tag)
                    page.mouse.move(4,4)
                    page.mouse.move(b['x']+b['width']*.92,b['y']+b['height']*.75)
                    page.wait_for_function("parseFloat(document.querySelector('.detail-stage').style.getPropertyValue('--stage-art-x')) > 3")
                    page.emulate_media(reduced_motion="reduce")
                    page.wait_for_function("!document.querySelector('.detail-stage').style.getPropertyValue('--stage-art-x')")
                    page.emulate_media(reduced_motion="no-preference")
                else:
                    assert pack.evaluate("x=>getComputedStyle(x).translate")=="none"
            page.mouse.move(4,4)

        phases=page.evaluate("""async ()=>{
            const host=document.getElementById('stage');
            const view=()=>host.lastElementChild;
            const read=()=>{
              const el=view(), surface=el.querySelector('.surface'), pack=el.querySelector('.feature>.pack');
              return [surface.dataset.bgWave,surface.parentElement.style.clipPath,el.querySelector('h1').textContent,
                getComputedStyle(pack).transform,host.children.length];
            };
            view().querySelector('.direction.next').click();
            const next=read();
            view().querySelector('.direction.previous').click();
            const queued=read();
            view().querySelector('.direction.previous').click();
            return [next,queued,read()];
        }""")
        assert [x[0] for x in phases]==(["fade"]*3 if motion=="reduce" else ["right","right","right"]),phases
        assert all(x[4]==2 for x in phases),phases
        if motion=="reduce": assert all(not x[1] and x[3]=="none" for x in phases),phases
        else: assert all(" C " in x[1] for x in phases) and phases[0][3]!="none",phases
        expect(screen.locator("h1")).to_have_text("Kẹo dẻo Zoo Jelly")
        settled()
        assert not surface.evaluate("x=>x.style.clipPath")
        assert not pack.evaluate("x=>x.style.transform")
        assert not errors,errors
        page.close()
        print(f"PASS {width}×{height} {motion}: clean backdrop, two shadows, safe choreography, rapid direction changes")
