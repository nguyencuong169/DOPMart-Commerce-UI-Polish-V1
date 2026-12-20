"""Print seeded Admin voucher and combo slips in Chromium against a disposable DB.

Requires local Admin/API, DATABASE_URL, CHROME, DOP_QA_STAFF_EMAIL,
DOP_QA_STAFF_PASSWORD, Playwright and Poppler. No printer or mutations.
"""
import os
import re
from pathlib import Path
from subprocess import check_output
from playwright.sync_api import sync_playwright, expect

assert re.fullmatch(r'postgresql://[^@]+@127\.0\.0\.1:\d+/dopmart_qa_[a-z_]+', os.environ['DATABASE_URL'])
out = Path(os.environ.get('PROMOTION_PRINT_OUTPUT', '/tmp/dop-promotion-print'))
out.mkdir(parents=True, exist_ok=True)
base = 'http://127.0.0.1:5174'
baseline = os.getenv('PROMOTION_PRINT_BASELINE') == '1'
long_name = 'Bánh gạo vị phô mai và rong biển thơm giòn dành cho đồng nghiệp trong ca chiều'

def long_combo(route):
    response = route.fetch()
    assert response.ok, response.status
    combos = response.json()
    combo = next(item for item in combos if item['code'] == 'CB-NANG-LUONG-2')
    combo['itemsResolved'][0]['name'] = long_name
    route.fulfill(response=response, json=combos)

def print_pdf(page, width, kind, action, snippets):
    print_button = page.get_by_role('button', name=action, exact=True)
    before = page.evaluate('window.printCalls')
    print_button.click()
    assert page.evaluate('window.printCalls') == before + 1
    root = page.locator('#order-receipt-print-root')
    if not baseline:
        expect(root).to_have_count(1)
        assert not root.locator('button, input').count()
        assert root.locator('.promo-print-paper').evaluate('''paper => {
          const value = paper.querySelector('.promo-print-value');
          const code = paper.querySelector('.promo-print-code');
          return paper.scrollWidth <= paper.clientWidth + 1 &&
            parseFloat(getComputedStyle(value).fontSize) > parseFloat(getComputedStyle(code).fontSize) &&
            [...paper.querySelectorAll('.promo-print-item-name')].every(name =>
              name.clientWidth === paper.clientWidth && name.scrollWidth <= name.clientWidth + 1);
        }''')
    pdf = out / f'{kind}-{width}-80mm.pdf'
    page.pdf(path=pdf, prefer_css_page_size=True, display_header_footer=False)
    info = check_output(['pdfinfo', pdf], text=True)
    width_pt, height_pt = map(float, re.search(r'Page size:\s*(\d+(?:\.\d+)?)\s*x\s*(\d+(?:\.\d+)?)', info).groups())
    page_count = int(re.search(r'Pages:\s*(\d+)', info)[1])
    words = ' '.join(check_output(['pdftotext', '-raw', pdf, '-'], text=True).split())
    print(kind, width, width_pt, '×', height_pt, 'pt;', page_count, 'page(s)', flush=True)
    if not baseline:
        assert abs(width_pt - 226.77) < 1 and 226 <= height_pt < 780, info
        assert page_count == 1, info
        for token in snippets:
            assert token in words, (token, words)
        for token in ('Quầy vận hành', 'Tạo thông báo', 'In tem', 'Sửa mã', 'Đóng'):
            assert token not in words, (token, words)
        # Simulate the browser closing or cancelling its native print preview.
        page.evaluate("window.dispatchEvent(new Event('afterprint'))")
        expect(root).to_have_count(0)
        assert page.evaluate("!document.body.classList.contains('order-receipt-printing')")
        expect(print_button).to_be_focused()
    page.keyboard.press('Escape')
    expect(print_button).not_to_be_visible()
    return height_pt

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ['CHROME'], args=['--no-sandbox'])
    sizes = [(1440, 900)] if baseline else [(1440, 900), (768, 900), (390, 844), (375, 812), (320, 720)]
    for width, height in sizes:
        page = browser.new_page(viewport={'width': width, 'height': height}, timezone_id='Asia/Ho_Chi_Minh')
        page.set_default_timeout(9000)
        page.add_init_script('window.printCalls=0; window.print=()=>window.printCalls++')
        page.route('**/api/admin/combos', long_combo)
        page.goto(base + '/login')
        page.locator('input[type=email]').fill(os.environ['DOP_QA_STAFF_EMAIL'])
        page.locator('input[type=password]').fill(os.environ['DOP_QA_STAFF_PASSWORD'])
        page.locator('button[type=submit]').click()
        page.wait_for_url(base + '/')
        page.goto(base + '/promotions')
        search = page.locator('input.pos-search:visible').first
        search.fill('DOP10')
        row = page.locator('tr.promo-row:visible, #mobilePromoList .m-promo-card:visible').filter(has_text='DOP10')
        row.get_by_role('button', name='Tem 80mm', exact=True).click()
        h_voucher = print_pdf(page, width, 'voucher', 'In tem 80mm',
                              ['PHIẾU KHUYẾN MÃI BÁN LẺ', 'DOP10', '10%', '50.000'])
        if width == 1440 and not baseline:
            search.fill('GIAM15K')
            fixed = page.locator('tr.promo-row:visible').filter(has_text='GIAM15K')
            fixed.get_by_role('button', name='Tem 80mm', exact=True).click()
            print_pdf(page, width, 'voucher-co-dinh', 'In tem 80mm', ['GIAM15K', '15.000', '110.000', '40 lượt'])
        search.fill('')
        page.get_by_role('button', name=re.compile('Ưu đãi trong combo')).click()
        scope = page.locator('#mobileComboList .m-promo-card:visible, tr:visible').filter(has_text='CB-NANG-LUONG-2')
        scope.get_by_role('button', name=re.compile(r'^(Bill 80mm|Xem phân bổ 80mm)$')).click()
        h_combo = print_pdf(page, width, 'combo', 'In tem Combo 80mm',
                            ['CHI TIẾT GÓI COMBO BÁN LẺ', 'CB-NANG-LUONG-2', long_name,
                             '53.400', 'Lãi gộp ước tính'])
        if not baseline:
            assert h_combo > h_voucher
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        page.close()
    browser.close()
