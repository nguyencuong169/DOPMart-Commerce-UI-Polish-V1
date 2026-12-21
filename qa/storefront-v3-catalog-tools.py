"""Real Storefront V3 toolbar and filter regressions; use only the disposable API fixture."""
import os
import re
from pathlib import Path
from playwright.sync_api import expect, sync_playwright

assert os.environ.get("DOP_STOREFRONT_DESIGN_FIXTURE") == "1"
assert re.fullmatch(r"postgresql://[^@]+@127\.0\.0\.1:\d+/dopmart_qa_[a-z_0-9]+",os.environ["DATABASE_URL"])
BASE="http://127.0.0.1:5178"
shots=Path(os.environ.get("DOP_V3_TOOLS_SHOTS","/tmp/dop-v3-tools-shots"))
shots.mkdir(parents=True,exist_ok=True)
baseline=os.environ.get("DOP_V3_TOOLS_BASELINE")
assert baseline in (None,"http://127.0.0.1:15173")

def capture(p,name):
    p.evaluate("""async()=>{await document.fonts.ready; for(const i of document.querySelectorAll("#catalog-results img"))if(i.getBoundingClientRect().top<innerHeight+180)i.loading="eager"; await Promise.race([
        Promise.allSettled([...document.images].filter(i=>i.getBoundingClientRect().top<innerHeight).map(i=>i.decode())),
        new Promise(r=>setTimeout(r,1400))]);}""")
    p.screenshot(path=shots/f"{name}.jpg",quality=89,animations="disabled")

def no_overflow(p):
    assert p.evaluate("document.documentElement.scrollWidth<=document.documentElement.clientWidth+1")

with sync_playwright() as pw:
    chrome=pw.chromium.launch(executable_path=os.environ["CHROME"],
        args=["--no-sandbox","--disable-dev-shm-usage","--disable-gpu"])
    for w,h in ((1440,900),(390,844),(320,740)):
        p=chrome.new_page(viewport={"width":w,"height":h},has_touch=w<600,reduced_motion="reduce")
        errors=[]
        p.on("pageerror",lambda e:errors.append(str(e)))
        if baseline and w!=320:
            p.goto(baseline+"/products?category=snacks",wait_until="domcontentloaded")
            expect(p.locator("#catalog-results .commerce-product-card").first).to_be_visible()
            capture(p,f"before-{w}")
        p.goto(BASE+"/products?ui=v3&category=snacks",wait_until="domcontentloaded")
        toolbar=p.locator(".v3-catalog-toolbar")
        count=toolbar.locator(".catalog-result-meta")
        expect(count).to_have_text("8 sản phẩm")
        expect(p.locator(".v2-catalog-kicker")).not_to_contain_text("8")
        expect(p.locator(".v2-catalog-quick")).to_have_count(0)
        filter_btn=toolbar.locator(".v2-catalog-filter-toggle")
        sort=toolbar.get_by_role("button",name=re.compile("^Sắp xếp:"))
        assert toolbar.evaluate("""e=>{const a=e.querySelector('.catalog-result-meta').getBoundingClientRect(),
          b=e.querySelector('.v3-catalog-actions').getBoundingClientRect();return a.right<=b.left&&Math.abs(a.y+a.height/2-b.y-b.height/2)<8;}""")
        no_overflow(p)
        if w!=320: capture(p,f"after-{w}")
        sort.click()
        p.get_by_role("option",name="Giá thấp đến cao",exact=True).click()
        expect(p).to_have_url(re.compile("sort=price-asc"))
        expect(filter_btn).to_have_text("Lọc")
        filter_btn.click()
        panel=p.get_by_role("dialog",name="Bộ lọc")
        expect(panel).to_be_visible()
        expect(panel.get_by_role("button",name="Đóng bộ lọc")).to_be_focused()
        assert panel.get_attribute("aria-modal")==("true" if w<768 else None)
        expect(panel.get_by_role("button",name=re.compile("^Sắp xếp"))).to_have_count(0)
        if w!=320: capture(p,f"open-{w}")
        pane=panel.bounding_box()
        assert pane["x"]>=0 and pane["y"]>=0 and pane["x"]+pane["width"]<=w+1 and pane["y"]+pane["height"]<=h+1,pane
        quick=panel.get_by_role("button",name=re.compile("^Lọc nhanh:"))
        quick.click()
        expect(p.get_by_role("option",name="Đang giảm giá")).to_be_visible()
        p.keyboard.press("Escape")
        expect(panel).to_be_visible()
        expect(quick).to_be_focused()
        quick.click()
        p.get_by_role("option",name="Đang giảm giá").click()
        expect(p).to_have_url(re.compile("quick=sale"))
        expect(filter_btn).to_have_text("Lọc (1)")
        expect(count).not_to_have_text("8 sản phẩm")
        panel.get_by_role("button",name=re.compile("^Tình trạng hàng:")).click()
        p.get_by_role("option",name="Còn hàng",exact=True).click()
        expect(filter_btn).to_have_text("Lọc (2)")
        panel.get_by_role("button",name=re.compile("^Khoảng giá:")).click()
        p.get_by_role("option",name="Đến 10.000đ",exact=True).click()
        expect(filter_btn).to_have_text("Lọc (3)")
        panel.get_by_role("button",name=re.compile("^Thương hiệu:")).click()
        expect(p.get_by_role("listbox",name="Thương hiệu").get_by_role("option").nth(1)).to_be_visible()
        p.get_by_role("listbox",name="Thương hiệu").get_by_role("option").nth(1).click()
        expect(filter_btn).to_have_text("Lọc (4)")
        panel.get_by_role("button",name="Danh sách").click()
        expect(p.locator("#catalog-view")).to_have_attribute("data-view","list")
        panel.get_by_role("button",name="Lưới").click()
        expect(p.locator("#catalog-view")).to_have_attribute("data-view","grid")
        panel.get_by_role("button",name="Xóa bộ lọc").click()
        expect(count).to_have_text("8 sản phẩm")
        expect(p).to_have_url(re.compile("sort=price-asc"))
        expect(filter_btn).to_have_text("Lọc")
        panel.get_by_role("button",name="Xem 8 sản phẩm").click()
        expect(panel).not_to_be_visible()
        expect(filter_btn).to_be_focused()
        filter_btn.click()
        if w>=768:
            p.locator("#v2-catalog-title").click()
        else:
            p.keyboard.press("Escape")
        expect(panel).not_to_be_visible()
        p.goto(BASE+"/products?ui=v3&category=combo",wait_until="domcontentloaded")
        expect(count).to_have_text(re.compile(r"^[1-9][0-9]* combo$"))
        combo_total=count.inner_text()
        filter_btn.click()
        ingredient=panel.get_by_role("button",name=re.compile("^Thành phần combo:"))
        ingredient.click()
        li=p.get_by_role("listbox",name="Thành phần combo")
        expect(li.get_by_role("option").nth(1)).to_be_visible()
        li.get_by_role("option").nth(1).click()
        expect(p).to_have_url(re.compile("comboWith="))
        expect(filter_btn).to_have_text("Lọc (1)")
        expect(count).not_to_have_text(combo_total)
        p.keyboard.press("Escape")
        expect(panel).not_to_be_visible()
        no_overflow(p)
        assert not errors, errors
        p.close()
        print(f"{w}: count, sort, quick filter, reset, grid/list, popup/sheet and combo ingredients")
    for version in ("v1","v2"):
        p=chrome.new_page(viewport={"width":1440,"height":900})
        p.goto(BASE+f"/products?ui={version}",wait_until="domcontentloaded")
        expect(p.locator("#catalog-results .commerce-product-card").first).to_be_visible()
        expect(p.locator(".v3-catalog-toolbar")).to_have_count(0)
        if version=="v2":expect(p.locator(".v2-catalog-quick")).to_be_visible()
        p.close()
