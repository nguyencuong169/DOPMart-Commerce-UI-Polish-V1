"""The V43 shelf fills right-to-left once per visible card, without touching commerce."""
import os
from urllib.parse import urlparse
from playwright.sync_api import expect,sync_playwright
from v43_detail_fixtures import root,assets,shots,row

shelf_art={
    "snacks":[("42276","Oishi tôm cay đặc biệt","packshot.webp"),("26078","Oishi bắp ngọt","packshot.webp"),
              ("12880","Oishi bí đỏ","packshot.webp"),("12255","Oishi tôm cay","packshot.webp"),
              ("26122","Oishi phô mai","packshot.webp"),("29031","Marine Boy King","packshot.webp"),
              ("23352","Poca bắp xóc bơ","packshot.webp"),("24908","Poca cua tảo biển","packshot.webp")],
    "candy":[("03188","Zoo Jelly","packshot.webp"),("27976","Boom đào","studio-product.webp"),
             ("27990","Boom dâu","studio-product.webp"),("27983","Boom nho","studio-product.webp")],
}
items=[]
for group,count in [("snacks",18),("candy",12)]:
    for i in range(count):
        sku,label,photo=shelf_art[group][i%len(shelf_art[group])]
        item=row(f"fixture-{group}-{i}",label,"Gói 40g",photo,12000+i*100,group)
        item["imagePath"]=f"/uploads/products/sku-{sku}/{photo}"
        items.append(item)
shots.mkdir(parents=True,exist_ok=True)
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ["CHROME"],args=["--no-sandbox","--disable-dev-shm-usage"])
    for w,h,mode in [(1440,900,"no-preference"),(390,844,"no-preference"),(390,844,"reduce")]:
        page=browser.new_page(viewport=dict(width=w,height=h),reduced_motion=mode,has_touch=w<800)
        page.add_init_script(r"""(()=>{
          window.entrances=[];
          const native=Element.prototype.animate;
          Element.prototype.animate=function(frames,options){
            const a=native.call(this,frames,options);
            if(this.matches('.shelf-grid .shop-card')){
              const grid=this.parentElement;
              entrances.push({
                slot:[...grid.children].indexOf(this), delay:options.delay,
                duration:options.duration, top:this.offsetTop,
                start:frames[0].transform.match(/-?\d+(?=px)/g).map(Number),
                sku:this.querySelector('[data-id]').dataset.id
              });
            }
            return a;
          };
        })()""")
        errors=[]
        page.on("pageerror",lambda e:errors.append(str(e)))
        page.route("**/api/products?*",lambda r:r.fulfill(json=items))
        page.route("**/api/categories",lambda r:r.fulfill(json=[{"id":"snacks","name":"Snack"},{"id":"candy","name":"Kẹo"}]))
        page.route("**/uploads/products/**",lambda r:r.fulfill(path=assets/urlparse(r.request.url).path.lstrip("/"),content_type="image/webp"))
        page.goto(root+"/#san-pham")
        grid=page.locator(".shelf-grid")
        cards=grid.locator(".shop-card")
        expect(cards).to_have_count(len(items))
        cols=int(grid.evaluate("x=>getComputedStyle(x).getPropertyValue('--cols')"))
        assert cols==(4 if w>800 else 2)
        def wait_group():
            page.wait_for_function("""()=>document.querySelector('.shelf-grid')
                .getAnimations({subtree:true}).every(a=>a.id!=='shelf-fill')""")
        def select(label,n):
            page.evaluate("window.entrances=[]")
            page.locator(".shop-filters").get_by_role("button",name=label,exact=True).click()
            expect(cards).to_have_count(n)
        select("Snack",18)
        if mode!='reduce':page.wait_for_function('(n)=>entrances.length>=n',arg=cols*2)
        seen=page.evaluate("entrances")
        if mode!="reduce":
            assert all(x["start"][0]<0 and x["start"][1]<0 for x in seen),seen
            by_slot={x["slot"]:x for x in seen}
            first=[by_slot[i]["delay"] for i in range(cols*2)]
            assert first[:cols]==sorted(first[:cols],reverse=True) and first[cols:]==first[:cols],seen
            assert first[cols-1]==0 and first[0]>0 and len(set(first[:cols]))==cols,first
            if w>800:
                select("Kẹo",12)
                page.evaluate("window.entrances=[]")
                # Freeze actual browser animations on the same task as the category switch.
                page.locator(".shop-filters").get_by_role("button",name="Snack",exact=True).evaluate("""async button=>{
                  button.click();
                  const grid=document.querySelector('.shelf-grid');
                  const capture=()=>grid.getAnimations({subtree:true}).filter(a=>a.id==='shelf-fill');
                  let effects=capture();
                  for(let i=0;i<30&&effects.length<8;i++){
                    await new Promise(r=>requestAnimationFrame(r));
                    effects=capture()
                  }
                  if(effects.length<8)throw Error('Expected two rows in the first fill');
                  window.shelfCapture=effects;
                  for(const a of effects){a.pause();a.currentTime=88}
                  const cards=[...grid.querySelectorAll('.shop-card')].slice(0,8);
                  await Promise.all(cards.map(card=>card.querySelector('.main-pack img')?.decode()));
                }""")
                page.screenshot(path=str(shots/"shelf-v43-right-to-left.png"))
                page.evaluate("shelfCapture.forEach(a=>a.currentTime=185)")
                page.screenshot(path=str(shots/"shelf-v43-mid-fill.png"))
                page.evaluate("shelfCapture.forEach(a=>a.finish())")
        else: assert seen==[],seen
        wait_group()
        page.screenshot(path=str(shots/f"shelf-v43-{w}-{mode}.png"))
        shown=page.evaluate("entrances.map(x=>x.sku)")
        page.evaluate("window.scrollTo(0,innerHeight-80)")
        if mode!="reduce":
            page.wait_for_function("(n)=>entrances.length>n",arg=len(shown))
            wait_group()
            after=page.evaluate("entrances")
            assert len({x["sku"] for x in after})==len(after)
            assert max(x["duration"] for x in after[len(shown):])<min(x["duration"] for x in after[:len(shown)])
            fresh=after[len(shown):]
            for top in {x["top"] for x in fresh}:
                new_row=sorted((x for x in fresh if x["top"]==top),key=lambda x:x["slot"])
                if len(new_row)>1: assert [x["delay"] for x in new_row]==sorted((x["delay"] for x in new_row),reverse=True),fresh
        page.evaluate("window.scrollTo(0,0)")
        wait_group()
        if mode!="reduce": assert page.evaluate("entrances.length")==len(after)
        else: assert page.evaluate("entrances.length")==0
        select("Kẹo",12)
        wait_group()
        assert not errors,errors
        print(f"PASS {w}x{h} {mode}: {cols} columns, switch, scroll without replay",flush=True)
        page.close()
