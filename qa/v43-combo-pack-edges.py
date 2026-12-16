"""Compare rendered Combo art windows to the actual seeded WebP silhouettes."""
import os
import re
from urllib.parse import urlparse

from playwright.sync_api import expect, sync_playwright
from v43_detail_fixtures import assets, root, shots

from v43_seed_art_fixtures import payload, probe


def configure(page):
    page.route("**/api/**",lambda r:r.fulfill(json=payload.get(urlparse(r.request.url).path,[])))
    page.route("**/uploads/**",lambda r:r.fulfill(path=assets/urlparse(r.request.url).path.lstrip("/")))


before=os.environ.get("V43_OLD_URL")
if before:
    assert urlparse(before).hostname in ("localhost","127.0.0.1","::1")
shots.mkdir(parents=True,exist_ok=True)
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ["CHROME"],args=["--no-sandbox","--disable-dev-shm-usage"])
    for w,h in [(1440,900),(390,844),(320,568),(844,390)]:
        for kind in ["home","catalog"]:
            for label,url in [("after",root)]+([("before",before)] if before and kind=="catalog" and w in (1440,390) else []):
                page=browser.new_page(viewport={"width":w,"height":h},has_touch=w<900,reduced_motion="reduce")
                configure(page)
                page.goto(url+("/#trang-chu" if kind=="home" else "/#combo"))
                if kind=="home":
                    page.locator("#tour-tab-4").evaluate("el=>el.click()")
                panel=page.locator("#tour-panel-4" if kind=="home" else ".combo-grid")
                art=panel.locator(".ensemble .ground-pack > .ground-art-window img")
                expect(art.first).to_be_attached()
                page.evaluate("document.fonts.ready")
                art.evaluate_all("imgs=>Promise.all(imgs.map(i=>i.decode()))")
                page.wait_for_timeout(120)
                count=art.count()
                assert count>=(12 if kind=="home" else 20),(kind,count)
                measurements=[]
                for i in range(count):
                    img=art.nth(i)
                    # Home virtual viewport clips later cards horizontally; it still
                    # uses the same mounted art and each art window can be measured.
                    v=img.evaluate(probe)
                    assert "/uploads/products/" in v["url"]
                    if label=="after":
                        assert max(v["losses"])<1.1,(kind,w,v)
                    measurements.append(v)
                max_foot=max(v["footLoss"] for v in measurements)
                if label=="before":
                    assert max_foot>1,(w, max_foot)
                print(f"{label} {kind} {w}x{h}: {count} images; worst foot clip {max(0,max_foot):.2f}px",flush=True)
                if kind=="catalog" and w in (1440,390):
                    card=panel.locator(".shop-card").filter(has_text=re.compile("Tiệc Snack",re.I))
                    expect(card).to_have_count(1)
                    card.screenshot(path=str(shots/f"combo-foot-{w}-{label}.png"),animations="disabled")
                page.close()
    browser.close()
