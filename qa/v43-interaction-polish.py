"""Verify showroom progress feedback, compact poster clearance and Back focus."""
import os
import re
from urllib.parse import urlparse

from playwright.sync_api import expect, sync_playwright
from v43_detail_fixtures import assets, products, root, shots


def configure(page):
    page.route("**/api/products?*", lambda route: route.fulfill(json=products))
    page.route("**/api/categories", lambda route: route.fulfill(json=[
        {"id": "drinks", "name": "Đồ uống"}, {"id": "candy", "name": "Kẹo"},
    ]))
    page.route("**/uploads/products/**", lambda route: route.fulfill(
        path=assets / urlparse(route.request.url).path.lstrip("/")
    ))
    page.add_init_script("""{
        if(navigator.connection)Object.defineProperty(navigator.connection, 'saveData', {get:()=>true});
        const decode=HTMLImageElement.prototype.decode;
        HTMLImageElement.prototype.decode=function(){
            if(window.delayMilkArtwork && this.src.includes('sku-003'))
                return new Promise(resolve=>setTimeout(resolve,1400)).then(()=>decode.call(this));
            return decode.call(this);
        };
    }""")


def verify_case(page, width, height, preference):
    configure(page)
    page.goto(root + "/#san-pham?category=drinks")
    shelf = page.locator(".shelf-grid")
    original = shelf.get_by_role("button", name=re.compile("^Red Bull,"))
    expect(original).to_be_visible()
    original.locator(".main-pack img").evaluate("image=>image.decode()")
    original.focus()
    page.keyboard.press("Enter")
    panel = page.locator("#stage>.screen:last-child")
    expect(panel.locator("h1")).to_have_text("Red Bull")
    page.wait_for_function("!document.querySelector('.detail-curtain,.spatial-ghost-art,.surface[data-bg-wave]')")
    layout = panel.evaluate("""s=>{
        const back=s.querySelector('.return-list-heading').getBoundingClientRect();
        const poster=s.querySelector('.detail-depth-ink').getBoundingClientRect();
        const buy=s.querySelector('.purchase-btn').getBoundingClientRect();
        return {gap:poster.top-back.bottom,buyBottom:buy.bottom,buyHeight:buy.height};
    }""")
    assert layout["buyHeight"] >= 48 and layout["buyBottom"] <= height, layout
    if height <= 640 and width < 800:
        assert layout["gap"] >= 4, layout
    page.screenshot(path=str(shots / f"polish-{width}-{preference}-detail.png"))
    page.evaluate("window.delayMilkArtwork=true")
    evidence = panel.evaluate("""async old=>{
        const rail=old.querySelector('.detail-switcher');
        const next=rail.querySelector('.direction.next');
        const previous=rail.querySelector('.direction.previous');
        next.click();
        const pressed=rail.dataset.pendingDirection;
        const deadline=performance.now()+550;
        while(rail.getAttribute('aria-busy')!=='true'&&performance.now()<deadline)
            await new Promise(requestAnimationFrame);
        const kept=old===document.querySelector('#stage>.screen:last-child');
        const dots=[next,previous].map(button=>getComputedStyle(button.querySelector('.step-wait')).display);
        previous.click();
        return {pressed,kept,dots,changedTo:rail.dataset.pendingDirection};
    }""")
    assert evidence == {"pressed": "next", "kept": True, "dots": ["block", "none"], "changedTo": "prev"}, evidence
    expect(panel.locator(".detail-amount")).to_have_text(re.compile(r"Hộp\s+180ml"))
    page.wait_for_function("!document.querySelector('.detail-curtain,.surface[data-bg-wave]')")
    expect(panel.locator(".detail-switcher")).not_to_have_attribute("data-pending-direction", re.compile("."))
    panel.locator(".return-list-heading").focus()
    page.keyboard.press("Enter")
    returned = shelf.get_by_role("button", name=re.compile("^TH true MILK.*180ml", re.I))
    expect(returned).to_be_focused()
    print(f"PASS {width}×{height} {preference}: wait direction + Back focus + narrow layout ({layout})", flush=True)


shots.mkdir(parents=True, exist_ok=True)
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ["CHROME"], args=["--no-sandbox", "--disable-dev-shm-usage"])
    for width, height, preference in [(320, 568, "no-preference"), (390, 844, "reduce"), (1440, 900, "no-preference")]:
        with browser.new_context(viewport={"width": width, "height": height}, has_touch=width < 800, reduced_motion=preference) as context:
            verify_case(context.new_page(), width, height, preference)
    browser.close()
