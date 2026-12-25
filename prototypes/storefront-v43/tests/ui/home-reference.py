"""Compare the restored homepage with the owner's archived, self-contained V20 HTML."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

root = os.getenv("V43_URL", "http://127.0.0.1:5175").rstrip("/")
reference = os.getenv("DOP_V20_REFERENCE_URL")
if not reference:
    raise SystemExit("Set DOP_V20_REFERENCE_URL to the original V20 HTML file URL.")
shots = os.getenv("CATALOG_SHOTS")
sizes = [(320, 568), (390, 844), (768, 1024), (844, 390),
         (900, 720), (1200, 750), (1440, 900), (1920, 1080)]
measure = """async () => {
 await document.fonts.ready;
 const selectors=['.hero','.hero h1','.hero .copy p','.hero .showcase','.hero .explore',
 '.promos','.promo.white','.promo.black','.promo.blue','.promo.white strong',
 '.promo.black strong','.promo.blue strong','.promos .play','.home-collections'];
 return Object.fromEntries(selectors.map(sel => {
  const el=document.querySelector(sel);
  if(!el) return [sel,null];
  const {x,y,width,height}=el.getBoundingClientRect();
  const {fontSize,backgroundColor}=getComputedStyle(el);
  return [sel,{x,y,width,height,font:parseFloat(fontSize),backgroundColor}];
 }));
}"""

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.getenv("CHROME","/usr/bin/chromium"),
                                 args=["--no-sandbox","--disable-dev-shm-usage"])
    for w,h in sizes:
        opts={"viewport":{"width":w,"height":h},"has_touch":w<=844,"reduced_motion":"reduce"}
        ref=browser.new_page(**opts)
        live=browser.new_page(**opts)
        ref.goto(reference)
        live.goto(root)
        for pg in (ref,live):
            expect(pg.locator(".hero h1")).to_have_text("Small moneyBig Happiness")
            pg.evaluate("document.fonts.ready")
        actual=live.evaluate(measure)
        original=ref.evaluate(measure)
        if shots and w in (1200,390):
            for pg,name in [(ref,"V20-HTML"),(live,"V43-V20")]:
                pg.screenshot(path=str(Path(shots)/f"{name}-{w}.png"))
                if w==390:
                    pg.locator(".promos").screenshot(path=str(Path(shots)/f"{name}-banner-{w}.png"))
        fields=("x","y","width","height")
        failures=[]
        for sel in (".hero",".hero h1",".hero .showcase",".promos",".promo.white",".promo.black",".promo.blue"):
            diffs={k:round(actual[sel][k]-original[sel][k],2) for k in fields}
            if max(abs(x) for x in diffs.values()) > 3:
                failures.append((sel,diffs))
        for selector in (".promo.white", ".promo.black", ".promo.blue"):
            assert actual[selector]["backgroundColor"]==original[selector]["backgroundColor"], (w, selector, actual[selector], original[selector])
        assert not failures, (w, h, failures)
        print(f"PASS {w}x{h}: bounds within 3px",flush=True)
        ref.close()
        live.close()
