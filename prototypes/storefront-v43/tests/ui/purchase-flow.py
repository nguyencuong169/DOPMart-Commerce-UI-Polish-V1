"""Check the full-bleed V43 cart and mock checkout with real fixture products."""
import os
import re
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

root = os.getenv("V43_URL","http://127.0.0.1:5175").rstrip("/")
photos = os.getenv("CATALOG_SHOTS")

with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.getenv("CHROME","/usr/bin/chromium"),
                               args=["--no-sandbox","--disable-dev-shm-usage"])
    for w,h,touch in [(1440,900,False),(768,1024,True),(390,844,True),(320,568,True),(844,390,True)]:
        page=browser.new_page(viewport={"width":w,"height":h},has_touch=touch,reduced_motion="no-preference" if w==1440 else "reduce")
        page.set_default_timeout(7000)
        errors=[]
        page.on("pageerror",lambda e:errors.append(str(e)))
        page.add_init_script("""(() => {
            localStorage.setItem('dopmart.v43.api.1', JSON.stringify({places:['Quầy lễ tân, tầng 5']}));
            const animate=Element.prototype.animate;
            window.purchaseMotions=[];
            Element.prototype.animate=function(frames,options){
                if(this.matches('#drawer .dialog-content'))window.purchaseMotions.push(frames[0].transform);
                return animate.call(this,frames,options);
            };
        })()""")
        page.goto(root+"/#san-pham")
        topbar=page.locator("#topbar")
        topbar.locator("[data-act=cart]").click()
        drawer=page.locator("#drawer[open]")
        expect(drawer.get_by_text("Giỏ hàng còn trống")).to_be_visible()
        page.keyboard.press("Escape")
        expect(drawer).to_have_count(0)
        topbar.locator("[data-act=find]").click()
        drawer.get_by_role("searchbox",name="Tìm món").fill("red bull")
        result=drawer.locator("#results .row").filter(has=page.get_by_text("Red Bull",exact=True))
        expect(result.locator("img")).to_be_attached()
        expect(result.locator("img")).to_have_attribute("src", re.compile("/uploads/products/"))
        result.locator("[data-act=quick-add]").click()
        drawer.get_by_role("searchbox",name="Tìm món").fill("xylitol")
        drawer.locator("#results [data-act=quick-add]:enabled").first.click()
        drawer.locator("[data-act=cart]").click()
        heading = drawer.get_by_role("heading",name="Giỏ hàng",exact=True)
        expect(drawer.locator('[aria-current=step]')).to_contain_text("Giỏ hàng")
        expect(heading).to_have_css("font-family",'"Dancing Script", Be, cursive')
        expect(drawer.locator(".cart-line > .photo img").first).to_be_visible()
        red=drawer.locator(".cart-line").filter(has=page.get_by_text("Red Bull",exact=True))
        original=drawer.locator(".dialog-foot .grand strong").inner_text()
        red.get_by_role("button",name="Tăng Red Bull",exact=True).click()
        expect(red.locator("output")).to_have_text("2")
        red.get_by_role("button",name="Giảm Red Bull",exact=True).click()
        expect(drawer.locator(".dialog-foot .grand strong")).to_have_text(original)
        red.get_by_role("button",name="Xóa Red Bull",exact=True).click()
        expect(red).to_have_count(0)
        drawer.get_by_role("button",name="Hoàn tác",exact=True).click()
        expect(drawer.locator(".dialog-foot .grand strong")).to_have_text(original)
        expect(red.locator("output")).to_have_text("1")
        drawer.locator(".cart-voucher summary").click()
        drawer.locator("#apply-voucher input").fill("SAIMAU")
        drawer.get_by_role("button",name="Áp dụng mã",exact=True).click()
        expect(drawer.locator("#apply-voucher [aria-invalid=true]")).to_be_visible()
        drawer.locator(".cart-voucher summary").click()
        if photos and w in (1440,390):
            page.evaluate("document.fonts.ready")
            page.screenshot(path=str(Path(photos)/f"DOP-cart-{w}.png"))
        forward=drawer.get_by_role("button",name="Tiếp tục",exact=True)
        cart_cta=forward.bounding_box()
        cart_left=drawer.locator(".cart-line").first.bounding_box()["x"]
        if w>=901 and h>=640:
            assert abs(drawer.locator(".cart-side").bounding_box()["x"]-cart_cta["x"])<=2
        forward.click()
        expect(drawer.get_by_role("heading",name="Thông tin nhận hàng")).to_be_visible()
        page.wait_for_function("!document.querySelector('#drawer .dialog-content').getAnimations().length")
        summary=drawer.locator("#purchase-summary")
        toggle=drawer.get_by_role("button",name="Xem 2 món")
        delivery=drawer.locator(".delivery-info")
        if w>=901 and h>=640:
            expect(summary).to_be_visible()
            expect(toggle).to_have_count(0)
            assert abs(summary.bounding_box()["x"]-cart_left)<=2
            assert delivery.bounding_box()["x"]>summary.bounding_box()["x"]
            assert page.evaluate("window.purchaseMotions[0]")== "translateX(16px)"
        else:
            expect(summary).to_be_hidden()
            toggle.click()
            expect(summary).to_be_visible()
            drawer.get_by_role("button",name="Ẩn chi tiết").click()
            expect(summary).to_be_hidden()
            assert page.evaluate("window.purchaseMotions.length")==0
        expect(drawer.locator(".dialog-foot .grand strong")).to_have_text(original)
        expect(drawer.locator('[aria-current=step]')).to_contain_text("Nhận hàng")
        advance=drawer.get_by_role("button",name="Đến thanh toán",exact=True)
        for dim in ("x","y","width"):
            assert abs(advance.bounding_box()[dim]-cart_cta[dim])<=2,(w,dim,cart_cta,advance.bounding_box())
        advance.click()
        expect(drawer.get_by_role("button",name="Xác nhận đơn thử")).to_have_count(0)
        name=drawer.locator("#checkout [name=name]")
        office=drawer.locator("#checkout [name=office]")
        expect(name).to_have_attribute("aria-invalid","true")
        expect(office).to_have_attribute("aria-invalid","true")
        expect(name).to_be_focused()
        name.fill("Nguyệt Demo")
        saved=drawer.get_by_role("button",name="Quầy lễ tân, tầng 5",exact=True)
        assert saved.bounding_box()["y"]<office.bounding_box()["y"]
        saved.click()
        expect(office).to_have_value("Quầy lễ tân, tầng 5")
        note=drawer.locator("#checkout [name=note]")
        expect(note).to_be_hidden()
        drawer.get_by_text("Ghi chú (tùy chọn)",exact=True).click()
        note.fill("Gọi mình khi đến")
        expect(note).to_have_value("Gọi mình khi đến")
        page.go_back()
        expect(heading).to_be_visible()
        drawer.get_by_role("button",name="Tiếp tục",exact=True).click()
        expect(name).to_have_value("Nguyệt Demo")
        expect(office).to_have_value("Quầy lễ tân, tầng 5")
        expect(note).to_be_visible()
        expect(note).to_have_value("Gọi mình khi đến")
        note.fill("")
        drawer.get_by_text("Ghi chú (tùy chọn)",exact=True).click()
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        assert drawer.evaluate("e=>e.scrollWidth<=e.clientWidth+1")
        assert drawer.locator(".dialog-content").evaluate("e=>e.scrollWidth<=e.clientWidth+1")
        if photos and w in (1440,390):
            page.evaluate("document.fonts.ready")
            page.screenshot(path=str(Path(photos)/f"DOP-checkout-{w}.png"))
        advance.click()
        payment=drawer.get_by_role("heading",name="Thanh toán",exact=True)
        expect(payment).to_be_visible()
        pay_cta=drawer.get_by_role("button",name="Xác nhận đơn thử",exact=True).bounding_box()
        for dim in ("x","y","width"):
            assert abs(pay_cta[dim]-cart_cta[dim])<=2,(w,dim,cart_cta,pay_cta)
        expect(drawer.locator('[aria-current=step]')).to_contain_text("Thanh toán")
        expect(drawer.get_by_text("Thanh toán khi nhận hàng",exact=True)).to_be_visible()
        expect(drawer.locator(".dialog-foot .grand strong")).to_have_text(original)
        expect(drawer.get_by_text("Quầy lễ tân, tầng 5",exact=True)).to_be_visible()
        if photos and w in (1440,390):
            page.evaluate("document.fonts.ready")
            page.screenshot(path=str(Path(photos)/f"DOP-payment-{w}.png"))
        drawer.get_by_role("button",name="Sửa thông tin nhận hàng").click()
        expect(office).to_have_value("Quầy lễ tân, tầng 5")
        office.fill("Quầy lễ tân, tầng 6")
        advance.click()
        expect(payment).to_be_visible()
        expect(drawer.get_by_text("Quầy lễ tân, tầng 6",exact=True)).to_be_visible()
        page.go_back()
        expect(office).to_have_value("Quầy lễ tân, tầng 6")
        if w==1440:
            assert "translateX(-16px)" in page.evaluate("window.purchaseMotions")
        page.go_forward()
        expect(payment).to_be_visible()
        expect(drawer.get_by_text("Quầy lễ tân, tầng 6",exact=True)).to_be_visible()
        drawer.get_by_role("button",name="Xác nhận đơn thử",exact=True).click()
        expect(drawer.get_by_text("Đã tạo đơn thử",exact=True)).to_be_visible()
        expect(drawer.locator(".grand strong")).to_have_text(original)
        expect(drawer.get_by_text("Nguyệt Demo · Quầy lễ tân, tầng 6")).to_be_visible()
        drawer.get_by_role("button",name="Xem đơn của tôi",exact=True).click()
        expect(drawer.locator(".history-row")).to_have_count(1)
        assert not errors,errors
        print(f"PASS {w}x{h}: API images, quantity, remove/undo, voucher validation, aligned actions, disclosure, saved delivery, motion, Back/Forward, order and history")
        page.close()
