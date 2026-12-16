"""Verify timed readiness, contrast and decoded artwork on the V43 runtime."""
import os,re
from urllib.parse import urlparse
from playwright.sync_api import expect,sync_playwright
from v43_detail_fixtures import root,assets,products,shots

def assert_transition_ink(samples,preference):
    if preference!="reduce":assert samples
    assert all(sample==["rgb(255, 255, 255)","none","rgba(0, 0, 0, 0)"] for sample in samples),samples

shots.mkdir(parents=True,exist_ok=True)
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ["CHROME"],args=["--no-sandbox","--disable-dev-shm-usage"])
    cases=[(1440,900,"no-preference"),(390,844,"no-preference"),(390,844,"reduce")]
    if os.environ.get("V43_ONLY_REDUCED"):cases=cases[-1:]
    for w,h,preference in cases:
        page=browser.new_page(viewport=dict(width=w,height=h),has_touch=w<800,reduced_motion=preference)
        page.route("**/api/products?*",lambda r:r.fulfill(json=products))
        page.route("**/api/categories",lambda r:r.fulfill(json=[{"id":"drinks","name":"Đồ uống"},{"id":"candy","name":"Kẹo"}]))
        page.route("**/uploads/products/**",lambda r:r.fulfill(path=assets/urlparse(r.request.url).path.lstrip("/")))
        page.add_init_script("""(()=>{
          const decode=HTMLImageElement.prototype.decode;
          HTMLImageElement.prototype.decode=function(){
            const src=this.currentSrc||this.src;
            const slow=src.includes(window.slowPackPath||'__none__')&&(!window.slowOnlyDetached||!this.isConnected);
            if(slow)return new Promise(r=>setTimeout(r,window.slowPackMs||260)).then(()=>decode.call(this));
            return decode.call(this);
          };
        })()""")
        page.goto(root+"/#san-pham?category=drinks")
        shelf=page.locator(".shelf-grid")
        bull=shelf.get_by_role("button",name=re.compile("^Red Bull,"))
        expect(bull).to_be_visible()
        if preference!="reduce":
            # A remounted right-hand card can finish decoding after the reveal budget.
            page.evaluate("""()=>{
              window.slowPackPath='sku-00362';window.slowPackMs=580;
              window.pendingEvidence=[];
              new MutationObserver(events=>{
                for(const event of events)if(event.target.matches('.shop-card[data-shelf-art=pending]')){
                  const im=event.target.querySelector(".main-pack img[src*='sku-00362']");
                  if(im)pendingEvidence.push(getComputedStyle(event.target.querySelector('.pair')).opacity);
                }
              }).observe(document.querySelector('#stage'),{subtree:true,attributes:true,attributeFilter:['data-shelf-art']});
            }""")
            page.evaluate("location.hash='#san-pham?category=candy'")
            expect(shelf.locator(".shop-card")).to_have_count(1)
            page.evaluate("location.hash='#san-pham?category=drinks'")
            page.wait_for_function("pendingEvidence.includes('0')")
            slow=shelf.locator(".shop-card").filter(has=page.locator(".main-pack img[src*='sku-00362']"))
            expect(slow).not_to_have_attribute("data-shelf-art","pending")
        page.evaluate("window.slowPackPath='';")
        bull.locator(".main-pack img").evaluate("x=>x.decode()")
        bull.click()
        panel=page.locator("#stage>.screen:last-child")
        expect(panel.locator("h1")).to_have_text("Red Bull")
        page.wait_for_function("!document.querySelector('[data-site-reveal]')")
        expect(page.locator("[data-site-reveal]")).to_have_count(0)
        # The pack is warmed, except in a freshly reopened document where this
        # deterministic decode delay forces the bounded old-stage hold.
        page.add_init_script("window.slowPackPath='sku-003';window.slowPackMs=1600;window.slowOnlyDetached=true;if(navigator.connection)Object.defineProperty(navigator.connection,'saveData',{get:()=>true})")
        page.reload()
        expect(panel.locator("h1")).to_have_text("Red Bull")
        page.wait_for_function("!document.querySelector('[data-site-reveal]')")
        hit=panel.evaluate("""async screen=>{
          const stage=document.getElementById('stage');
          const old=screen.querySelector('h1').textContent;
          const start=performance.now();
          let held=false;
          window.mixedInk=[];
          new MutationObserver(()=>{
             const n=stage.lastElementChild;
             if(!n?.hasAttribute('data-stage-mixed')&&!n?.hasAttribute('data-palette-mixed'))return;
             const style=getComputedStyle(document.getElementById('topbar'));
             mixedInk.push([style.color,style.backgroundImage,style.backgroundColor]);
          }).observe(stage,{subtree:true,attributes:true,childList:true,attributeFilter:['data-stage-mixed','data-palette-mixed']});
          const holdCheck=setTimeout(()=>{held=stage.lastElementChild===screen},80);
          const result=await new Promise(resolve=>{
            const observer=new MutationObserver(()=>{
              const current=stage.lastElementChild;
              if(current===screen)return;
              const bar=getComputedStyle(document.getElementById('topbar'));
              observer.disconnect();
              resolve({wave:current.getAnimations().find(a=>a.id==="dop-mart-html-wave")?.effect.getTiming().duration??0,mixed:current.hasAttribute('data-stage-mixed'),
                      bar:bar.color,headerBg:[bar.backgroundImage,bar.backgroundColor],old,held,elapsed:performance.now()-start});
              clearTimeout(holdCheck);
            });
            observer.observe(stage,{subtree:true,childList:true,attributes:true,attributeFilter:['data-site-reveal','data-stage-mixed']});
            screen.querySelector('.direction.next').click();
          });
          return result
        }""")
        assert hit["held"] and hit["elapsed"]>=180,hit
        assert hit["wave"]==(0 if preference=="reduce" else 345),hit
        assert hit["headerBg"]==["none","rgba(0, 0, 0, 0)"],hit
        if hit["mixed"]:
            assert hit["bar"]=="rgb(255, 255, 255)",hit
        expect(panel.locator("h1")).to_contain_text("TH true MILK")
        expect(page.locator("#stage>.screen")).to_have_count(1)
        expect(panel).to_have_attribute("data-detail-palette","artwork")
        expect(page.locator(".detail-bg-current")).to_have_count(0)
        assert panel.evaluate("el=>el.dataset.stageMixed===undefined")
        ink=page.evaluate("mixedInk")
        assert_transition_ink(ink,preference)
        page.screenshot(path=str(shots/f"motion-final-{w}-{preference}.png"))
        print(f"PASS {w}×{h} {preference}: staged artwork + reveal + wave {hit['wave']} ms + contrast ({hit['mixed']})",flush=True)
        page.close()
