"""Check the V2 banner seams via npm start and a disposable API/database.
Set DOP_HEADER_BASELINE to compare internal spacing and inset pages with a recorded build.
"""
from pathlib import Path
import json, os, uuid
from urllib.parse import urlsplit
from playwright.sync_api import expect, sync_playwright

assert os.environ["DOP_STOREFRONT_DESIGN_FIXTURE"] == "1"
origin = os.environ["DOP_STOREFRONT_ORIGIN"]
assert urlsplit(origin).hostname == "127.0.0.1"
out = Path(os.environ["DOP_PREVIEW_OUT"])
banners = [
    ("Home", "/", "#hero-section"),
    ("Products", "/products?category=snacks", ".v2-catalog-stage"),
    ("Combo", "/products?category=combo", ".v2-combo-stage"),
    ("Deals", "/deals", ".v2-deals-stage"),
    ("Detail", "/product?id=sku-12880", ".v2-pdp .pdp25-hero"),
    ("DetailDrink", "/product?id=sku-07617", ".v2-pdp .pdp25-hero"),
    ("Group", "/group-orders", ".v2-group-hub-hero"),
    ("Community", "/community", ".v2-office-hero"),
    ("News", "/news", ".v2-office-hero"),
]
insets = [
    ("Login", "/login", ".v2-auth-hero"),
    ("Cart", "/cart", "#cart-view"),
    ("Checkout", "/checkout", "#checkout-view"),
    ("Account", "/account", "#account-view"),
    ("Orders", "/orders", "#orders-view"),
    ("NotFound", "/not-a-valid-storefront-qa-page", ".v2-pdp-missing"),
]
baseline_path = os.getenv("DOP_HEADER_BASELINE")
banner_labels = {label for label, _, _ in banners}
expected = json.loads(Path(baseline_path).read_text()) if baseline_path else {}
observed = {}
problems = []
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.environ["CHROME"], args=["--no-sandbox","--disable-dev-shm-usage","--disable-gpu"])
    req = p.request.new_context(base_url=origin)
    user = {"email": uuid.uuid4().hex + "@example.test","password":"Fixture-"+uuid.uuid4().hex,"name":"DOP Mart thử nghiệm"}
    assert req.post("/api/customer/register", data=user).ok
    token = req.post("/api/customer/login", data=user).json()["token"]
    assert req.put("/api/commerce/cart/sku-07617",data={"unitId":"unit-07617-can","quantity":1},headers={"Authorization":"Bearer "+token}).ok
    for w in (320,390,768,1440):
        context=b.new_context(viewport={"width":w,"height":900},reduced_motion="reduce")
        context.add_init_script("localStorage.setItem('dop_customer_access_token',"+json.dumps(token)+")")
        page=context.new_page()
        page.on("pageerror", lambda e: problems.append(str(e)))
        for label, path, sel in banners+insets:
            if label=="Login":
                guest=b.new_page(viewport={"width":w,"height":900},reduced_motion="reduce")
                candidate=guest
            else:
                candidate=page
            candidate.goto(origin+path+("&" if "?" in path else "?")+"ui=v2",wait_until="domcontentloaded")
            expect(candidate.locator("html")).to_have_attribute("data-storefront-design","v2")
            marker=candidate.locator(sel).first
            expect(marker).to_be_visible(timeout=10000)
            if label.startswith("Detail"): expect(candidate.locator(".v2-pdp-title")).to_be_visible(timeout=10000)
            candidate.evaluate("window.scrollTo(0,0)")
            row=marker.evaluate("""e=>{
              const s=getComputedStyle(e), r=e.getBoundingClientRect(), h=document.querySelector('.site-header').getBoundingClientRect();
              const page=document.querySelector('.storefront-content > :is(main, #catalog-view, #deals-view)');
              const inner=e.querySelector('h1,h2');
              return {gap:Math.round((r.top-h.bottom)*10)/10,y:r.top,header:h.bottom,
                topPadding:s.paddingTop, pagePadding:page?getComputedStyle(page).paddingTop:null,
                titleInset:inner?Math.round(inner.getBoundingClientRect().top-r.top):null,
                full:e.getBoundingClientRect().width>=innerWidth-18, overflow:document.documentElement.scrollWidth-innerWidth};
              }""")
            key=f"{label}/{w}"
            old=expected.get(key)
            if label in banner_labels:
                assert row["full"], (key,row)
                assert abs(row["gap"])<=1, (key,row)
                if old:
                    assert row["topPadding"]==old["topPadding"],(key,row,old)
                if old and label not in ("Home","Detail","DetailDrink"):
                    assert abs(row["titleInset"]-old["titleInset"])<=1,(key,row,old)
            elif old:
                assert abs(row["gap"]-old["gap"])<=1,(key,row,old)
                assert row["pagePadding"]==old["pagePadding"],(key,row,old)
            assert row["overflow"] <= max(2,old["overflow"] if old else 2), (key,row,old)
            if w in (390,1440) and label in ("Products","Combo","Deals"):
                candidate.screenshot(path=out/f"{label}-{w}.jpg", type="jpeg", quality=87, animations="disabled")
            print(key,row,flush=True)
            observed[key]=row
            if label=="Login": guest.close()
        page.goto(origin+"/products?category=snacks&ui=v1",wait_until="domcontentloaded")
        expect(page.locator("html")).to_have_attribute("data-storefront-design","v1")
        expect(page.locator(".v2-catalog-stage")).to_have_count(0)
        observed[f"V1/{w}"] = page.locator("#catalog-view").evaluate("e=>getComputedStyle(e).paddingTop")
        if expected: assert observed[f"V1/{w}"]==expected[f"V1/{w}"]
        context.close()
    invite = req.post("/api/commerce/group-orders",
        data={"name":"Nhóm thử khoảng cách","durationMinutes":30},headers={"Authorization":"Bearer "+token})
    assert invite.ok
    code = invite.json()["inviteCode"]
    group = b.new_context(viewport={"width":390,"height":844},reduced_motion="reduce")
    group.add_init_script("localStorage.setItem('dop_customer_access_token',"+json.dumps(token)+")")
    page = group.new_page()
    page.goto(origin + "/group-order/" + code + "?ui=v2", wait_until="domcontentloaded")
    page.get_by_role("link", name="Tiếp tục mua sắm", exact=True).click()
    expect(page.get_by_test_id("group-shopping-mode")).to_have_text("Đang mua cho nhóm")
    expect(page.get_by_test_id("browse-group-shortcut")).to_have_attribute("href", "/group-order/"+code)
    banner = page.locator(".v2-catalog-stage")
    expect(banner).to_be_visible()
    group_gap = banner.evaluate("""e=>{
        const rail=document.querySelector('.group-browse-wrap[data-shopping-group]');
        return Math.round(e.getBoundingClientRect().top-rail.getBoundingClientRect().bottom);
    }""")
    assert abs(group_gap) <= 1, group_gap
    print("Group shopping signal remains visible with the same room. Gap below signal:", group_gap,flush=True)
    group.close()
    b.close()
assert not problems, problems
(out/"metrics.json").write_text(json.dumps(observed,ensure_ascii=False,indent=2))
