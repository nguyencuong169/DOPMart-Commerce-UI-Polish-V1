"""Mirror and cast-shadow coverage for V43 product grids and solo detail."""
import os
from io import BytesIO
from PIL import Image
from urllib.parse import urlparse

from playwright.sync_api import expect, sync_playwright
from v43_detail_fixtures import assets, products, root, row, shots

milk = products[0]
opaque = row("fixture-opaque","Ảnh nền đặc","Lon 250ml","opaque.jpg",12000)
unknown = row("fixture-alpha","Kẹo trái cây","Gói 100g","transparent.webp",10000)
combo = {"id":"fixture-combo","name":"Combo Sữa và Kẹo","unit":"Combo","category":"combo","price":15000,
         "inventory":{"availableQuantity":4},"comboItems":[{"productId":unknown["id"],"qty":1},{"productId":milk["id"],"qty":1}]}
catalog=[*products,opaque,unknown,combo]
for item in catalog[:-1]:
    item["isNew"]=True
    item["oldPrice"]=item["price"]+5000
    if item.get("units"):
        item["units"]=[dict(u,oldPrice=u["price"]+5000) for u in item["units"]]
milk["homeShelf"]="new"
categories=[{"id":"drinks","name":"Đồ uống"},{"id":"candy","name":"Kẹo"},{"id":"combo","name":"Combo"}]
shots.mkdir(parents=True,exist_ok=True)
cors={"access-control-allow-origin":"*"}
opaque_photo=BytesIO()
Image.new("RGB",(64,64),"#ddd").save(opaque_photo,format="JPEG")

with sync_playwright() as driver:
    browser=driver.chromium.launch(executable_path=os.environ["CHROME"],args=["--no-sandbox","--disable-dev-shm-usage"])
    for width,height in [(1440,900),(390,844),(320,568)]:
        page=browser.new_page(viewport={"width":width,"height":height},reduced_motion="reduce")
        page.set_default_timeout(7000)
        errors=[]
        page.on("pageerror",lambda err:errors.append(str(err)))
        page.route("**/api/**",lambda r:r.fulfill(headers=cors,json={"/api/products":catalog,"/api/categories":categories}.get(urlparse(r.request.url).path,[])))
        def artwork(route):
            path=urlparse(route.request.url).path.lstrip("/")
            if path.endswith("/opaque.jpg"):
                return route.fulfill(body=opaque_photo.getvalue(),content_type="image/jpeg",headers=cors)
            if path.endswith("/transparent.webp"):
                return route.fulfill(path=assets/"uploads/products/sku-03188/packshot.webp",headers=cors)
            file=assets/path
            return route.fulfill(path=file,headers=cors) if file.exists() else route.fulfill(status=404)
        page.route("**/uploads/**",artwork)
        page.goto(root+"/")
        expect(page.locator(".showcase")).to_be_visible()
        expect(page.locator(".showcase .pack-reflection")).to_have_count(0)
        page.locator(".tour-stage").scroll_into_view_if_needed()
        tour=page.locator(".tour-panel:not([hidden]) .shop-card .shade")
        expect(tour.first).to_be_visible()
        def cast9(shade):
            return shade.evaluate("""e=>{
              const s=getComputedStyle(e,'::after'), r=e.getBoundingClientRect();
              const t=new DOMMatrixReadOnly(s.transform==='none'?'matrix(1,0,0,1,0,0)':s.transform);
              const w=parseFloat(s.width), right=parseFloat(s.right);
              return {valid:s.content==='""'&&s.backgroundImage.includes('radial')&&Math.abs(t.b)<.01
                      &&right>=e.offsetWidth*.36&&w>0,
                      x:r.right-right-w,y:r.y+r.height/2,w,h:parseFloat(s.height)};
            }""")
        assert cast9(tour.first)["valid"]
        # Hero artwork isn't a product card and keeps the original floor treatment.
        expect(page.locator(".showcase .shop-card")).to_have_count(0)

        page.goto(root+"/#san-pham")
        shelf=page.locator(".shelf-grid")
        expect(shelf.locator(".main-pack .ground-pack").first).to_be_visible()
        floor=shelf.locator(".single-artwork .shade").first
        cast=cast9(floor)
        assert cast["valid"],cast
        if width>=801:
            # Compare painted pixels with/without the cast only. The pack,
            # contact and reflection are identical across the captures.
            windows=[
                {"x":max(0,int(cast["x"]+cast["w"]*offset)), "y":int(cast["y"])-2,
                 "width":max(2,int(cast["w"]*.10)), "height":5}
                for offset in (.42,.06,1.02)
            ]
            before=[Image.open(BytesIO(page.screenshot(clip=box))).convert("L") for box in windows]
            no_cast=page.add_style_tag(content="#viewport .shelf-grid .shop-art .shade::after{visibility:hidden!important}")
            after=[Image.open(BytesIO(page.screenshot(clip=box))).convert("L") for box in windows]
            no_cast.evaluate("tag=>tag.remove()")
            darkening=[sum(b-a for a,b in zip(old.tobytes(),new.tobytes()))/(old.width*old.height)
                       for old,new in zip(before,after)]
            assert darkening[0]>=4 and darkening[0]>darkening[1]+2 and darkening[0]>darkening[2]+2,darkening
        if width!=320:
            page.screenshot(path=str(shots/f"ground-shelf-{width}.png"),animations="disabled")

        page.goto(root+"/#san-pham-moi")
        expect(page.locator(".shelf-grid .main-pack .ground-pack").first).to_be_visible()
        assert cast9(page.locator(".shelf-grid .shop-card .shade").first)["valid"]
        page.goto(root+"/#khuyen-mai")
        collection=page.locator(".shop-grid")
        expect(collection.locator(".main-pack .ground-pack").first).to_be_visible()
        assert cast9(collection.locator(".shop-card .shade").first)["valid"]
        opaque_card=collection.locator(".shop-card").filter(has_text="Ảnh nền đặc")
        expect(opaque_card.locator(".ground-art-window img")).to_be_visible()
        opaque_card.locator(".ground-art-window img").evaluate("img=>img.decode()")
        expect(opaque_card.locator(".pack-reflection")).to_have_count(0)
        if width!=320:
            page.screenshot(path=str(shots/f"ground-promo-{width}.png"),animations="disabled")

        def check_detail(move_from,label):
            move_from.locator(".shop-card-link").filter(has_text=label).first.click()
            stage=page.locator(".detail-stage")
            reflection=stage.locator(".pack-reflection")
            expect(reflection).to_be_visible()
            expect(stage.locator(".shade")).to_be_visible()
            expect(stage.locator(".detail-cast-shadow")).to_be_visible()
            expect(stage.locator(".ground-pack > .ground-art-window img")).to_be_visible()
            geometry=stage.evaluate("""el=>{
                const pack=el.querySelector('.ground-pack');
                const art=pack.querySelector(':scope > .ground-art-window img');
                const mirror=pack.querySelector('.pack-reflection');
                const echo=getComputedStyle(mirror.querySelector('.reflection-paint')).backgroundImage;
                const rect=pack.getBoundingClientRect();
                const expected=rect.top+parseFloat(getComputedStyle(pack).getPropertyValue('--floor-y'))*rect.height/100;
                const gap=mirror.getBoundingClientRect().top-expected;
                const probe=document.createElement('i');
                probe.style.cssText='position:absolute;height:var(--mirror-end);width:0';
                mirror.append(probe);
                const echoEnd=probe.getBoundingClientRect().bottom;
                probe.remove();
                const cast=el.querySelector('.detail-cast-shadow');
                const angle=new DOMMatrix(getComputedStyle(cast).transform).b;
                const desktop=matchMedia('(min-width:801px) and (min-height:526px) and (min-aspect-ratio:11/10)').matches;
                const castRect=cast.getBoundingClientRect();
                const foot=rect.left+rect.width*parseFloat(getComputedStyle(pack).getPropertyValue('--floor-x'))/100;
                const valid=echo.includes(art.currentSrc)
                  && getComputedStyle(mirror).maskImage!=='none'
                  && Number(getComputedStyle(mirror).opacity)>=.32
                  && parseFloat(getComputedStyle(pack).getPropertyValue('--detail-mirror-depth'))>=13
                  && echoEnd<=el.getBoundingClientRect().bottom
                  && (desktop ? Math.abs(angle)<.01 && (castRect.left+castRect.right)/2<foot
                    : Math.abs(angle-.5)<.01);
                return {valid,desktop,gap,visibleDepth:echoEnd-mirror.getBoundingClientRect().top};
            }""")
            assert geometry["valid"],geometry
            assert geometry["gap"]>=(16 if geometry["desktop"] else 4) and geometry["gap"]<=24.1,geometry
            assert geometry["visibleDepth"]>=(15 if geometry["desktop"] else 7),geometry
        check_detail(collection,"Red Bull")
        if width!=320:
            page.screenshot(path=str(shots/f"ground-detail-{width}.png"),animations="disabled")
        page.goto(root+"/#khuyen-mai")
        check_detail(collection,"Kẹo trái cây")
        page.goto(root+"/#khuyen-mai")
        check_detail(collection,"TH true MILK")
        if width!=320:
            page.screenshot(path=str(shots/f"ground-milk-{width}.png"),animations="disabled")
        page.goto(root+"/#combo")
        combo_grid=page.locator(".shop-grid")
        expect(combo_grid.locator(".ensemble .pack").first).to_be_visible()
        assert cast9(combo_grid.locator(".ensemble > .shade").first)["valid"]
        page.get_by_text("Combo Sữa và Kẹo",exact=True).first.click()
        expect(page.locator(".combo-lineup .part-image").first).to_be_visible()
        expect(page.locator(".combo-lineup .pack-reflection")).to_have_count(0)
        assert not errors,errors
        print(f"PASS {width}×{height}: shelf, hero, tour, promos, solo detail, combo cards/detail and opaque fallback")
        page.close()
