# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: navigation.spec.ts >> homepage has one category navigation and a campaign-colored masthead that becomes sticky on scroll
- Location: tests\e2e\navigation.spec.ts:3:1

# Error details

```
Error: expect(received).toBe(expected) // Object.is equality

Expected: 3
Received: 2
```

# Page snapshot

```yaml
- generic [ref=e3]:
  - generic [ref=e5]:
    - generic [ref=e6]: Mua sắm tiện lợi · Giao tận văn phòng
    - generic [aria-hidden] [ref=e12]: ·
    - link "Khám phá ưu đãi" [ref=e13] [cursor=pointer]:
      - /url: /deals
    - generic [aria-hidden] [ref=e14]: ·
    - generic [ref=e15]: 8:30 – 17:30
  - banner [ref=e19]:
    - generic [ref=e20]:
      - link "DOP Mart — Trang chủ" [ref=e22] [cursor=pointer]:
        - /url: /
        - generic [ref=e23]: DOP
        - generic [ref=e24]: Mart
        - generic [aria-hidden] [ref=e25]: ✦
      - navigation "Điều hướng chính" [ref=e26]:
        - link "Sản phẩm" [ref=e27] [cursor=pointer]:
          - /url: /products
        - link "Combo" [ref=e28] [cursor=pointer]:
          - /url: /products?category=combo
        - link "Ưu đãi" [ref=e29] [cursor=pointer]:
          - /url: /deals
        - link "Về DOP Mart" [ref=e30] [cursor=pointer]:
          - /url: /#about-dop
      - search [ref=e31]:
        - searchbox "Tìm sản phẩm" [ref=e32]
        - button "Tìm" [ref=e33] [cursor=pointer]
      - generic [ref=e34]:
        - button "Yêu thích" [ref=e35] [cursor=pointer]
        - button "Đăng nhập" [ref=e38] [cursor=pointer]
        - link "Giỏ hàng, 0 sản phẩm" [ref=e44] [cursor=pointer]:
          - /url: /cart
          - generic [ref=e50]: Giỏ hàng
  - main [ref=e52]:
    - region "Khám phá DOP Mart" [ref=e53]:
      - group "3 / 3" [ref=e55]:
        - generic [ref=e56]:
          - generic [ref=e57]: For office. For you.
          - generic [ref=e59]:
            - paragraph [ref=e60]: TEABREAK CÙNG ĐỒNG NGHIỆP
            - heading "Mát lạnh. Bừng tỉnh!" [level=1] [ref=e61]:
              - generic [ref=e62]: Mát lạnh.
              - generic [ref=e63]: Bừng tỉnh!
            - paragraph [ref=e64]: Coca-Cola, Bò Húc và Sprite mát lạnh cho giờ nghỉ cùng đồng nghiệp.
            - button "Khám phá đồ uống" [ref=e65] [cursor=pointer]
          - generic [ref=e68]:
            - paragraph [ref=e69]:
              - generic [ref=e70]: Ở nhà có vợ
              - generic [aria-hidden] [ref=e71]: –
              - strong [ref=e72]: Ở công ty có DOP
            - paragraph [ref=e73]: Phục vụ từ 8:30 – 17:30
        - group "Điều khiển banner" [ref=e74]:
          - button "Phát tự động" [ref=e75] [cursor=pointer]
          - generic [ref=e78]:
            - button "Slide trước" [ref=e79] [cursor=pointer]
            - 'button "Slide 1: Chào DOP Mart" [ref=e82] [cursor=pointer]'
            - 'button "Slide 2: Tiêu chí DOP" [ref=e84] [cursor=pointer]'
            - 'button "Slide 3: Giờ nghỉ cùng DOP" [active] [pressed] [ref=e86] [cursor=pointer]'
            - button "Slide sau" [ref=e88] [cursor=pointer]
    - region "Hôm nay bạn muốn ăn gì?" [ref=e91]:
      - generic [ref=e93]:
        - generic [ref=e94]:
          - paragraph [ref=e95]: KHÁM PHÁ CỬA HÀNG
          - heading "Hôm nay bạn muốn ăn gì?" [level=2] [ref=e96]
          - paragraph [ref=e97]: Chọn nhanh theo nhóm sản phẩm tiện lợi cho giờ nghỉ văn phòng.
        - button "Xem tất cả →" [ref=e98] [cursor=pointer]
    - generic [ref=e100]:
      - alert [ref=e101]:
        - heading "Chưa tải được sản phẩm" [level=3] [ref=e105]
        - paragraph [ref=e106]: Kiểm tra kết nối và thử lại.
      - button "Thử lại" [ref=e108] [cursor=pointer]
    - region "Gợi ý mua sắm" [ref=e114]:
      - generic [ref=e116]:
        - article [ref=e117]:
          - generic [ref=e118]:
            - paragraph [ref=e119]: GIỜ NGHỈ CÙNG DOP
            - heading "Ăn ngon cùng team." [level=3] [ref=e120]
            - paragraph [ref=e121]: Chọn combo cho những phút nghỉ vui hơn.
            - button "Khám phá combo" [ref=e122] [cursor=pointer]
        - article [ref=e125]:
          - generic [ref=e126]:
            - paragraph [ref=e127]: MUA SẮM TIẾT KIỆM
            - heading "Món ngon, giá tốt." [level=3] [ref=e128]
            - paragraph [ref=e129]: Tìm những sản phẩm đang được giảm giá.
            - button "Xem ưu đãi" [ref=e130] [cursor=pointer]
          - generic [ref=e137]: "%"
    - region "Ở nhà có vợ. Ở công ty có DOP." [ref=e139]:
      - generic [ref=e140]:
        - paragraph [ref=e141]: DOP MART · FOR OFFICE, FOR YOU
        - heading "Ở nhà có vợ. Ở công ty có DOP." [level=2] [ref=e142]: Ở nhà có vợ.Ở công ty có DOP.
        - paragraph [ref=e143]: Một góc pantry thân quen, nơi đồng nghiệp tìm thấy những món yêu thích cho mỗi giờ nghỉ.
        - button "Khám phá cửa hàng →" [ref=e144] [cursor=pointer]
      - generic [ref=e145]:
        - generic [ref=e146]:
          - heading "Đa dạng món ngon" [level=3] [ref=e153]
          - paragraph [ref=e154]: Snack, bánh kẹo, mì ly và đồ uống.
        - generic [ref=e155]:
          - heading "Giao tận văn phòng" [level=3] [ref=e161]
          - paragraph [ref=e162]: Xem phí giao hàng trước khi đặt.
        - generic [ref=e163]:
          - heading "Giờ phục vụ" [level=3] [ref=e167]
          - paragraph [ref=e168]: 8:30 – 17:30.
        - generic [ref=e169]:
          - heading "Mua sắm tiện lợi" [level=3] [ref=e172]
          - paragraph [ref=e173]: Chọn món, thêm vào giỏ, đặt hàng.
  - contentinfo [ref=e174]:
    - generic [ref=e175]:
      - generic [ref=e176]:
        - link "DOP Mart – Trang chủ" [ref=e177] [cursor=pointer]:
          - /url: /
          - generic [ref=e178]: DOP
          - generic [ref=e179]: Mart
        - strong [ref=e180]: Small Money. Big Happy.
        - paragraph [ref=e181]: Ở nhà có vợ. Ở công ty có DOP.
      - group [ref=e182]:
        - generic "Mua sắm"
        - navigation "Mua sắm" [ref=e183]:
          - link "Tất cả sản phẩm" [ref=e184] [cursor=pointer]:
            - /url: /products
          - link "Snack" [ref=e185] [cursor=pointer]:
            - /url: /products?category=snacks
          - link "Bánh kẹo" [ref=e186] [cursor=pointer]:
            - /url: /products?category=candy
          - link "Mì & ăn liền" [ref=e187] [cursor=pointer]:
            - /url: /products?category=noodles
          - link "Đồ uống" [ref=e188] [cursor=pointer]:
            - /url: /products?category=drinks
          - link "Combo" [ref=e189] [cursor=pointer]:
            - /url: /products?category=combo
      - group [ref=e190]:
        - generic "Khách hàng"
        - navigation "Hỗ trợ" [ref=e191]:
          - link "Tài khoản của tôi" [ref=e192] [cursor=pointer]:
            - /url: /account
          - link "Theo dõi đơn hàng" [ref=e193] [cursor=pointer]:
            - /url: /orders
          - link "Giỏ hàng" [ref=e194] [cursor=pointer]:
            - /url: /cart
          - link "Ưu đãi" [ref=e195] [cursor=pointer]:
            - /url: /deals
          - button "Về DOP Mart" [ref=e196] [cursor=pointer]
      - group [ref=e197]:
        - generic "Thông tin cửa hàng"
        - generic [ref=e198]:
          - paragraph [ref=e199]: 8:30 – 17:30
          - paragraph [ref=e203]: Giao hàng tại văn phòng
          - paragraph [ref=e209]: Phí giao hàng và ưu đãi được xác nhận tại bước thanh toán.
    - generic [ref=e213]:
      - generic [ref=e214]: © 2026 DOP Mart Việt Nam
      - generic [ref=e215]: Siêu thị ăn vặt văn phòng
  - generic [ref=e216]:
    - status [ref=e217]
    - alert [ref=e218]
```

# Test source

```ts
  1   | import { test, expect } from '@playwright/test';
  2   | 
  3   | test('homepage has one category navigation and a campaign-colored masthead that becomes sticky on scroll', async ({ page }) => {
  4   |   await page.emulateMedia({ reducedMotion: 'reduce' });
  5   |   await page.goto('/');
  6   |   const layout = page.locator('.storefront-layout');
  7   |   const header = page.locator('.commerce-header');
  8   |   const strip = page.locator('.top-strip');
  9   |   const hero = page.locator('#hero-section');
  10  |   await expect(header).toHaveCount(1);
  11  |   await expect(page.locator('.commerce-discovery, .commerce-menu')).toHaveCount(0);
  12  |   await expect(page.locator('#categories-bar')).toBeVisible();
  13  |   const colors: string[] = [];
  14  |   for (const [index, theme] of ['brand', 'value', 'break'].entries()) {
  15  |     await hero.locator('.campaign-tab').nth(index).click();
  16  |     await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  17  |     await expect(layout).toHaveAttribute('data-home-theme', theme);
  18  |     await expect(layout).toHaveAttribute('data-header-mode', 'campaign');
  19  |     await expect(header).toBeVisible();
  20  |     await expect(layout).toHaveAttribute('data-surface-ready', 'true');
  21  |     const surface = page.locator('.campaign-surface');
  22  |     await expect(surface).toHaveCount(1);
  23  |     const background = await surface.evaluate(el => getComputedStyle(el).backgroundImage);
  24  |     colors.push(background);
  25  |     expect(background).toContain('linear-gradient');
  26  |     await expect(surface).toHaveCSS('z-index','0');
  27  |     await expect(page.locator('.storefront-content')).toHaveCSS('background-color','rgba(0, 0, 0, 0)');
  28  |     for (const el of [strip, header, hero.locator('.campaign-banner')]) {
  29  |       await expect(el).toHaveCSS('background-image', 'none');
  30  |       await expect(el).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
  31  |     }
  32  |     await expect(strip).toHaveCSS('border-bottom-width', '0px');
  33  |     await expect(header).toHaveCSS('border-bottom-color', 'rgba(0, 0, 0, 0)');
  34  |     await expect(header).toHaveCSS('box-shadow', 'none');
  35  |     const surfaceBox = (await surface.boundingBox())!;
  36  |     const heroEnd = (await hero.boundingBox())!;
  37  |     expect(Math.abs(surfaceBox.y - (await strip.boundingBox())!.y)).toBeLessThanOrEqual(1);
  38  |     expect(Math.abs(surfaceBox.y + surfaceBox.height - heroEnd.y - heroEnd.height)).toBeLessThanOrEqual(1);
  39  |     const stageGlow = (await hero.locator('.campaign-glow').boundingBox())!;
  40  |     const sharedGlow = (await surface.locator('.campaign-surface-glow').boundingBox())!;
  41  |     for(const key of ['x','y','width','height'] as const) expect(Math.abs(sharedGlow[key] - stageGlow[key])).toBeLessThanOrEqual(1);
  42  |     const headerBox = (await header.boundingBox())!;
  43  |     const heroBox = (await hero.boundingBox())!;
  44  |     expect(Math.abs(heroBox.y - (headerBox.y + headerBox.height))).toBeLessThanOrEqual(1);
  45  |   }
> 46  |   expect(new Set(colors).size).toBe(3);
      |                                ^ Error: expect(received).toBe(expected) // Object.is equality
  47  |   await page.evaluate(() => window.scrollTo({ top: 500, behavior: 'instant' }));
  48  |   await expect(layout).toHaveAttribute('data-header-mode', 'standard');
  49  |   await expect(header).toHaveCSS('background-color', 'rgb(255, 255, 255)');
  50  |   await expect.poll(async () => Math.abs((await header.boundingBox())!.y)).toBeLessThanOrEqual(1);
  51  |   await expect.poll(async () => (await strip.boundingBox())!.y + (await strip.boundingBox())!.height).toBeLessThanOrEqual(0);
  52  |   await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  53  |   await expect(layout).toHaveAttribute('data-header-mode', 'campaign');
  54  |   await header.getByRole('searchbox', { name: 'Tìm sản phẩm' }).fill('Coca');
  55  |   await header.getByRole('button', { name: 'Tìm', exact: true }).click();
  56  |   await expect(page).toHaveURL(/products\?q=Coca/);
  57  |   await expect(layout).not.toHaveAttribute('data-home-theme', /.+/);
  58  |   await expect(page.locator('.campaign-surface')).toHaveCount(0);
  59  |   await expect(layout).toHaveAttribute('data-header-mode', 'standard');
  60  |   await expect(header).toHaveCSS('background-color', 'rgb(255, 255, 255)');
  61  | });
  62  | 
  63  | test('catalog presents one category navigation, with compact filters on mobile', async ({ page }) => {
  64  |   await page.goto('/products?category=drinks');
  65  |   await expect(page.locator('.commerce-discovery')).toHaveCount(0);
  66  |   await expect(page.getByRole('heading', { level: 1, name: 'Đồ uống' })).toBeVisible();
  67  |   const sidebar = page.locator('.catalog-sidebar');
  68  |   const categories = page.locator('.catalog-mobile-pills');
  69  |   const panel = page.locator('#catalog-filter-panel');
  70  |   if (page.viewportSize()!.width >= 960) {
  71  |     await expect(sidebar).toBeVisible();
  72  |     await expect(categories).toBeHidden();
  73  |     await expect(panel).toBeVisible();
  74  |     await expect(sidebar.getByRole('button', { name: /Đồ uống/ })).toHaveAttribute('aria-pressed', 'true');
  75  |     await sidebar.getByRole('button', { name: /Snack/ }).click();
  76  |   } else {
  77  |     await expect(sidebar).toBeHidden();
  78  |     await expect(categories).toBeVisible();
  79  |     await expect(panel).toBeHidden();
  80  |     await expect(categories.getByRole('button', { name: 'Đồ uống', exact: true })).toHaveAttribute('aria-pressed', 'true');
  81  |     await page.getByRole('button', { name: 'Bộ lọc', exact: true }).click();
  82  |     await expect(panel).toBeVisible();
  83  |     await page.getByLabel('Khoảng giá').selectOption('15000');
  84  |     await expect(page).toHaveURL(/maxPrice=15000/);
  85  |     await page.getByRole('button', { name: 'Xóa bộ lọc', exact: true }).click();
  86  |     await expect(page).toHaveURL(/category=drinks$/);
  87  |     await categories.getByRole('button', { name: 'Snack', exact: true }).click();
  88  |   }
  89  |   await expect(page).toHaveURL(/category=snacks/);
  90  |   await expect(page.locator('.commerce-discovery')).toHaveCount(0);
  91  | });
  92  | 
  93  | for (const width of [960, 1024, 1280, 1440, 1920]) {
  94  |   test('desktop primary navigation stays in one header row at ' + width, async ({ page }) => {
  95  |     await page.setViewportSize({ width, height: 900 });
  96  |     await page.emulateMedia({ reducedMotion: 'reduce' });
  97  |     await page.goto('/');
  98  |     const header = page.locator('.commerce-header');
  99  |     const nav = header.getByRole('navigation', { name: 'Điều hướng chính' });
  100 |     await expect(nav).toBeVisible();
  101 |     await expect(header.getByRole('button', { name: 'Mở menu' })).toBeHidden();
  102 |     await expect(nav.getByRole('link')).toHaveCount(4);
  103 |     const fits = await header.evaluate(el => {
  104 |       const bounds = el.getBoundingClientRect();
  105 |       const children = Array.from(el.querySelector('.header-inner')!.children).map(child => child.getBoundingClientRect());
  106 |       return children.every((child, i) => child.left >= bounds.left && child.right <= bounds.right &&
  107 |         child.top >= bounds.top && child.bottom <= bounds.bottom &&
  108 |         (!i || child.left >= children[i-1].right - 1));
  109 |     });
  110 |     expect(fits).toBe(true);
  111 |     await expect(nav.getByRole('link', { name: 'Sản phẩm', exact: true })).toHaveCSS('color', 'rgb(255, 255, 255)');
  112 |     await page.evaluate(() => window.scrollTo({ top: 500, behavior: 'instant' }));
  113 |     await expect(page.locator('.storefront-layout')).toHaveAttribute('data-header-mode', 'standard');
  114 |     await expect(nav).toBeVisible();
  115 |     await nav.getByRole('link', { name: 'Sản phẩm', exact: true }).click();
  116 |     await expect(page).toHaveURL(/\/products$/);
  117 |     await expect(nav.getByRole('link', { name: 'Sản phẩm', exact: true })).toHaveAttribute('aria-current', 'page');
  118 |     await nav.getByRole('link', { name: 'Combo', exact: true }).click();
  119 |     await expect(page).toHaveURL(/\/products\?category=combo$/);
  120 |     await expect(nav.getByRole('link', { name: 'Combo', exact: true })).toHaveAttribute('aria-current', 'page');
  121 |     await expect(nav.getByRole('link', { name: 'Sản phẩm', exact: true })).not.toHaveAttribute('aria-current', 'page');
  122 |     await nav.getByRole('link', { name: 'Ưu đãi', exact: true }).click();
  123 |     await expect(page).toHaveURL(/\/deals$/);
  124 |     await nav.getByRole('link', { name: 'Về DOP Mart', exact: true }).click();
  125 |     await expect(page).toHaveURL(/\/$/);
  126 |     await expect(page.locator('#about-dop')).toBeInViewport();
  127 |   });
  128 | }
  129 | for (const width of [390, 768, 959]) {
  130 |   test('compact header uses hamburger only at ' + width, async ({ page }) => {
  131 |     await page.setViewportSize({ width, height: 900 });
  132 |     await page.goto('/');
  133 |     await expect(page.locator('.commerce-primary-nav')).toBeHidden();
  134 |     await expect(page.locator('.commerce-header').getByRole('button', { name: 'Mở menu' })).toBeVisible();
  135 |   });
  136 | }
  137 | 
```