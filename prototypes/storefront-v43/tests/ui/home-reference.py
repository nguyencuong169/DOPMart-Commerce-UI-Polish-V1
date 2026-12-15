"""Geometry comparison against the repository's untouched HTML reference.

Use the same viewport and matching section frame. Relative measurements
remain comparable when live products change the natural showroom scroll length.
"""
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
import os

root = os.getenv("V43_URL", "http://127.0.0.1:5175").rstrip("/")
shots = os.getenv("CATALOG_SHOTS")
sizes = [(320, 568), (390, 844), (768, 1024), (844, 390), (900, 720),
         (1280, 720), (1440, 900), (1920, 1080)]
measure = """async () => {
 await document.fonts.ready;
 const rect = selector => {
  const el = document.querySelector(selector);
  const {x,y,width,height}=el.getBoundingClientRect();
  const s=getComputedStyle(el);
  return {x,y,width,height,font:parseFloat(s.fontSize),background:s.backgroundColor};
 };
 const strip=rect('.promos');
 const bands=['group','ads','stores'].map(id=>{
  const card=rect('.promos [data-act='+id+']');
  const heading=rect('.promos [data-act='+id+'] strong');
  return {x:card.x-strip.x,y:card.y-strip.y,width:card.width,height:card.height,
          headingX:heading.x-card.x,headingY:heading.y-card.y,font:heading.font,
          background:card.background};
 });
 return {menu:rect('#topbar [data-act=menu]'),logo:rect('#topbar .brand'),search:rect('#topbar [data-act=find]'),cart:rect('#topbar [data-act=cart]'),tour:rect('.home-collections'),hero:rect('.home-fold'),heading:rect('.hero h1'),art:rect('.hero .showcase'),
         primary:rect('.hero-primary'),secondary:rect('.hero-secondary'),strip,bands};
}"""

def close(actual, original, properties, tolerance, context):
    for key in properties:
        assert abs(actual[key]-original[key]) <= tolerance, (context,key,actual[key],original[key])

with sync_playwright() as p:
    b=p.chromium.launch(executable_path=os.getenv("CHROME","/usr/bin/chromium"),
                         args=["--no-sandbox","--disable-dev-shm-usage"])
    for w,h in sizes:
        opts={"viewport":{"width":w,"height":h},"has_touch":w<=844,"reduced_motion":"reduce"}
        ref=b.new_page(**opts)
        live=b.new_page(**opts)
        ref.goto(root+"/DOP-Mart.html")
        live.goto(root)
        expect(ref.locator(".home-fold")).to_be_visible()
        expect(live.locator(".home-fold")).to_be_visible()
        a=live.evaluate(measure)
        e=ref.evaluate(measure)
        for part in ["menu","logo","search","cart"]:
            close(a[part],e[part],["x","y","width","height"],3,(w,part))
        close(a["tour"],e["tour"],["x","y","width"],1,(w,"showroom starts after hero"))
        close(a["hero"],e["hero"],["x","y","width","height"],1,(w,"hero"))
        close(a["heading"],e["heading"],["x","y","font","width","height"],2,(w,"heading"))
        close(a["art"],e["art"],["x","y","width","height"],2,(w,"illustration"))
        close(a["primary"],e["primary"],["x","y","width","height"],2,(w,"primary"))
        close(a["secondary"],e["secondary"],["x","y","width","height"],2,(w,"secondary"))
        close(a["strip"],e["strip"],["width","height"],1,(w,"banner strip"))
        for i,(card,expected) in enumerate(zip(a["bands"],e["bands"])):
            close(card,expected,["x","y","width","height","headingX","headingY","font"],2,(w,"banner",i))
            assert card["background"]==expected["background"],(w,i,card["background"],expected["background"])
        assert abs(a["strip"]["y"] - (a["tour"]["y"]+a["tour"]["height"])) <= 2
        print(f"PASS {w}x{h}: HTML-matched hero, hero CTAs, card dimensions, text anchors and backgrounds",flush=True)
        if shots and w in (390,1440):
            for page,name in [(ref,"HTML-mau"),(live,"V43-sau-sua")]:
                page.screenshot(path=str(Path(shots)/f"{name}-trang-chu-{w}.png"))
                page.locator(".promos").screenshot(path=str(Path(shots)/f"{name}-banner-{w}.png"))
        live.close()
        ref.close()
