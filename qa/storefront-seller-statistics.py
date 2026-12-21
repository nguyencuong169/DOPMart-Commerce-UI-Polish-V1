"""Browser QA: authenticated owner console in V1, V3 and V43, plus Admin report."""
import json
import os
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import expect, sync_playwright

db=urlsplit(os.environ["DATABASE_URL"])
assert os.environ.get("DOP_SELLER_CHECKOUT_FIXTURE") == "1" and db.hostname=="127.0.0.1" and db.path=="/dopmart_qa_seller_stats"
path = Path(os.environ["DOP_STATS_BROWSER_FIXTURE"])
assert str(path).startswith('/tmp/dop-seller-qa.')
state=json.loads((path/'statistics-qa.json').read_text())
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox','--disable-dev-shm-usage'])
    for version,url,width,assets in [
        ('V1','http://127.0.0.1:5173/my-store?ui=v1',1440,'/assets/'),
        ('V3','http://127.0.0.1:5173/my-store?ui=v3',390,'/assets-v3/'),
        ('V43','http://127.0.0.1:5175/#gian-hang-cua-toi',320,'/assets/'),
    ]:
        ctx=browser.new_context(viewport={'width':width,'height':900})
        ctx.add_init_script('localStorage.setItem("dop_customer_access_token",'+json.dumps(state['owner'])+')')
        page=ctx.new_page()
        css=[]
        errors=[]
        page.on('response',lambda r: css.append(urlsplit(r.url).path) if r.request.resource_type=='stylesheet' else None)
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.goto(url)
        page.get_by_role('button',name='Thống kê',exact=True).click()
        panel=page.get_by_role('region',name='Thống kê của quầy')
        expect(panel.get_by_role('list',name='Sản phẩm đã giao')).to_contain_text('2 Lốc × 4 đơn vị lẻ')
        expect(panel.get_by_role('list',name='Sản phẩm đã giao')).to_contain_text('8 đơn vị lẻ')
        expect(panel).to_contain_text('38.000')
        panel.get_by_role('button',name='7 ngày',exact=True).click()
        expect(panel).to_contain_text('50.000')
        expect(panel.get_by_role('list',name='Sản phẩm đã giao')).to_contain_text('10 đơn vị lẻ')
        assert css and all(x.startswith(assets) for x in css),css
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+2') and not errors,errors
        ctx.close()
        print('PASS '+version+' order report: personal scope, date filter, pack quantity, no overflow or CSS crossover',flush=True)

    admin=browser.new_page(viewport={'width':1440,'height':900})
    admin.goto('http://localhost:5174/login')
    admin.locator('#email').fill(os.environ['ADMIN_EMAIL'])
    admin.locator('#password').fill(os.environ['ADMIN_PASSWORD'])
    admin.locator('#submitBtn').click()
    admin.wait_for_url('http://localhost:5174/')
    admin.goto('http://localhost:5174/partner-stores')
    report=admin.get_by_role('region',name='Doanh thu gian hàng tự vận hành')
    shop=report.get_by_role('listitem').filter(has_text='Quầy đối chiếu thống kê')
    expect(shop).to_contain_text('1 phần đơn · 8 đơn vị lẻ')
    expect(shop).to_contain_text('38.000')
    shop.get_by_role('button',name='Xem sản phẩm đã giao · Quầy đối chiếu thống kê').click()
    expect(report.get_by_role('list',name='Sản phẩm của gian hàng đã giao')).to_contain_text('2 Lốc × 4')
    report.get_by_role('button',name='7 ngày').click()
    expect(shop).to_contain_text('2 phần đơn · 10 đơn vị lẻ')
    expect(shop).to_contain_text('50.000')
    print('PASS Admin aggregate and per-SKU view match seller report',flush=True)
    browser.close()
