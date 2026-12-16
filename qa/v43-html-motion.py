"""Exercise the reference-driven movement on the real V43 layout."""
import os
import re
from urllib.parse import urlparse

from playwright.sync_api import expect, sync_playwright
from v43_detail_fixtures import assets, products, root, shots


def set_fixture(page):
    page.route("**/api/products?*", lambda route: route.fulfill(json=products))
    page.route("**/api/categories", lambda route: route.fulfill(json=[
        {"id": "drinks", "name": "Đồ uống"}, {"id": "candy", "name": "Kẹo"},
    ]))
    page.route("**/uploads/products/**", lambda route: route.fulfill(
        path=assets / urlparse(route.request.url).path.lstrip("/")
    ))


def clip_source(page, pack):
    page.evaluate("document.body.style.minHeight='300dvh'")
    return pack.evaluate("""el=>{
       const topbar=document.querySelector('#topbar');
       const r=el.getBoundingClientRect(), edge=topbar.getBoundingClientRect().bottom;
       document.querySelector('#viewport').style.minHeight='300dvh';
       window.scrollTo({top:Math.max(0,r.top+scrollY-edge+r.height*.28),behavior:'instant'});
       const after=el.getBoundingClientRect();
       return {top:after.top, edge:topbar.getBoundingClientRect().bottom, bottom:after.bottom};
    }""")


def watch_scene_changes(page):
    page.evaluate("""()=>{
        const stage=document.querySelector('#stage');
        window.recordWaves=[];
        new MutationObserver(()=>{
            const screen=stage.lastElementChild;
            const curtain=screen.querySelector('.detail-curtain');
            if(!curtain||curtain.dataset.qaSeen)return;
            const animation=curtain.getAnimations()[0];
            if(!animation)return;
            curtain.dataset.qaSeen='1';
            recordWaves.push({edge:screen.querySelector('.surface').dataset.bgWave,
                duration:animation.effect.getTiming().duration,
                frames:animation.effect.getKeyframes().map(f=>f.transform)});
            // Opposite taps in the same in-flight scene must cancel, not replay later.
            if(window.cancelNextQueuedPair){
                window.cancelNextQueuedPair=false;
                screen.querySelector('.direction.next').click();
                screen.querySelector('.direction.previous').click();
            }
        }).observe(stage,{childList:true,subtree:true});
        window.cancelNextQueuedPair=true;
    }""")


def verify_case(page,width,height,reduced):
    set_fixture(page)
    page.goto(root+"/#san-pham?category=drinks")
    bull=page.locator(".shelf-grid").get_by_role("button",name=re.compile("^Red Bull,"))
    pack=bull.locator(".main-pack .pack")
    expect(pack).to_be_visible()
    bull.locator(".main-pack img").evaluate("x=>x.decode()")
    page.wait_for_function("!document.querySelector('.shelf-grid [data-shelf-pending]')")
    if width<800 and not reduced:
        # On a compact screen, a scroll naturally puts part of the product under the sticky header.
        visible=clip_source(page,pack)
        assert visible["top"]<visible["edge"]<visible["bottom"],visible
    probe=bull.evaluate("""card=>{
      card.click();
      const stage=document.querySelector('#stage>.screen:last-child');
      const ghost=document.querySelector('.spatial-ghost-art');
      const curtain=stage.querySelector('.detail-curtain');
      return {ms:Number(ghost?.dataset.flightMs||0),frames:ghost?.getAnimations()[0]?.effect?.getKeyframes(),
              wave:Number(stage.dataset.stageWaveMs),curtain:!!curtain};
    }""")
    expectedFlight=0 if reduced else 390 if width<800 else 450
    assert probe["ms"]==expectedFlight,probe
    if width<800 and not reduced:
        assert probe["frames"][0]["clipPath"]!=probe["frames"][1]["clipPath"],probe
    assert probe["wave"]==(180 if reduced else 540 if width<800 else 660),probe
    expect(page.locator(".spatial-ghost-art")).to_have_count(0)
    page.wait_for_function("!document.querySelector('.surface[data-bg-wave]')")
    page.evaluate("document.body.style.removeProperty('min-height');document.querySelector('#viewport').style.removeProperty('min-height')")
    panel=page.locator("#stage>.screen:last-child")
    expect(panel.locator("h1")).to_have_text("Red Bull")
    watch_scene_changes(page)
    panel.locator(".direction.next").click()
    expect(panel.locator(".detail-amount")).to_have_text(re.compile(r"Hộp\s+110ml"))
    if not reduced:
        sample=page.evaluate("recordWaves[0]")
        assert sample and sample["edge"]=="right" and sample["duration"]==(500 if width<800 else 600),sample
        assert not sample["frames"][0].startswith("translate3d(-"),sample
    page.wait_for_function("!document.querySelector('.surface[data-bg-wave]')")
    expect(panel.locator(".detail-amount")).to_have_text(re.compile(r"Hộp\s+110ml"))
    expect(page.locator("#stage>.screen")).to_have_count(1)
    panel.locator(".direction.previous").click()
    expect(panel.locator("h1")).to_have_text("Red Bull")
    if not reduced:
        page.wait_for_function("recordWaves.some(w=>w.edge==='left'&&w.frames[0].startsWith('translate3d(-'))")
    page.wait_for_function("!document.querySelector('.surface[data-bg-wave]')")
    print(f"PASS {width}×{height} reduce={reduced}: flight {expectedFlight}ms, direction, cancellation and clean handoff",flush=True)


shots.mkdir(parents=True,exist_ok=True)
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ["CHROME"],args=["--no-sandbox","--disable-dev-shm-usage"])
    for width,height,reduced in [(1440,900,False),(390,844,False),(390,844,True)]:
        page=browser.new_page(viewport={"width":width,"height":height},has_touch=width<800,reduced_motion="reduce" if reduced else "no-preference")
        verify_case(page,width,height,reduced)
        page.close()
    browser.close()
