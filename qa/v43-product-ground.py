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
        tour=page.locator(".tour-panel:not([hidden]) .main-pack .pack-reflection:visible")
        expect(tour.first).to_be_visible()
        if width>=801:
            # Homepage cartons are larger than catalog cards: assert the full
            # rendered left-hand penumbra and that it fades before the clip.
            floor=tour.first.locator("..").evaluate("""pack=>{
                const r=pack.getBoundingClientRect(),s=getComputedStyle(pack);
                const art=pack.closest('.shop-art').getBoundingClientRect();
                return {x:r.left+r.width*.5,y:r.top+r.height*parseFloat(s.getPropertyValue('--floor-y'))/100,
                    half:r.width*parseFloat(s.getPropertyValue('--floor-width'))/2,edge:art.left};
            }""")
            left=int(floor["x"]-floor["half"])
            right=int(floor["x"]+floor["half"])
            edge=int(floor["edge"])
            y=int(floor["y"])-4
            boxes=[
                {"x":left-49,"y":y,"width":36,"height":8},
                {"x":right+13,"y":y,"width":36,"height":8},
                {"x":edge+1,"y":y,"width":3,"height":8}
            ]
            rendered=[Image.open(BytesIO(page.screenshot(clip=box))).convert("L") for box in boxes]
            no_cast=page.add_style_tag(content="#viewport .tour-stage .shop-card .shop-art .shade::after{visibility:hidden!important}")
            neutral=[Image.open(BytesIO(page.screenshot(clip=box))).convert("L") for box in boxes]
            no_cast.evaluate("tag=>tag.remove()")
            delta=[sum(b-a for a,b in zip(old.tobytes(),new.tobytes()))/(old.width*old.height)
                   for old,new in zip(rendered,neutral)]
            assert delta[0]>=11 and delta[0]>delta[1]+6 and delta[2]<2.8,delta

        page.goto(root+"/#san-pham")
        shelf=page.locator(".shelf-grid")
        expect(shelf.locator(".main-pack .ground-pack").first).to_be_visible()
        expect(shelf.locator(".main-pack .pack-reflection").first).to_be_visible()
        geometry=shelf.locator(".single-artwork .shade").first.evaluate("""shadow=>{
            const art=shadow.closest('.shop-art');
            const pair=shadow.closest('.pair');
            const card=art.closest('.shop-card');
            const mirror=art.querySelector('.pack-reflection');
            const probe=document.createElement('i');
            probe.style.cssText='position:absolute;height:var(--mirror-end);width:0';
            mirror.append(probe);
            const depth=probe.getBoundingClientRect().height;
            probe.remove();
            const after=getComputedStyle(shadow,'::after');
            const echoPack=mirror.closest('.ground-pack');
            const floor=echoPack.getBoundingClientRect().top+echoPack.offsetHeight*parseFloat(getComputedStyle(echoPack).getPropertyValue('--floor-y'))/100;
            return {cast:shadow.offsetWidth, pack:pair.offsetWidth,
              castLeft:parseFloat(after.left)+parseFloat(after.width)/2 < shadow.offsetWidth*.29,
              gap:mirror.getBoundingClientRect().top-floor,
              echoEnd:mirror.getBoundingClientRect().top + depth,
              title:card.querySelector('strong').getBoundingClientRect().top,
              castAngle:new DOMMatrix(getComputedStyle(shadow,'::after').transform).b};
        }""")
        expect(shelf.locator(".shade").first).to_be_visible()
        assert geometry["cast"] >= geometry["pack"]*1.20,geometry
        if width>=801:
            assert geometry["castLeft"] and abs(geometry["castAngle"])<.01,geometry
            assert 9<=geometry["gap"]<=13,geometry
        else:
            assert abs(geometry["castAngle"]-.5)<.01,geometry
        assert geometry["echoEnd"] <= geometry["title"]+2,geometry
        if width>=801:
            # Verify the cast is visible in the painted pixels, not just that CSS points left.
            red_bull=shelf.locator(".shop-card").filter(has_text="Red Bull").first
            floor=red_bull.locator(".main-pack .ground-pack").evaluate("""pack=>{
              const r=pack.getBoundingClientRect(),s=getComputedStyle(pack);
              return {x:r.left+r.width*.5,y:r.top+r.height*parseFloat(s.getPropertyValue('--floor-y'))/100,
                half:r.width*parseFloat(s.getPropertyValue('--floor-width'))/2};
            }""")
            windows=[
                {"x":int(floor["x"]-floor["half"])-42,"y":int(floor["y"])-3,"width":40,"height":8},
                {"x":int(floor["x"]+floor["half"])+2,"y":int(floor["y"])-3,"width":40,"height":8},
                {"x":int(floor["x"]-floor["half"])-85,"y":int(floor["y"])-3,"width":28,"height":8}
            ]
            before=[Image.open(BytesIO(page.screenshot(clip=box))).convert("L") for box in windows]
            no_cast=page.add_style_tag(content="#viewport .shelf-grid .shop-art .shade::after{visibility:hidden!important}")
            after=[Image.open(BytesIO(page.screenshot(clip=box))).convert("L") for box in windows]
            no_cast.evaluate("tag=>tag.remove()")
            darkening=[sum(b-a for a,b in zip(old.tobytes(),new.tobytes()))/(old.width*old.height)
                       for old,new in zip(before,after)]
            assert darkening[0]>=5 and darkening[0]>darkening[1]+5,darkening
            assert darkening[0]>darkening[2]>=1,darkening # Tail is visible but lighter.
        if width!=320:
            page.screenshot(path=str(shots/f"ground-shelf-{width}.png"),animations="disabled")

        page.goto(root+"/#san-pham-moi")
        expect(page.locator(".shelf-grid .main-pack .pack-reflection").first).to_be_visible()
        page.goto(root+"/#khuyen-mai")
        collection=page.locator(".shop-grid")
        expect(collection.locator(".main-pack .pack-reflection").first).to_be_visible()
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
        expect(combo_grid.locator(".ensemble .pack-reflection")).to_have_count(1)
        assert combo_grid.locator(".ensemble .pack-reflection").first.evaluate("""mirror=>{
            const probe=document.createElement('i');
            probe.style.cssText='position:absolute;height:var(--mirror-end);width:0';
            mirror.append(probe);
            const end=probe.getBoundingClientRect().bottom;
            probe.remove();
            return end <= mirror.closest('.shop-card-link').querySelector('strong').getBoundingClientRect().top+1;
        }""")
        page.get_by_text("Combo Sữa và Kẹo",exact=True).first.click()
        expect(page.locator(".combo-lineup .part-image").first).to_be_visible()
        expect(page.locator(".combo-lineup .pack-reflection")).to_have_count(0)
        assert not errors,errors
        print(f"PASS {width}×{height}: shelf, hero, tour, promos, solo detail, combo cards/detail and opaque fallback")
        page.close()
