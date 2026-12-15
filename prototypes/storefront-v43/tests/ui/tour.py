"""Compare a built v36 directory (REFERENCE) to the current dist in the same browser."""
from flows import host,base,folder,sync_playwright,os
from PIL import Image,ImageChops
from io import BytesIO
ref=host(os.environ['REFERENCE'])
def capture(browser,url,w,h,motion=False):
 p=browser.new_page(viewport=dict(width=w,height=h),has_touch=w<800,reduced_motion='no-preference' if motion else 'reduce')
 p.goto(url+'?demo=1')
 p.wait_for_selector('.tour-stage')
 p.evaluate('document.fonts.ready')
 p.locator('.home-collections').evaluate('e=>e.scrollIntoView()')
 p.wait_for_timeout(1000 if motion else 350)
 frames=[]
 for tab in range(3):
  if tab:
   if motion:p.evaluate("window.samples=[];window.tick=t=>{samples.push(t);if(samples.length<100)window.raf=requestAnimationFrame(tick)};window.raf=requestAnimationFrame(tick)")
   p.locator('.tour-tabs button').nth(tab).click()
   p.wait_for_timeout(900 if motion else 320)
   if motion:
    print(w,tab,p.evaluate("""()=>{cancelAnimationFrame(window.raf);let d=samples.slice(1).map((v,i)=>v-samples[i]);return {frames:d.length,averageMs:Math.round((samples.at(-1)-samples[0])/d.length),over50ms:d.filter(v=>v>50).length}}"""),flush=True)
  if not motion:
   assert p.locator('.tour-tabs [aria-selected=true]').inner_text()==['Mới về','Khuyến mãi','Combo'][tab]
   frames.append(Image.open(BytesIO(p.screenshot())).convert('RGB'))
 p.close()
 return frames
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.getenv('CHROME'),args=['--no-sandbox'])
 for w,h in [(390,844),(1440,900)]:
  orig=capture(b,ref,w,h)
  current=capture(b,base,w,h)
  for i,(a,c) in enumerate(zip(orig,current)):
   diff=ImageChops.difference(a,c)
   print(w,i,'pixel diff bounds',diff.getbbox(),flush=True)
   assert not diff.getbbox(), 'Review tour differences'
  capture(b,base,w,h,True)
