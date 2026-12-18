"""Compare standalone DOP-Mart.html against V43 ProductDetail turns through the actual V43 browser routes."""
import os
import re
from urllib.parse import urlparse
from playwright.sync_api import expect, sync_playwright
from v43_detail_fixtures import assets, products, root

# Record the browser's actual animation inputs, including those shorter than a
# Playwright round trip. No mocks of the navigation or animation implementation.
probe = """(() => {
 window.stageMotion=[];
 const animate = Element.prototype.animate;
 Element.prototype.animate = function(frames, options) {
  let slot = this.matches('#stage > .screen') ? 'screen' :
   this.matches('.shelf-flight-art') ? 'flight' : this.matches('.shelf-flight-paint') ? 'shelf-wave' :
   this.matches('.product-intro') ? 'intro' : this.matches('.purchase') ? 'purchase' :
   this.matches('.detail-stage .feature') ? 'stage-art' : this.matches('.feature .pack') ? 'pack' : this.matches('.surface') ? 'surface' :
   this.matches('.shelf-grid .pair') ? 'shelf-pack' : this.matches('.shelf-grid .item') ? 'shelf-card' : '';
  if(slot)stageMotion.push({slot, duration:options.duration, delay:options.delay,
   ease:options.easing, frames, screen:this.closest('.screen')?.className});
  return animate.call(this,frames,options);
 };
})()"""

def configure(page):
    page.route("**/api/products*", lambda route: route.fulfill(json=products))
    page.route("**/api/categories", lambda route: route.fulfill(json=[
        {"id": "drinks", "name": "Đồ uống"}, {"id": "candy", "name": "Kẹo"},
    ]))
    page.route("**/uploads/products/**", lambda route: route.fulfill(
        path=assets / urlparse(route.request.url).path.lstrip("/")
    ))
    page.add_init_script(probe)

def played(page, predicate):
    return page.evaluate("stageMotion.filter(a=>" + predicate + ")")

def settled(page):
    expect(page.locator("#stage>.screen")).to_have_count(1)
    expect(page.locator(".screen.retiring,[data-site-reveal],.spatial-ghost-art,.detail-curtain,.shelf-flight-art,.shelf-flight-wave,.shelf-flight-outgoing")).to_have_count(0)

def standalone_turns(page):
    page.add_init_script(probe)
    page.goto(root+"/DOP-Mart.html#mon-9")
    panel=page.locator("#stage>.screen:last-child")
    expect(panel.locator(".product-intro h1")).to_be_visible()
    page.evaluate("stageMotion.length=0")
    for count,label in enumerate(["next","previous"],1):
        panel.locator(".direction."+label).evaluate("button=>button.click()")
        page.wait_for_function("n=>stageMotion.filter(a=>a.slot==='screen' && a.frames[0].clipPath).length===n",arg=count)
        settled(page)
    return played(page,"a.slot==='screen'&&a.frames[0].clipPath")


def signature(events):
    return [{k:v for k,v in event.items() if k!="screen"} for event in events]


def verify_case(page, width, height, reduced, reference):
    configure(page)
    page.goto(root+"/#san-pham?category=drinks")
    panel=page.locator("#stage>.screen:last-child")
    shelf=page.locator(".shelf-grid")
    bull=shelf.get_by_role("button",name=re.compile("^Red Bull,"))
    bull.locator(".main-pack img").evaluate("x=>x.decode()")
    expect(bull).to_be_visible()
    page.wait_for_function("!document.querySelector('.shelf-grid').getAnimations({subtree:true}).some(x=>x.id==='html-shelf-art'&&x.playState==='running')")
    bull.focus()
    page.keyboard.press("Enter")
    expect(panel.locator("h1")).to_have_text("Red Bull")
    expect(panel.locator(".detail-stage .pack")).to_be_visible()
    assert not played(page,"a.slot==='screen'&&a.frames[0].clipPath")
    entry=played(page,"['intro','purchase','stage-art'].includes(a.slot)")
    assert [(x["slot"],x["duration"],x["delay"]) for x in entry]==([] if reduced else [
        ("intro",235,90),("purchase",220,305)]),entry
    if not reduced:
        page.wait_for_function("stageMotion.some(a=>a.slot==='flight')")
    assert len(played(page,"a.slot==='flight'"))==(0 if reduced else 1)
    assert len(played(page,"a.slot==='shelf-wave'"))==(0 if reduced else 1)
    settled(page)
    opening=played(page,"a.slot==='screen'&&a.frames.at(-1).opacity===.68")
    assert not opening,opening
    exit_cards=played(page,"a.slot==='shelf-card'&&a.frames.at(-1).transform==='translateY(100vh)'")
    assert [(x["duration"],x["delay"]) for x in exit_cards]==([] if reduced else [(290,197),(290,171.5),(290,146)] if width>=1200 else [(290,197),(290,163),(290,129)]),exit_cards
    page.evaluate("stageMotion.length=0")
    if not reduced:
        # Deliver both taps during the same reveal, regardless of host scheduling.
        page.evaluate("""()=>{
          const host=document.querySelector('#stage');
          new MutationObserver((_,observer)=>{
            const screen=host.lastElementChild;
            if(!screen.hasAttribute('data-site-reveal'))return;
            observer.disconnect();
            screen.querySelector('.direction.next').click();
            screen.querySelector('.direction.previous').click();
          }).observe(host,{childList:true});
        }""")
    panel.locator(".direction.next").click()
    expect(panel.locator(".detail-amount")).to_have_text(re.compile(r"Hộp\s+110ml"))
    settled(page)
    expect(panel.locator(".detail-amount")).to_have_text(re.compile(r"Hộp\s+110ml"))
    panel.locator(".direction.previous").click()
    expect(panel.locator("h1")).to_have_text("Red Bull")
    settled(page)
    waves=played(page,"a.slot==='screen'&&a.frames[0].clipPath")
    assert [x["duration"] for x in waves]==([] if reduced else [345,345])
    landings=played(page,"a.slot==='stage-art'")
    assert [a["duration"] for a in landings]==([] if reduced else [285,285])
    for landing in landings:
        assert re.match(r"translate3d\(-\d+px,-\d+px,0\)",landing["frames"][0]["transform"])
        assert landing["frames"][-1]["transform"]=="translate3d(0,0,0)"
    if not reduced:
        assert signature(waves[1:])==signature(reference[1:])
        native=reference[0]
        next_wave=waves[0]
        assert all(next_wave[k]==native[k] for k in ("duration","delay","ease"))
        assert len(next_wave["frames"])==len(native["frames"])==25
        for old,new in zip(native["frames"],next_wave["frames"]):
            point=r"(-?\d+(?:\.\d+)?)% (-?\d+(?:\.\d+)?)%"
            pairs=lambda f:[tuple(map(float,v)) for v in re.findall(point,f["clipPath"])]
            left,right=pairs(old),pairs(new)
            assert len(left)==len(right)==51
            assert all(abs(a+c-100)<.011 and b==d for (a,b),(c,d) in zip(left,right))
        assert next_wave["frames"][0]["clipPath"].startswith("polygon(101%")
        # No brightness wash or repeated entry. A cold palette may resolve
        # after the transition and fade in without restarting it.
        assert not played(page,"['intro','purchase','pack'].includes(a.slot) || (a.slot==='surface'&&a.frames.some(f=>f.filter))")
    panel.locator(".direction.next").click()
    expect(panel.locator(".detail-amount")).to_have_text(re.compile(r"Hộp\s+110ml"))
    panel.locator(".return-list-heading").evaluate("button=>button.click()")
    expect(shelf.locator(".shop-card")).to_have_count(3)
    expect(page).to_have_url(re.compile(r"#san-pham\?category=drinks$"))
    expect(shelf.get_by_role("button",name=re.compile("^TH true MILK.*110ml",re.I))).to_be_focused()
    settled(page)
    assert [x["duration"] for x in played(page,"a.slot==='screen'&&a.frames.at(-1).opacity===0")]==([] if reduced else [135])
    assert not page.locator("#spatial-ghost").count()
    print(f"PASS {width}×{height} reduce={reduced}: HTML timings + mirrored Next, interrupt, filter and focus restoration",flush=True)

if __name__=="__main__":
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.environ["CHROME"],args=["--no-sandbox","--disable-dev-shm-usage"])
        for width,height,reduced in [(1440,900,False),(390,844,False),(390,844,True)]:
            page=browser.new_page(viewport={"width":width,"height":height},has_touch=width<800,reduced_motion="reduce" if reduced else "no-preference")
            if reduced:
                reference=[]
            else:
                ref=browser.new_page(viewport={"width":width,"height":height},has_touch=width<800)
                reference=standalone_turns(ref)
                ref.close()
            verify_case(page,width,height,reduced,reference)
            page.close()
        browser.close()
