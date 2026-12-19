"""Read-only V43 catalog gesture regression. Start V43 on :5175 first.

CHROME=/path/to/chromium python qa/v43-shelf-gestures.py
Optional V43_DETAIL_SHOTS=/path for desktop/mobile screenshots.
The catalog uses API-shaped fixtures and checked-in product images, never shop DB writes.
"""
import os
from urllib.parse import urlparse

from playwright.sync_api import expect, sync_playwright
from v43_detail_fixtures import root, assets, shots, row

ART = {
    "snacks": [("42276", "Oishi tôm cay", "packshot.webp"), ("26078", "Oishi bắp ngọt", "packshot.webp"),
               ("12880", "Oishi bí đỏ", "packshot.webp"), ("23352", "Poca bắp", "packshot.webp")],
    "drinks": [("04990", "Red Bull", "can.webp"), ("00355", "TH true MILK 180ml", "box.webp"),
               ("00362", "TH true MILK 110ml", "box.webp")],
    "candy": [("03188", "Zoo Jelly", "packshot.webp")],
}
ITEMS = []
for group, count in (("snacks", 18), ("drinks", 15), ("candy", 3)):
    for i in range(count):
        sku, name, filename = ART[group][i % len(ART[group])]
        item = row(f"fixture-{group}-{i}", f"{name} {i+1}", "Gói" if group != "drinks" else "Lon",
                   filename, 8000 + 500*i, group)
        item["imagePath"] = f"/uploads/products/sku-{sku}/{filename}"
        item["isNew"] = i < 8
        ITEMS.append(item)
CATEGORIES = [{"id": k, "name": v} for k, v in (("snacks", "Snack"), ("drinks", "Đồ uống"), ("candy", "Kẹo"))]


def fixture(page):
    def api(route):
        path = urlparse(route.request.url).path
        assert route.request.method == "GET", "Gesture QA must never write to a real API"
        route.fulfill(json=ITEMS if path == "/api/products" else CATEGORIES if path == "/api/categories" else [])
    page.route("**/api/**", api)
    def artwork(route):
        file = assets / urlparse(route.request.url).path.lstrip("/")
        assert file.is_file(), file
        route.fulfill(path=file, content_type="image/webp")
    page.route("**/uploads/products/**", artwork)


def selected(page):
    return page.locator(".shop-filters button:not([disabled])").evaluate_all(
        "buttons => buttons.findIndex(b=>b.getAttribute('aria-pressed')==='true')")
def expect_selected(page, at):
    expect(page.locator(".shop-filters button:not([disabled])").nth(at)).to_have_attribute("aria-pressed", "true")
    assert selected(page) == at


def select(page, at):
    page.locator(".shop-filters button:not([disabled])").nth(at).click()
    expect_selected(page, at)
    page.wait_for_timeout(800)


def wait_shelf(page):
    expect(page.locator("#viewport")).to_have_attribute("data-view", "shelf")
    expect(page.locator(".shelf-grid")).to_be_visible()
    page.wait_for_function("!document.querySelector('.shelf-flight-return-scene,.shelf-flight-art')")
    page.wait_for_timeout(800)


def y(page):
    return page.evaluate("window.scrollY")


def max_y(page):
    return page.evaluate("document.documentElement.scrollHeight-innerHeight")


def rows(page):
    return page.locator(".shelf-grid .item").evaluate_all(
        "cards=>[...new Set(cards.map(c=>c.offsetTop))].sort((a,b)=>a-b)")


def expect_y(page, target):
    page.wait_for_function("target=>Math.abs(scrollY-target)<=5", arg=target)
    page.wait_for_timeout(80)
    assert abs(y(page)-target) <= 5, (y(page), target)


def idle(page):
    # Larger than the production idle threshold; also lets smooth scroll finish.
    page.wait_for_timeout(650)


def wheel(page, samples, shift=False, mode=0):
    return page.evaluate("""({samples,shift,mode})=>{
      const grid=document.querySelector('.shelf-grid')
      return samples.map(([deltaX,deltaY])=>!grid.dispatchEvent(new WheelEvent('wheel',{
        bubbles:true,cancelable:true,deltaX,deltaY,deltaMode:mode,shiftKey:shift
      })))
    }""", dict(samples=samples, shift=shift, mode=mode))


def touch_event(page, kind, changed, touches, cancelable=True):
    return page.evaluate("""({kind,changed,touches,cancelable})=>{
      const target=document.querySelector('.shelf-grid .shop-card-link')
      const make=([identifier,clientX,clientY])=>new Touch({identifier,target,clientX,clientY})
      return !target.dispatchEvent(new TouchEvent(kind,{
       bubbles:true,cancelable,changedTouches:changed.map(make),touches:touches.map(make),
       targetTouches:touches.map(make)
      }))
    }""", dict(kind=kind,changed=changed,touches=touches,cancelable=cancelable))


def real_swipe(context, page, dx, dy):
    # CDP touch input emits BOTH pointer and touch events. This catches the
    # original duplicate handler bug, unlike a touchend-only synthetic event.
    box = page.locator(".shelf-grid .shop-card-link").nth(1 if dx<0 else 0).bounding_box()
    assert box, "No visible swipe start card"
    x, yy = box["x"]+box["width"]/2, box["y"]+min(70,box["height"]/2)
    session = context.new_cdp_session(page)
    def send(kind, points):
        session.send("Input.dispatchTouchEvent", {"type":kind,"touchPoints":points})
    send("touchStart",[{"x":x,"y":yy,"id":1}])
    for i in range(1,7):
        send("touchMove",[{"x":x+dx*i/6,"y":yy+dy*i/6,"id":1}])
        page.wait_for_timeout(20)
    send("touchEnd",[])
    session.detach()


def open_visible_detail(page, by_keyboard):
    # Choose an already visible card; do not let Playwright auto-scroll it.
    item = page.locator(".shelf-grid .shop-card-link[data-act=detail]").evaluate_all("""items=>{
      const header=document.querySelector('.shelf-links').getBoundingClientRect().bottom
      const el=items.find(el=>{
       const r=el.getBoundingClientRect()
       return r.top>=header-2 && r.top+r.height/2<innerHeight-90 && r.height>0
      })
      if(!el)throw Error('No fully reachable card at current scroll')
      return el.dataset.id
    }""")
    link = page.locator(f'.shelf-grid .shop-card-link[data-id="{item}"]')
    before_y, before_hash, before_category = y(page), urlparse(page.url).fragment, selected(page)
    if by_keyboard:
        link.evaluate("(el)=>el.focus({preventScroll:true})")
        page.keyboard.press("Enter")
    else:
        # Use the exact visible click location, no locator scrollIntoView.
        box = link.bounding_box()
        page.mouse.click(box["x"]+box["width"]/2,box["y"]+box["height"]/2)
    expect(page.locator("#viewport")).to_have_attribute("data-view","detail")
    page.wait_for_function("!document.querySelector('.shelf-flight-art')")
    return before_y,before_hash,before_category,item


def verify_back(page, browser_back):
    before, fragment, category, item = open_visible_detail(page, by_keyboard=browser_back)
    if browser_back:
        page.go_back(wait_until="commit")
    else:
        page.locator('.return-list[data-act="back"]:visible').first.click()
    wait_shelf(page)
    assert urlparse(page.url).fragment == fragment
    expect_selected(page, category)
    expect_y(page, before)
    assert page.evaluate("""id=>document.activeElement?.dataset.id===id||
        document.activeElement===document.querySelector('#stage')""",item)


def desktop(page,reduce):
    cards = page.locator(".shelf-grid .item")
    assert cards.count()==len(ITEMS)
    assert page.locator(".shelf-grid").evaluate("el=>getComputedStyle(el).getPropertyValue('--cols').trim()")=="5"
    row_height = rows(page)[1]-rows(page)[0]
    assert wheel(page,[(0,120),(0,85),(90,2),(0,25)]) == [True]*4
    expect_y(page,row_height)
    idle(page)
    assert selected(page)==0
    page.mouse.move(720,450)
    page.mouse.wheel(0,120)  # Actual Chromium wheel, not just event dispatch.
    expect_y(page,2*row_height)
    idle(page)
    wheel(page,[(0,-120)])
    expect_y(page,row_height)
    idle(page)
    # Native/keyboard position between stops: a wheel up must go to the immediately preceding stop.
    page.evaluate("offset=>scrollTo({top:offset,behavior:'instant'})",row_height*1.5)
    wheel(page,[(0,-120)])
    expect_y(page,row_height)
    idle(page)
    verify_back(page,False)
    verify_back(page,True)
    page.screenshot(path=str(shots/f'v43-shelf-gestures-desktop-{reduce}-row-back.png'))
    # Last row and first row never wrap or move to a new category.
    page.evaluate("scrollTo(0,document.documentElement.scrollHeight)")
    wheel(page,[(0,120)])
    expect_y(page,max_y(page))
    assert selected(page)==0
    idle(page)
    page.evaluate("scrollTo(0,0)")
    wheel(page,[(0,-120)])
    expect_y(page,0)
    idle(page)
    wheel(page,[(35,0)])
    idle(page)
    wheel(page,[(35,0)])  # Across an idle gap this is NOT a 70px swipe.
    assert selected(page)==0
    idle(page)
    wheel(page,[(55,48),(120,0)]) # diagonal, then sideways tail
    assert selected(page)==0
    idle(page)
    wheel(page,[(30,0),(35,0),(120,0),(0,120)])
    expect_selected(page,1)
    expect_y(page,0)
    idle(page)
    wheel(page,[(0,3)],shift=True,mode=1)
    expect_selected(page,2)
    idle(page)
    wheel(page,[(-100,0)])
    expect_selected(page,1)
    idle(page)
    select(page,0)
    wheel(page,[(-120,0)])
    assert selected(page)==0
    idle(page)
    final=page.locator(".shop-filters button:not([disabled])").count()-1
    select(page,final)
    wheel(page,[(120,0)])
    assert selected(page)==final
    select(page,0)
    # Category history is distinct from detail history, and must preserve
    # the actual row of the previous category as well.
    page.evaluate("offset=>scrollTo(0,offset)",row_height)
    idle(page)
    wheel(page,[(100,0)])
    expect_selected(page,1)
    expect_y(page,0)
    page.go_back(wait_until="commit")
    wait_shelf(page)
    expect_selected(page,0)
    expect_y(page,row_height)
    # Back from a non-default catalog must restore its route and its row.
    page.locator(".shop-filters").get_by_role("button",name="Snack",exact=True).click()
    page.wait_for_function("document.querySelector('.shop-filters button[aria-pressed=true]')?.getAttribute('aria-label')==='Snack'")
    page.wait_for_timeout(800)
    step=rows(page)[1]-rows(page)[0]
    page.evaluate("offset=>scrollTo(0,offset)",step)
    verify_back(page,False)
    verify_back(page,True)
    fragment=urlparse(page.url).fragment
    page.reload(wait_until="domcontentloaded")
    wait_shelf(page)
    assert urlparse(page.url).fragment==fragment
    expect(page.locator(".shop-filters button[aria-pressed=true]")).to_have_attribute("aria-label","Snack")
    select(page,0)
    page.screenshot(path=str(shots/f"v43-shelf-gestures-desktop-{reduce}.png"))


def mobile(context,page,width):
    start=[[7,230,310]]
    end=[[7,100,310]]
    touch_event(page,"touchstart",start,start)
    touch_event(page,"touchcancel",start,[])
    touch_event(page,"touchend",end,[])
    assert selected(page)==0
    touch_event(page,"touchstart",start,start)
    touch_event(page,"touchend",[],[])
    touch_event(page,"touchend",end,[])
    assert selected(page)==0
    touch_event(page,"touchstart",start,start)
    touch_event(page,"touchend",[[8,100,310]],[])
    assert selected(page)==0
    touch_event(page,"touchstart",start,start)
    touch_event(page,"touchstart",[[8,220,310]],[*start,[8,220,310]])
    touch_event(page,"touchend",end,[])
    assert selected(page)==0
    touch_event(page,"touchstart",start,start)
    touch_event(page,"touchmove",[[7,215,360]],[[7,215,360]])
    touch_event(page,"touchend",end,[])
    assert selected(page)==0
    touch_event(page,"touchstart",start,start)
    touch_event(page,"touchend",end,[],cancelable=False)
    assert selected(page)==0
    # Blocked drawer end, then close and replay the stale end.
    touch_event(page,"touchstart",start,start)
    page.locator("#topbar [data-act=find]").evaluate("el=>el.click()")
    expect(page.locator("#drawer")).to_be_visible()
    touch_event(page,"touchend",end,[])
    page.keyboard.press("Escape")
    expect(page.locator("#drawer")).to_have_count(0)
    page.wait_for_timeout(350)
    touch_event(page,"touchend",end,[])
    assert selected(page)==0
    # Simulate the overlay guard without creating or writing a room.
    touch_event(page,"touchstart",start,start)
    page.evaluate("document.querySelector('#group-checkout-host').hidden=false")
    touch_event(page,"touchend",end,[])
    page.evaluate("document.querySelector('#group-checkout-host').hidden=true")
    assert selected(page)==0
    # A real touch includes pointerup; exactly one category, never opens Detail.
    real_swipe(context,page,-110,0)
    expect_selected(page,1)
    wait_shelf(page)
    real_swipe(context,page,110,0)
    expect_selected(page,0)
    wait_shelf(page)
    real_swipe(context,page,110,0)
    expect_selected(page,0)
    wait_shelf(page)
    # Native vertical wheel/touch remains unblocked on compact layouts.
    assert wheel(page,[(0,20),(0,40)]) == [False,False]
    real_swipe(context,page,0,-110)
    page.wait_for_function("scrollY>20")
    assert selected(page)==0
    # Let the real native fling settle before setting the row and tapping.
    # Otherwise scrollY sampled before the click can differ from the actual
    # position captured in history at the moment of navigation.
    idle(page)
    target=rows(page)[1]-rows(page)[0]
    page.evaluate("offset=>scrollTo({top:offset,behavior:'instant'})",target)
    expect_y(page,target)
    verify_back(page,False)
    verify_back(page,True)
    page.screenshot(path=str(shots/f'v43-shelf-gestures-mobile-{width}-row-back.png'))
    # A contact begun before a category change must not affect the new category.
    touch_event(page,"touchstart",start,start)
    select(page,1)
    touch_event(page,"touchend",end,[])
    expect_selected(page,1)
    final=page.locator(".shop-filters button:not([disabled])").count()-1
    select(page,final)
    real_swipe(context,page,-110,0)
    expect_selected(page,final)
    wait_shelf(page)
    select(page,0)
    page.screenshot(path=str(shots/f"v43-shelf-gestures-mobile-{width}.png"))


def main():
    shots.mkdir(parents=True,exist_ok=True)
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.getenv("CHROME") or None,
                                 args=["--no-sandbox","--disable-dev-shm-usage"])
        for width,height,reduce in [(1440,900,"no-preference"),(1440,900,"reduce"),
                                    (390,844,"no-preference"),(320,568,"reduce")]:
            context=browser.new_context(viewport=dict(width=width,height=height),has_touch=width<800,
                                       is_mobile=width<800,reduced_motion=reduce)
            page=context.new_page()
            errors=[]
            page.on("pageerror",lambda error:errors.append(str(error)))
            fixture(page)
            page.goto(root+"/#san-pham")
            expect(page.locator(".shelf-grid .item")).to_have_count(len(ITEMS))
            wait_shelf(page)
            if width<800:
                mobile(context,page,width)
            else:
                desktop(page,reduce)
            assert not errors,errors
            print(f"PASS {width}x{height} ({reduce}): catalog gestures, bounds and history back",flush=True)
            context.close()
        browser.close()


if __name__=="__main__":
    main()
