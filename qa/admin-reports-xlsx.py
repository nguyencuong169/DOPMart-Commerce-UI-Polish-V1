import os,re,subprocess,zipfile
from openpyxl import load_workbook
from pathlib import Path
from urllib.parse import parse_qs,urlsplit,urlencode
from datetime import datetime
from playwright.sync_api import sync_playwright, expect
assert re.fullmatch(r'postgresql://[^@]+@127\.0\.0\.1:\d+/dopmart_qa_[a-z_]+',os.environ['DATABASE_URL'])
base='http://127.0.0.1:5174';api='http://127.0.0.1:3000/api'
out=Path(os.getenv('DOP_REPORTS_XLSX_OUTPUT','/tmp/dop-reports-xlsx-proof'));out.mkdir(exist_ok=True)
def sql(q):
 return subprocess.check_output(['psql',os.environ['DATABASE_URL'],'-AXt','-v','ON_ERROR_STOP=1','-c',q],text=True).strip()
def snapshot(q):
 f,t=q['from'][0],q['to'][0]
 datetime.fromisoformat(f);datetime.fromisoformat(t)
 return sql(f"""SELECT count(*)||'|'||coalesce(sum(total),0) FROM "Order"
 WHERE status='completed' AND coalesce("completedAt","createdAt") >= '{f}'::timestamptz AT TIME ZONE 'UTC'
 AND coalesce("completedAt","createdAt") < '{t}'::timestamptz AT TIME ZONE 'UTC'""")
def staff_token(request,email):
 r=request.post(api+'/auth/login',data={'email':email,'password':os.environ['PASS_QA']})
 assert r.ok,r.text()
 return {'Authorization':'Bearer '+r.json()['accessToken']}
def revenue_response(r):
 return '/admin/reports/revenue?' in r.url and 'format=' not in r.url and r.ok
def read_export(page,button,name,sheet='Đơn hàng'):
 with page.expect_download() as ready:
  button.click()
 dl=ready.value
 assert dl.suggested_filename.endswith('.xlsx')
 file=out/(name+'.xlsx')
 dl.save_as(file)
 with zipfile.ZipFile(file) as archive:
  assert archive.testzip() is None
 workbook=load_workbook(file)
 assert workbook.sheetnames==['Tổng hợp',sheet]
 assert workbook[sheet].freeze_panes=='A2' and workbook[sheet].auto_filter.ref
 assert workbook['Tổng hợp']['B2'].is_date
 values=list(workbook[sheet].values)
 summary=dict(list(workbook['Tổng hợp'].values)[1:])
 headers=values[0]
 return [dict(zip(headers,v)) for v in values[1:]],summary
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox'])
 a=b.new_page(viewport={'width':1440,'height':900},timezone_id='America/Los_Angeles',accept_downloads=True)
 a.set_default_timeout(9000)
 a.goto(base+'/login')
 a.locator('input[type=email]').fill('tu.anh.admin@dopmart.vn')
 a.locator('input[type=password]').fill(os.environ['PASS_QA'])
 a.locator('button[type=submit]').click()
 a.wait_for_url(base+'/')
 manager=staff_token(a.request,'hung.cuong.admin@dopmart.vn')
 forbidden=staff_token(a.request,'ngoc.anh.admin@dopmart.vn')
 with a.expect_response(revenue_response) as one:
  a.goto(base+'/reports?period=today')
 first=one.value.json();query=parse_qs(urlsplit(one.value.url).query)
 existing_conditions={k:query[k][0] for k in ('from','to')}
 same_range=api+'/admin/reports/revenue?'+urlencode(existing_conditions)
 assert a.request.get(same_range,headers=forbidden).status==403
 export=a.get_by_role('button',name=re.compile('Xuất Excel doanh thu kỳ'))
 heading=a.get_by_role('heading',name='Doanh thu và lãi gộp')
 section=a.locator('section').filter(has=heading)
 period_note=a.locator('.report-period-note')
 key_metrics=section.locator('.revenue-summary--key')
 expect(period_note).to_contain_text(f"{first['total']} đơn đã giao")
 expect(export).to_be_enabled()
 expect(export).to_have_class(re.compile('pos-btn--primary'))
 expect(a.get_by_role('button',name=re.compile('Làm mới'))).to_have_class(re.compile('pos-btn--ghost'))
 assert a.evaluate('''() => {
  const main=document.querySelector('.revenue-summary--key dd');
  const secondary=document.querySelector('.revenue-summary:not(.revenue-summary--key) dd');
  return parseFloat(getComputedStyle(main).fontSize)>parseFloat(getComputedStyle(secondary).fontSize);
 }''')
 a.screenshot(path=out/'01-Doanh-thu-truoc-khi-don-hoan-tat.png',animations='disabled')
 before, initial_sheet=read_export(a,export,'01-Doanh-thu-truoc')
 assert initial_sheet['Đơn đã giao']==first['total']
 assert len(before)==first['total']
 assert snapshot(query)==f"{first['total']}|{first['summary']['completedOrderRevenue']}"
 # A separate manager completes one already-shipping order from the seeded disposable database.
 order='demo-order-shipping'
 old_order=sql(f"""SELECT status||'|'||total FROM "Order" WHERE id='{order}'""")
 print('Fixture',order,old_order,'before',first['total'],first['summary']['completedOrderRevenue'],flush=True)
 status,delta=old_order.split('|'); assert status=='shipping'
 changed=a.request.patch(api+'/admin/orders/'+order,headers=manager,data={'status':'completed','expectedStatus':'shipping'})
 assert changed.ok,changed.text()
 exported, sheet_totals=read_export(a,export,'02-Doanh-thu')
 assert len(exported)==len(before)+1
 completed=next(row for row in exported if row['Mã đơn']==order)
 assert isinstance(completed['Ngày ghi nhận (giờ Việt Nam)'],datetime) and isinstance(completed['Tổng tiền đơn'],int)
 assert isinstance(exported[0]['Mã đơn'],str)
 assert sum(row['Tổng tiền đơn'] for row in exported)==first['summary']['completedOrderRevenue']+int(delta)
 assert sheet_totals['Đơn đã giao']==len(exported)
 assert sheet_totals['Tổng tiền đơn (VND)']==sum(row['Tổng tiền đơn'] for row in exported)
 expect(period_note).to_contain_text(f"{len(exported)} đơn đã giao")
 expect(a.locator('tr:visible').filter(has_text=order)).to_be_visible()
 expect(section).to_contain_text(f"{sheet_totals['Tổng tiền đơn (VND)']:,}".replace(',','.'))
 expect(key_metrics.get_by_text('Lỗ gộp sau giảm giá',exact=True)).to_be_visible()
 expect(key_metrics.locator('.report-tone--negative')).to_contain_text('-1.796')
 sky_color=key_metrics.locator('.report-tone--info').evaluate("e=>getComputedStyle(e).color")
 assert key_metrics.locator('.report-tone--negative').evaluate("e=>getComputedStyle(e).color!==getComputedStyle(e.closest('dl').querySelector('.report-tone--info')).color")
 a.screenshot(path=out/'02-Doanh-thu-khop-XLSX.png',animations='disabled')
 report=a.request.get(same_range,headers=manager).json()
 assert report['total']==len(exported)
 assert a.request.get(same_range+'&format=workbook-data',headers=forbidden).status==403
 assert a.request.get(same_range+'&format=csv',headers=manager).json()['csv'].startswith('"Mã đơn"')
 print('XLSX, current screen and DB agree after second admin completes order:',len(exported),sheet_totals['Tổng tiền đơn (VND)'],flush=True)
 # Verify all 3 time windows against database aggregates and dashboard, using browser controls.
 for label,key in [('Hôm nay','today'),('7 ngày','week'),('Tháng này','month')]:
  if key!='today':
   with a.expect_response(revenue_response) as resp:
    a.get_by_role('button',name=label,exact=True).click()
   rq=parse_qs(urlsplit(resp.value.url).query);report=resp.value.json()
  else:
   rq=query
  fields={k:rq[k][0] for k in ('from','to')}
  got=a.request.get(api+'/admin/dashboard?'+urlencode({**fields,'chartFrom':query['from'][0],'chartTo':query['to'][0]}),headers=manager)
  assert got.ok,got.text()
  for field in ('completedOrders','completedOrderRevenue','completedOrderNetProfit','completedOrderCogs','completedOrderNetMerchandiseRevenue'):
   assert report['summary'][field]==got.json()[field],(label,field)
  assert snapshot(rq)==f"{report['total']}|{report['summary']['completedOrderRevenue']}",(label,report)
  local_from=datetime.fromisoformat(rq['from'][0])
  assert local_from.hour==17 and local_from.minute==0, rq
 print('Today / 7 days / month: DB, API and Dashboard reconcile; Vietnam time from Los Angeles context; manager allowed, product role denied.',flush=True)
 # Verify a known-cost profitable period also has the explicit sign and its own tone.
 sql("""INSERT INTO "Order"(id,"customerId",status,subtotal,total,"createdAt","completedAt")
 VALUES('qa-report-profit','seed-customer-1','completed',20000,20000,now() AT TIME ZONE 'UTC',now() AT TIME ZONE 'UTC');
 INSERT INTO "OrderItem"(id,"orderId","productId",quantity,"unitPrice","unitCostAtSale")
 SELECT 'qa-report-profit-line','qa-report-profit',id,1,20000,1000 FROM "Product" ORDER BY id LIMIT 1;""")
 with a.expect_response(revenue_response):
  a.get_by_role('button',name=re.compile('Làm mới')).click()
 expect(key_metrics.get_by_text('Lãi gộp sau giảm giá',exact=True)).to_be_visible()
 expect(key_metrics.locator('.report-tone--positive')).to_be_visible()
 a.set_viewport_size({'width':390,'height':844})
 a.screenshot(path=out/'08-Doanh-thu-mobile-co-lai.png',animations='disabled')
 a.set_viewport_size({'width':1440,'height':900})
 # Add one completed legacy fixture with a missing sale-time cost, not a zero cost.
 sql("""INSERT INTO "Order"(id,"customerId",status,subtotal,total,"createdAt","completedAt")
 VALUES('qa-report-cost-unknown','seed-customer-1','completed',17400,17400,(now() AT TIME ZONE 'UTC')-interval '1 min',NULL);
 INSERT INTO "OrderItem"(id,"orderId","productId",quantity,"unitPrice","unitCostAtSale")
 SELECT 'qa-report-cost-line','qa-report-cost-unknown',id,1,17400,NULL FROM "Product" ORDER BY id LIMIT 1;""")
 with a.expect_response(revenue_response):
  a.get_by_role('button',name=re.compile('Làm mới')).click()
 expect(key_metrics.locator('.report-tone--warning')).to_contain_text('Chưa đủ dữ liệu')
 expect(key_metrics.get_by_text('Thiếu giá vốn',exact=True)).to_be_visible()
 amber_color=key_metrics.locator('.report-tone--warning').evaluate("e=>getComputedStyle(e).color")
 assert sky_color != amber_color
 expect(a.locator('tr:visible').filter(has_text='qa-report-cost-unknown')).to_contain_text('Theo ngày tạo')
 expect(a.locator('tr:visible').filter(has_text='qa-report-cost-unknown')).to_contain_text('Chưa đủ dữ liệu')
 unknown_rows, unknown_summary=read_export(a,export,'03-Thieu-gia-von')
 row=next(x for x in unknown_rows if x['Mã đơn']=='qa-report-cost-unknown')
 assert unknown_summary['Giá vốn hàng bán (VND)'] is None
 assert row['Giá vốn'] is None and row['Lãi gộp sau giảm giá'] is None and row['Dùng ngày tạo thay thế']=='Có',row
 print('Missing cost remains unknown in UI and blank in XLSX; legacy uses created timestamp with explicit label.',flush=True)
 # Check real inventory and search CSV match the same on-screen rows.
 inv_tab=a.get_by_role('tab',name='Tồn kho',exact=True)
 a.get_by_role('tab',name='Doanh thu',exact=True).focus()
 a.keyboard.press('ArrowRight')
 expect(inv_tab).to_be_focused()
 expect(inv_tab).to_have_attribute('aria-selected','true')
 tbl=a.locator('#reports-panel-inventory table')
 expect(tbl.locator('tbody tr').first).to_contain_text('Tổng cộng')
 expect(tbl.locator('.report-stock-capital.report-tone--info')).to_be_visible()
 assert tbl.locator('.report-stock-capital.report-tone--info').evaluate("el=>getComputedStyle(el).color")==sky_color
 inv=a.get_by_role('button',name=re.compile('Xuất Excel tồn hiện tại'))
 expect(inv).to_be_enabled()
 expect(inv).to_have_class(re.compile('pos-btn--primary'))
 a.screenshot(path=out/'04-Ton-kho-desktop.png',animations='disabled')
 full, itotals=read_export(a,inv,'04-Ton-kho',sheet='Tồn kho')
 assert itotals['Số sản phẩm']==sum(r['Số sản phẩm'] for r in full)
 tr=tbl.locator('tbody tr').filter(has_not_text='Tổng cộng')
 assert tr.count()==len(full)
 for i, item in enumerate(full):
  c=tr.nth(i).locator('td').all_text_contents()
  assert c[0]==item['Danh mục'] and int(c[1])==item['Số sản phẩm'], (c,item)
  for index,key in [(2,'Giá trị tồn theo giá vốn'),(3,'Giá trị tồn theo giá bán'),(4,'Lãi gộp tiềm năng')]:
   value=item[key]
   if value is not None:
    assert int(re.sub(r'[^\d-]','',c[index]))==value,(c,item)
   else:
    assert c[index]=='Chưa đủ dữ liệu',c
 search=a.locator('input.pos-search:visible').first
 search.fill('khong co danh muc qa 987')
 expect(tbl.get_by_text('Không có danh mục phù hợp.')).to_be_visible()
 expect(a.get_by_role('button',name=re.compile('Xuất Excel kết quả lọc'))).to_be_disabled()
 import unicodedata
 label=full[0]['Danh mục']
 label=''.join(ch for ch in unicodedata.normalize('NFD',label) if not unicodedata.combining(ch)).replace('Đ','D').replace('đ','d')
 search.fill(label)
 filtered, totals=read_export(a,a.get_by_role('button',name=re.compile('Xuất Excel kết quả lọc')),'05-Ton-kho-theo-bo-loc',sheet='Tồn kho')
 assert totals['Số danh mục']==1
 assert filtered==[full[0]],filtered
 print('Inventory XLSX reconciles displayed rows; accentless search and empty-state export lock passed.',flush=True)
 search.fill('')
 for w,h in [(320,640),(375,812),(390,844),(768,900),(1440,900)]:
  a.set_viewport_size({'width':w,'height':h})
  assert a.evaluate('document.documentElement.scrollWidth<=innerWidth'), ('inventory',w)
  if w==390:
   a.screenshot(path=out/'05-Ton-kho-mobile.png',animations='disabled')
  a.get_by_role('tab',name='Doanh thu',exact=True).click()
  expect(heading).to_be_visible()
  assert a.evaluate('document.documentElement.scrollWidth<=innerWidth'), ('revenue',w)
  if w==390:
   a.screenshot(path=out/'06-Doanh-thu-mobile.png',animations='disabled')
  inv_tab.click()
 print('Both report tabs: no horizontal document overflow at five widths; keyboard tab switching passed.',flush=True)
 # With a known-cost catalog, mobile hides two zero-count warnings.
 a.set_viewport_size({'width':390,'height':844})
 mobile_total = a.get_by_label('Tổng giá trị tồn kho theo bộ lọc')
 expect(mobile_total).to_be_visible()
 expect(mobile_total.locator('.report-stock-capital.report-tone--info')).to_be_visible()
 assert mobile_total.locator('.report-stock-capital.report-tone--info').evaluate("el=>getComputedStyle(el).color")==sky_color
 expect(a.locator('#reports-panel-inventory .report-stock-warnings:visible')).to_have_count(0)
 with a.expect_response(lambda r:r.url.endswith('/api/admin/products') and r.ok):
  sql("""UPDATE "Product" SET "costKnown"=false WHERE id=(
  SELECT p.id FROM "Product" p JOIN "Inventory" i ON i."productId"=p.id
  WHERE p.active AND i.quantity>0 AND p."costKnown" ORDER BY p.id LIMIT 1);""")
  a.get_by_role('button',name=re.compile('Làm mới')).click()
 expect(mobile_total.get_by_text('1 SKU thiếu giá vốn',exact=True)).to_be_visible()
 expect(mobile_total.locator('.report-stock-capital.report-tone--warning')).to_contain_text('Chưa đủ dữ liệu')
 assert mobile_total.locator('.report-stock-capital.report-tone--warning').evaluate("el=>getComputedStyle(el).color")==amber_color
 expect(mobile_total.get_by_text('Chưa đủ dữ liệu',exact=True)).to_have_count(2)
 expect(mobile_total.get_by_text(re.compile('SKU thiếu giá cơ sở'))).to_have_count(0)
 expect(a.locator('#reports-panel-inventory .report-stock-warnings:visible')).to_have_count(2)
 a.screenshot(path=out/'07-Ton-kho-mobile-co-canh-bao.png',animations='disabled')
 a.set_viewport_size({'width':1440,'height':900})
 print('Primary/secondary styles, larger revenue KPI and conditional mobile missing-price warnings passed.',flush=True)
 # A slow export must not rewrite the report after the user chooses another period.
 a.get_by_role('tab',name='Doanh thu',exact=True).click()
 expect(export).to_be_enabled()
 hold=[]
 downloads=[]
 a.on('download',lambda download:downloads.append(download.suggested_filename))
 mask='**/api/admin/reports/revenue?*'
 def pause(route):
  if 'format=workbook-data' in route.request.url: hold.append(route)
  else: route.continue_()
 a.route(mask,pause)
 export.click()
 expect(a.get_by_role('button',name=re.compile('Xuất Excel doanh thu kỳ'))).to_be_disabled()
 with a.expect_response(revenue_response):
  a.get_by_role('button',name='Hôm nay',exact=True).click()
 assert hold
 with a.expect_response(lambda r:'format=workbook-data' in r.url):
  hold[0].fulfill(response=hold[0].fetch())
 expect(a.locator('.report-period-note')).not_to_contain_text('–')
 expect(export).to_be_enabled()
 assert not downloads,downloads
 a.unroute(mask)
 print('Changing period while export is in flight ignores the old response and does not download.',flush=True)
 # More than 20 real fixture rows: workbook is full, not just the visible second page.
 sql("""INSERT INTO "Order"(id,"customerId",status,subtotal,total,"createdAt","completedAt")
 SELECT 'qa-report-batch-'||i,'seed-customer-1','completed',1000,1000,now() AT TIME ZONE 'UTC',
 (now() AT TIME ZONE 'UTC') - make_interval(secs=>i) FROM generate_series(1,23) i;""")
 with a.expect_response(revenue_response):
  a.get_by_role('button',name=re.compile('Làm mới')).click()
 a.get_by_role('button',name='Trang sau').click()
 expect(a.get_by_text('Trang 2 / 2',exact=True)).to_be_visible()
 many, summary=read_export(a,export,'06-Doanh-thu-nhieu-trang')
 assert len(many)>20 and len(many)==summary['Đơn đã giao']
 expect(a.get_by_text('Trang 2 / 2',exact=True)).to_be_visible()
 print('Exported all orders and retained page 2.',flush=True)
 b.close()
