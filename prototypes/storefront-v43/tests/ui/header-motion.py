import os
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
import re
root=os.getenv('V43_URL','http://127.0.0.1:5175').rstrip('/')
shots=os.getenv('CATALOG_SHOTS')
hook="""window.shelfAnimations=[]; {const base=Element.prototype.animate; Element.prototype.animate=function(frame,timing){if(this.matches('.shelf-grid .pair,.shelf-grid .ensemble,.shelf-grid strong,.shelf-grid .price-line,.tour-row .shop-card'))window.shelfAnimations.push({part:this.className||this.tagName,isHome:this.matches('.tour-row .shop-card'),delay:timing?.delay??0,duration:timing?.duration??0,from:frame[0]?.transform,to:frame[frame.length-1]?.transform});return base.call(this,frame,timing)}}"""
with sync_playwright() as p:
 browser=p.chromium.launch(executable_path=os.getenv('CHROME','/usr/bin/chromium'),args=['--no-sandbox','--disable-dev-shm-usage'])
 for w,h,touch,reduced in [(320,568,True,True),(390,844,True,False),(844,390,True,True),(900,720,False,True),(1440,900,False,False),(1920,1080,False,True)]:
  page=browser.new_page(viewport={'width':w,'height':h},has_touch=touch,reduced_motion='reduce' if reduced else 'no-preference')
  page.add_init_script(hook)
  errors=[]
  page.on('pageerror',lambda e:errors.append(str(e)))
  page.goto(root+'/#san-pham')
  cards=page.locator('.shelf-grid .shop-card')
  assert cards.count()>10
  title=page.locator('.shelf-heading h1')
  assert 'Dancing Script' in title.evaluate('(e)=>getComputedStyle(e).fontFamily')
  milk=cards.filter(has=page.locator('strong',has_text=re.compile('^TH true MILK không đường$')))
  expect(milk.locator('strong')).to_be_visible()
  bar=page.locator('.shop-filters')
  assert bar.evaluate('(e)=>e.getBoundingClientRect().right<=innerWidth+1')
  assert bar.locator('button > span').count()==0
  expect(bar.get_by_role('button',name='Đồ uống',exact=True)).to_have_attribute('title','Đồ uống')
  assert page.locator('.shelf-heading').evaluate('(e)=>getComputedStyle(e).borderBottomWidth')=='0px'
  assert float(milk.locator('.shade').evaluate('(e)=>getComputedStyle(e).opacity'))>=.94
  sizes=cards.filter(has=page.locator('strong',has_text=re.compile('^TH true MILK ít đường$'))).locator('.card-size').all_text_contents()
  assert {s.strip('· ') for s in sizes}=={'180 ml','110 ml'},sizes
  if w in (320,390): assert bar.bounding_box()['x']>w*.70
  if w>=900: assert bar.bounding_box()['x']>title.bounding_box()['x']
  assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
  assert page.evaluate("""async () => {
   const fonts=await document.fonts.load('700 26px "Dancing Script"', "Đồ uống Snack");
   return fonts.length>0&&fonts.every(font=>font.status==="loaded");
  }""")
  assert milk.locator('.shop-art').evaluate('(el)=> getComputedStyle(el).overflowX')=='visible'
  if not reduced:
   page.wait_for_function("shelfAnimations.some(e=>e.part==='price-line')")
   timing=page.evaluate("shelfAnimations")
   assert min(e['delay'] for e in timing if e['part']=='price-line')-min(e['delay'] for e in timing if e['part']=='STRONG')==25
   assert {e['duration'] for e in timing if e['part']=='pair'}==({555} if w>=900 else {470})
  else:
   assert page.evaluate('shelfAnimations.length')==0
  if touch or reduced:
   expect(milk.locator('.pack-back')).to_be_hidden()
  if w==1440:
   front=milk.locator('.main-pack')
   back=milk.locator('.pack-back')
   expect(back).to_have_attribute('aria-hidden','true')
   assert back.evaluate('(e)=>getComputedStyle(e).opacity')=='0'
   page.wait_for_timeout(800)
   milk.locator('.shop-art').hover()
   expect(back).to_have_css('opacity','1')
   page.wait_for_timeout(160)
   front_img=front.locator('img')
   back_img=back.locator('img')
   assert front_img.evaluate('(e)=>e.currentSrc')==back_img.evaluate('(e)=>e.currentSrc')
   assert '/uploads/products/' in front_img.evaluate('(e)=>e.currentSrc')
   assert back.bounding_box()['x']>front.bounding_box()['x']
   assert back.bounding_box()['height']<front.bounding_box()['height']
   assert int(front.evaluate('(e)=>getComputedStyle(e).zIndex'))>0
  page.wait_for_timeout(700)
  if shots and w in (390,1440): page.screenshot(path=str(Path(shots)/f'DOP-v43-catalog-{w}.png'))
  if w==1440:
   page.mouse.move(2,2)
   expect(back).to_have_css('opacity','0')
  b=page.get_by_role('button',name='Đồ uống',exact=True)
  page.evaluate('window.shelfAnimations=[]')
  b.click()
  expect(page.locator('.shelf-heading h1')).to_have_text('Đồ uống')
  def assert_left_sweep():
   if reduced:
    assert page.evaluate('shelfAnimations.length')==0
    return
   sweep=page.evaluate("""shelfAnimations.filter(e=>e.part==='pair'&&e.from.includes('vw'))""")
   assert len(sweep)>=2,sweep
   assert {'translate3d(-40vw,0,0)','translate3d(-58vw,0,0)'}.issubset({e['from'] for e in sweep}),sweep
   assert all(e['to']=='translate3d(0,0,0)' for e in sweep),sweep
   first={start:min(e['delay'] for e in sweep if e['from']==start) for start in {e['from'] for e in sweep}}
   assert first['translate3d(-58vw,0,0)']<first['translate3d(-40vw,0,0)'],first
  assert_left_sweep()
  page.evaluate('window.shelfAnimations=[]')
  page.get_by_role('button',name='Snack',exact=True).click()
  expect(title).to_have_text('Snack')
  assert_left_sweep()
  page.evaluate('window.shelfAnimations=[]')
  b.click()
  expect(title).to_have_text('Đồ uống')
  assert_left_sweep()
  page.go_back()
  expect(title).to_have_text('Snack')
  page.go_back()
  expect(title).to_have_text('Đồ uống')
  page.go_back()
  expect(title).to_have_text('Sản phẩm')
  page.goto(root+'/?qa=home')
  expect(page.locator(".home-collections")).to_be_attached()
  page.evaluate('window.scrollTo(0,document.querySelector(".home-collections").offsetTop+8)')
  expect(page.locator('.tour-title')).to_have_text('Sản phẩm mới')
  assert 'Dancing Script' in page.locator('.tour-title').evaluate('(e)=>getComputedStyle(e).fontFamily')
  if not reduced: page.wait_for_function("shelfAnimations.some(e=>e.isHome&&e.delay>0)")
  assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
  if w==1440:
   home_card=page.locator('#tour-panel-1 .single-artwork').first
   page.wait_for_timeout(800)
   home_card.locator('.shop-art').hover()
   expect(home_card.locator('.pack-back')).to_have_css('opacity','1')
   assert home_card.locator('.pack-back img').evaluate('(e)=>e.currentSrc')==home_card.locator('.main-pack img').evaluate('(e)=>e.currentSrc')
  if shots and w in (390,1440):
   page.wait_for_timeout(800)
   page.screenshot(path=str(Path(shots)/f'DOP-v43-home-{w}.png'))
  assert not errors,errors
  print(f'PASS {w}x{h}: right catalog, shortened names, Back, responsive view, motion policy')
  page.close()
