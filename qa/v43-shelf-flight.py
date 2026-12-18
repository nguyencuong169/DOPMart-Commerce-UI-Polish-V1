"""Exercise the actual shared image on List → Detail → the same List card."""
import os
import re
from urllib.parse import urlparse
from playwright.sync_api import expect, sync_playwright
from v43_detail_fixtures import assets, products, root

probe = """window.flights=[];window.returnLayers=[];
const animate=Element.prototype.animate;
Element.prototype.animate=function(frames, options) {
 const phase=this.dataset.shelfFlight;
 if(phase){
  const from=this.getBoundingClientRect();
  const m=new DOMMatrix(frames.at(-1).transform);
  flights.push({phase,src:this.firstElementChild.src,end:[
   from.left+m.e,from.top+m.f,from.width*m.a,from.height*m.d],
   start:[from.left,from.top,from.width,from.height],
   destination:this.children[1]?.src});
 }
 if(this.matches('.shelf-flight-paint') || this.closest('.shelf-grid')){
  returnLayers.push({
   paint:this.matches('.shelf-flight-paint'),
   slide:frames.some(f=>typeof f.transform==='string'&&f.transform.startsWith('translate3d(0,109%')),
   card:this.matches('.pair,.ensemble,.name-text,strong,.price-line')
  });
 }
 return animate.apply(this,arguments);
};"""

def box(locator):
    return locator.evaluate("""pack=>{
     const el=pack.querySelector('.ground-art-window')||pack;
     const b=el.getBoundingClientRect();
     return [b.left,b.top,b.width,b.height];
    }""")

def close(a,b,delta=3):
    assert max(abs(x-y) for x,y in zip(a,b))<delta,(a,b)

def case(page, width, height, reduced):
    page.route('**/api/**',lambda r:r.fulfill(json=products if '/products' in r.request.url else [
        {'id':'drinks','name':'Đồ uống'},{'id':'candy','name':'Kẹo'}] if '/categories' in r.request.url else []))
    page.route('**/uploads/**',lambda r:r.fulfill(path=assets/urlparse(r.request.url).path.lstrip('/')))
    page.add_init_script(probe)
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.goto(root+'/#san-pham?category=drinks')
    card=page.get_by_role('button',name=re.compile('^Red Bull,'))
    expect(card).to_be_visible()
    photo=card.locator('.main-pack img')
    photo.evaluate('img=>img.decode()')
    card.scroll_into_view_if_needed()
    page.wait_for_function("!document.querySelector('.shelf-grid').getAnimations({subtree:true}).some(x=>x.id==='html-shelf-art'&&x.playState==='running')")
    pack=card.locator('.main-pack .pack')
    card.focus()
    card.locator('.main-pack').evaluate("node=>Promise.allSettled(node.getAnimations().map(animation=>animation.finished))")
    page.evaluate("()=>new Promise(resolve=>requestAnimationFrame(resolve))")
    before=box(pack)
    scroll=page.evaluate('scrollY')
    page.keyboard.press('Enter')
    expect(page.locator('#stage>.detail h1')).to_have_text('Red Bull')
    target=page.locator('#stage>.detail .detail-stage .feature > .pack')
    ghost=page.locator('.shelf-flight-art,.shelf-flight-outgoing,.shelf-flight-wave')
    expect(ghost).to_have_count(0)
    expect(target).to_be_visible()
    detail=box(target)
    # Reset motion probes immediately before Back; the initial shelf entrance still moves.
    if not reduced:
        assert any(row['paint'] and row['slide'] for row in page.evaluate('returnLayers'))
    page.evaluate('returnLayers.length=0')
    # The in-app Back hits the same history path as Android/browser Back.
    back=page.locator('#stage>.detail :is(.return-list-heading,.return-list-purchase):visible').first
    back.focus()
    page.keyboard.press('Enter')
    expect(card).to_be_focused()
    expect(ghost).to_have_count(0)
    expect(pack).to_be_visible()
    expect(page.locator('[data-shelf-flight-landing]')).to_have_count(0)
    layers=page.evaluate('returnLayers')
    assert not any(row['card'] or row['slide'] for row in layers),layers
    if not reduced:
        assert len([row for row in layers if row['paint']])==1,layers
    expect(page).to_have_url(re.compile(r'#san-pham\?category=drinks$'))
    assert abs(page.evaluate('scrollY')-scroll)<3
    close(box(pack),before)
    events=page.evaluate('flights')
    assert not errors,errors
    if reduced:
        assert not events,events
    else:
        assert [event['phase'] for event in events]==['open','back'],events
        assert events[0]['src']==events[1]['src']
        close(events[0]['start'],before)
        close(events[0]['end'],detail)
        close(events[1]['start'],detail)
        close(events[1]['end'],before)
    if width==390 and not reduced:
        # Cancellation must restore the real image and remove both temporary layers.
        card.evaluate('el=>el.click()')
        expect(page.locator('.shelf-flight-art')).to_have_count(1)
        page.set_viewport_size({'width':width+30,'height':height})
        expect(ghost).to_have_count(0)
        expect(target).to_be_visible()
        page.go_back(wait_until='commit')
        expect(card).to_be_focused()
        expect(ghost).to_have_count(0)
        assert not errors,errors
    if width==1440 and not reduced:
        # The app bar previously opened a new unfiltered shelf and skipped the return animation.
        page.evaluate('flights.length=0')
        card.click()
        expect(target).to_be_visible()
        expect(ghost).to_have_count(0)
        page.locator('#nav [data-act=browse]').click()
        expect(card).to_be_focused()
        expect(ghost).to_have_count(0)
        expect(page).to_have_url(re.compile(r'#san-pham\?category=drinks$'))
        events=page.evaluate('flights')
        assert [event['phase'] for event in events]==['open','back'],events
        close(events[1]['end'],box(pack))

        # The product remains the same even if Detail is showing a different sale unit.
        page.evaluate('flights.length=0')
        card.click()
        expect(ghost).to_have_count(0)
        page.locator('.sale-unit-options button').filter(has_text='Lốc 3 lon 250ml').click()
        artwork=target.locator('img') if target.evaluate("node=>node.tagName!=='IMG'") else target
        expect(artwork).to_have_attribute('src',re.compile(r'/pack\.webp$'))
        artwork.evaluate("node=>node.decode()")
        page.locator('#stage>.detail .detail-stage .feature').evaluate(
            "node=>Promise.allSettled(node.getAnimations({subtree:true}).map(a=>a.finished))")
        page.locator('.return-list-heading:visible').click()
        expect(card).to_be_focused()
        expect(ghost).to_have_count(0)
        events=page.evaluate('flights')
        assert [event['phase'] for event in events]==['open','back'],events
        assert events[1]['src'].endswith('/pack.webp') and events[1]['destination'].endswith('/can.webp'),events
        close(events[1]['end'],box(pack))
    print(f'PASS {width}×{height} reduce={reduced}: exact image, landing, scroll, filter and focus',flush=True)

if __name__=='__main__':
    with sync_playwright() as pw:
        for width,height,reduced in [(1440,900,False),(390,844,False),(320,568,False),(390,844,True)]:
            browser=pw.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--no-zygote','--single-process'])
            case(browser.new_page(viewport={'width':width,'height':height},has_touch=width<800,
                 reduced_motion='reduce' if reduced else 'no-preference'),width,height,reduced)
            browser.close()
