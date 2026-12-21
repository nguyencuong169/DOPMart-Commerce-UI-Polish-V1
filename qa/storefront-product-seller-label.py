"""Verify live product-card seller placement in each built UI on a disposable DB."""
import os
import re
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import expect, sync_playwright

assert urlsplit(os.environ['DATABASE_URL']).hostname == '127.0.0.1'
assert urlsplit(os.environ['DATABASE_URL']).path == '/dopmart_qa_seller_labels'
seller = 'Xế Chiều Demo'
full_seller = 'Quầy ' + seller
sku = 'demo-seller-poca-68'
screens = Path(os.environ['DOP_LABEL_SCREENSHOTS'])
screens.mkdir(parents=True, exist_ok=True)

def check_card(card, identity, name, unit, artwork, mobile=False):
    for selector in [identity, unit, artwork]:
        expect(card.locator(selector).first).to_be_visible()
    if not mobile:
        expect(card.locator(name).first).to_be_visible()
    layout = card.evaluate('''(el, data) => {
      const [identity,name,unit,art] = data.selectors.map(s=>el.querySelector(s));
      const [s,n,u,a] = [identity,name,unit,art].map(el=>el.getBoundingClientRect());
      const hidden = getComputedStyle(name).display === 'none' ||
        [name, name.parentElement].some(el => getComputedStyle(el).clipPath === 'inset(50%)' &&
          getComputedStyle(el).position === 'absolute');
      const ok = s.top >= a.bottom - 1 &&
             (data.mobile ? hidden && u.top >= s.bottom - 1
               : !hidden && n.top >= s.bottom - 1 && u.top >= n.bottom - 1 && Math.abs(s.left - n.left) < 14) &&
             s.right <= el.getBoundingClientRect().right + 1 &&
             u.bottom <= el.getBoundingClientRect().bottom + 1;
      return { ok, hidden, seller:s.toJSON(), name:n.toJSON(), unit:u.toJSON(), art:a.toJSON(), clip:getComputedStyle(name).clipPath };
    }''',{'selectors':[identity,name,unit,artwork],'mobile':mobile})
    assert layout['ok'], layout

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox','--disable-dev-shm-usage'])
    for version, url, css_prefix in [
        ('V1','http://127.0.0.1:5173/products?ui=v1&q=poca','/assets/'),
        ('V3','http://127.0.0.1:5173/products?ui=v3&q=poca','/assets-v3/'),
        ('V43','http://127.0.0.1:5175/#san-pham?q=poca','/assets/'),
    ]:
        for width in (320,390,1440):
            ctx=browser.new_context(viewport={'width':width,'height':900},reduced_motion='reduce')
            page=ctx.new_page()
            css=[];errors=[]
            page.on('response', lambda r: css.append(urlsplit(r.url).path) if r.request.resource_type=='stylesheet' else None)
            page.on('pageerror',lambda e:errors.append(str(e)))
            page.goto(url)
            if version=='V43':
                card=page.locator('.shelf-grid .shop-card').filter(has_text=seller)
                ids=('.seller-card-chip','.seller-card-copy .name-text','.seller-card-spec','.shop-art')
            else:
                card=page.locator('.commerce-product-card').filter(has_text=seller).first
                ids=('.v1-seller-chip' if version=='V1' else '.v2-seller-identity','.product-title','.commerce-units-tag','.product-media')
            expect(card).to_be_visible(timeout=15000)
            expect(card.locator(ids[0]).first).to_have_text(seller)
            expect(card.locator(ids[0]).first).to_have_attribute('title',full_seller)
            expect(card.locator(ids[2]).first).to_contain_text('68')
            assert card.locator(ids[0]).locator('svg,img').count() == 1
            mobile=width<768
            check_card(card,*ids,mobile=mobile)
            assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+2')
            if width==390:
                card.screenshot(path=str(screens/(version+'-card-390.png')))
            if width==390:
                if version=='V43':
                    link=card.get_by_role('button',name='Đậu phộng Poca cốt dừa',exact=False).first
                    expect(link).to_be_visible()
                    card.locator('.shop-card-link .shop-art').click()
                    expect(page.locator('.detail-seller')).to_contain_text(full_seller)
                else:
                    link=card.get_by_role('link',name='Đậu phộng Poca cốt dừa',exact=False)
                    expect(link).to_have_count(1)
                    page.keyboard.press('Tab')
                    link.focus()
                    assert card.evaluate("el=>getComputedStyle(el).outlineStyle==='solid'")
                    page.keyboard.press('Enter')
                    expect(page.locator('body')).to_contain_text('68g')
                    expect(page).to_have_url(re.compile('id='+sku))
            if width in (390,1440):
                if version=='V1': market=url.replace('/products?ui=v1&q=poca','/partner-stores?ui=v1')
                elif version=='V3': market=url.replace('/products?ui=v3&q=poca','/partner-stores?ui=v3')
                else: market=url.split('#')[0]+'#gian-hang'
                page.goto(market)
                if version=='V43':
                    booth=page.locator('.v43-market-dish').filter(has_text=seller).first
                    check_card(booth,'.v43-market-seller','.v43-market-name','.v43-market-spec','.v43-market-art',mobile=mobile)
                elif version=='V3':
                    booth=page.locator('[data-market-dish]').filter(has_text=seller).first
                    check_card(booth,*ids,mobile=mobile)
                    page.goto(url.replace('/products?ui=v3&q=poca','/?ui=v3'))
                    for kind in ('new','deal','combo'):
                        stage=page.locator(f'.v2-stage-card[data-kind="{kind}"]').first
                        expect(stage).to_be_visible()
                        if kind=='new':
                            expect(stage.locator('.v2-card-name')).to_have_count(0)
                            expect(stage.get_by_role('link', name=re.compile(r'^Xem .+'))).to_be_visible()
                            expect(stage.locator('.v2-seller-identity')).to_be_visible()
                            expect(stage.locator('.v2-card-spec')).to_be_visible()
                            expect(stage.locator('.v2-card-spec')).to_have_css('color','rgb(255, 255, 255)')
                            assert stage.evaluate("""el=>{
                              const art=el.querySelector('.v2-card-stage').getBoundingClientRect();
                              const photos=el.querySelector('.v2-card-photos').getBoundingClientRect();
                              const seller=el.querySelector('.v2-seller-identity').getBoundingClientRect();
                              const unit=el.querySelector('.v2-card-spec').getBoundingClientRect();
                              return photos.height > art.height * .5 &&
                                seller.top >= art.bottom - 1 && unit.top >= seller.bottom - 1;
                            }""")
                        elif kind=='deal':
                            check_card(stage,'.v2-seller-identity','.v2-card-name','.v2-card-spec','.v2-card-stage',mobile=mobile)
                        else:
                            assert stage.locator('.v2-card-title-group').evaluate("""el=>el.querySelector('.v2-seller-identity').nextElementSibling.matches('.v2-card-name')""")
                else:
                    booth=page.locator('[data-market-dish]').filter(has_text=seller).first
                    check_card(booth,'.v1-seller-chip','.v2-booth-dish-name','.v1-market-dish-spec','.v2-booth-dish-art',mobile=mobile)
            assert css and all(x.startswith(css_prefix) for x in css),css
            assert not errors,errors
            print(f'PASS {version} {width}px: responsive seller/size, named details control, isolated CSS',flush=True)
            ctx.close()
    browser.close()
