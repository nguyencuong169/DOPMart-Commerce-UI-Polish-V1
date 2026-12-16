"""Financial acceptance against the real Nest API, admin UI and an isolated PostgreSQL fixture."""
import csv, io, json, os, re, subprocess, uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import Request, urlopen
from urllib.error import HTTPError
from playwright.sync_api import sync_playwright,expect
assert os.getenv("DOP_REVENUE_QA_FIXTURE") == "1", "Use a disposable PostgreSQL fixture only"
from urllib.parse import urlparse
db=urlparse(os.environ["DATABASE_URL"])
assert db.hostname == "127.0.0.1" and re.fullmatch(r"/dop_parity_qa_[0-9]+_[0-9]+",db.path), db.hostname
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


baseline=stats()
assert baseline["ordersCreatedInPeriod"]==baseline["completedOrders"]==0,baseline
t=customer()
cart(t,2)
assert quote(t)["subtotal"]==22400,quote(t)
promo("QA-FIXED","fixed",2000,quantityLimit=1)
promo("QA-PERCENT","percent",15)
promo("QA-HIGH","fixed",99999)
promo("QA-START","fixed",1000,startsAt=(now+timedelta(days=1)).isoformat())
promo("QA-END","fixed",1000,endsAt=(now-timedelta(days=1)).isoformat())
promo("QA-MIN","fixed",1000,minimum=25000)
promo("QA-OFF","fixed",1000,active=False)
for code in ["QA-START","QA-END","QA-MIN","QA-OFF","DOES-NOT-EXIST"]:
    quote(t,code,400)
assert quote(t,"QA-PERCENT")["merchandiseDiscount"]==3360
assert quote(t,"QA-HIGH")["total"]==0
q=quote(t,"qa-fixed")
assert [q[k] for k in ["subtotal","merchandiseDiscount","shippingFee","total"]]==[22400,2000,0,20400]
assert q["reviewToken"]
assert buy(t,None,"QA-FIXED",want=409)["code"]=="CHECKOUT_REVIEW_REQUIRED"
key=uuid.uuid4().hex
sale=buy(t,q,"QA-FIXED",key)
assert sale["id"]==buy(t,q,"QA-FIXED",key)["id"] and not api("/commerce/cart",token=t)
assert "unitCostAtSale" not in sale["items"][0]
admin=next(x for x in api("/admin/orders",token=staff) if x["id"]==sale["id"])
assert admin["promotionCode"]=="QA-FIXED" and admin["items"][0]["unitCostAtSale"]==9700
assert all(admin[k]==q[k] for k in ["subtotal","merchandiseDiscount","shippingFee","total"])
for status in ("confirmed","shipping"):
    assert stats()["completedOrderRevenue"]==0
    stage(sale,status)
assert stats()["completedOrderRevenue"]==0
stage(sale,"completed")


def check_summary(r):
    keys=["completedOrders","completedOrderSubtotal","completedOrderMerchandiseDiscount","completedOrderRevenue",
          "completedOrderNetMerchandiseRevenue","completedOrderShippingCollected","completedOrderCogs","completedOrderNetProfit"]
    assert [r[k] for k in keys]==[1,22400,2000,20400,20400,0,19400,1000],r


r=stats()
check_summary(r)
assert r["dailyCompletedOrders"][0]["netMerchandiseRevenue"]==20400 and len(r["dailyCompletedOrders"])==1
check_summary(report()["summary"])
print("PASS persisted quote, admin order, chart and report: 22,400 - 2,000 = 20,400, COGS 19,400, gross after voucher 1,000; no revenue before delivery.")

t2=customer()
cart(t2)
quote(t2,"QA-FIXED",409)


def usage(code):
    return next(p["usedCount"] for p in api("/admin/promotions",token=staff) if p["code"]==code)


assert usage("QA-FIXED")==1
assert api("/admin/promotions/QA-SHIP2","PUT",dict(kind="shipping",value=10000,minimum=0,active=True),staff,400)["code"]=="VOUCHER_NO_BENEFIT"
mutate_fixture("""INSERT INTO "Promotion" (id,code,kind,value,"quantityLimit",active) VALUES ('qa-historic-ship','QA-SHIP','shipping',10000,1,true)""",[])
assert not any(p["code"]=="QA-SHIP" for p in api("/promotions"))
assert quote(t2,"QA-SHIP",400)["code"]=="VOUCHER_NO_BENEFIT"
assert buy(t2,quote(t2),"QA-SHIP",want=400)["code"]=="VOUCHER_NO_BENEFIT"
assert usage("QA-SHIP")==0
promo("QA-LIMIT","fixed",1500,quantityLimit=1)
held=buy(t2,quote(t2,"QA-LIMIT"),"QA-LIMIT")
assert usage("QA-LIMIT")==1
stage(held,"cancelled")
assert usage("QA-LIMIT")==0 and stats()["completedOrderRevenue"]==20400
cart(t2)
assert quote(t2,"QA-LIMIT")["discount"]==1500
print("PASS voucher date/minimum/limits, reject 0 VND legacy shipping, hide from public list and preserve quota; cancellation releases valid voucher use.")

# Cross midnight in Vietnam: this order was placed yesterday, completed today.
mutate_fixture('UPDATE "Order" SET "createdAt"=$1,"completedAt"=$2 WHERE id=$3',
               [utc_string(start-timedelta(minutes=1)),utc_string(start+timedelta(minutes=5)),sale["id"]])
r=stats(params(a=start,b=start+timedelta(minutes=6)))
assert (r["ordersCreatedInPeriod"],r["completedOrders"],r["completedOrderRevenue"])==(0,1,20400)
data=report()
assert data["total"]==1 and data["rows"][0]["id"]==sale["id"] and data["rows"][0]["promotionCode"]=="QA-FIXED"
assert data["rows"][0]["grossProfit"]==1000 and not data["rows"][0]["usedCreatedAtFallback"]
csvrows=list(csv.reader(io.StringIO(report(format="csv")["csv"])))
assert len(csvrows)==2 and csvrows[1][0]==sale["id"] and csvrows[1][12]=="1000"
api("/admin/reports/revenue?"+urlencode({"from":start.isoformat(),"to":(start+timedelta(days=1)).isoformat()}),want=401)
print("PASS report recognizes completion date, separates count created from count completed, drill-down + CSV exact, protected endpoint.")

shots=os.getenv("DOP_REVENUE_SHOTS")
if shots:
    Path(shots).mkdir(parents=True,exist_ok=True)
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ["CHROME"],args=["--no-sandbox","--disable-dev-shm-usage"])
    for zone,width in [("Asia/Ho_Chi_Minh",1440),("UTC",390)]:
        page=browser.new_page(timezone_id=zone,viewport={"width":width,"height":900},has_touch=width<600,accept_downloads=True)
        page.goto("http://127.0.0.1:5174/login")
        page.locator("#email").fill(email)
        page.locator("#password").fill(password)
        page.locator("#submitBtn").click()
        expect(page).to_have_url("http://127.0.0.1:5174/")
        cols=page.locator("#revenueBarSvg .bar-col-group")
        expect(cols).to_have_count(7)
        expect(cols.last).to_have_attribute("data-val","20.400đ")
        expect(cols.last).to_have_attribute("data-bills","1 đơn hoàn thành")
        expect(page.get_by_text("Doanh thu thuần đơn hoàn thành hôm nay",exact=True)).to_be_visible()
        if width>600:
            page.get_by_text("Doanh thu thuần đơn hoàn thành hôm nay",exact=True).click()
            expect(page).to_have_url(re.compile(r"/reports\?period=today"))
        else:
            page.goto("http://127.0.0.1:5174/reports?period=today")
        expect(page.get_by_role("heading",name="Báo cáo doanh thu & lợi nhuận")).to_be_visible()
        expect(page.get_by_role("heading",name="Đơn hàng ghi nhận doanh thu")).to_be_visible()
        expect(page.get_by_text(sale["id"],exact=True).filter(visible=True)).to_be_visible()
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")
        if shots:
            expect(page.locator(".pos-toast")).to_have_count(0)
            page.screenshot(path=str(Path(shots)/f"bao-cao-{width}.png"),animations="disabled")
        if width>600:
            for label,has in [("CSV doanh thu","Doanh thu thuần tiền hàng"),("CSV tồn kho","Giá trị tồn")]:
                with page.expect_download() as dl:
                    page.get_by_role("button",name=re.compile(label)).click()
                assert has in Path(dl.value.path()).read_text(),dl.value.suggested_filename
            page.goto("http://127.0.0.1:5174/promotions")
            page.get_by_role("textbox",name=re.compile("Tìm mã")).fill("QA-SHIP")
            voucher=page.locator("#promoTable tbody tr").filter(has_text="QA-SHIP").first
            expect(voucher).to_contain_text("Không áp dụng")
            expect(voucher).to_contain_text("Mã vận chuyển cũ")
        page.close()
    browser.close()
print("PASS browser: UTC and Vietnam place sale in same Vietnam day; desktop/mobile report, bounded width and two independent CSV files.")

# An old order lacking completedAt keeps its stored date/money with a clear fallback marker.
# Use >20 completed fixtures to prove pages and total independently of the operational order list.
mutate_fixture('''
INSERT INTO "Order" (id,"customerId",status,subtotal,"shippingFee","shippingDiscount",discount,total,"createdAt")
SELECT 'qa-old-' || n, "customerId",'completed',10000,15000,10000,10000,15000,$2::timestamp
FROM "Order" CROSS JOIN generate_series(1,21) AS n WHERE id=$1
''',[sale["id"],utc_string(start+timedelta(minutes=2))])
p1,p2=report(page=1),report(page=2)
assert p1["total"]==p2["total"]==22 and len(p1["rows"])==20 and len(p2["rows"])==2
assert not ({x["id"] for x in p1["rows"]}&{x["id"] for x in p2["rows"]})
assert len(list(csv.reader(io.StringIO(report(format="csv")["csv"]))))==23
old=p2["rows"][0]
assert old["usedCreatedAtFallback"] and old["netMerchandiseRevenue"]==10000
assert old["shippingCollected"]==5000 and old["total"]==15000 and old["cogs"] is None and old["grossProfit"] is None
assert p2["summary"]["completedOrderCostComplete"] is False and p2["summary"]["completedOrderCogs"] is None
assert p2["summary"]["completedOrderNetMerchandiseRevenue"]==230400
assert p2["summary"]["completedOrderShippingCollected"]==105000
print("PASS pagination/CSV include all completed rows; legacy shipping split and missing COGS remain explicit.")
