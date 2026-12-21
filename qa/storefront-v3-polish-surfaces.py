"""Run against the built dual storefront and the disposable catalog fixture."""
import json
import os
import re
from uuid import uuid4
from playwright.sync_api import expect, sync_playwright

assert os.environ.get("DOP_STOREFRONT_DESIGN_FIXTURE") == "1"
assert re.fullmatch(r"postgresql://[^@]+@127\.0\.0\.1:\d+/dopmart_qa_[a-z_0-9]+", os.environ["DATABASE_URL"])
BASE = "http://127.0.0.1:5178"
API = "http://127.0.0.1:3000/api"

def visit(page,path,version="v3"):
    joiner = "&" if "?" in path else "?"
    page.goto(BASE+path+joiner+"ui="+version,wait_until="domcontentloaded")
    expect(page.locator("html")).to_have_attribute("data-storefront-design",version)

with sync_playwright() as pw:
    req=pw.request.new_context()
    account={"name":"V3 Fixture","email":"qa-v3-"+uuid4().hex+"@example.test","password":uuid4().hex}
    assert req.post(API+"/customer/register",data=account).ok
    token=req.post(API+"/customer/login",data=account).json()["token"]
    chrome=pw.chromium.launch(executable_path=os.environ["CHROME"],
        args=["--no-sandbox","--disable-dev-shm-usage","--disable-gpu"])
    banners = {
        "/deals": ("#deals-hero", ".v2-deals-stage-inner"),
        "/group-orders": (".v2-group-hub-hero", ".v2-group-hero-grid"),
        "/community": (".market-banner", ".market-banner-inner"),
        "/news": (".v2-office-hero", ".v2-office-hero > .v2-office-wrap"),
    }
    for w,h in ((1440,900),(1366,768),(390,844),(320,740)):
        p=chrome.new_page(viewport={"width":w,"height":h},has_touch=w<600,reduced_motion="reduce")
        errors=[]
        p.on("pageerror",lambda exc:errors.append(str(exc)))
        visit(p,"/login")
        form=p.locator(".v2-auth-form")
        expect(form).to_have_count(1)
        expect(p.locator("#v2-signin-heading")).to_be_visible()
        form.get_by_role("textbox",name="Email").fill(account["email"])
        p.locator(".v2-auth-choices").get_by_role("button",name="Đăng ký").click()
        expect(p.locator("#v2-signup-heading")).to_be_focused()
        expect(form).to_have_count(1)
        expect(form.get_by_role("textbox",name="Họ và tên")).to_be_visible()
        p.locator(".v2-auth-choices").get_by_role("button",name="Đăng nhập").click()
        expect(form.get_by_role("textbox",name="Email")).to_have_value(account["email"])
        visit(p,"/login?mode=register")
        expect(p.locator("#v2-signup-heading")).to_be_visible()
        expect(form).to_have_count(1)
        p.evaluate("""([t])=>{localStorage.setItem('dop_customer_access_token',t);
          sessionStorage.setItem('dop_v28_discovery',JSON.stringify({viewed:['sku-12880','sku-07617','sku-05823','sku-00058'],queries:[]}));}""", [token])
        visit(p,"/product?id=sku-04990")
        expect(p.locator("#pdp-view .commerce28-shelf[data-discovery=recent] .product-card").first).to_be_visible()
        visit(p,"/account")
        recent=p.locator("#account-view .commerce28-shelf[data-discovery=recent] .product-card").first
        expect(recent).to_be_visible()
        assert recent.evaluate("""e=>getComputedStyle(e).backgroundImage==='none' &&
          getComputedStyle(e.querySelector('.product-title')).color==='rgb(255, 255, 255)'""")
        visit(p,"/deals")
        wallet=p.locator("#deals-vouchers")
        expect(wallet.locator(".v2-deals-ticket").first).to_be_visible()
        assert p.locator("#deals-hero").evaluate("e=>parseFloat(getComputedStyle(e).borderBottomLeftRadius)>0")
        available=wallet.locator('.v2-deals-ticket[data-status="available"]').first
        expect(available.get_by_role("button")).to_be_visible()
        assert available.get_by_role("button").bounding_box()["height"]>=44
        saved=available.get_by_role("button",name=re.compile("^Lưu mã"))
        if saved.count():
            saved.click()
        expect(available.get_by_role("button",name=re.compile("^Đã lưu"))).to_have_attribute("aria-disabled","true")
        visit(p,"/products?category=combo")
        rail=p.locator(".v3-catalog-rail")
        expect(rail.get_by_role("button",name="Combo",exact=True)).to_have_attribute("aria-pressed","true")
        p.evaluate("scrollBy({top:document.querySelector('.v3-catalog-rail').getBoundingClientRect().top+180,behavior:'instant'})")
        p.wait_for_function("""()=>Math.abs(document.querySelector('.v3-catalog-rail').getBoundingClientRect().top-document.querySelector('.site-header').getBoundingClientRect().bottom)<2""")
        visit(p,"/products")
        expect(p.locator("#catalog-results .commerce-product-card").first).to_be_visible()
        visit(p,"/")
        milk=p.locator('#new-shelf .v2-stage-card[data-stage-scene="milk-sky"]').first
        expect(milk).to_be_visible()
        expect(milk.locator(".v2-card-name")).to_have_count(0)
        expect(milk.locator(".v2-card-info .v2-seller-identity-name")).to_have_text("DOP Mart")
        expect(milk.locator(".v2-card-price strong")).to_have_css("color","rgb(255, 255, 255)")
        expect(milk.locator(".v2-pick svg.lucide-shopping-cart")).to_be_visible()
        assert milk.evaluate("""e=>{
          const stage=e.querySelector('.v2-card-stage').getBoundingClientRect();
          const info=e.querySelector('.v2-card-info').getBoundingClientRect();
          return info.top-stage.bottom<2 && info.height>=44 && info.height<80;
        }""")
        expect(milk.get_by_role("link",name=re.compile("^Xem.*MILK",re.I))).to_be_visible()
        front=milk.locator(".v3-pack-ornament[data-motif=sky]")
        assert front.evaluate("e=>getComputedStyle(e).backgroundImage.includes('th-cloud-sky')")
        assert milk.evaluate("e=>Math.abs(e.getBoundingClientRect().height-(innerWidth<=600 ? 258 : innerWidth<=900 ? 420 : Math.max(420, Math.min(636, innerWidth*.4417))))<2")
        new_cards = p.locator('#new-shelf .v2-stage-card[data-kind="new"]')
        assert new_cards.count()>=3
        for shelf_card in new_cards.all():
            assert shelf_card.evaluate("""e=>{
              const palette=document.createElement('canvas').getContext('2d',{willReadFrequently:true});
              const luminance=color=>{
                palette.fillStyle=color; palette.fillRect(0,0,1,1);
                return [...palette.getImageData(0,0,1,1).data].slice(0,3)
                  .map(x=>x/255).map(x=>x<.04045?x/12.92:((x+.055)/1.055)**2.4)
                  .reduce((n,x,i)=>n+x*[.2126,.7152,.0722][i],0);
              };
              const ground=luminance(getComputedStyle(e).backgroundColor);
              const ink=luminance(getComputedStyle(e.querySelector('.v2-card-price strong')).color);
              const ornament=e.querySelector('.v3-pack-ornament');
              const noDuplicate=ornament.getAttribute('aria-hidden')==='true' &&
                !ornament.querySelector('img,image,text') &&
                (ornament.dataset.motif==='sky' || ornament.querySelector('svg'));
              const art=e.querySelector('.v2-card-stage'), info=e.querySelector('.v2-card-info');
              const hasWash=getComputedStyle(art,'::before').backgroundImage.includes('radial-gradient');
              return noDuplicate && hasWash && art.getBoundingClientRect().bottom<=info.getBoundingClientRect().top+1
                  && (ink+.05)/(ground+.05)>=4.5;
            }""")
        assert milk.locator('.v2-pick').evaluate("e=>getComputedStyle(e).backgroundColor!==getComputedStyle(e).getPropertyValue('--commerce-action').trim()")
        assert p.evaluate("document.documentElement.scrollWidth<=document.documentElement.clientWidth+1")
        for route,(banner,content) in banners.items():
            visit(p,route)
            expect(p.locator(content)).to_be_visible()
            assert p.locator(banner).evaluate("""(e, selector)=>{
              const shell = e.closest(".storefront-content").getBoundingClientRect();
              const outer = e.getBoundingClientRect(), inner=e.querySelector(selector);
              const gutter=parseFloat(getComputedStyle(inner).paddingInlineStart);
              return Math.abs(outer.width-shell.width)<1 &&
                Math.abs(inner.getBoundingClientRect().width-Math.min(shell.width,1344))<1 &&
                Math.abs(gutter-Math.min(32,Math.max(16,shell.width*.032)))<.6;
            }""",content),route
        assert not errors,errors
        p.close()
        print(f"{w}: one auth form, discovery, voucher save, joined banner/rail, Combo, card ink and milk sky")
    p=chrome.new_page(viewport={"width":1440,"height":900},reduced_motion="reduce")
    visit(p,"/login","v2")
    expect(p.locator(".v2-auth-form:visible")).to_have_count(2)
    p.close()
