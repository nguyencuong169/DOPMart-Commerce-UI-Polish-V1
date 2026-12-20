"""Validate local Vietnamese fonts and the Claude V2 display typography on isolated builds."""
from pathlib import Path
import os, json, uuid
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright, expect

assert os.getenv('DOP_STOREFRONT_DESIGN_FIXTURE')=='1'
base=os.environ['DOP_STOREFRONT_ORIGIN']; root=Path(os.environ['DOP_PREVIEW_OUT'])
local_mock=os.getenv('DOP_STOREFRONT_CLAUDE_HTML', 'http://127.0.0.1:8766')
assert urlsplit(local_mock).hostname == '127.0.0.1'
sample='Ở nhà có vợ, ở công ty có DOP. Chọn đồ uống 12.500₫. Ưu đãi, sữa, ĐẶT HÀNG NHÓM.'
# Same typographic roles; live data names/states do not need to equal artwork copy.
screens=[
 ('Main','/','#hero-section h1','.v2-mood-copy p','h1',False),
 ('Products','/products?category=snacks','#v2-catalog-title','.product-title','h1',False),
 ('Detail','/product?id=sku-12880','.v2-pdp-title','.v2-pdp-facts summary','h1',False),
 ('Deals','/deals','#deals-hero-heading','.v2-deals-ticket-body p','h1',False),
 ('Combos','/products?category=combo','#v2-catalog-title','.v2-combo-hero-copy > p:not(.v2-catalog-kicker)','h1',False),
 ('Group','/group-orders','#v2-group-title','.v2-group-intro p','h1',False),
 ('Community','/community','#v2-community-title','.v2-office-panel p','h1',False),
 ('News','/news','#v2-news-title','.v2-office-feature-copy p','h1',True),
 ('Auth','/login','#login-view .v2-auth-hero h1','.v2-auth-hero p','h1',False),
 ('States','/not-found-font-qa','#v2-not-found-title','.v2-not-found-note','h2',False),
 ('Cart','/cart','#cart-view h1','.cart25-product-name','h1',True),
 ('Checkout','/checkout','#checkout-view h1','#order_name, .checkout25-field label','h1',True),
 ('Account','/account','#account-view h1','.v2-account-metrics a','h1',True),
 ('Orders','/orders','#orders-view h1','.customer26-order-head p','h1',True),
 ('Notify','/account?tab=notifications','#account-view h1','.v2-notifications-view p','h1',True),
]
def look(page, cdp, selector):
 return page.locator(selector).first.evaluate(r"""e=>{
 const s=getComputedStyle(e); return {
 text:e.innerText.trim().replace(/\s+/g,' ').slice(0,95),family:s.fontFamily,weight:s.fontWeight,
 style:s.fontStyle,size:s.fontSize,line:s.lineHeight,spacing:s.letterSpacing,display:s.display
 }}""")
def used(cdp,selector):
 try:
  root_id=cdp.send('DOM.getDocument',{})['root']['nodeId']
  node=cdp.send('DOM.querySelector',{'nodeId':root_id,'selector':selector})['nodeId']
  return cdp.send('CSS.getPlatformFontsForNode',{'nodeId':node})['fonts']
 except Exception:return []
results={}
fonts={}
broken={}
failures=[]
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'])
 req=p.request.new_context(base_url=base)
 user={'name':'Khánh Ánh thử nghiệm','email':uuid.uuid4().hex+'@example.test','password':'Fixture-'+uuid.uuid4().hex}
 assert req.post('/api/customer/register',data=user).ok
 token=req.post('/api/customer/login',data=user).json()['token']
 headers={'Authorization':'Bearer '+token}
 assert req.put('/api/commerce/cart/sku-07617',data={'unitId':'unit-07617-can','quantity':1},headers=headers).ok
 key='sku-07617:unit-07617-can'; quote=req.post('/api/commerce/quote',data={'productIds':[key]},headers=headers).json()
 req.post('/api/commerce/checkout',data={'productIds':[key],'key':uuid.uuid4().hex,'payment':'cod','recipient':'Khánh Ánh','phone':'0900000000','address':'Tầng 5 · QA','expectedTotal':quote['total'],'reviewToken':quote['reviewToken']},headers=headers)
 assert req.put('/api/commerce/cart/sku-07617',data={'unitId':'unit-07617-can','quantity':1},headers=headers).ok
 for w in (1440,320,390,768):
  public=b.new_context(viewport={'width':w,'height':900},reduced_motion='reduce')
  personal=b.new_context(viewport={'width':w,'height':900},reduced_motion='reduce')
  personal.add_init_script("localStorage.setItem('dop_customer_access_token',"+json.dumps(token)+")")
  app=public.new_page(); signed=personal.new_page()
  mock=public.new_page(); mock.route('https://fonts.googleapis.com/**',lambda r:r.abort())
  sessions={}
  for page in (app,signed):
   page.on('response',lambda r:fonts.update({urlsplit(r.url).path:r.status}) if r.request.resource_type=='font' else None)
   page.on('requestfailed',lambda r:broken.update({urlsplit(r.url).path:r.failure}) if r.resource_type=='font' else None)
   session=page.context.new_cdp_session(page)
   session.send('DOM.enable'); session.send('CSS.enable'); sessions[page]=session
  for label, path, head, copy, m_head, auth in screens:
   try:
    page=signed if auth else app; cdp=sessions[page]
    page.goto(base+path+('&' if '?' in path else '?')+'ui=v2',wait_until='domcontentloaded')
    expect(page.locator(head).first).to_be_visible(timeout=8000)
    page.evaluate("document.fonts.ready")
    app_head=look(page,cdp,head); app_head['fonts']=used(cdp,head)
    assert app_head['fonts'] and all(f['isCustomFont'] and 'Be Vietnam Pro' in f['familyName'] for f in app_head['fonts']), (label,w,app_head)
    assert page.locator(head).first.evaluate('e=>{const r=document.createRange();r.selectNodeContents(e);return [...r.getClientRects()].every(x=>x.left>=-2&&x.right<=innerWidth+2)}'),(label,w,'heading clipped at viewport')
    if label=='Main':
     kicker = page.locator('.v2-mood-copy .v2-kicker').first
     expect(kicker).to_be_visible()
     assert kicker.evaluate('e=>parseFloat(getComputedStyle(e).fontSize)')>=12
     if w==1440: expect(page.locator(head)).to_have_css('line-height','61.2px')
    if label in ('Main','Deals','Products','Community','News') and w in (390,1440):
     (root/'shots').mkdir(exist_ok=True)
     page.screenshot(path=root/'shots'/f'{label}-{w}.jpg',type='jpeg',quality=88,animations='disabled')
    if label=='Main':
     next_slide=page.get_by_role('button',name='Slide sau',exact=True)
     for index in (2,3):
      next_slide.click()
      expect(page.locator('.campaign-counter')).to_have_text(f'{index}/3')
      assert page.locator('.campaign-title').evaluate('e=>{const r=document.createRange();r.selectNodeContents(e);return [...r.getClientRects()].every(x=>x.left>=-2&&x.right<=innerWidth+2)}'),(w,index,'hero slide title clipped')
     if w==390:
      page.locator('.v2-mood-copy .v2-kicker').scroll_into_view_if_needed()
      page.locator('.v2-mood-copy').screenshot(path=root/'shots'/'Mood-390.jpg',type='jpeg',quality=88,animations='disabled')
    app_copy=look(page,cdp,copy) if page.locator(copy).count() else None
    if app_copy: app_copy['fonts']=used(cdp,copy)
    if w==1440:
     mock.goto(local_mock+'/'+label+'.dc.html',wait_until='domcontentloaded')
     expect(mock.locator(m_head).first).to_be_visible(timeout=5000)
     reference=look(mock,None,m_head)
     for attr in ('size','style','weight','spacing'):
      if attr=='spacing':
       current,source=(app_head[attr],reference[attr])
       if current=='normal' or source=='normal': assert current==source,(label,attr,current,source)
       else: assert abs(float(current.rstrip('px'))-float(source.rstrip('px')))<0.02,(label,attr,current,source)
      else: assert app_head[attr]==reference[attr],(label,attr,app_head[attr],reference[attr])
    else:reference=None
    results[f'{label}/{w}']={'head':app_head,'body':app_copy,'reference':reference}
    print(label,w,app_head['family'],app_head['weight'],app_head['style'],app_head['size'],
      [(f['familyName'],f['postScriptName'],f['glyphCount']) for f in app_head['fonts']],
      'vs',None if not reference else [reference[k] for k in ('family','weight','style','size')],flush=True)
   except Exception as e:
    print('FAIL',label,w,str(e).split('Call log')[0][:450],flush=True)
    failures.append((label,w,str(e)))
  page=app
  coverage=page.evaluate("""async example=>{await document.fonts.ready; const rows=[];
   for(const [f,d] of [['Be Vietnam Pro','italic 900'],['Inter','normal 500']]){
    const faces=await document.fonts.load(d+' 30px "'+f+'"',example);
    rows.push([f,faces.map(x=>[x.style,x.weight,x.status,x.unicodeRange])]);
   }
   return rows;
  }""",sample)
  print('Coverage',w,coverage,flush=True)
  for family,style in [('Be Vietnam Pro','italic 900'),('Inter','normal 500')]:
   selector='#v2-vietnamese-font-probe'
   page.evaluate('''([family,style,example])=>{const el=document.createElement('p');el.id='v2-vietnamese-font-probe';
    el.style.cssText='position:fixed;left:0;top:0;margin:0;pointer-events:none;font:'+style+' 24px "'+family+'"';
    el.textContent=example;document.body.append(el)}''',[family,style,sample])
   # Give the browser a painted frame for CDP's used-font list, not merely a mounted DOM node.
   page.locator(selector).evaluate("e=>e.getBoundingClientRect().width")
   measured=[]
   for _ in range(4):
    page.evaluate("()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))")
    measured=used(sessions[page],selector)
    if measured:break
   assert measured and all(face['isCustomFont'] and family in face['familyName'] for face in measured),(family,w,measured)
   page.locator(selector).evaluate('e=>e.remove()')
  page.goto(base+'/?ui=v1',wait_until='domcontentloaded')
  expect(page.locator('html')).to_have_attribute('data-storefront-design','v1')
  expect(page.locator('.v2-stage-home')).to_have_count(0)
  assert page.evaluate("()=>[...document.querySelectorAll('link[rel=stylesheet]')].every(e=>!e.href.includes('/assets-v2/'))")
  public.close(); personal.close()
 b.close()
(root/'metrics.json').write_text(json.dumps({'samples':results,'fontResponses':fonts,'fontFailures':broken},ensure_ascii=False,indent=2))
print('FINISH',len(results),'samples;',len(fonts),'font files;',broken,flush=True)
assert not broken and all(value in (200,304) for value in fonts.values()), (broken,fonts)
assert not failures, failures
