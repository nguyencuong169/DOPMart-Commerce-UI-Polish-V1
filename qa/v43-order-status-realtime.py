"""V43 shipping status across three customers on a disposable Nest/PostgreSQL fixture."""
import json
import os
import time
import uuid
from urllib.request import Request, urlopen
from playwright.sync_api import sync_playwright, expect

root="http://127.0.0.1:5175"
width=int(os.environ.get("V43_WIDTH","390"))
height=int(os.environ.get("V43_HEIGHT","844"))

def req(path,method="GET",body=None,token=None):
    headers={"Content-Type":"application/json"}
    if token: headers["Authorization"]="Bearer "+token
    with urlopen(Request(root+"/api"+path,method=method,headers=headers,data=json.dumps(body).encode() if body is not None else None),timeout=10) as r:
        return json.load(r)

staff=req("/auth/login","POST",{"email":os.environ["DOP_QA_STAFF_EMAIL"],"password":os.environ["DOP_QA_STAFF_PASSWORD"]})["accessToken"]
def customer(name):
    account={"name":name,"email":uuid.uuid4().hex+"@example.test","password":"QA-realtime-"+uuid.uuid4().hex}
    req("/customer/register","POST",account)
    return req("/customer/login","POST",account)["token"]

owner,member_a,member_b=(customer(name) for name in ["Chủ nhóm QA","Thành viên A","Thành viên B"])
room_name="Bữa xế realtime QA"
room=req("/commerce/group-orders","POST",{"name":room_name,"durationMinutes":30},owner)
group_id=room["id"]
invite=room["inviteCode"]
group_uri="/commerce/group-orders/"+group_id
for member in (member_a,member_b):
    req("/commerce/group-orders/join","POST",{"inviteCode":invite},member)
# The shelf may list a single when there is not enough stock for the default pack.
# Pick an explicit sellable unit rather than assuming the legacy default fits.
product,unit=next(
    (p,u)
    for p in req("/products?availableOnly=1") if not p["id"].startswith("combo:")
    for u in sorted(p.get("units",[]),key=lambda x:x["multiplier"])
    if 0<u["multiplier"]<=p["inventory"]["availableQuantity"]
)
req(group_uri+"/items/"+product["id"],"PUT",{"unitId":unit["id"],"quantity":1,"expectedQuantity":0},member_a)
for customer_token in (member_a,member_b,owner):
    req(group_uri+"/ready","POST",{},customer_token)
quote=req(group_uri+"/quote","POST",{},owner)
private_address="Địa chỉ thử chỉ trưởng nhóm thấy"
order=req(group_uri+"/checkout","POST",{"recipient":"QA","phone":"0900000000","address":private_address,"payment":"cod","key":uuid.uuid4().hex,"expectedTotal":quote["total"]},owner)
number=order["id"]
gate="/admin/orders/"+number
req(gate,"PATCH",{"status":"confirmed"},staff)
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.environ["CHROME"],args=["--no-sandbox","--disable-dev-shm-usage"])
    errors=[]
    def context(token):
        ctx=browser.new_context(viewport={"width":width,"height":height},has_touch=width<800,reduced_motion="reduce")
        ctx.add_init_script("localStorage.setItem('dop_customer_access_token',"+json.dumps(token)+")")
        return ctx
    def screen(ctx,path,stream_id=group_id):
        page=ctx.new_page()
        page.on("pageerror",lambda e:errors.append(str(e)))
        with page.expect_request(lambda r:r.url.endswith("/"+stream_id+"/events"),timeout=10000):
            page.goto(root+"/#"+path)
        drawer=page.locator("#drawer[open], #v43-group-checkout-page")
        expect(drawer.get_by_text("Đã xác nhận",exact=True).first).to_be_visible()
        return page,drawer
    ctx_owner,ctx_a,ctx_b=map(context,(owner,member_a,member_b))
    room_a,drawer_a=screen(ctx_a,"tham-gia/"+invite)
    room_b,drawer_b=screen(ctx_b,"tham-gia/"+invite)
    rooms_owner,groups_owner=screen(ctx_owner,"dat-hang-nhom")
    list_owner,orders_owner=screen(ctx_owner,"don-hang")
    detail_page,detail=screen(ctx_owner,"don-hang/"+number)
    list_a,orders_a=screen(ctx_a,"don-hang")
    group_page_b,groups_b=screen(ctx_b,"dat-hang-nhom")
    # Two accounts can view the shared shipment but cannot see the host's private order.
    for drawer in (orders_a,groups_b,drawer_a,drawer_b):
        expect(drawer.get_by_text(private_address)).to_have_count(0)
    assert req("/commerce/orders",token=member_a)==[]
    assert req("/commerce/group-orders",token=member_b)==[]
    focused=orders_owner.locator(".history-row").first
    focused.focus()
    start=time.monotonic()
    req(gate,"PATCH",{"status":"shipping"},staff)
    screens=(drawer_a,drawer_b,groups_owner,orders_owner,detail,orders_a,groups_b)
    for drawer in screens:
        expect(drawer.get_by_text("Đang giao",exact=True).first).to_be_visible(timeout=3000)
    assert time.monotonic()-start<3
    expect(focused).to_be_focused()
    print(f"PASS shipping: 7 screens, 3 accounts, one Admin event, {round((time.monotonic()-start)*1000)} ms; focus preserved.")
    # Block streaming just for one open member view. It must still recover by rereading the REST snapshot.
    list_a.route("**/events",lambda route:route.abort())
    list_a.reload()
    expect(orders_a.get_by_text("Đang giao",exact=True)).to_be_visible()
    req(gate,"PATCH",{"status":"completed"},staff)
    for drawer in screens:
        expect(drawer.get_by_text("Đã giao",exact=True).first).to_be_visible(timeout=6000)
    for page,drawer in ((list_a,orders_a),(group_page_b,groups_b)):
        page.reload()
        expect(drawer.get_by_text(room_name,exact=True)).to_have_count(0)
    expect(groups_owner.get_by_text(room_name,exact=True)).to_be_visible()
    assert not errors,errors
    print("PASS delivered: SSE and fallback, terminal group removed from member history on reopen; owner retained order.")
