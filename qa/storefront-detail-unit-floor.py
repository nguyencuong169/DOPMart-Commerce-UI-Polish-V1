"""Compare the ProductDetail contact shadow against the actual transparent photo."""
import os
import re
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

shots = Path(os.environ.get("DOP_DETAIL_FLOOR_SHOTS", "/tmp/dop-detail-floor-shots"))
shots.mkdir(parents=True, exist_ok=True)
root = "http://127.0.0.1:"
ports = {"V1":5173, "V2":5176, "V3":5178}
samples = {
    "Sữa 180 ml": ("sku-00058", "unit-00058-box", "unit-00058-pack"),
    "Sữa 110 ml": ("sku-00362", "unit-00362-box", "unit-00362-pack"),
    "Red Bull": ("sku-04990", "unit-04990-can", "unit-04990-pack"),
    "Sữa chua": ("sku-05823", "unit-05823-cup", "unit-05823-pack"),
}

# Independent geometry check: read alpha from the loaded asset rather than trusting the calibration table.
geometry = """stage=>{
  const im=stage.querySelector(':scope > img');
  const cs=getComputedStyle(stage,'::after');
  const c=document.createElement('canvas'); c.width=c.height=192;
  const ctx=c.getContext('2d',{willReadFrequently:true});
  const scale=Math.min(192/im.naturalWidth,192/im.naturalHeight);
  const w=im.naturalWidth*scale, h=im.naturalHeight*scale;
  ctx.drawImage(im,(192-w)/2,(192-h)/2,w,h);
  const d=ctx.getImageData(0,0,192,192).data;
  let x0=192,x1=0,y1=0;
  for(let y=0;y<192;y++) for(let x=0;x<192;x++) if(d[(y*192+x)*4+3]>=12){
    x0=Math.min(x0,x); x1=Math.max(x1,x); y1=Math.max(y1,y);
  }
  const contain=Math.min(im.offsetWidth/im.naturalWidth,im.offsetHeight/im.naturalHeight);
  const edge=Math.max(im.naturalWidth,im.naturalHeight)*contain*(parseFloat(getComputedStyle(im).scale)||1);
  return {src:im.src, scale:getComputedStyle(im).scale, floor:stage.style.cssText,
    box:[im.offsetLeft,im.offsetTop,im.offsetWidth,im.offsetHeight], base:im.offsetTop+im.offsetHeight/2+edge*((y1+1)/192-.5),
    width:edge*(x1+1-x0)/192, shadowTop:parseFloat(cs.top), shadowWidth:parseFloat(cs.width)};
}"""

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ["CHROME"],args=["--no-sandbox","--disable-dev-shm-usage","--disable-gpu"])
    errors=[]
    def tab(width):
        page=browser.new_page(viewport={"width":width,"height":900 if width>500 else 844},
            reduced_motion="reduce", has_touch=width<500, locale="vi-VN")
        page.on("pageerror",lambda e:errors.append(str(e)))
        return page
    def verify(stage):
        expect(stage).to_have_class(re.compile("has-product-floor"))
        stage.locator(":scope > img").evaluate("img=>img.decode()")
        stage.evaluate("()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))")
        result=stage.evaluate(geometry)
        assert abs(result["shadowTop"]-result["base"]-1) <= 7, result
        assert 0.89 <= result["shadowWidth"]/result["width"] <= 1.2, result
        return result
    for version, port in ports.items():
        for width in (1440, 390, 320):
            p=tab(width)
            for name, (sku, single, pack) in samples.items():
                path=f"/product?id={sku}&homeUnit={single}"
                p.goto(f"{root}{port}{path}",wait_until="domcontentloaded")
                stage=p.locator(".pdp25-stage").last
                first=verify(stage)
                if width!=320 and name=="Sữa 180 ml":
                    stage.screenshot(path=shots / f"{version}-{width}-after.png",animations="disabled")
                    if version=="V3":
                        old=tab(width)
                        old.goto(f"{root}15178{path}",wait_until="domcontentloaded")
                        oldstage=old.locator(".pdp25-stage").last
                        expect(oldstage).to_have_class(re.compile("has-product-floor"))
                        oldstage.locator(":scope > img").evaluate("img=>img.decode()")
                        oldstage.screenshot(path=shots / f"{version}-{width}-before.png",animations="disabled")
                        legacy=oldstage.evaluate(geometry)
                        assert legacy["shadowWidth"] > first["shadowWidth"]*1.2, (legacy, first)
                        old.context.close()
                units=p.get_by_role("radiogroup",name="Quy cách đóng gói").get_by_role("radio")
                units.filter(has_text="Lốc").first.click()
                multi=verify(stage)
                assert multi["src"]!=first["src"], (name, first,multi)
                units.first.click()
                assert verify(stage)["src"]==first["src"]
            if width==1440:
                # A single page resize must recalculate the contact width without requiring re-navigation.
                p.set_viewport_size({"width":390, "height":844})
                p.wait_for_function("""()=>Number.parseFloat(document.querySelector('.pdp25-stage').style.getPropertyValue('--detail-floor-width')) < 180""")
                verify(p.locator(".pdp25-stage").last)
            p.context.close()
            print(f"PASS {version} {width}px: {len(samples)} products, exact feet and widths on switch.")
    assert not errors, errors
