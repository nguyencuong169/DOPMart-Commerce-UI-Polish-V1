"""Orders, SKU artwork, stock and revenue reconciliation on the seeded disposable Admin fixture."""
import csv, io, json, os, re, subprocess, uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import Request, urlopen
from urllib.error import HTTPError
from playwright.sync_api import sync_playwright,expect
assert os.getenv("DOP_GROUP_PARITY_FIXTURE") == "1", "Use a disposable PostgreSQL fixture only"
from urllib.parse import urlparse
db=urlparse(os.environ["DATABASE_URL"])
assert db.hostname == "127.0.0.1" and db.path == "/dopmart_qa_admin_critique", db.hostname
root="http://127.0.0.1:3000/api"
email,password=(os.environ["DOP_QA_STAFF_EMAIL"],os.environ["DOP_QA_STAFF_PASSWORD"])
def api(path, method="GET",body=None,token=None,want=None,base=None):
    h={"Content-Type":"application/json"}
    if token:h["Authorization"]="Bearer "+token
    try:
        with urlopen(Request((base or root)+path,method=method,headers=h,data=json.dumps(body).encode() if body is not None else None),timeout=12) as r:
            data=json.load(r)
            assert want is None,(want,r.status,data)
            return data
    except HTTPError as e:
        d=json.loads(e.read())
        assert e.code==want,(path,e.code,d)
        return d
staff=api("/auth/login","POST",dict(email=email,password=password))["accessToken"]
def promo(code,kind,value,**opts):
    return api("/admin/promotions/"+code,"PUT",dict(kind=kind,value=value,**({"minimum":0,"active":True}|opts)),staff)
def customer():
    u=dict(name="Khách đối chiếu",email=uuid.uuid4().hex+"@example.test",password="fixture-"+uuid.uuid4().hex)
    api("/customer/register","POST",u)
    return api("/customer/login","POST",u)["token"]
def cart(t,qty=1):
    api("/commerce/cart/sku-07617","PUT",{"quantity":qty},t)
def quote(t,code=None,want=None):
    return api("/commerce/quote","POST",{"code":code},t,want)
def buy(t, reviewed, code=None, key=None, want=None, **opts):
    review={"expectedTotal":reviewed["total"],"reviewToken":reviewed["reviewToken"]} if reviewed else {}
    return api("/commerce/checkout","POST",dict(key=key or uuid.uuid4().hex,address="Tầng 5, bàn lễ tân",recipient="Khách đối chiếu",phone="0900000000",payment="cod",code=code,**review,**opts),t,want)
def stage(o,s):
    api("/admin/orders/"+o["id"],"PATCH",{"status":s},staff)
vn=timezone(timedelta(hours=7))
now=datetime.now(vn)
start=now.replace(hour=0,minute=0,second=0,microsecond=0)
def params(a=start,b=start+timedelta(days=1),c=start-timedelta(days=6)):
    return urlencode({"from":a.isoformat(),"to":b.isoformat(),"chartFrom":c.isoformat(),"chartTo":b.isoformat()})
def stats(q=None):
    return api("/admin/dashboard?"+(q or params()),token=staff)


def report(q=None, **opts):
    query=q or {"from":start.isoformat(), "to":(start+timedelta(days=1)).isoformat()}
    return api("/admin/reports/revenue?"+urlencode(query|opts),token=staff)


def mutate_fixture(sql, values):
    # A real checkout created the first order. SQL only positions this fixture at a
    # known boundary and adds an archived/unknown-cost order for report coverage.
    program = '''
import pg from 'pg';
const db=new pg.Client(process.env.DATABASE_URL);
await db.connect();
try { await db.query(process.argv[1],JSON.parse(process.argv[2])); } finally { await db.end(); }
'''
    subprocess.run(["node","--input-type=module","-e",program,sql,json.dumps(values)],check=True)


def utc_string(dt):
    return dt.astimezone(timezone.utc).isoformat().replace("+00:00","")


def sql(query, values=[]):
    program = """
import pg from 'pg';
const db=new pg.Client(process.env.DATABASE_URL);await db.connect();
try{ console.log(JSON.stringify((await db.query(process.argv[1],JSON.parse(process.argv[2]))).rows)); }finally{await db.end()}
"""
    return json.loads(subprocess.check_output(["node","--input-type=module","-e",program,query,json.dumps(values)],text=True))
def verify(a,b):
    rows=sql('''SELECT id,total,subtotal-"merchandiseDiscount" net,"shippingFee"-"shippingDiscount" shipping
      FROM "Order" WHERE status='completed' AND COALESCE("completedAt","createdAt") >= $1 AND COALESCE("completedAt","createdAt") < $2''',[utc_string(a),utc_string(b)])
    d=stats(params(a,b)); r=report({"from":a.isoformat(),"to":b.isoformat()})
    keys=["completedOrders","completedOrderRevenue","completedOrderNetMerchandiseRevenue","completedOrderShippingCollected"]
    expected=[len(rows),sum(x["total"] for x in rows),sum(x["net"] for x in rows),sum(x["shipping"] for x in rows)]
    assert [d[k] for k in keys]==[r["summary"][k] for k in keys]==expected
    raw=report({"from":a.isoformat(),"to":b.isoformat()},format="csv")
    csv_rows=list(csv.reader(io.StringIO(raw["csv"])))[1:]
    assert {x[0] for x in csv_rows}=={x["id"] for x in rows}
    assert sum(int(x[10]) for x in csv_rows)==expected[1] and sum(int(x[6]) for x in csv_rows)==expected[2]
    return expected
def inv(sku):
    x=sql('SELECT quantity,"reservedQuantity" FROM "Inventory" WHERE "productId"=$1',[sku])[0]
    p=api("/products/"+sku)["inventory"]
    assert p["quantity"]==x["quantity"] and p["availableQuantity"]==x["quantity"]-x["reservedQuantity"]
    return x["quantity"],x["reservedQuantity"],p["availableQuantity"]
def add(t,sku,unit,qty=1):
    return api("/commerce/cart/"+sku,"PUT",{"unitId":unit,"quantity":qty},t)
def till_now():
    return datetime.now(vn)
sku="sku-00355"; sku2="sku-07617"
before=verify(start,till_now())
day_before=verify(start-timedelta(days=1),start)
stock0=inv(sku); stock20=inv(sku2)
promo("QA-AUDIT2500","fixed",2500)
t=customer()
add(t,sku,"unit-00355-box")
add(t,sku,"unit-00355-pack")
add(t,sku2,"unit-07617-can",2)
q=quote(t,"QA-AUDIT2500")
sale=buy(t,q,"QA-AUDIT2500")
assert all("unitCostAtSale" not in i and "imagePath" not in i for i in sale["items"])
detail=api("/admin/orders/"+sale["id"],token=staff)
assert [(x["unitMultiplier"],x["quantity"]) for x in detail["items"] if x["productId"]==sku] in [[(1,1),(4,1)],[(4,1),(1,1)]]
assert [detail[k] for k in ["subtotal","merchandiseDiscount","total"]]==[q[k] for k in ["subtotal","merchandiseDiscount","total"]]
assert inv(sku)==(stock0[0],stock0[1]+5,stock0[2]-5)
assert inv(sku2)==(stock20[0],stock20[1]+2,stock20[2]-2)
for status in ("confirmed","shipping"):
    stage(sale,status)
    assert verify(start,till_now())==before
    assert inv(sku)==(stock0[0],stock0[1]+5,stock0[2]-5)
stage(sale,"completed")
detail=api("/admin/orders/"+sale["id"],token=staff)
done=datetime.fromisoformat(detail["completedAt"])
assert verify(start,done)==before
after=verify(start,till_now())
assert after==[before[0]+1,before[1]+q["total"],before[2]+q["subtotal"]-q["merchandiseDiscount"],before[3]]
assert inv(sku)==(stock0[0]-5,stock0[1],stock0[2]-5)
assert inv(sku2)==(stock20[0]-2,stock20[1],stock20[2]-2)
stage_err=api("/admin/orders/"+sale["id"],"PATCH",{"status":"completed"},staff,409)
assert sql('SELECT "productId",delta FROM "StockMovement" WHERE reason=$1 ORDER BY 1',["ORDER_DELIVERED:"+sale["id"]])==[{"productId":sku,"delta":-5},{"productId":sku2,"delta":-2}]
assert verify(start,till_now())==after
assert verify(start-timedelta(days=1),start)==day_before
print("PAID",q["subtotal"],q["merchandiseDiscount"],q["total"],"DAY BEFORE",before,"AFTER",after,"STOCK",stock0,inv(sku),stock20,inv(sku2),flush=True)
grp=api("/commerce/group-orders","POST",{"name":"QA group cancel","durationMinutes":30},t)
gpath="/commerce/group-orders/"+grp["id"]
api(gpath+"/items/"+sku2,"PUT",{"unitId":"unit-07617-pack","quantity":1},t)
api(gpath+"/close","POST",{},t)
gq=api(gpath+"/quote","POST",{},t)
gp=api(gpath+"/checkout","POST",dict(key=uuid.uuid4().hex,address="QA",recipient="QA",phone="0900000000",payment="cod",expectedTotal=gq["total"],reviewToken=gq["reviewToken"]),t)
assert inv(sku2)==(stock20[0]-2,stock20[1]+6,stock20[2]-8)
stage(gp,"cancelled")
assert inv(sku2)==(stock20[0]-2,stock20[1],stock20[2]-2)
assert not sql('SELECT id FROM "StockMovement" WHERE reason=$1',["ORDER_DELIVERED:"+gp["id"]])
assert verify(start,till_now())==after
print("CANCELED group no deduction/revenue; returned six reserved units",flush=True)
# A legacy single order with an amount to collect, but no classified discount.
mutate_fixture('''INSERT INTO "Order" (id,"customerId",status,subtotal,discount,total,"createdAt","completedAt")
SELECT 'qa-legacy-unclassified',"customerId",'completed',10000,0,8000,$2::timestamp,$2::timestamp FROM "Order" WHERE id=$1''',[sale["id"],utc_string(till_now()-timedelta(milliseconds=1))])
legacy_id="qa-legacy-unclassified"
old=next(r for r in report()["rows"] if r["id"]==legacy_id)
assert (old["total"],old["merchandiseDiscount"],old["netMerchandiseRevenue"],
        old["unclassifiedDiscount"],old["shippingCollected"],old["needsReconciliation"])==(8000,0,8000,2000,0,False)
assert stats()["completedOrderNetMerchandiseRevenue"]==after[2]+8000
assert report()["summary"]["completedOrderUnclassifiedDiscount"]==2000
assert next(r for r in csv.reader(io.StringIO(report(format="csv")["csv"])) if r[0]==legacy_id)[6]=="8000"
mutate_fixture('UPDATE "Order" SET "shippingFee"=3000,total=11000 WHERE id=$1',[legacy_id])
old=next(r for r in report()["rows"] if r["id"]==legacy_id)
assert (old["total"],old["netMerchandiseRevenue"],old["shippingCollected"],old["needsReconciliation"])==(11000,None,None,True)
assert report()["summary"]["completedOrderUnreconciledCount"]==1
assert stats()["completedOrderNetMerchandiseRevenue"] is None
assert report()["summary"]["completedOrderRevenue"]==after[1]+11000
row=next(r for r in csv.reader(io.StringIO(report(format="csv")["csv"])) if r[0]==legacy_id)
assert row[6]==row[9]=="" and row[10]=="11000" and row[-1]=="Có"
mutate_fixture('UPDATE "Order" SET "shippingFee"=0,total=8000 WHERE id=$1',[legacy_id])
print("PASS: known 8,000 legacy net; ambiguous 11,000 shows saved total but no invented split.",flush=True)
photos=[]
for variant in ("00355","00362"):
    product="sku-"+variant
    add(t,product,"unit-"+variant+"-box")
    pic=buy(t,quote(t))
    photos.append((pic["id"],product))
assert stats()["completedOrderNetMerchandiseRevenue"]==after[2]+8000
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ["CHROME"],args=["--no-sandbox","--disable-dev-shm-usage"])
    page=browser.new_page(viewport={"width":1440,"height":900})
    page.goto("http://127.0.0.1:5174/login")
    page.locator("#email").fill(email)
    page.locator("#password").fill(password)
    page.locator("#submitBtn").click()
    for order_id, product in photos:
        row=page.locator("#ordersBody tr").filter(has_text=order_id)
        expect(row).to_be_visible(timeout=15000)
        expected=f"/uploads/products/{product}/box.webp"
        expect(row.locator("img")).to_have_attribute("src",re.compile(re.escape(expected)+"$"))
        assert page.wait_for_function("""id => [...document.querySelectorAll('#ordersBody tr')].find(tr=>tr.textContent.includes(id))?.querySelector('img')?.naturalWidth > 0""",arg=order_id)
        assert api("/admin/orders/"+order_id,token=staff)["items"][0]["imagePath"]==expected[1:]
    cols=page.locator("#revenueBarSvg .bar-col-group")
    expect(cols.last).to_have_attribute("data-val",f"{after[2]+8000:,}".replace(",",".")+"đ")
    label=page.get_by_text("Doanh thu thuần đơn hoàn thành hôm nay",exact=True)
    expect(label).to_be_visible()
    label.click()
    expect(page.get_by_role("heading",name="Doanh thu và lãi gộp")).to_be_visible()
    expect(page.locator('tbody tr').filter(has_text=sale["id"])).to_contain_text("75.100")
    expect(page.locator('tbody tr').filter(has_text=legacy_id)).to_contain_text("Giảm chưa phân loại")
    expect(page.locator(".revenue-summary--key").get_by_text(re.compile(f"{after[2]+8000:,}".replace(",",r"\.")+r"\s*₫"))).to_be_visible()
    # Both Dashboard and a direct link (including orders outside the list period)
    # must open the actual Admin Orders bill, never a separate POS receipt.
    page.goto("http://127.0.0.1:5174/")
    combo_row=page.locator("#ordersBody tr").filter(has_text="demo-order-combo")
    combo_row.get_by_role("button",name="Xem ›").click()
    expect(page).to_have_url(re.compile(r"/orders\?order=demo-order-combo"))
    bill=page.locator(".receipt-80mm")
    expect(bill).to_contain_text("DOP App")
    expect(bill).to_contain_text("Combo đã mua")
    expect(bill).to_contain_text("Trong combo")
    expect(bill).not_to_contain_text("QUẦY POS_01")
    expect(bill).not_to_contain_text("Đã thanh toán")
    page.keyboard.press("Escape")
    expect(bill).to_have_count(0)
    expect(page).not_to_have_url(re.compile(r"[?&]order="))
    page.go_back()
    expect(page.locator("#ordersBody")).to_be_visible()

    page.goto("http://127.0.0.1:5174/orders?order="+legacy_id)
    expect(bill).to_contain_text("Ưu đãi chưa phân loại:")
    expect(bill).to_contain_text("-2.000đ")
    expect(bill).to_contain_text("8.000đ")

    page.goto("http://127.0.0.1:5174/orders?order=qa-nonexistent")
    expect(page.get_by_text("Không tìm thấy đơn đã chọn.",exact=True)).to_be_visible()
    expect(bill).to_have_count(0)
    once={"count":0}
    def unavailable_once(route):
        once["count"]+=1
        if once["count"]==1: route.fulfill(status=503,json={"message":"Fixture unavailable"})
        else: route.continue_()
    pattern="**/api/admin/orders/"+sale["id"]
    page.route(pattern,unavailable_once)
    page.goto("http://127.0.0.1:5174/orders?order="+sale["id"])
    expect(page.get_by_text("Không tải được đơn đã chọn. Chọn Làm mới để thử lại.",exact=True)).to_be_visible()
    page.get_by_role("button",name=re.compile("Làm mới")).click()
    expect(bill).to_contain_text(sale["id"])
    page.unroute(pattern,unavailable_once)
    for width in [1440,768,375,320]:
        page.set_viewport_size({"width":width,"height":900})
        page.goto("http://127.0.0.1:5174/orders")
        page.locator("input.pos-search").fill(sale["id"])
        row=page.locator("#ordersBody tr:visible, .m-order-card:visible").filter(has_text=sale["id"])
        row.get_by_role("button",name="Xem đơn & biên lai").click()
        expect(page.locator(".receipt-80mm")).to_be_visible()
        names=page.locator(".receipt-80mm .r80-item-product img")
        expect(names).to_have_count(3)
        assert bill.evaluate("""el => {
          const sheet = getComputedStyle(el);
          return sheet.backgroundColor === "rgb(255, 255, 255)" && parseFloat(sheet.fontSize) >= 13
            && Array.from(el.querySelectorAll(".order-item-thumb")).every(thumb => {
              const style = getComputedStyle(thumb);
              return style.backgroundColor === "rgba(0, 0, 0, 0)" && style.borderTopWidth === "0px";
            }) && parseFloat(getComputedStyle(el.querySelector(".r80-grand-total")).fontSize) >= 16
            && el.scrollWidth <= el.clientWidth + 1;
        }""")
        assert bill.locator(".r80-item-product small").first.evaluate("el => parseFloat(getComputedStyle(el).fontSize)") >= 12
        for path in ("sku-00355/box.webp","sku-00355/packshot.webp","sku-07617/packshot.webp"):
            expect(names.and_(page.locator(f"img[src$='{path}']"))).to_have_count(1)
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")
        if width in (375,320):
            shots=os.getenv("DOP_ORDER_RECONCILIATION_SHOTS")
            if shots:
                Path(shots).mkdir(parents=True,exist_ok=True)
                page.locator('.r80-item-product').last.evaluate("el => el.scrollIntoView({block: 'center'})")
                names.evaluate_all("async els => { await Promise.all(els.map(img => img.decode())); await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))); }")
                page.screenshot(path=str(Path(shots)/f"bill-ro-net-{width}px.png"),animations="disabled")
    packid="unit-00355-pack"
    mutate_fixture('UPDATE "ProductUnit" SET multiplier=6,name=$2 WHERE id=$1',[packid,"Lốc 6 hộp"])
    try:
        page.goto("http://127.0.0.1:5174/orders?order="+sale["id"])
        saved=page.locator(".r80-item-product").filter(has_text="Lốc 4 hộp")
        expect(saved).to_be_visible()
        expect(saved.locator(".order-item-thumb svg")).to_have_count(1)
        expect(saved.locator("img")).to_have_count(0)
        expect(bill).not_to_contain_text("Lốc 6 hộp")
        expect(bill).to_contain_text("75.100đ")
    finally:
        mutate_fixture('UPDATE "ProductUnit" SET multiplier=4,name=$2 WHERE id=$1',[packid,"Lốc 4 hộp"])
    print("PASS: verified borderless artwork and white readable bill, single Dashboard→Orders receipt, 404/retry, saved unit survives catalog edit.",flush=True)
    mutate_fixture('UPDATE "Order" SET "shippingFee"=3000,total=11000 WHERE id=$1',[legacy_id])
    page.goto("http://127.0.0.1:5174/")
    expect(page.locator("#revenueBarSvg .bar-col-group").last).to_have_attribute("data-val","—")
    page.goto("http://127.0.0.1:5174/reports?period=today")
    expect(page.get_by_text("Tổng tiền đơn vẫn lấy theo số đã lưu.",exact=False)).to_be_visible()
    legacy_card=page.locator(".pos-mobile-card").filter(has_text=legacy_id)
    expect(legacy_card).to_contain_text("11.000")
    expect(legacy_card).to_contain_text("Chưa đủ dữ liệu")
    browser.close()
mutate_fixture('DELETE FROM "Order" WHERE id=$1',[legacy_id])
print("PASS: exact SKU/unit images in Dashboard and receipt drawer at 1440/768/375/320; legacy Dashboard, report UI and CSV agree.",flush=True)
# A purchase made before local midnight must still count at the time it was delivered.
mutate_fixture('UPDATE "Order" SET "createdAt"=$1 WHERE id=$2',[utc_string(start-timedelta(minutes=1)),sale["id"]])
assert verify(start,till_now())==after
assert verify(start-timedelta(days=1),start)==day_before
print("PASS: order placed yesterday contributes to today's revenue only.",flush=True)
# Deliver a group combo, compare each physical component and exact period delta.
combo="combo-demo-nang-luong"
definition=api("/admin/combos/"+combo,token=staff)
planned={i["productId"]:i["qty"] for i in definition["items"]}
assert len(planned)>1 and all(x>0 for x in planned.values())
stocks={sku:inv(sku) for sku in planned}
t3=customer()
grp=api("/commerce/group-orders","POST",{"name":"QA group combo delivery","durationMinutes":30},t3)
gp="/commerce/group-orders/"+grp["id"]
from urllib.parse import quote as urlquote
api(gp+"/items/"+urlquote("combo:"+combo,safe=""),"PUT",{"quantity":1},t3)
api(gp+"/close","POST",{},t3)
gq=api(gp+"/quote","POST",{},t3)
sale2=api(gp+"/checkout","POST",dict(key=uuid.uuid4().hex,address="Văn phòng QA",recipient="QA",phone="0900000000",payment="cod",expectedTotal=gq["total"],reviewToken=gq["reviewToken"]),t3)
assert sum(line["quantity"]*line["unitPrice"] for line in sale2["combos"])==gq["subtotal"]
assert sale2["combos"][0]["comboId"]==combo and all(i["sourceComboId"]==combo for i in sale2["items"])
for p,n in planned.items():
    physical,reserved,available=stocks[p]
    assert inv(p)==(physical,reserved+n,available-n)
assert verify(start,till_now())==after
for status in ("confirmed","shipping","completed"):
    stage(sale2,status)
latest=verify(start,till_now())
assert latest==[after[0]+1,after[1]+gq["total"],after[2]+gq["subtotal"],after[3]]
for p,n in planned.items():
    physical,reserved,available=stocks[p]
    assert inv(p)==(physical-n,reserved,available-n)
    assert sql('SELECT delta FROM "StockMovement" WHERE reason=$1 AND "productId"=$2',["ORDER_DELIVERED:"+sale2["id"],p])==[{"delta":-n}]
print("GROUP COMBO PAID",gq["total"],"DAY TOTAL",latest,"STOCK",[(p,n,stocks[p],inv(p)) for p,n in planned.items()],flush=True)
