"""Check the merged V43 motion, browser history and authenticated cart API contract."""
import os
from urllib.parse import urlparse
from playwright.sync_api import expect, sync_playwright
from v43_detail_fixtures import root, assets, products
with sync_playwright() as pw:
 browser=pw.chromium.launch(executable_path=os.environ["CHROME"],args=["--no-sandbox","--disable-dev-shm-usage"])
 for width,height,motion in [(1440,900,"no-preference"),(390,844,"no-preference"),(390,844,"reduce")]:
  page=browser.new_page(viewport=dict(width=width,height=height),reduced_motion=motion,has_touch=width<800)
  errors=[]; writes=[]
  page.on("pageerror",lambda error: errors.append(str(error)))
  page.route("**/api/products?*",lambda r:r.fulfill(json=products))
  page.route("**/api/categories",lambda r:r.fulfill(json=[{"id":"drinks","name":"Đồ uống"},{"id":"candy","name":"Kẹo"}]))
  page.route("**/uploads/products/**",lambda r:r.fulfill(path=assets/urlparse(r.request.url).path.lstrip("/")) if (assets/urlparse(r.request.url).path.lstrip("/")).is_file() else r.fulfill(status=404))
  page.route("**/api/commerce/cart**",lambda r:(writes.append((r.request.url,r.request.post_data_json)),r.fulfill(json={})) if r.request.method=="PUT" else r.fulfill(json=[]))
  page.add_init_script("localStorage.setItem('dop_customer_access_token','local-test-token')")
  page.goto(root+"/#trang-chu")
  page.evaluate("""()=>{
   window.motionLog=[];
   const header=document.querySelector('#topbar'); window.originalHeader=header;
   new MutationObserver(records=>{
     for(const rec of records)for(const x of rec.addedNodes)
       if(x instanceof HTMLElement && x.classList.contains('spatial-ghost-art'))
         window.motionLog.push(x.querySelector('img').src)
   }).observe(document.querySelector('#spatial-ghost'),{childList:true})
  }""")
  page.locator(".hero .explore").click()
  expect(page.locator(".shelf-grid .shop-card")).to_have_count(4)
  expect(page.locator("#viewport")).not_to_have_class("spatial-page-busy")
  page.wait_for_function("!document.querySelector('#viewport').classList.contains('spatial-page-busy')")
  assert page.evaluate("document.querySelector('#topbar')===window.originalHeader")
  assert page.locator(".shelf-grid .shop-card").first.evaluate("x=>!x.style.transform")
  # Start from an actual filtered shelf; both return paths must restore it.
  page.evaluate("location.hash='#san-pham?category=drinks'")
  expect(page.locator(".shelf-grid .shop-card")).to_have_count(3)
  shelf_url=page.url
  def open_bull():
   card=page.locator(".shelf-grid .shop-card-link").filter(has_text="Red Bull")
   card.locator(".main-pack img").evaluate("img=>img.decode()")
   page.wait_for_timeout(820)
   card.click()
   expect(page.locator("#stage>.screen:last-child .detail-polished h1")).to_have_text("Red Bull")
   expect(page.locator("#spatial-ghost .spatial-ghost-art")).to_have_count(0)
  open_bull()
  if motion=="reduce": assert page.evaluate("motionLog.length")==0
  else: assert page.evaluate("motionLog.at(-1)") and "sku-04990" in page.evaluate("motionLog.at(-1)")
  page.locator("#stage>.screen:last-child .detail-polished .direction.next").click()
  expect(page.locator(".screen:last-child h1")).to_contain_text("TH true MILK")
  page.wait_for_timeout(560)
  page.locator("#stage>.screen:last-child .detail-polished .return-list-heading").click()
  expect(page.locator(".shelf-grid .shop-card")).to_have_count(3)
  expect(page).to_have_url(shelf_url)
  expect(page.locator("#spatial-ghost .spatial-ghost-art")).to_have_count(0)
  if motion!="reduce": assert "sku-00362" in page.evaluate("motionLog.at(-1)"),page.evaluate("motionLog")
  open_bull()
  page.locator(".sale-unit-options").get_by_role("button",name="Lốc 3 lon",exact=False).click()
  page.locator(".purchase-btn").click()
  expect(page.locator("#toast")).to_contain_text("Đã thêm")
  assert len(writes)==1 and writes[0][0].endswith("/sku-04990") and writes[0][1]=={"unitId":"rb-3","quantity":1},writes
  page.go_back()
  expect(page).to_have_url(shelf_url)
  expect(page.locator(".shelf-grid .shop-card")).to_have_count(3)
  expect(page.locator("#spatial-ghost .spatial-ghost-art")).to_have_count(0)
  if motion!="reduce":
   page.locator(".shelf-grid .shop-card-link").filter(has_text="Red Bull").click()
   page.set_viewport_size(dict(width=width-10,height=height))
   expect(page.locator("#stage>.screen:last-child .detail-polished h1")).to_have_text("Red Bull")
   expect(page.locator(".detail-stage .pack")).to_be_visible()
   expect(page.locator("#spatial-ghost .spatial-ghost-art")).to_have_count(0)
  # Browser Back after cancelling/settling the ghost, then reverse to Home.
  if motion!="reduce":
   page.go_back()
   expect(page).to_have_url(shelf_url)
  expect(page.locator("#spatial-ghost .spatial-ghost-art")).to_have_count(0)
  if width>=800:
   target=page.locator(".shelf-grid .shop-card-link").filter(has_text="Red Bull")
   target.hover()
   page.wait_for_timeout(480)
   assert target.locator(".pack-back").evaluate("x=>Number(getComputedStyle(x).opacity)>0")
  page.locator("#topbar .brand").click()
  expect(page.locator(".home-fold")).to_be_visible()
  page.wait_for_function("!document.querySelector('#viewport').classList.contains('spatial-page-busy')")
  assert page.evaluate("document.querySelector('#topbar')===window.originalHeader")
  assert not errors,errors
  print(f"PASS {width}×{height} {motion}: header, ghost, current item Back, filters, variant cart")
