# DOP Mart Storefront — Design System Rules & Migration Specification (v2.0)

> **Vai trò tài liệu:** Chuẩn hóa toàn bộ hệ thống Semantic Design Tokens, Bảng màu Brand mới (**"Warm Oat Pantry & Spiced Paprika"**), Bảng quy đổi 1-1 từ mã màu/biến cũ, và Luật phân cấp CTA cho **DOP Mart** (Vue 3 + TypeScript + Pure CSS).
> **Phạm vi:** `apps/storefront/src/` (Storefront V1; không đụng tới artwork chiến dịch, thẻ quà tặng V1, hay giao diện độc lập V3 / V43 theo `.ui-craft/brief.md`).

---

## Phần 1 — Kiểm kê Hiện trạng (`apps/storefront/src/`)

Kết quả quét tự động toàn bộ `439` file (`.css`, `.vue`, `.ts`) trong `apps/storefront/src/` (trong đó `252` file thuộc lõi Storefront V1):

### 1.1 Thống kê Mã màu cứng & Biến CSS cũ
| Hạng mục kiểm kê | Toàn bộ `src/` (gồm V2/V3) | Lõi Storefront V1 (`252` file) | Vấn đề kiến trúc |
|---|---:|---:|---|
| File còn chứa mã màu cứng (`#hex`, `rgb/rgba`) | `26 / 439` file | `8 / 252` file | Rải rác ở `HeroBanner.vue` (51), `tokens/design-tokens.css` (32), `BrandArtwork.vue` (17), `commerce-v235.css` (7), `commerce-v228.css` (6), `commerce-v218.css` (5), `MemberModalContent.vue` (5), `commerce-v27.css` (4) |
| Mã `#hex` duy nhất / tổng lần xuất hiện | `171` mã / `441` lần | `84` mã / `121` lần | Nhiều cặp trùng vai trò (`#fff` vs `#ffffff`, `#f5f4f0` vs `#f6f5f0` vs `#f7f5f1`, `#ff5b57` vs `#b82d35` vs `#dc2626`) |
| Hàm màu `rgb()/rgba()` duy nhất / tổng lần | `8` hàm / `22` lần | `6` hàm / `6` lần | Chủ yếu ở bóng đổ `rgba(23, 20, 13, 0.035..0.14)` và `rgba(66, 47, 25, 0.12)` |
| Tổng biến CSS (`--*`) đang định nghĩa | `600+` biến | `467` biến | **45 biến bị định nghĩa đè ở nhiều file** (`--primary`, `--primary-soft`, `--surface-raised`, `--surface-canvas`, `--commerce-action-soft`, `--v1-quantity-count`...) |
| Chồng lớp 5 file override màu liên tiếp | — | `5` tầng override | `tokens/design-tokens.css` (`#FF5B57`) → `commerce-v27.css` (`#B82D35`) → `commerce-v218.css` → `commerce-v228.css` → `commerce-v235.css` → `v1-common.css` (`--v1-brand`) |

### 1.2 Thống kê `font-size`, `border-radius`, `container-width` tự phát
- **`font-size` cứng:** `141` giá trị khác nhau / **`901` lần khai báo** không qua token! Phổ biến nhất: `12px` (238), `13px` (135), `14px` (115), `16px` (44), `.875rem` (42), `12.5px` (31), `13.5px` (29), `15px` (14), `18px` (13), `20px` (10), `11px` (8), kèm hàng loạt số lẻ `.78rem`, `.82rem`, `.84rem`, `.88rem`, `14.5px`.
- **`border-radius` cứng:** `50` giá trị khác nhau / **`388` lần khai báo** (`4px`, `5px`, `6px`, `7px`, `8px` [60 lần], `9px` [19], `10px` [40], `11px`, `12px` [41], `13px`, `14px` [23], `15px`, `16px` [10], `18px`, `999px` [52], `9999px` [44]) → bo góc thiếu nhịp đồng tâm giữa input, card và modal.
- **`container-width` (`max-width` / `max-inline-size`) cứng:** `24+` mốc rời rạc (`320px`, `390px`, `460px`, `470px`, `520px`, `620px`, `660px`, `48rem`/`768px`, `1120px`, `1360px`, `1440px`, `1920px`).

### 1.3 Thống kê `41` Class Button đang phân mảnh & cạnh tranh CTA
Toàn bộ V1 đang tồn tại song song **6 họ button khác nhau**:
1. Họ giao dịch: `.purchase-btn` (290), `.purchase-btn-outline` (111), `.purchase-btn-primary` (100), `.purchase-btn-danger` (10), `.purchase-text-link` (186).
2. Họ smart async mới: `.dop-async-button` (34), `.dop-action-primary/outline/danger/ghost`.
3. Họ thẻ sản phẩm: `.cart-add-btn` (81), `.card-unit-summary` (21), `.btn-save-code` (24).
4. Họ legacy modal/auth: `.btn-pill-primary` (20), `.acc-action-link` (11).
5. Họ đặt nhóm & guest checkout: `.gs-button` (85), `.gs-primary` (27), `.guest-primary` (28), `.guest-secondary` (23), `.cart-group-cta` (23).
6. Họ trang chủ & bảng tin: `.home-banner-button` (10), `.home-banner-button--primary` (6), `.cf-btn` (27), `.cf-btn--solid` (12).

---

## Phần 2 — Triết lý Bảng màu Brand Mới & Kiểm định WCAG 2.1 AA

### 2.1 Định hướng: **"Warm Oat Pantry & Spiced Paprika"**
- **Màu đỏ chuẩn V1: `#B82D35` (`--commerce-action`).** Chủ dự án yêu cầu thống nhất màu ngày 01/01/2027. Màu Paprika trước đây là màu pha vàng từ CTA; không còn dùng làm màu brand mặc định. CTA, nav mặc định, link thương hiệu, giá nhấn và icon hành động cùng alias token gốc. Hover/pressed, tint, focus, cảnh báo và lỗi dùng semantic tokens; không biến mọi icon/label thành đỏ.
  - Chữ trắng trên đỏ chuẩn đạt **6.06:1** theo công thức WCAG; hover CTA là sắc tối dẫn xuất từ cùng đỏ chuẩn, không phải màu thương hiệu thứ hai. Giữ nền văn phòng ấm, màu khuyến mãi vàng và ảnh campaign/packshot đã duyệt.
  - **90% diện tích là nền sáng ấm sạch:** Nền trang **Sữa Yến Mạch (`#F8F4EE`)** tách bạch nhẹ nhàng với mặt thẻ **Sứ Trắng Tinh (`#FFFFFF`)** và khay đặt ảnh sản phẩm **Kem Mè Rang (`#F7F3EA`)**, giúp bao bì snack nhiều màu (đỏ, vàng, xanh lá, tím) nổi bật tự nhiên mà không bị ám màu.
  - **Không dùng màu xanh dương mặc định cho CTA:** Xanh dương (`#215D94` / `#E7F1FD`) bị khóa chặt chỉ dùng cho trạng thái thông tin (`--status-info-*`).

### 2.2 Bảng Tương phản Đã Kiểm chứng Toán học (25/25 cặp PASS WCAG AA `>= 4.5:1`)
| Token Chữ / Nội dung | Mã HEX | Đặt trên Token Nền | Mã HEX | Tỷ lệ Tương phản | Chuẩn đạt |
|---|---|---|---:|---:|---|
| `--text-primary` | `#1E1C17` | `--bg-surface` | `#FFFFFF` | **17.07 : 1** | AAA |
| `--text-primary` | `#1E1C17` | `--bg-canvas` | `#F8F4EE` | **15.58 : 1** | AAA |
| `--text-primary` | `#1E1C17` | `--bg-subtle` | `#F7F3EA` | **15.41 : 1** | AAA |
| `--text-secondary` | `#3D3931` | `--bg-surface` | `#FFFFFF` | **11.53 : 1** | AAA |
| `--text-secondary` | `#3D3931` | `--bg-canvas` | `#F8F4EE` | **10.53 : 1** | AAA |
| `--text-secondary` | `#3D3931` | `--bg-subtle` | `#F7F3EA` | **10.42 : 1** | AAA |
| `--text-muted` | `#675F55` | `--bg-surface` | `#FFFFFF` | **6.28 : 1** | AA |
| `--text-muted` | `#675F55` | `--bg-canvas` | `#F8F4EE` | **5.73 : 1** | AA |
| `--text-muted` | `#675F55` | `--bg-subtle` | `#F7F3EA` | **5.67 : 1** | AA |
| `--text-on-brand` | `#FFFFFF` | `--bg-inverse` | `#22201A` | **16.32 : 1** | AAA |
| `--text-on-brand` | `#FFFFFF` | `--cta-primary-bg` | `#B82D35` | **6.06 : 1** | AA |
| `--text-on-brand` | `#FFFFFF` | `--cta-primary-hover` | `#A12C31` (xấp xỉ) | **7.22 : 1** | AAA |
| `--cta-secondary-text` | `#B82D35` | `--cta-secondary-bg` | `#FFFFFF` | **6.06 : 1** | AA |
| `--cta-secondary-text` | `#B82D35` | `--cta-secondary-hover` | `#FFF7EA` | **5.69 : 1** | AA |
| `--cta-ghost-text` | `#1F1D1C` | `--cta-ghost-hover` | `#F7F3EA` | **15.16 : 1** | AAA |
| `--link-default` | `#B82D35` | `--bg-surface` / `--bg-canvas` | `#FFFFFF` / `#F8F4EE` | **6.06 : 1 / 5.55 : 1** | AA |
| `--link-hover` | `#9B2B30` (xấp xỉ) | `--bg-canvas` | `#F8F4EE` | **6.90 : 1** | AA |
| `--status-success-text` | `#216846` | `--status-success-bg` | `#E9F4ED` | **5.95 : 1** | AA |
| `--status-warning-text` | `#80500C` | `--status-warning-bg` | `#FFF3D8` | **6.21 : 1** | AA |
| `--status-danger-text` | `#A72C32` | `--status-danger-bg` | `#F9ECED` | **5.98 : 1** | AA |
| `--status-info-text` | `#215D94` | `--status-info-bg` | `#E7F1FD` | **6.02 : 1** | AA |
| `--badge-promo-text` | `#6C4610` | `--badge-promo-bg` | `#FFE9BB` | **6.99 : 1** | AA |

> **Lưu ý vận hành CI Color Guard (`qa/storefront-color-tokens.mjs`):**
> Hiện tại `src/assets/styles/design-tokens.css` đang biểu diễn toàn bộ bảng màu trên bằng `var(...)` + `color-mix(in srgb, ...)` nên **vượt qua 100% CI Color Guard (`0` raw color literals mới)** ngay cả trước khi sửa guard. Màu chuẩn đã có sẵn trong token gốc; dùng alias, không cần bổ sung raw hex hay ngoại lệ Color Guard.

---

## Phần 3 — Bảng Quy Đổi 1-1 (Migration Map)

### 3.1 Ánh xạ Biến CSS cũ → Semantic Token mới
| Biến cũ (Legacy Variables) | Token mới (Canonical Semantic Token) | Ghi chú chuyển đổi |
|---|---|---|
| `--commerce-canvas`, `--surface-canvas`, `--bg-page`, `--gray-50` | `--bg-canvas` | Nền tổng thể toàn trang (`#F8F4EE`) |
| `--commerce-paper`, `--surface-card`, `--surface-raised`, `--v1-surface`, `--v1-task-paper` | `--bg-surface` | Mặt thẻ sản phẩm, panel, modal, ô input (`#FFFFFF`) |
| `--commerce-neutral`, `--surface-sunken`, `--surface-sidebar`, `--surface-search`, `--commerce-media-bg`, `--v1-surface-warm` | `--bg-subtle` | Khay ảnh sản phẩm, nền chip/tab phụ, header bảng (`#F7F3EA`) |
| `--gray-700` *(khi làm nền tối/footer/tooltip)* | `--bg-inverse` | Nền tối tương phản cao (`#22201D`) |
| `--commerce-ink`, `--text-main`, `--v1-ink` | `--text-primary` | Tiêu đề, tên món, giá tiền chính (`#1F1D1C`) |
| `--commerce-muted` *(khi là văn bản đọc chính/mô tả)*, `--text-muted` (cũ) | `--text-secondary` | Mô tả món, thông tin đơn, nhãn form (`#3A3939`) |
| `--text-tertiary`, `--text-placeholder`, `--gray-400`, `--v1-muted` *(caption phụ)* | `--text-muted` | Phụ chú, placeholder, timestamp (`#675F55`, vẫn `>= 5.67:1`) |
| `--text-inverse`, `--commerce-paper` *(khi làm màu chữ trên nút đỏ/nền tối)* | `--text-on-brand` | Chữ/icon trên Primary CTA hoặc nền `--bg-inverse` (`#FFFFFF`) |
| `--primary`, `--commerce-action`, `--commerce-red`, `--brand-coral`, `--v1-brand` | `--cta-primary-bg` | Chỉ dùng cho **1 Primary CTA duy nhất** mỗi vùng & giá bán chính |
| `--primary-hover`, `--commerce-action-hover`, `--v1-brand-hover`, `--v1-brand-deep` | `--cta-primary-hover` | Hover / Active của Primary CTA (sắc tối dẫn xuất từ đỏ chuẩn) |
| `--v1-surface` + `--v1-border-strong` *(trên nút outline)* | `--cta-secondary-bg` + `--cta-secondary-border` + `--cta-secondary-text` | Secondary CTA có viền ấm rõ ràng |
| `--primary-soft`, `--primary-tint`, `--commerce-action-soft`, `--v1-brand-soft`, `--v1-surface-tinted` | `--cta-secondary-hover` *(cho nút)* hoặc `--bg-subtle` *(cho nền)* | Tách rõ hover của nút phụ với nền tĩnh |
| `--commerce-disabled-bg` / `--commerce-disabled-ink` | `--cta-disabled-bg` / `--cta-disabled-text` | Trạng thái khóa nút / input |
| `--commerce-focus` + shadow focus rời | `--focus-ring` *(box-shadow)* / `--focus-outline` *(outline)* | Vòng focus 2 lớp đồng nhất bàn phím |
| `--pantry-green`, `--success`, `--commerce-success` / `--commerce-success-bg` | `--status-success-text` / `--status-success-bg` | Còn hàng, hoàn tất, lưu thành công, freeship |
| `--commerce-status-warning` / `--commerce-status-warning-bg` | `--status-warning-text` / `--status-warning-bg` | Sắp hết hàng, chờ xác nhận, cảnh báo nhẹ |
| `--error`, `--v1-error-ink` / `color-mix(var(--error) 9%...)` | `--status-danger-text` / `--status-danger-bg` | Lỗi form, hủy đơn, xóa, hết hàng |
| `--commerce-status-info` / `--commerce-status-info-bg` | `--status-info-text` / `--status-info-bg` | Thông báo hệ thống, đang giao, hướng dẫn |
| `--accent`, `--v1-gold`, `--commerce-promo-gold`, `--accent-soft` | `--badge-promo-bg` + `--badge-promo-text` | Tem giảm giá `-15%`, nhãn Combo/Deal, mốc thưởng |
| `--border-hairline`, `--commerce-line`, `--v1-border`, `--v1-task-border` | `--border-subtle` | Viền chia thẻ và dòng hàng |
| `--commerce-control-line`, `--border-strong` | `--border-default` | Viền mặc định của input/select/stepper |
| `--commerce-field-line` | `--border-strong-field` | Viền input cần tương phản `>= 3:1` |
| `--font-heading`, `--commerce-page-title-font` | `--font-display` + `--text-2xl` + `--font-bold` | Tiêu đề trang/kệ (`Be Vietnam Pro`) |
| `--commerce-caption-size` (`12px`) | `--text-xs` *(caption thường)* hoặc `--text-kicker` *(eyebrow 11px uppercase)* | Không lạm dụng uppercase ngoài `--text-kicker` |
| `--commerce-body-size` (`14px`) | `--text-sm` | Văn bản giao diện thương mại mật độ cao |
| `--control-height-sm` (`36px`), `--commerce-btn-height-sm` | `--btn-height-sm` | Tự nâng lên `44px` ở `<768px` |
| `--commerce-touch` (`44px`), `--commerce-btn-height` | `--btn-height-md` | Chuẩn chạm mặc định |
| `--control-height-lg` (`48px`) | `--btn-height-lg` (`50px`) | CTA chốt đơn / đăng nhập / hero |
| `--commerce-control-radius`, `--commerce-media-radius`, `--commerce-btn-radius`, `--radius-xs` | `--radius-sm` (`10px`) | Input, button, khay ảnh con |
| `--commerce-card-radius`, `--commerce-panel-radius`, `--v1-radius-panel` | `--radius-md` (`16px`) | Product card, purchase panel |
| `--radius-card` (`18px`), `--radius-xl` (`24px`) | `--radius-lg` (`22px`) | Modal, bottom sheet, hero card |
| `--container-max-width` (`1920px`) | `--container-lg` (`1360px` cho kệ hàng) / `--container-full` (`1920px` cho shell ngoài) | Chấm dứt 24 mốc `max-width` lẻ |

### 3.2 Ánh xạ Mã màu cứng (`#hex` / `rgba`) → Token mới
| Mã màu cứng đang gặp trong `src/` | Thay bằng Token mới | Ngoại lệ được giữ nguyên (theo `brief.md`) |
|---|---|---|
| `#fff`, `#ffffff` | `var(--bg-surface)` *(nền)* hoặc `var(--text-on-brand)` *(chữ trên CTA)* | Giữ nguyên bên trong SVG minh họa `HeroBanner.vue`, `BrandArtwork.vue` |
| `#f6f5f0`, `#f7f5f1` | `var(--bg-canvas)` | — |
| `#f5f4f0`, `#efece6`, `#f3f1ec`, `#eeebe5`, `#f8f6f2`, `#fff0d8` | `var(--bg-subtle)` | — |
| `#17140d`, `#18181b`, `#000` *(văn bản)* | `var(--text-primary)` | Chữ đen logo `DOP Mart` trong `BrandArtwork.vue` giữ nguyên |
| `#27241e` *(nền tối)* | `var(--bg-inverse)` | — |
| `#52525b` | `var(--text-secondary)` | — |
| `#817a6f`, `#6b7280`, `#675f55` | `var(--text-muted)` | — |
| `#ff5b57`, `#e84a46`, `#b82d35` *(trên nút CTA / giá)* | `var(--cta-primary-bg)` / `var(--cta-primary-hover)` | Màu đỏ thương hiệu trên artwork `HeroBanner.vue` & `--v1-gift-ruby-*` giữ nguyên |
| `#fff0ee`, `#fff7f6`, `#fff1ef` | `var(--cta-secondary-hover)` | — |
| `#ffc531`, `#ffb62a`, `#ffe6ad`, `#fff8e1` *(trên badge/voucher)* | `var(--badge-promo-bg)` + `var(--badge-promo-text)` | Artwork chiến dịch & `--v1-gift-gold-*` giữ nguyên |
| `#1e6f5c`, `#216846` / `#e9f4ed` | `var(--status-success-text)` / `var(--status-success-bg)` | `--v1-gift-jade-*` giữ nguyên |
| `#80500c` / `#fff3d8` | `var(--status-warning-text)` / `var(--status-warning-bg)` | — |
| `#dc2626` | `var(--status-danger-text)` *(chữ/icon)* hoặc `var(--status-danger-text)` *(viền lỗi)* | — |
| `#215d94` / `#e7f1fd` | `var(--status-info-text)` / `var(--status-info-bg)` | `--v1-gift-sapphire-*` giữ nguyên |
| `#e5e2dc` | `var(--border-subtle)` | — |
| `#d7d1c5`, `#d7d1c8` | `var(--border-default)` | — |
| `#918a80` | `var(--border-strong-field)` | — |
| `rgba(23, 20, 13, 0.035..0.14)` | `var(--shadow-card)` / `var(--shadow-card-hover)` / `var(--shadow-float)` | Chỉ định nghĩa 1 lần tại tầng token gốc |

### 3.3 Gom `41` Class Button cũ về `4` Cấp CTA Chuẩn
| Cấp CTA chuẩn | Token sử dụng | Gom các class cũ nào về đây |
|---|---|---|
| **1. Primary CTA** *(Solid Brand — tối đa 1 nút / vùng quyết định)* | `--cta-primary-bg`, `--cta-primary-hover`, `--cta-primary-text`, `--btn-height-md/lg` | `.purchase-btn-primary`, `.dop-action-primary`, `.btn-pill-primary`, `.guest-primary`, `.gs-primary`, `.home-banner-button--primary`, `.cf-btn--solid`, `.cart-add-btn` *(icon-only tròn 44px trên card)* |
| **2. Secondary CTA** *(Outlined Surface — hành động bổ trợ cạnh Primary)* | `--cta-secondary-bg`, `--cta-secondary-border`, `--cta-secondary-text`, `--cta-secondary-hover` | `.purchase-btn-outline`, `.dop-action-outline`, `.guest-secondary`, `.gs-button` *(mặc định)*, `.cart-group-cta` *(khi ở trong giỏ cá nhân)*, `.btn-save-code` *(khi ở kệ phụ cạnh Primary khác)* |
| **3. Ghost CTA** *(Không viền, hiện nền `--cta-ghost-hover` khi hover — công cụ lọc, đóng, hủy, stepper phụ)* | `--cta-ghost-text`, `--cta-ghost-hover` | `.dop-action-ghost`, `.cf-btn` *(thường)*, toolbar filters, nút `Quay lại` / `Hủy` trong hộp thoại |
| **4. Link Action** *(Text link điều hướng / "Xem tất cả" / hành động dòng phụ)* | `--link-default`, `--link-hover` | `.purchase-text-link`, `.acc-action-link`, `.commerce218-section-action`, `.home-banner-link` |
| *(Biến thể ngữ nghĩa)* **Destructive CTA** *(Chỉ hiện bên trong bước xác nhận xóa/hủy)* | `--status-danger-bg`, `--status-danger-text` → hover đặc khi xác nhận | `.purchase-btn-danger`, `.dop-action-danger`, `.cf-link--danger` |

---

## Phần 4 — Luật Phân Cấp CTA (Anti-Collision & Missing CTA Rules)

### 4.1 Ba Quy Tắc Sắt ("One Primary Per Decision Zone")
1. **Mỗi Card / Panel / Sticky Rail chỉ được có tối đa 01 nút Primary CTA (`--cta-primary-bg`).**
   - Bất kỳ nút thứ 2 đứng cùng hàng hoặc cùng panel bắt buộc hạ xuống **Secondary** (`--cta-secondary-*`), **Ghost** (`--cta-ghost-*`) hoặc **Link** (`--link-*`).
   - *Ngoại lệ duy nhất được phép lặp lại theo lưới:* Nút tròn icon `+ / giỏ hàng 44px` (`.cart-add-btn`) trên từng `ProductCard` trong lưới sản phẩm (vì mỗi thẻ sản phẩm là một đơn vị mua độc lập; nhưng **bên trong 1 `ProductCard`** không bao giờ được có thêm nút đỏ thứ 2 — badge giảm giá phải dùng `--badge-promo-bg/text` vàng mật ong thay vì nền đỏ trùng màu nút mua!).
2. **Không dùng màu Primary CTA cho Badge, Chip đang chọn, hoặc Tab lọc:**
   - Hiện tại `.badge-sale` trên mobile và một số tab đang dùng chung nền `--commerce-action` (đỏ) với nút `.cart-add-btn` → gây "nhiễu thị giác kép" trên cùng một thẻ sản phẩm.
   - **Luật mới:** Badge khuyến mãi chuyển sang `--badge-promo-bg` (`#FFE9BB`) + `--badge-promo-text` (`#6C4610`); tab/filter đang active dùng nền `--bg-subtle` hoặc `--cta-secondary-hover` + viền `--cta-secondary-border`, nhường 100% mảng màu đặc `--cta-primary-bg` cho hành động chuyển đổi tiền tệ.
3. **Mọi trạng thái Rỗng / Lỗi / Cuối luồng (Dead-end) bắt buộc có đúng 01 CTA dẫn đường hợp lệ:**
   - Không để màn hình kết thúc bằng dòng chữ tĩnh không lối ra; nhưng cũng không đặt 2 nút đặc cạnh nhau trong `EmptyState`.

### 4.2 Bảng Xử lý Xung đột & Bổ sung CTA theo từng Màn hình DOP Mart
| Màn hình / Khu vực | Xung đột CTA hoặc Thiếu hụt hiện tại | Quyết định phân cấp chuẩn (v2.0) |
|---|---|---|
| **1. `ProductCard.vue` (Mọi kệ hàng)** | `.badge-sale` trên mobile dùng nền đỏ đặc trùng màu với `.cart-add-btn` đỏ đặc trên cùng 1 card. | **Primary:** `.cart-add-btn` / nút `+` của stepper (`--cta-primary-bg`).<br>**Hạ cấp:** `.badge-sale` chuyển sang `--badge-promo-bg` + `--badge-promo-text` (vàng mật ong chữ nâu mạch nha `6.99:1`). |
| **2. `HomePage.vue` — `GroupOrderBanner.vue`** | Có `2` nút `.home-banner-button--primary` / `.group-invite-submit` cạnh nhau khi mở ô nhập mã mời. | **Primary:** `Tạo nhóm` (`--cta-primary-bg`).<br>**Secondary:** `Vào nhóm` khi mở form mã mời (`--cta-secondary-*`).<br>**Link:** `Nhập mã mời` (`--link-default`). |
| **3. `ProductDetailPage.vue` (PDP Purchase Rail)** | Desktop & Mobile có `Thêm vào giỏ` + `Mua ngay` đứng sát nhau; ở chế độ giỏ nhóm hoặc V2 dễ tranh chấp trọng số. | **Khi mua cá nhân:** `Mua ngay` = **Primary** (`--cta-primary-bg`); `Thêm vào giỏ` = **Secondary** (`--cta-secondary-*`); `Yêu thích` = **Ghost**.<br>**Khi mua cho Giỏ nhóm (`forGroup`):** `Thêm vào giỏ nhóm` = **Primary**; `Xem giỏ nhóm` = **Secondary**. |
| **4. `CartPage.vue` (Giỏ hàng có món)** | Cột trái có `CartGroupEntry` ("Tạo nhóm"), danh sách mã ưu đãi, và cột phải/bottom rail có `Tiến hành thanh toán` (`4` điểm `.purchase-btn-primary` trong file). | **Primary duy nhất khi giỏ có món:** `Thanh toán (N)` (`--cta-primary-bg`, `--btn-height-lg`).<br>**Secondary:** `Tạo nhóm` trong `CartGroupEntry`, các nút chọn nhanh mã ưu đãi.<br>**Ghost / Destructive text:** `Xóa đã chọn`, icon thùng rác từng dòng. |
| **5. `CartListContent.vue` (Mini-cart Drawer)** | Thiếu nút xem giỏ đầy đủ cạnh nút chốt đơn nhanh (khách muốn chỉnh ghi chú/chọn lẻ món phải tự đóng drawer tìm icon giỏ). | **Primary:** `Thanh toán ngay` (`--cta-primary-bg`, full-width).<br>**Bổ sung Link CTA bên dưới:** `Xem giỏ hàng chi tiết →` (`--link-default`, căn giữa, cao `>= 44px` trên mobile). |
| **6. `DealsPage.vue` & `VoucherCard.vue`** | Hàng loạt thẻ voucher xếp ngang đều hiện nút đặc `.btn-save-code` màu đỏ cạnh lưới sản phẩm cũng có nút mua đỏ. | **Trên `VoucherCard`:** Trạng thái `Lưu mã` dùng **Secondary** (`--cta-secondary-*`, viền ấm rõ nét); khi vừa lưu xong (`Đã lưu`) dùng `--status-success-*`; khi chuyển sang **`Sử dụng`** mới nâng lên **Primary** (`--cta-primary-bg`) để dẫn khách vào giỏ! |
| **7. `CheckoutPage.vue` & `GuestCheckoutPanel.vue`** | Nhiều nút `Áp dụng` mã giảm giá, `Thử lại báo giá`, `Kiểm tra đơn` dùng `.purchase-btn` cùng vùng với `Xác nhận đặt hàng`. | **Primary duy nhất:** `Xác nhận đặt hàng` (`--cta-primary-bg`, `--btn-height-lg`).<br>**Secondary:** `Áp dụng` mã voucher, `Thử lại báo giá`.<br>**Ghost / Link:** `Đổi địa chỉ`, `Bỏ mã gian hàng này`, `Quay lại giỏ hàng`. |
| **8. `LoginPage.vue`** | Người dùng có thể đăng nhập bằng mật khẩu hoặc Passkey khi thiết bị và máy chủ hỗ trợ. | Nút chính `Đăng nhập` / `Tạo tài khoản` dùng `--cta-primary-bg`. Nút phụ `Đăng nhập bằng Passkey` dùng `--cta-secondary-*`. Cả hai cao 46px theo ngoại lệ ở Phần 8. Chuyển chế độ và quay lại dùng liên kết. |
| **9. `AccountPage.vue` (7 tab — `15` nút `.purchase-btn-primary`)** | Tab Ví Voucher hiện đồng thời các nút tab lọc trạng thái (`Khả dụng / Đã dùng / Hết hiệu lực`) dùng `.purchase-btn-primary` (đỏ đặc!) cạnh danh sách thẻ voucher bên dưới cũng dùng `.purchase-btn-primary` (`Chọn mã`)! | **Hạ cấp Tab lọc (`walletTabs`):** Chuyển từ `.purchase-btn-primary` sang **Active Filter Pill** (`--bg-inverse` chữ `--text-on-brand` hoặc `--cta-secondary-hover` + viền `--cta-primary-bg`), tuyệt đối không giả dạng nút CTA đỏ!<br>**Primary trong mỗi dòng ví:** Chỉ nút `Chọn mã` (hoặc CTA trong `EmptyState` khi ví trống). |
| **10. `GroupOrderPage.vue` (`17` nút `.gs-primary`)** | Phòng đặt nhóm có nhiều hành động cùng lúc: `Chốt món của tôi`, `Mời đồng nghiệp`, `Gia hạn`, `Tiến hành đặt đơn nhóm`. | **Theo vai trò & giai đoạn:**<br>- Thành viên chưa chốt: **Primary** = `Chốt món của tôi`; `Thêm món thêm` = **Secondary**.<br>- Trưởng nhóm khi gom xong: **Primary** = `Đặt đơn nhóm`; `Mời đồng nghiệp` & `Gia hạn 30 phút` = **Secondary**; `Rời/Hủy nhóm` = **Ghost → Destructive dialog**. |
| **11. `OrdersPage.vue` (`9` nút `.purchase-btn-primary`)** | Danh sách nhiều đơn hàng đã giao cùng hiện nút `Mua lại` đặc hoặc cạnh tranh với hộp thoại Mua lại. | **Trong danh sách đơn:** Chỉ đơn mới nhất hoặc đang mở chi tiết dùng **Secondary** nổi bật cho `Mua lại`; trong **Dialog Mua lại**, nút `Thêm món đã chọn vào giỏ` là **Primary duy nhất**, `Chọn tất cả` là **Link**, `Đóng` là **Ghost**.<br>**Bổ sung nơi thiếu CTA:** Khi lọc trạng thái đơn ra danh sách rỗng (vd tab `Đang giao` không có đơn), bổ sung **Ghost/Link CTA** `Xem tất cả đơn hàng` thay vì chỉ hiện chữ trống. |
| **12. `PrepaidCardsPage.vue` (`9` nút `.purchase-btn-primary`)** | Khu Mua thẻ mới, Nhận thẻ (Claim) và Quản lý danh sách thẻ cùng nằm trên một trang. | **Primary của khu đang active:** `Tạo yêu cầu mua thẻ` (ở tab Mua) hoặc `Nhận thẻ vào tài khoản` (khi mở link `#claim=`).<br>**Secondary:** `Sao chép liên kết tặng`, `Tạo yêu cầu khác`.<br>**Destructive (chỉ khi bấm xác nhận bước 2):** `Xác nhận hủy yêu cầu / Vô hiệu link cũ`. |
| **13. `PartnerMarket.vue` (Gian hàng liên kết)** | Quầy đang tạm nghỉ (`!st.isOpenNow`) chỉ hiện dòng text thông báo tĩnh, thiếu CTA dẫn khách khám phá món tương tự hoặc xem thực đơn quầy. | **Khi quầy mở:** Nút `+` trên món = **Primary icon**, `Xem kệ gian hàng` = **Link**.<br>**Bổ sung khi quầy tạm nghỉ:** Thêm **Secondary/Link CTA** `Xem thực đơn trước` hoặc `Xem các quầy đang mở` ngay dưới dòng trạng thái tạm nghỉ. |
| **14. `ClassifiedFeed.vue` (`9` nút `.cf-btn--solid`)** | Thanh lệnh có nút `Đăng bài` đỏ đặc, đồng thời mỗi bài đăng hoặc composer mở ra lại có nút gửi/hành động đặc. | **Khi composer đóng:** `Đăng bài` trên thanh lệnh = **Primary**.<br>**Khi composer mở:** `Đăng tin` trong modal/form = **Primary**; các nút trên từng bài (`Nhắn Zalo / Hỏi nhận / Bình luận`) dùng **Secondary** hoặc **Ghost** để không biến timeline thành rừng nút đỏ. |
| **15. `SellerConsolePage.vue` (`15` nút `.purchase-btn-primary`)** | Nhiều khu quản trị (Hồ sơ quầy, Thêm món, Nhập Excel, Tạo voucher, Cập nhật tồn) cùng xuất hiện. | **Trong Workspace list:** Chỉ `Thêm sản phẩm mới` là **Primary**; `Nhập Excel`, `Tải file mẫu`, `Làm mới`, phân trang là **Secondary / Ghost**.<br>**Khi mở Drawer/Editor:** `Lưu sản phẩm / Lưu voucher / Xác nhận cập nhật tồn` là **Primary** của form đó; `Đóng` là **Secondary/Ghost**. |

## Phần 5 — Quy chuẩn triển khai V1 ngày 30/12
- Giữ nguyên công thức palette của master 911e583. Không chuyển sang bảng màu mới hoặc hardcode màu. `--commerce-action` là màu nền cho artwork/menu F đã duyệt và là đầu vào tính semantic token; không tự alias ngược gây vòng lặp. `--primary` / `--primary-hover` và CTA chức năng dùng `--cta-primary-*`.
- `--selection-bg`, `--selection-border`, `--selection-text` lấy từ các token đã có. Tab/filter/voucher/tender/account active phải khác CTA thanh toán. Tiến trình hoàn tất dùng success; lỗi inline dùng danger. Giữ hành trình đã duyệt Lưu mã → thành công xanh → Sử dụng vàng (accent sẵn có, qua `--cta-next-*`). Không ghi đè màu busy/success/next/retry của DopAsyncButton.
- Typography: H1 chức năng 28/24/20 (desktop/mobile/<360), heading section 24/20/18, heading panel 20/18, body chính 16; body dày 14, label 13, lỗi inline 14, caption 12. Các alias commerce lấy trực tiếp từ thang thiết kế. H1 sr-only của giỏ hàng/checkout vẫn được giữ để không làm lặp tiêu đề step bar. Campaign, artwork và tên sản phẩm được duyệt không bị ép font/ratio.
- Gap dùng thang 4px và các nửa bước đã có khi cần. Mọi thay đổi phải kiểm tra CSS cascade ở runtime và các trạng thái thiết bị; giá trị cố định có mục đích (icon, ảnh, hit target, optical gap) không tự động là lỗi. Các quy tắc áp dụng V1, không thay đổi nguồn màu V2/V3/V43/Admin.

---

## Page Structure & Form Rules
- **Single Main Card Layout:** All page content (page header, main content, and right-side summary/info column) MUST live inside ONE unified Main Card (`--bg-surface`, `--radius-lg`). Separate internal columns/sections with `1px solid var(--border-subtle)` dividers instead of floating disconnected cards.
- **Breadcrumbs Placement:** On Desktop, render Breadcrumbs OUTSIDE and directly above the Main Card (right below the Sticky Header), aligned to the Main Card container width.
- **Form UI Kit & Validation:** Raw HTML `<input>/<select>/<textarea>` are forbidden. Always use the project's UI Component Kit with explicit JS/TS validation rules and inline error messages.


---

## Phần 6 — Hợp đồng UI V1 toàn bộ bề mặt (01/01/2027)

Áp dụng bắt buộc cho các page, component dùng chung, trạng thái loading/empty/error/success/recovery, modal, drawer, right panel, mini-cart, overlay, toast và bottom menu của Storefront V1. Bảo toàn API, routing/guard, store, props/emits, idempotency, validation, giá/tồn kho; không áp cứng các quy tắc này sang V2/V3/V43/Admin, artwork hoặc packshot đã duyệt.

| Vai trò | Desktop ≥768px | Mobile <768px |
|---|---|---|
| Breadcrumb | Bên ngoài Main Card, thẳng cạnh card. **8px trên + 8px dưới** (cùng `--space-2`); giữ hit area của link. Stepper là một phần nội dung card, không gộp breadcrumb vào stepper. | Ẩn breadcrumb; giữ điều hướng chính/stepper theo nghiệp vụ. |
| Main workspace | Dùng `--bg-canvas` bên ngoài, `--bg-surface` trong một khung chính. Header/stepper, cột nội dung và right summary thuộc cùng surface, phân cách bằng `1px solid var(--border-subtle)`. Bề rộng theo shell/cap được duyệt, không tạo max-width riêng của page. | Surface nghiệp vụ chính full bleed ngang, không tạo khe màu giữa main/header/bottom dock, không bo góc outer wrapper ở mép màn. Nội dung bên trong dùng padding token, không áp tràn viền lên chữ/control/ảnh. |
| Chiều cao & cuộn | Khung task ngắn/empty/error/receipt/recovery lấp đầy vùng khả dụng giữa header và footer; dùng flex/grid và min-size, không ép tất cả section/hero/grid thành `100vh`. Nội dung dài tăng chiều cao và cuộn tự nhiên. | Dùng shell `100dvh` + đo header/dock/rail có sẵn, một nguồn reserve safe area. Card ngắn chạm mép trên dock (sai số ≤1px); nội dung dài vẫn cuộn tới CTA cuối, không bị che khi keyboard mở. |
| Modal/drawer/right panel | Một H1/H2 có tên, close 44px, header/body/footer phân rõ. Panel có body scroll độc lập khi dài; footer CTA không đè nội dung. Right panel chia border semantic, không dùng card trùng lặp chỉ để tạo bóng. | Dùng responsive bottom sheet hoặc drawer đã có; fit viewport/safe area, body scroll, giữ Escape/focus trap/restore, không khóa chiều cao từng trạng thái. Dock/rail bám đáy đúng chức năng, không tạo padding kép hay khe hở màu. |
| Typography & spacing | H1 28, section 24, panel 20, body 16/14, label 13, caption 12, dùng alias token (không tự phát font size). Icon outline có ý nghĩa, decorative aria-hidden, cách chữ theo token. | H1 24 / 20 ở ≤359px, section 20 /18, panel 18, label/caption ≥12; không ép chữ/mã/giá mất nội dung. Touch target ≥44px, cho phép wrap nội dung/CTA ở màn hẹp. |
| Hành động & feedback | Một primary mỗi vùng quyết định; secondary bên trái, primary bên phải (DOM và visual đồng thứ tự); destructive dùng danger. Tertiary kiểm tra/copy dùng ghost hoặc icon-only có tên trợ năng; icon không thay thế nhãn khi ý nghĩa mơ hồ. | Giữ thứ tự quyết định, ưu tiên CTA thấy được; xếp cùng hàng khi vừa, xuống dòng tự nhiên khi hẹp. Dùng DopAsyncButton/QuantitySelector, tránh layout shift, lockWidth ≤1px, busy/retry/recovery có ngữ nghĩa. |

### Trạng thái giao dịch và nội dung
- Step 2 khi đang thanh toán, offline hoặc chưa xác nhận kết quả; step 3 chỉ khi có receipt xác nhận ghi nhận đơn. Trạng thái hủy không hiển thị "thành công" hoặc COD phải trả. Giữ mã đơn đầy đủ/selectable, số tiền/đơn vị/issuer theo dữ liệu authoritative; không tạo đơn mới do thao tác đối soát. Checkout xác nhận dùng lại workspace/stepper và các hành động đã được kiểm chứng; không làm mất khả năng theo dõi đơn hoặc đổi route/receipt contract chỉ vì CSS.
- Mỗi trạng thái một tiêu đề chính, bỏ kicker lặp và lời nhắc trùng. Phân cấp mã đơn, tổng tiền, status badge, deadline/ghi chú; chỉ sử dụng màu success/warning/danger/info theo ý nghĩa, không dùng màu brand để giả báo thành công.
- Nút copy/close/filter có icon và tên trợ năng, tooltip/copy feedback khi cần. Kiểm tra focus, vùng chạm, tương phản text ≥4.5:1 (icon/border trạng thái ≥3:1), kể cả frame đổi trạng thái, không giấu thông tin nghiệp vụ.
- Không thay đổi kích thước ảnh/cấu trúc showroom, carousel, campaign banner, product grid hoặc bố cục trang Home chỉ để ép tất cả div thành một card. Packshot và sản phẩm vẫn là trung tâm. Bề mặt nội bộ có chức năng riêng (voucher ticket, adoption of forms, menu sheet) được giữ phân cấp và layout thích hợp.
- Form UI Kit: `DopFormField` với native field bên trong slot có wiring label/error là sử dụng kit hợp lệ; dùng DopTextField/DopSelect/Reka radio/checkbox/switch tại các chỗ lựa chọn thực sự, không tạo control giả cho giá trị chỉ đọc. Không thay đổi guard/API để đạt mục tiêu UI.

### Gate bắt buộc cho chỉnh sửa layout
1. Ghi rõ phạm vi V1, các selector/component và nơi tái sử dụng; nếu component dùng chung các design, opt-in tại V1, không override tràn toàn cục.
2. Đo computed CSS, box geometry và thực tế browser ở desktop 1440×900, mobile 390×900, 320×640/900 và breakpoint 768. Cần kiểm chứng cả trạng thái ngắn/dài, drawer/modal mở, keyboard/lost connection nếu liên quan. Không có horizontal overflow >1px, clipping chữ, overlap, CTA bị che; breadcrumb trên/dưới bằng nhau, dock không có khe màu; chiều cao không dùng screenshot làm giả pass.
3. Chụp trước/sau từ cùng route/state và cùng viewport, có dữ liệu demo hợp lệ. Nếu không thay đổi một màn, ghi rõ đã kiểm tra/giữ nguyên; không đánh VERIFIED nghiệp vụ từ kiểm thử CSS hoặc mock.
4. Typecheck, unit, build V1/V2/V3, Color Guard diff (0 raw màu mới), Graphify sync; chạy hồi quy browser và real API/DB trên fixture disposable khi ảnh hưởng hành trình giao dịch. Báo kết quả thực tế và trường hợp chưa kiểm chứng. Không commit/push/deploy nếu chưa được yêu cầu.


## Phần 7 — Chuẩn màu, disclosure và masthead (01/01/2027)

- Một màu brand mặc định: `--commerce-action` = **#B82D35**. `--cta-primary-bg`, `--cta-secondary-text`, `--v1-brand`, navigation accent và link mặc định cùng màu. Sắc tối khi tương tác, tint, success/warning/error/info là trạng thái có nghĩa; giữ artwork hero, voucher ticket và packshot độc lập. Không pha thêm một màu đỏ mặc định cho CTA. Kiểm tra computed color, không chỉ nhìn tên token.
- Title/label/required marker/icon chức năng mặc định dùng text-primary/secondary. Màu lỗi chỉ hiện khi có lỗi thực sự kèm message/aria-invalid; trạng thái thiếu thông tin chưa thao tác dùng warning hoặc neutral, không dùng đỏ trang trí.
- Mobile: header accordion 48px trở lên, lề trong token, khoảng cách 8px; trạng thái đóng là paper/neutral, mở là selection-bg + selection-border + chevron đảo, icon neutral. Header là một vùng thao tác, CTA sửa/thêm riêng, không đặt button lồng button. **Mỗi accordion là một card thật:** header và body chung một border/radius, body nằm trong card, có inset 8px và không có khe ngang giữa header/body khi mở. Header một dòng ở 320px/390px với icon và chevron gọn; giảm font title xuống 16px ở ≤359px khi cần, không ellipsis hay clip chữ. Selected header dùng tint; viền card dùng secondary-border nhẹ hơn màu lỗi. Chế độ desktop giữ layout hai cột, V2/V3 không đổi DOM. Nội dung cuộn cùng trang; không dùng accordion cho tất cả nội dung. Giữ trạng thái và điều khiển native/ARIA, focus, reduced motion. Áp dụng từ checkout cá nhân/khách/nhóm, hồ sơ và Gift wallet tới các disclosure cùng vai trò; không biến product cards, campaign artwork, menu action hoặc giao diện pháp lý thành accordion.
- Mobile bỏ subtitle mô tả lặp dưới H1; giữ thông tin có giá trị (mã, số dư, tiến độ, tồn kho, điều kiện và feedback). Desktop có thể giữ mô tả cần thiết. Header Linked Market nằm chung main workspace trên desktop, title icon trung tính; không tách banner.
- Header hero default giữ nền stage trong suốt, logo và điều hướng rõ; sticky dùng paper desktop, đỏ chuẩn mobile. Search và nav giữ geometry khi chuyển mode, utility hit-target >=44px, không mất focus/route. Dùng capsule nhóm điều hướng và search; bảo toàn logo, artwork, dark hero contrast, quyền/account/cart.
- Tham khảo thiết kế và accessibility: [Material Design 3 — Lists](https://m3.material.io/components/lists/guidelines), [Carbon — Accordion (cập nhật 09/2026)](https://www.carbondesignsystem.com/building-blocks/core/components/accordion/guidelines), [Carbon — Accordion accessibility](https://www.carbondesignsystem.com/building-blocks/core/components/accordion/accessibility), [GOV.UK — Accordion](https://design-system.service.gov.uk/components/accordion/); truy vấn local UI UX Pro Max cho hierarchy, navigation, form labels, semantic feedback và Vue. Áp dụng nguyên tắc, không sao chép theme hoặc thêm framework.

## Phần 8 — Nhịp form và phân loại UI Kit (01/01/2027)

- V1 form field stack dùng `--v1-form-row-gap: var(--space-3)` (12px) giữa hai hàng control, `--v1-form-label-gap: var(--space-2)` (8px) giữa label và control. Chỉ một parent quản lý gap; không cộng margin giữa field và grid lồng. Giữ gap trong lỗi/hint riêng; nội dung có feedback phải mở rộng tự nhiên, không cắt hoặc chừa chỗ lỗi giả.
- Dùng DopFormField/DopTextField/DopPasswordField cho text, textarea và input đặc thù có validation; DopSelect với class `dop-form-select` cho dropdown có label trong form (label dùng cùng typography, không tạo label ngoài trùng). Dropdown toolbar vẫn dùng role riêng. Native input trong slot DopFormField là cấu trúc UI Kit hợp lệ, không cần chuyển đổi chỉ vì type HTML.
- Form layout giữ nguyên semantics, 44px min touch; không ép spacing của CTA rail, bảng hoặc choice card bằng gap field. Đo gap thực giữa control và label tiếp theo ở 320/390px; kiểm tra overflow và focus desktop/tablet.

### Đăng nhập và đăng ký V1

- Giữ khung ngoài cao hết vùng nội dung. Từ 960px, căn giữa hai cột trong tối đa 1160px. Bên trái là ảnh cửa hàng 16:9 và bốn lợi ích chỉ gồm biểu tượng và tên. Căn giữa nhóm nội dung đang hiển thị theo cả hai trục trong cột phải, kể cả khi không có Passkey. Form rộng tối đa 420px. Dùng Be Vietnam Pro trong cụm này.
- Riêng form này, ô nhập và nút xác thực dùng `--auth-field-height` (46px). Dưới 768px, nền phủ hết chiều ngang, lề hai bên tối thiểu 16px. Ẩn lời chào chung dưới H1, giữ lý do quay lại thanh toán, voucher hoặc Gift. Khi bàn phím mở, giữ ô đang nhập và phản hồi trên nút gửi, chỉ cuộn tức thời khi cần.
- Trên màn hình ngắn, giữ chiều cao tối thiểu theo nhóm đăng ký, cộng phần hướng dẫn và liên kết quay lại nếu có. Phần dư nằm dưới thao tác cuối, không tạo khoảng trống ở vị trí Họ và tên. Riêng trên điện thoại ở hai trang này, thanh điều hướng nằm cuối vùng hiển thị khi đủ chỗ và cuộn theo sau biểu mẫu khi nội dung dài. Chỉ tính phần đệm an toàn một lần. Ở 320 × 568 khi vào từ thanh toán, nút tạo tài khoản phải hiện đủ và nhận được thao tác ngay khi mở trang.
- Khi vào trang, ảnh hiện dần từ dưới lên 10px trong 350ms. Form và nhóm lợi ích đi 8px trong 300ms, trễ 60ms trên desktop. Chỉ chạy một lần mỗi lần vào trang. Hover chỉ đổi bóng của khung ảnh. Header, footer, kích thước khung và vị trí cuộn không tham gia chuyển động.
- Khi đổi chế độ, `useAuthMotion` dùng GSAP tải theo nhu cầu từ `asyncButtonMotion` trong 260ms. Chỉ đo và thay đổi chiều cao các hàng có nội dung đổi. Hàng sắp rời đặt `inert` rồi gỡ khỏi DOM. Giữ nguyên phần tử email, mật khẩu và nút gửi. Đảo chiều từ vị trí đang hiển thị.
- Trình duyệt hỗ trợ WebAuthn dành sẵn chiều cao dòng “hoặc” và nút Passkey khi chờ máy chủ. Chỉ tạo nút sau khi máy chủ xác nhận hỗ trợ đúng origin. Khi phản hồi đến muộn, mở hàng bên trong vùng đã dành trong 240ms, giữ nguyên vị trí ô nhập, nút mật khẩu và liên kết đăng ký (sai số ≤1px). Nếu không hỗ trợ, thu hồi vùng trống khi con trỏ đã rời nhóm thao tác. Đăng nhập mật khẩu luôn dùng được trong lúc kiểm tra.
- Chữ ví dụ dùng `--text-placeholder` ở nét 400 trên nền giấy và `--commerce-disabled-ink` khi ô bị khóa. Giữ độ tương phản với nền thực tế ≥4,5:1.
- Viền và vòng focus chuyển trong 150ms. Lỗi, hướng dẫn và thước độ dài mở rộng theo nội dung, không rung. Chạm biểu tượng mắt giữ con trỏ trong ô. Phím Tab và Space vẫn dùng được. Giữ nguyên hướng dẫn “Tối thiểu 12 ký tự (chỉ kiểm tra độ dài).” và liên kết `aria-describedby`.
- `AuthSubmitButton` dùng `DopAsyncButton` với `iconMotionOnly` riêng cho V1. Nhãn cập nhật ngay, chỉ biểu tượng dịch 3px trong 220ms và thu còn 98% khi nhấn. Không chạy vòng lặp. Phân biệt lúc chuẩn bị Passkey với lúc chờ thiết bị. Giữ nguyên khóa gửi, thông báo trực tiếp và bước khôi phục khi chưa biết kết quả.
- Hủy và hoàn nguyên timeline khi bị ngắt, đổi lựa chọn giảm chuyển động hoặc rời trang. Khi bật giảm chuyển động, hiển thị trạng thái ngay. Thiếu GSAP không được trì hoãn nhập liệu, xác thực hay chuyển hướng. Kiểm tra bằng `v1-auth-motion.spec.ts`, `auth-v1-reliability.spec.ts` và `v1-awning-login.spec.ts`.

### Dialog actions V1 — một CTA chủ đạo (02/01/2027)
- Mọi dialog xác nhận V1 khi sẵn sàng có đúng **01 CTA đặc**: `--cta-primary-bg` / `--cta-primary-text`; hover/active dùng `--cta-primary-hover`. Không tạo màu mới. Nhóm `GroupReadyDialog` dùng cùng quy tắc dù Teleport ra body.
- Xác nhận nghiệp vụ chủ động (xóa, hủy/đổi thẻ, cập nhật đơn, chốt món, xác nhận kết quả): CTA xác nhận là primary. Với thao tác nguy hiểm vẫn giữ icon/nội dung cảnh báo và focus mặc định vào nút an toàn.
- Bỏ nháp/rời trang mất dữ liệu: CTA giữ nội dung (Ở lại chỉnh sửa/Sửa tiếp/Tiếp tục chỉnh sửa) là primary bên phải trên desktop; thao tác bỏ dùng danger tint, không lấp đầy đỏ kể cả hover. Dùng neutral surface + border-strong-field + text-primary cho hành động phụ thường, giảm cạnh tranh thị giác. Pending/disabled vẫn theo semantic state của DopAsyncButton; không tô đỏ nút bị khóa để giả vờ có thể click.
- Dùng chung `primaryAction` và `data-dialog-cta` trong V1ConfirmationDialog/GroupReadyDialog; không override CTA tại mỗi page. V2/V3 độc lập.
- Motion native dialog V1: backdrop 200ms, khung 260ms vào / 180ms ra; title/CTA cùng khung, không stagger. Riêng GroupReady chỉ icon 300ms nảy nhẹ và thông tin phụ stagger 35ms, tổng timeline 420ms. Reduced motion fade 120ms, không scale/translate. Không trì hoãn hành động để chờ animation.

### Home Rewards motion V1 (02/01/2027)
- DOP Voucher/DOP Gift giữ palette, mệnh giá/giá niêm yết, quạt thẻ và các CTA đã duyệt. Không bổ sung điểm/hạng/milestone giả. GSAP ScrollTrigger `top 80%` chạy một lần sau khi xác minh vị trí thực, không mất lượt do ngưỡng cache cũ khi layout dịch; đồng bộ ngay trạng thái DOM kết thúc khi ngắt motion, không phụ thuộc frame restyle media query; title 450ms, nội dung voucher chồng nhịp từ 250ms, lớp mặt thẻ Gift 450ms + stagger 60ms. Không animate transform của nút thẻ ngoài, không thay kích thước layout. Mobile giữ quạt 3 thẻ theo master mới nhất, đủ 5 lựa chọn qua đổi thẻ; vùng chạm CTA tối thiểu 44px, không cắt điều kiện áp dụng voucher.
- Hiệu ứng sheen/sparkle chỉ một lần với ưu đãi thật trên desktop; mobile dùng nhấn badge nhẹ, không quét gradient diện rộng. Không CSS keyframes lặp trên mục GSAP xử lý; giữ transition tương tác độc lập của quạt thẻ. Keyboard/pointer không phải chờ timeline; reduced motion, lỗi tải chunk, rời khung và unmount trả nội dung về tĩnh. Khởi tạo tween đúng mốc (immediateRender:false), gom target theo cụm; cleanup scope/ScrollTrigger/ResizeObserver, xóa style rỗng và DOM trang trí khi kết thúc; tabular-nums cho giá và phần trăm.
