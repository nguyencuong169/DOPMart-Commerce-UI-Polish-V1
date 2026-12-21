"""Read-only checks for the Deals marquee and V3 product discount badges."""
import os
import re
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

assert os.environ.get('DOP_STOREFRONT_DESIGN_FIXTURE') == '1'
origin = os.environ.get('DOP_STOREFRONT_ORIGIN', 'http://127.0.0.1:3082')
assert urlsplit(origin).hostname == '127.0.0.1'
out = Path(os.environ['SUITE']) / 'deals-visual'
out.mkdir(exist_ok=True)


def luminance(rgb):
    def linear(v):
        v = float(v) / 255
        return v / 12.92 if v <= .04045 else ((v + .055) / 1.055) ** 2.4
    assert rgb.startswith('rgb('), rgb
    return sum(linear(v) * k for v, k in zip(re.findall(r'[\d.]+', rgb), (.2126, .7152, .0722)))


with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=os.environ['CHROME'], args=['--no-sandbox', '--disable-dev-shm-usage'])
    for version in ('v2', 'v3'):
        for width in (320, 390, 1440, 2560):
            page = browser.new_page(viewport={'width': width, 'height': 950}, reduced_motion='no-preference')
            css = []
            page.on('response', lambda res: css.append(urlsplit(res.url).path) if res.request.resource_type == 'stylesheet' else None)
            page.goto(f'{origin}/deals?ui={version}', wait_until='domcontentloaded')
            expect(page.get_by_role('heading', level=1)).to_be_visible()
            expect(page.get_by_role('link', name='Xem kho mã')).to_be_visible()
            track = page.locator('#deals-hero > .v2-deals-stage-word')
            expect(track).to_have_count(1)
            page.evaluate('document.fonts.ready')
            result = track.evaluate("""async track => {
              const hero=track.parentElement.getBoundingClientRect(), frame=track.getBoundingClientRect();
              const laps=[...track.children];
              const animations=laps.map(e=>e.getAnimations().find(a=>a.animationName==='v2-stage-scroll'));
              if (animations.some(a=>!a)) return null;
              await Promise.all(animations.map(a=>{a.pause();return a.ready}));
              const duration=animations[0].effect.getTiming().duration;
              const positions=[0,.25,.5,.99].map(f=>{
                animations.forEach(a=>a.currentTime=duration*f);
                const first=laps[0].getBoundingClientRect(),last=laps.at(-1).getBoundingClientRect();
                return {left:Math.round(first.left),right:Math.round(last.right)};
              });
              animations.forEach(a=>a.currentTime=duration*.18);
              return {hero:{left:hero.left,right:hero.right,width:hero.width},frame:{left:frame.left,right:frame.right,width:frame.width},positions};
            }""")
            assert result, (version, width)
            assert abs(result['hero']['width'] - result['frame']['width']) <= 1, result
            assert all(x['left'] <= result['frame']['left'] + 1 and x['right'] >= result['frame']['right'] - 1 for x in result['positions']), result
            assert result['positions'][0]['left'] > result['positions'][-1]['left'], result
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), (version, width)
            if width in (390, 2560):
                page.locator('#deals-hero').screenshot(path=str(out / f'Deals-{version}-{width}.jpg'), type='jpeg', quality=88)
            page.emulate_media(reduced_motion='reduce')
            assert track.locator('.v2-motion-track-lap').first.evaluate('e=>getComputedStyle(e).animationName') == 'none'
            assert css and all(path.startswith(f'/assets-{version}/') for path in css), css
            print(version, width, 'watermark full width and continuous; reduced motion off')
            if version == 'v3' and width in (320, 390, 1440):
                for route in ('community', 'products?store=bep-nha-may', 'deals'):
                    page.goto(f"{origin}/{route}{'&' if '?' in route else '?'}ui=v3", wait_until='domcontentloaded')
                    badge = page.locator('.commerce-product-card .product-top .badge-sale').filter(has_text=re.compile(r'−10%')).first
                    expect(badge).to_be_visible()
                    data = badge.evaluate("""e=>{ const s=getComputedStyle(e); return {bg:s.backgroundColor,ink:s.color,size:parseFloat(s.fontSize),weight:+s.fontWeight,tf:s.transform,overflow:e.scrollWidth>e.clientWidth}; }""")
                    l = sorted([luminance(data['bg']), luminance(data['ink'])])
                    contrast = (l[1] + .05) / (l[0] + .05)
                    assert contrast >= 7 and data['size'] >= 13 and data['weight'] >= 900 and data['tf'] == 'none' and not data['overflow'], (width, route, data, contrast)
                    print(version, width, route, 'sale contrast', round(contrast, 2), 'font', data['size'])
                    if width == 390 and route == 'community':
                        badge.locator('xpath=ancestor::article[1]').evaluate("e=>e.scrollIntoView({block:'center'})")
                        badge.locator('xpath=ancestor::article[1]').screenshot(path=str(out / 'Sale-badge-v3-mobile.jpg'), type='jpeg', quality=94)
            page.close()
