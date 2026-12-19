"""Check public voucher/group/template routes on disposable Nest/PostgreSQL."""
import json
import os
import uuid
from pathlib import Path
from urllib.request import Request, urlopen
from urllib.error import HTTPError
from playwright.sync_api import sync_playwright, expect

assert os.environ.get("DOP_V43_TEMPLATES_FIXTURE") == "1"
API, WEB = "http://127.0.0.1:3000/api", "http://127.0.0.1:5175/"
shots = Path(os.environ.get("SECTION_TEMPLATE_SHOTS", "/tmp/v43-section-shots"))
shots.mkdir(parents=True,exist_ok=True)

def req(path, token=None, method="GET", body=None):
    headers={"Content-Type":"application/json"}
    if token:
        headers["Authorization"]="Bearer "+token
    r=Request(API+path,method=method,headers=headers,data=json.dumps(body).encode() if body is not None else None)
    with urlopen(r,timeout=12) as result:
        return json.load(result)

user={"name":"Nhóm kiểm thử template","email":uuid.uuid4().hex+"@example.test","password":"fixture-"+uuid.uuid4().hex}
req("/customer/register",method="POST",body=user)
token=req("/customer/login",method="POST",body=user)["token"]
products=req("/products")
sku=next(x["id"] for x in products if x["id"]=="sku-00362")
cart_line="/commerce/cart/"+sku
req(cart_line,token,"PUT",{"unitId":"unit-00362-box","quantity":8})
quote=req("/commerce/quote",token,"POST",{"code":"DOP10"})
order=req("/commerce/checkout",token,"POST",{
 "recipient":"QA","phone":"0900000000","address":"Địa chỉ chỉ dùng để thử","payment":"cod","code":"DOP10",
 "expectedTotal":quote["total"],"reviewToken":quote["reviewToken"],"key":uuid.uuid4().hex})
catalog=lambda t=None: {o["code"]:o for o in req("/commerce/voucher-catalog",t)["offers"]}
own=catalog(token)
guest=catalog()
assert order["promotionCode"]=="DOP10" and order["discount"]>0
assert own["DOP10"]["ownUses"]==1 and own["DOP10"]["status"]=="available"
assert own["OFFICE12"]["ownUses"]==0 and own["OFFICE12"]["isNew"]
assert own["DEMOHETLUOT"]["status"]=="exhausted" and own["DEMOHETLUOT"]["ownUses"]==0
assert all(o["ownUses"] is None for o in guest.values())
assert "usedCount" not in guest["DOP10"]
other=dict(user,email=uuid.uuid4().hex+"@example.test")
req("/customer/register",method="POST",body=other)
other_token=req("/customer/login",method="POST",body=other)["token"]
assert catalog(other_token)["DOP10"]["ownUses"]==0
try:
    req("/commerce/voucher-catalog","bad fixture token")
    raise AssertionError("invalid credentials accepted")
except HTTPError as error:
    assert error.code==401
offers=list(own.values())
codes=list(own)

with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.environ.get("CHROME","/tmp/chromium"),args=["--no-sandbox","--disable-dev-shm-usage","--disable-gpu"])
    for width,height in [(320,568),(390,844),(1440,900)]:
        context=browser.new_context(viewport={"width":width,"height":height},reduced_motion="reduce",has_touch=width<800)
        context.add_init_script("localStorage.setItem('dop_customer_access_token',"+json.dumps(token)+")")
        page=context.new_page()
        errors=[]
        page.on("pageerror",lambda e:errors.append(str(e)))
        def go(slug):
            page.goto(WEB+"?qa="+uuid.uuid4().hex[:6]+"#"+slug,wait_until="domcontentloaded")
        def pane(name,title):
            drawer=page.locator("#drawer[data-page="+name+"]")
            expect(drawer.get_by_role("heading",name=title,exact=True).first).to_be_visible(timeout=12000)
            assert drawer.evaluate("(e,w)=>e.getBoundingClientRect().width===w&&e.scrollWidth<=w+1",width)
            return drawer
        def public(title):
            view=page.locator("#stage .v43-public-hub")
            expect(view.get_by_role("heading",name=title,exact=True)).to_be_visible(timeout=12000)
            expect(page.locator("#topbar")).to_be_visible()
            expect(page.locator("#v43-site-footer")).to_be_visible()
            expect(page.locator("#drawer[open]")).to_have_count(0)
            assert view.evaluate("(e,w)=>e.getBoundingClientRect().width===w&&e.scrollWidth<=w+1",width)
            return view
        def capture(name):
            if width==1440 or width==390:
                page.evaluate("document.fonts.ready")
                page.screenshot(path=shots/(name+("-desktop" if width==1440 else "-mobile")+".png"),animations="disabled",full_page=True)
                if name=="v43-voucher" and width==390:
                    page.screenshot(path=shots/"voucher-mobile-first-screen.png",animations="disabled")

        go("khuyen-mai")
        page.get_by_role("navigation",name="Khuyến mãi",exact=True).get_by_role("link",name="Voucher").click()
        vouchers=public("Voucher")
        expect(vouchers.get_by_role("link",name="Voucher",exact=True)).to_have_count(0)
        expect(vouchers.locator(".content-heading").get_by_role("link",name="Món giảm giá",exact=True)).to_have_attribute("href","#khuyen-mai")
        assert page.url.endswith("#voucher")
        def card_for(code):
            return vouchers.locator(".v43-ticket").filter(has=page.get_by_role("heading",name=code,exact=True))
        for offer in offers:
            ticket=card_for(offer["code"])
            expect(ticket).to_be_visible()
            logo=ticket.locator(".v43-ticket-stub").get_by_role("img",name="DOP Mart")
            expect(logo).to_be_visible()
            assert logo.bounding_box()["y"] < ticket.locator(".v43-ticket-value").bounding_box()["y"]
            assert ticket.locator(".v43-ticket-body .v43-ticket-brand").count()==0
            if offer["status"]=="available":
                action="Dùng lại" if offer["ownUses"] else "Dùng mã"
                use=ticket.get_by_role("button",name=action+" "+offer["code"],exact=True)
                expect(use).to_have_text(action)
                save=ticket.get_by_role("button",name="Lưu mã "+offer["code"],exact=True)
                expect(save).to_have_text("Lưu mã")
                expect(save.locator("use")).to_have_attribute("href","#bookmark")
                assert use.bounding_box()["x"] > save.bounding_box()["x"]
                assert ticket.evaluate("""el=>{
                    const b=el.querySelector('.v43-ticket-actions .main').getBoundingClientRect();
                    const a=el.querySelector('.v43-ticket-actions').getBoundingClientRect();
                    return Math.abs(a.right-b.right)<2;
                }""")
            expect(ticket).to_have_attribute("data-voucher-status",offer["status"])
            assert ticket.evaluate("e=>e.scrollWidth<=e.clientWidth+2")
            assert ticket.evaluate("""el=>{
                const style=getComputedStyle(el);
                return (style.maskImage.match(/radial-gradient/g)||[]).length===2 &&
                    (style.maskImage.match(/conic-gradient/g)||[]).length===2 &&
                    style.maskComposite.startsWith('intersect, intersect') &&
                    [...el.querySelectorAll('button')].every(node =>
                        el.getBoundingClientRect().right - node.getBoundingClientRect().right >= 10)
            }"""), (width,offer["code"])
            if offer["kind"]=="fixed" and offer["value"] is not None and offer["value"]<1000000:
                assert ticket.locator(".v43-ticket-stub strong").evaluate('''el=>{
                    const r=document.createRange();r.selectNodeContents(el);
                    return r.getClientRects().length===1&&el.scrollWidth<=el.clientWidth+2
                }'''), (width,offer["code"])
        cards=vouchers.locator(".v43-ticket")
        assert cards.last.get_attribute("data-voucher-status")=="exhausted"
        chip_group=vouchers.get_by_role("group",name="Trạng thái voucher")
        assert chip_group.evaluate("""(group,width)=>{
            const row=group.closest('.v43-voucher-filters').getBoundingClientRect();
            const first=group.firstElementChild.getBoundingClientRect();
            const last=group.lastElementChild.getBoundingClientRect();
            return Math.abs(row.right-last.right)<1 &&
                (width<=320||first.left-row.left>=20);
        }""",width)
        for chip in vouchers.get_by_role("group",name="Trạng thái voucher").get_by_role("button").all():
            assert chip.evaluate("e=>e.getBoundingClientRect().height>=44")
        used=card_for("DOP10")
        expect(used.get_by_text("Đã dùng 1 lần",exact=True)).to_be_visible()
        expect(used.get_by_role("button",name="Dùng lại DOP10",exact=True)).to_contain_text("Dùng lại")
        expect(card_for("OFFICE12").get_by_text("Chưa dùng",exact=True)).to_be_visible()
        expect(card_for("OFFICE12").get_by_text("Mới mở",exact=True)).to_be_visible()
        exhausted=card_for("DEMOHETLUOT")
        expect(exhausted.get_by_text("Hết lượt",exact=True)).to_be_visible()
        expect(exhausted.get_by_role("button",name="Dùng mã DEMOHETLUOT")).to_have_count(0)
        expect(exhausted.get_by_role("button",name="Lưu mã DEMOHETLUOT")).to_have_count(0)
        new=card_for("OFFICE12")
        cash=card_for("GIAM15K")
        def stub_color(ticket):
            return ticket.locator(".v43-ticket-stub").evaluate("""el=>{
                const s=getComputedStyle(el);
                return [s.backgroundColor,s.color];
            }""")
        def luminance(rgb):
            import re
            parts=[float(n)/255 for n in re.findall(r'[\d.]+',rgb)[:3]]
            channels=[v/12.92 if v<=.04045 else ((v+.055)/1.055)**2.4 for v in parts]
            return sum(v*w for v,w in zip(channels,[.2126,.7152,.0722]))
        swatches=[stub_color(ticket) for ticket in (new,cash,exhausted)]
        assert len(set(bg for bg,_ in swatches))==3
        for bg,ink in swatches:
            light,dark=sorted((luminance(bg),luminance(ink)),reverse=True)
            assert (light+.05)/(dark+.05)>=4.5
        expect(cash.locator(".v43-ticket-min strong")).to_have_text("110.000đ")
        expect(used.get_by_text("Đang có",exact=True)).to_be_visible()
        assert used.locator(".v43-ticket-usage").evaluate("e=>getComputedStyle(e).backgroundColor") != new.locator(".v43-ticket-usage").evaluate("e=>getComputedStyle(e).backgroundColor")
        toolbar=vouchers.locator(".v43-voucher-toolbar")
        wallet=toolbar.get_by_role("button",name="Ví voucher")
        expect(wallet).to_be_visible()
        assert toolbar.evaluate("""e=>{
            const heading=e.closest('header').getBoundingClientRect();
            const actions=e.getBoundingClientRect();
            return Math.abs(heading.right-actions.right)<1 && [...e.querySelectorAll('a,button')]
                .every(n=>n.offsetHeight>=44&&n.offsetWidth>=44)
        }""")
        for button in vouchers.locator(".v43-ticket-actions button").all():
            assert button.evaluate("e=>e.offsetHeight>=44&&e.offsetWidth>=44")
        first=cards.first
        if width<600:
            top=first.bounding_box()["y"]
            assert top<=210 and first.bounding_box()["height"] <= (124 if width==320 else 116), (width,first.bounding_box())
            # Compact bookmark remains a full touch target and retains its accessible label.
            assert first.locator(".v43-ticket-save").evaluate("""e=>e.offsetWidth>=44&&e.offsetWidth<=48&&
                e.offsetHeight>=44&&getComputedStyle(e.querySelector('.v43-save-label')).display==='none'""")
            if width==390:
                assert first.locator("h2").evaluate("""e=>Math.abs(e.getBoundingClientRect().top-
                    e.nextElementSibling.getBoundingClientRect().top)<5""")
            assert toolbar.evaluate("""el=>[...el.querySelectorAll('a,button')].every(n=>Math.abs(n.getBoundingClientRect().y-el.getBoundingClientRect().y)<3)""")
            assert vouchers.locator(".v43-voucher-chips").evaluate("""e=>e.offsetHeight===44&&e.scrollWidth<=e.clientWidth+1&&
                [...e.querySelectorAll('button')].every(b=>b.offsetWidth>=44&&parseFloat(getComputedStyle(b).fontSize)>=12)""")
            if width==320:
                assert first.locator("h2").evaluate("""heading=>{
                    const a=heading.getBoundingClientRect(),b=heading.nextElementSibling.getBoundingClientRect();
                    return Math.abs(b.left-a.left)<1&&b.top>=a.bottom
                }""")
            assert cards.nth(2).bounding_box()["y"] < height
            print(f"Voucher mobile {width}px: first ticket y={top:.0f}, height={first.bounding_box()['height']:.0f}")
        else:
            assert first.bounding_box()["height"]<=144, (width,first.bounding_box())
        capture("v43-voucher")
        group_tabs=vouchers.get_by_role("group",name="Trạng thái voucher")
        group_tabs.get_by_role("button",name="Đã dùng").click()
        expect(vouchers.locator(".v43-ticket")).to_have_count(1)
        expect(used).to_be_visible()
        group_tabs.get_by_role("button",name="Chưa dùng").click()
        expect(used).to_have_count(0)
        group_tabs.get_by_role("button",name="Đang có").click()
        expect(exhausted).to_have_count(0)
        group_tabs.get_by_role("button",name="Mới").click()
        expect(card_for("OFFICE12")).to_be_visible()
        group_tabs.get_by_role("button",name="Tất cả").click()
        if width==390:
            code="OFFICE12"
            card=card_for(code)
            card.get_by_role("button",name="Lưu mã "+code,exact=True).click()
            unsave=card.get_by_role("button",name="Bỏ lưu "+code,exact=True)
            expect(unsave).to_have_text("Bỏ lưu")
            expect(unsave.locator("use")).to_have_attribute("href","#tick")
            assert code in [v["promotionCode"] for v in req("/commerce/saved-vouchers",token)]
            used.get_by_role("button",name="Lưu mã DOP10",exact=True).click()
            expect(used.get_by_role("button",name="Bỏ lưu DOP10",exact=True)).to_be_visible()
            # Keep real saved-list writes. Simulate a quota change and a catalog outage at the UI boundary.
            status_url="**/api/commerce/voucher-catalog"
            changing=req("/commerce/voucher-catalog",token)
            for item in changing["offers"]:
                if item["code"]==code:
                    item.update(status="exhausted",isNew=False)
            offline=False
            def voucher_state(route):
                if offline:
                    route.fulfill(status=503,json={"error":"fixture outage"})
                else:
                    route.fulfill(json=changing)
            page.route(status_url,voucher_state)
            go("voucher")
            expect(card.get_by_text("Hết lượt",exact=True)).to_be_visible()
            expect(card.get_by_role("button",name="Dùng mã "+code,exact=True)).to_have_count(0)
            vouchers.get_by_role("button",name="Ví voucher").click()
            wallet_drawer=page.locator("#drawer")
            affected=wallet_drawer.locator(".account-row").filter(has=page.get_by_text(code,exact=True))
            expect(affected.get_by_text("Hết lượt",exact=True)).to_be_visible()
            expect(affected.get_by_role("button",name="Dùng mã "+code,exact=True)).to_have_count(0)
            expect(affected.get_by_role("button",name="Bỏ lưu "+code,exact=True)).to_be_visible()
            expect(wallet_drawer.get_by_role("button",name="Dùng lại DOP10",exact=True)).to_be_visible()
            offline=True
            go("voucher")
            vouchers.get_by_role("button",name="Ví voucher").click()
            expect(affected.get_by_text("Chưa xác minh",exact=True)).to_be_visible()
            expect(wallet_drawer.get_by_role("button",name="Dùng lại DOP10",exact=True)).to_have_count(0)
            offline=False
            wallet_drawer.get_by_role("button",name="Thử lại",exact=True).click()
            expect(affected.get_by_text("Hết lượt",exact=True)).to_be_visible()
            affected.get_by_role("button",name="Bỏ lưu "+code,exact=True).click()
            expect(affected).to_have_count(0)
            wallet_drawer.get_by_role("button",name="Bỏ lưu DOP10",exact=True).click()
            expect(wallet_drawer.get_by_text("Chưa có mã đã lưu",exact=True)).to_be_visible()
            assert not req("/commerce/saved-vouchers",token)
            page.unroute(status_url,voucher_state)
            go("voucher")
            expect(card.get_by_role("button",name="Lưu mã "+code,exact=True)).to_be_visible()
        vouchers.get_by_role("link",name="Món giảm giá",exact=True).click()
        expect(page.locator(".promo-nav-outlet").get_by_role("link",name="Món giảm giá")).to_have_attribute("aria-current","page")
        assert page.url.endswith("#khuyen-mai")

        page.locator("#v43-site-footer").get_by_role("link",name="Đặt hàng nhóm").click()
        start=public("Đặt hàng nhóm")
        expect(start.get_by_role("heading",name="Tạo nhóm mới",exact=True)).to_be_visible()
        expect(start.get_by_role("heading",name="Tham gia bằng mã mời")).to_be_visible()
        capture("v43-dat-hang-nhom")
        start.get_by_role("link",name="Lịch sử đơn nhóm").click()
        history=public("Lịch sử đơn nhóm")
        expect(history.get_by_text("Chưa có đơn nhóm",exact=True)).to_be_visible()
        old_length=page.evaluate("history.length")
        page.reload(wait_until="domcontentloaded")
        history=public("Lịch sử đơn nhóm")
        assert page.evaluate("history.length")==old_length
        page.go_back()
        start=public("Đặt hàng nhóm")
        assert page.url.endswith("#dat-hang-nhom")

        go("tai-khoan")
        account=pane("account","Tài khoản")
        account.get_by_role("navigation",name="Quản lý tài khoản").get_by_role("link",name="Đơn của tôi",exact=True).click()
        orders=pane("orders","Đơn của tôi")
        expect(orders.get_by_role("button",name="Sao chép mã đơn "+order["id"],exact=True)).to_be_visible()
        old_length=page.evaluate("history.length")
        page.reload(wait_until="domcontentloaded")
        orders=pane("orders","Đơn của tôi")
        assert page.evaluate("history.length")==old_length
        if width==320:
            page.go_back()
        else:
            orders.get_by_role("button",name="Về tài khoản").click()
        pane("account","Tài khoản")
        assert page.url.endswith("#tai-khoan")
        go("don-hang")
        cold=pane("orders","Đơn của tôi")
        expect(cold.get_by_role("button",name="Về tài khoản")).to_have_count(0)

        for slug,layer,title in [("rao-vat","ads","Rao vặt văn phòng"),("gian-hang","stores","Gian hàng liên kết")]:
            go(slug)
            available=pane(layer,title)
            expect(available.get_by_role("button",name="Mở demo")).to_be_visible()
            expect(available.get_by_text("Chưa mở trong bản thật",exact=True)).to_be_visible()
        assert not errors,errors
        context.close()
    browser.close()
assert len(req("/commerce/orders",token))==1
print("PASS 320/390/1440: real Voucher, group landing + history, reload/back incl cold direct link, portal placeholder, exact account/order parent.")
