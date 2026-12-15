"""Run from the project root after npm run build. Requires Playwright for Python."""
import http.server, threading, os, sys, functools
from pathlib import Path
from playwright.sync_api import sync_playwright
class Quiet(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*args):pass
def host(folder):
 s=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=folder))
 threading.Thread(target=s.serve_forever,daemon=True).start()
 return f'http://127.0.0.1:{s.server_port}/'
base=host('dist')
folder=Path(os.getenv('SHOTS','/tmp/review'))
folder.mkdir(exist_ok=True)
def run(b,w,h):
 p=b.new_page(viewport=dict(width=w,height=h),has_touch=w<1200,is_mobile=w<800,reduced_motion='reduce')
 errors=[]
 p.on('pageerror',lambda e:errors.append(str(e)))
 p.set_default_timeout(4500)
 def wait(t=250):p.wait_for_timeout(t)
 def go(slug):
  p.goto('about:blank')
  p.goto(base+'?demo=1#'+slug)
  p.wait_for_selector('.screen')
  wait()
 def shot(a):
  wait(120)
  assert p.evaluate('document.documentElement.scrollWidth<=innerWidth+1'),a
  p.screenshot(path=folder/f'{w}-{a}.png')
 def click(s):
  p.locator(s).first.click()
  wait()
 def back():
  p.go_back();wait(400)
 go('trang-chu');shot('home')
 p.locator('.home-collections').evaluate('e=>e.scrollIntoView()')
 wait()
 for i in range(3):
  if i: click(f'.tour-tabs button:nth-child({i+1})')
  link=p.locator('.tour-all:visible')
  assert link.count()==1
  assert link.evaluate('e=>{const r=e.getBoundingClientRect();return e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))}'), 'covered link'
  shot('tour'+str(i))
 print(w,'tour ok',flush=True)
 go('san-pham');shot('catalog')
 click('.shelf-grid .shop-card-link');shot('detail')
 click('.detail-qty button:last-child')
 assert p.locator('.detail-qty output').inner_text()=='2'
 click('.purchase-btn')
 click('#topbar [data-act=cart]');shot('cart')
 assert p.locator('.qty output').first.inner_text()=='2'
 click('[data-act=checkout]');shot('checkout')
 p.fill('#checkout [name=name]','Nguyệt')
 back()
 assert p.locator('.qty').count()>0,'back to cart'
 click('[data-act=checkout]')
 assert p.input_value('#checkout [name=name]')=='Nguyệt','draft'
 back();back()
 assert p.locator('.purchase-btn').is_visible() and not p.locator('[role=dialog]').count(),'detail'
 back()
 assert p.locator('.shelf-grid').count(),'shelf'
 print(w,'history ok',flush=True)
 go('combo-4');shot('combo')
 go('dat-hang-nhom');shot('group')
 assert not errors,errors
 p.close()
if __name__=='__main__':
 with sync_playwright() as pw:
  b=pw.chromium.launch(executable_path=os.getenv('CHROME'),args=['--no-sandbox'])
  for size in sys.argv[1:] or ['320x568','390x844','768x1024','844x390','915x412','1024x768','1440x900']:
   run(b,*map(int,size.split('x')))
