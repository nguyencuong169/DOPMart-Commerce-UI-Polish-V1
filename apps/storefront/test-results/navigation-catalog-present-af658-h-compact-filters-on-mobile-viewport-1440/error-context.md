# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: navigation.spec.ts >> catalog presents one category navigation, with compact filters on mobile
- Location: tests\e2e\navigation.spec.ts:63:1

# Error details

```
Error: expect(locator).toBeVisible() failed

Locator: getByRole('heading', { name: 'Đồ uống', level: 1 })
Expected: visible
Timeout: 5000ms
Error: element(s) not found

Call log:
  - Expect "toBeVisible" getByRole('heading', { name: 'Đồ uống', level: 1 }) with timeout 5000ms
  - waiting for getByRole('heading', { name: 'Đồ uống', level: 1 })

```

```yaml
- text: Mua sắm tiện lợi · Giao tận văn phòng
- link "Khám phá ưu đãi":
  - /url: /deals
- text: 8:30 – 17:30
- banner:
  - link "DOP Mart — Trang chủ":
    - /url: /
    - text: DOP Mart
  - navigation "Điều hướng chính":
    - link "Sản phẩm":
      - /url: /products
    - link "Combo":
      - /url: /products?category=combo
    - link "Ưu đãi":
      - /url: /deals
    - link "Về DOP Mart":
      - /url: /#about-dop
  - search:
    - searchbox "Tìm sản phẩm"
    - button "Tìm"
  - button "Yêu thích"
  - button "Đăng nhập"
  - link "Giỏ hàng, 0 sản phẩm":
    - /url: /cart
    - text: Giỏ hàng
- region "Tất cả sản phẩm DOP Mart":
  - navigation "Đường dẫn":
    - link "Trang chủ":
      - /url: /
    - text: Sản phẩm
  - complementary "Danh mục và bộ lọc sản phẩm":
    - heading "Danh mục sản phẩm" [level=2]
    - button "Tất cả sản phẩm 0"
    - heading "Bộ lọc nhanh" [level=2]
    - button "Mọi trạng thái" [pressed]
    - button "Hàng mới về"
    - button "Đang giảm giá"
    - button "Nổi bật"
  - paragraph: DOP MART · CỬA HÀNG
  - heading "Khám phá sản phẩm" [level=1]
  - paragraph: Chưa tải được sản phẩm
  - text: Sắp xếp
  - combobox "Sắp xếp":
    - option "Nổi bật" [selected]
    - option "Hàng mới về"
    - option "Giá thấp đến cao"
    - option "Giá cao đến thấp"
    - option "Ưu đãi cao nhất"
  - text: Thương hiệu
  - combobox "Thương hiệu":
    - option "Tất cả" [selected]
  - text: Khoảng giá
  - combobox "Khoảng giá":
    - option "Mọi mức giá" [selected]
    - option "Đến 10.000đ"
    - option "Đến 15.000đ"
    - option "Đến 30.000đ"
    - option "Đến 50.000đ"
    - option "Đến 100.000đ"
  - text: Tình trạng hàng
  - combobox "Tình trạng hàng":
    - option "Tất cả" [selected]
    - option "Còn hàng"
    - option "Hết hàng"
  - alert:
    - heading "Chưa tải được sản phẩm" [level=3]
    - paragraph: Kiểm tra kết nối và thử lại.
  - button "Thử lại"
- contentinfo:
  - link "DOP Mart – Trang chủ":
    - /url: /
    - text: DOP Mart
  - strong: Small Money. Big Happy.
  - paragraph: Ở nhà có vợ. Ở công ty có DOP.
  - group:
    - text: Mua sắm
    - navigation "Mua sắm":
      - link "Tất cả sản phẩm":
        - /url: /products
      - link "Snack":
        - /url: /products?category=snacks
      - link "Bánh kẹo":
        - /url: /products?category=candy
      - link "Mì & ăn liền":
        - /url: /products?category=noodles
      - link "Đồ uống":
        - /url: /products?category=drinks
      - link "Combo":
        - /url: /products?category=combo
  - group:
    - text: Khách hàng
    - navigation "Hỗ trợ":
      - link "Tài khoản của tôi":
        - /url: /account
      - link "Theo dõi đơn hàng":
        - /url: /orders
      - link "Giỏ hàng":
        - /url: /cart
      - link "Ưu đãi":
        - /url: /deals
      - button "Về DOP Mart"
  - group:
    - text: Thông tin cửa hàng
    - paragraph: 8:30 – 17:30
    - paragraph: Giao hàng tại văn phòng
    - paragraph: Phí giao hàng và ưu đãi được xác nhận tại bước thanh toán.
  - text: © 2026 DOP Mart Việt Nam Siêu thị ăn vặt văn phòng
- status
- alert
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
  46  |   expect(new Set(colors).size).toBe(3);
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
> 66  |   await expect(page.getByRole('heading', { level: 1, name: 'Đồ uống' })).toBeVisible();
      |                                                                          ^ Error: expect(locator).toBeVisible() failed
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