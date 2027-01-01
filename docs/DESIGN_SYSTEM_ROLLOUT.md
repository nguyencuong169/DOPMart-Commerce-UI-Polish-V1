# DOP Mart Storefront V1 — Design System & Smart Components Rollout Tracker

> **Tài liệu điều phối cuốn chiếu:** Theo dõi tiến độ áp dụng **Design Tokens v2.0** (`apps/storefront/src/assets/styles/design-tokens.css`), **Luật Phân Cấp CTA & Page Structure & Form Rules** (`docs/DESIGN_SYSTEM_RULES.md`), và bộ **Smart Multi-state Components** (`docs/SMART_COMPONENTS_BLUEPRINT.md`) trên toàn bộ `17` màn hình (`apps/storefront/src/pages/`).

---

## 1. Trạng thái Nền tảng (Giai đoạn 1 — Foundation)

| Hạng mục nền tảng | Đường dẫn | Trạng thái | Ghi chú |
|---|---|---|---|
| Semantic Design Tokens v2.0 | `apps/storefront/src/assets/styles/design-tokens.css` | `DONE` | Bảng màu "Warm Oat Pantry & Spiced Paprika", WCAG AA `>= 4.5:1`, đã import tại `main.css` |
| Design System & Structure Rules | `docs/DESIGN_SYSTEM_RULES.md` | `DONE` | Migration Map 1-1, Max 1 `btn-primary`, Single Main Card Layout, Breadcrumbs Placement, Form UI Kit & Validation |
| Async State Machine Core | `apps/storefront/src/composables/useAsyncAction.ts` | `DONE` | Synchronous latch chống double-click, `contextKey` guard, `success -> redirecting`, phân loại `recovery` / `retry` |
| Cart Optimistic Preview Core | `apps/storefront/src/composables/useCartActionScope.ts` | `DONE` | Preview `optimisticQty` & `pendingSide` theo `lineKey` không ghi đè sớm `commerce.cart`, tự rollback khi lỗi |
| Base Smart Async Button | `apps/storefront/src/components/common/DopAsyncButton.vue` | `DONE` | CSS Grid Label Stack (`lockWidth` cả Desktop & Mobile), external `aria-live`, không remount `:key`; GSAP 220ms, opacity 60–100% cho copy V1, giữ nguyên phase/geometry, shared media/loader và dọn inline khi kết thúc, giảm motion theo OS |
| Base Smart Stepper | `apps/storefront/src/components/common/QuantitySelector.vue` | `DONE` | `pendingSide` spinner đúng phía vừa bấm, `displayValue`, `tabular-nums`, giữ focus bàn phím |
| Cart Read Recovery Notice | `apps/storefront/src/components/common/CartReadNotice.vue` | `DONE` | Nâng cấp sang `DopAsyncButton` khóa `lockWidth` (`Tải lại giỏ hàng` ↔ `Đang tải lại…`) |
| Smart Add-to-Cart Button (Giai đoạn 2) | `apps/storefront/src/components/common/SmartCartButton.vue` | `DONE` | Morph `Thêm vào giỏ` ↔ stepper `[- 1 +]` / `summary`, khóa `--v1-cart-slot-width` & focus continuity |
| Smart Voucher Action Button (Giai đoạn 2) | `apps/storefront/src/components/deals/VoucherActionButton.vue` | `DONE` | Vòng đời `Lưu mã → Đang lưu… → Đã lưu → Sử dụng`, `lockWidth` + inline error `role="alert"` |
| Smart Auth Submit Button (Giai đoạn 2) | `apps/storefront/src/components/common/AuthSubmitButton.vue` | `DONE` | Vòng đời `Đăng nhập → Đang xác thực… → Thành công → Đang chuyển hướng…`, `lockWidth` cho `login/register/passkey` |

---

## 2. Danh sách Cuốn chiếu Toàn bộ View / Page (`apps/storefront/src/pages/`)

> Quy ước trạng thái: `PENDING` → `IN_PROGRESS` → `VERIFIED` (chỉ chuyển sang `VERIFIED` sau khi đạt đủ 4 tiêu chí: `0` raw color / off-scale token, chuẩn **Single Main Card + Breadcrumbs + Form UI Kit**, tối đa `1 btn-primary` mỗi vùng quyết định, PASS `vue-tsc` + Vitest + Browser QA Desktop `1440px` & Mobile `390px`).

| # | View / Page File | Route chính | Nhóm cuốn chiếu | Hạng mục trọng tâm (Design System + Smart Components) | Trạng thái |
|---:|---|---|---|---|---|
| 1 | `apps/storefront/src/pages/HomePage.vue` | `/` | Đợt A — Khám phá & Kệ hàng | Token v2.0, `ProductCard` + `SmartCartButton` (`--v1-cart-slot-width`), `SmartComboCard`, phân cấp CTA `GroupOrderBanner` | `VERIFIED` |
| 2 | `apps/storefront/src/pages/CatalogPage.vue` | `/products`, `/combos` | Đợt A — Khám phá & Kệ hàng | Single Main Card, Breadcrumbs ngoài card trên Desktop, Form UI Kit cho bộ lọc, `SmartCartButton` & `SmartComboCard` | `VERIFIED` |
| 3 | `apps/storefront/src/pages/ProductDetailPage.vue` | `/product?id=...` | Đợt A — Khám phá & Kệ hàng | Single Main Card (ảnh + thông tin chia bằng `1px solid var(--border-subtle)`), Breadcrumbs ngoài card, `SmartCartButton` rail & `useCartActionScope` | `VERIFIED` |
| 4 | `apps/storefront/src/pages/DealsPage.vue` | `/deals` | Đợt A — Khám phá & Kệ hàng | Single Main Card / Section tokens, `VoucherCard` + `VoucherActionButton` (`Lưu mã → Đang lưu… → Đã lưu → Sử dụng`, `lockWidth`) | `VERIFIED` |
| 5 | `apps/storefront/src/pages/CartPage.vue` | `/cart` | Đợt B — Giỏ hàng & Thanh toán | Single Main Card (cột món + cột tổng kết ngăn bằng `1px solid var(--border-subtle)`), Breadcrumbs ngoài card, `SmartCartItemCard`, `VoucherProgressMeter`, 1 `btn-primary` | `VERIFIED` |
| 6 | `apps/storefront/src/pages/CheckoutEntryPage.vue` | `/checkout` *(entry)* | Đợt B — Giỏ hàng & Thanh toán | Điều phối luồng khách / thành viên đồng bộ token nền `--bg-canvas` / `--bg-surface` & Breadcrumbs ngoài Main Card | `VERIFIED` |
| 7 | `apps/storefront/src/pages/CheckoutPage.vue` | `/checkout` | Đợt B — Giỏ hàng & Thanh toán | Single Main Card, Breadcrumbs ngoài card, 100% Form UI Kit + JS/TS inline validation (cấm `<input>/<select>/<textarea>` thô), `PartnerVoucherChooser` `lockWidth`, 1 `btn-primary` | `PENDING` |
| 8 | `apps/storefront/src/pages/GroupOrdersPage.vue` | `/group-orders` | Đợt C — Đặt hàng nhóm | Single Main Card, Breadcrumbs ngoài card, Form UI Kit + validation cho tạo nhóm / nhập mã mời, 1 `btn-primary` | `PENDING` |
| 9 | `apps/storefront/src/pages/GroupOrderPage.vue` | `/group-order/:code` | Đợt C — Đặt hàng nhóm | Single Main Card phòng nhóm, Breadcrumbs ngoài card, `SmartCartItemCard` (`variant="group"`), Form UI Kit, phân cấp CTA theo vai trò thành viên / trưởng nhóm | `PENDING` |
| 10 | `apps/storefront/src/pages/LoginPage.vue` | `/login`, `/register` | Đợt D — Tài khoản & Đơn hàng | Single Main Card (`--container-sm`), Form UI Kit (`DopFormField`) + inline validation, `AuthSubmitButton` (`Đăng nhập → Đang xác thực… → Thành công → Đang chuyển…`) | `PENDING` |
| 11 | `apps/storefront/src/pages/AccountPage.vue` | `/account` | Đợt D — Tài khoản & Đơn hàng | Single Main Card (sidebar + nội dung ngăn bằng `1px solid var(--border-subtle)`), Breadcrumbs ngoài card, Form UI Kit cho hồ sơ/địa chỉ, ví voucher `lockWidth` | `PENDING` |
| 12 | `apps/storefront/src/pages/OrdersPage.vue` | `/orders` | Đợt D — Tài khoản & Đơn hàng | Single Main Card, Breadcrumbs ngoài card, phân cấp 1 `btn-primary` trong dialog Mua lại, CTA dẫn đường khi bộ lọc rỗng | `PENDING` |
| 13 | `apps/storefront/src/pages/PrepaidCardsPage.vue` | `/prepaid` | Đợt E — Hệ sinh thái & Cộng đồng | Single Main Card, Breadcrumbs ngoài card, Form UI Kit + validation cho mua/tặng/nhận thẻ DOP Gift, giữ nguyên token màu thẻ quà tặng V1 đã duyệt | `PENDING` |
| 14 | `apps/storefront/src/pages/PartnerMarketPage.vue` | `/partner-stores`, `/community` | Đợt E — Hệ sinh thái & Cộng đồng | Single Main Card, Breadcrumbs ngoài card, Form UI Kit tìm kiếm/lọc quầy, `PartnerMarket` tích hợp `SmartCartButton` (`marketPick`) | `PENDING` |
| 15 | `apps/storefront/src/pages/SellerConsolePage.vue` | `/my-store` | Đợt E — Hệ sinh thái & Cộng đồng | Single Main Card, Breadcrumbs ngoài card, Form UI Kit + validation cho hồ sơ quầy / sản phẩm / voucher / tồn kho, tuân thủ Seller CSS isolation | `PENDING` |
| 16 | `apps/storefront/src/pages/ClassifiedsPage.vue` | `/rao-vat` | Đợt E — Hệ sinh thái & Cộng đồng | Single Main Card, Breadcrumbs ngoài card, Form UI Kit + validation cho đăng tin / bình luận / tìm kiếm, tối đa 1 `btn-primary` | `PENDING` |
| 17 | `apps/storefront/src/pages/NotFoundPage.vue` | `/:pathMatch(.*)*` | Đợt E — Hệ sinh thái & Cộng đồng | Single Main Card (`--container-sm`), 1 `btn-primary` dẫn khách quay lại kệ hàng chính + Secondary/Link hỗ trợ | `PENDING` |

---

> QA evidence (01/01/2027): Catalog was verified on `514b49b`; PDP fix candidate based on `7633986` closes the desktop divider and companion radio-group gap. PDP regression and real-browser disposable database checks were rerun after the fix. This is a local candidate sign-off, not a production deployment or a native Windows gate.
> QA evidence (01/01/2027), Deals: local candidate based on `4dfae39` removes 14 hard-coded Deals-scoped font/width declarations without changing shared Home/Purchase rules or V2/V3 styles; mobile retains full-bleed surfaces and equal intrinsic hero actions. Sizing regression red→green, 741 unit tests, 49 Deals/Voucher regressions, 6 promo/rail checks and 2 real-browser artwork/contrast checks passed. 12/12 seeded packshots decoded at 320/390/1440px; measured solid foreground/background pairs ≥5.09:1. Existing 4 real commerce flows and 2 voucher API/DB suites passed before the CSS-only polish with unchanged business code. Local sign-off, not pushed or production deployment.
> QA evidence (01/01/2027), Cart: local candidate based on `c93d5c5`; desktop semantic divider verified, two reachable page-level V1 checkboxes moved to Reka UI (mixed state, keyboard, unavailable selection), 12 scoped hard-coded sizing declarations removed. A transient enabled payment CTA contrast of 1.18:1 was reproduced, fixed by switching foreground/background together, then frame-by-frame regression passed. 742 unit tests; 41 cart regressions (one immediate native check assertion updated to await controlled state and full 18-test stock file rerun), 4 Smart Components, 21 group regressions, and 3 practical real-browser checks passed. Desktop/mobile text contrast sample minimum 5.09:1, selection indicators ≥3.41:1. Two-tab guest lock: concurrent new SKU retained; archived selection retained until explicitly unchecked; selected-only real quote 55,200đ matched exact PostgreSQL unit. V2/V3 and order/payment/business logic unchanged. Local sign-off only.

> QA evidence (01/01/2027), Checkout Entry: local candidate on `ba842f6`. V1 guest only: canonical desktop canvas/surface/divider and aligned breadcrumb, mobile continuous surface, shared 3-step full-width/full-height workspace including receipt, loading/empty/recovery. Only acknowledged non-cancelled receipt advances to Hoàn tất, stays /checkout after reload; unknown/cancelled stay at Thanh toán. Mobile zero gap at 320/390×900, last CTA reachable at 320×640, desktop 16px footer clearance. Receipt removes duplicate kicker, 44px accessible icon copy (full code remains visible), token-scale total row, semantic status badge/expiry, borderless status refresh, secondary then primary CTA row (wrap on narrow screens); recovery has compact warning/icon and shorter copy; desktop delivery section icons replace duplicate numbers, redundant login help removed. Guest API/submit/reconcile behavior, authenticated CheckoutPage, V2/V3 unchanged. Desktop breadcrumb polish: stays outside the card, equal 8px padding above and 8px margin below using the same spacing token (40→8px/14→8px; 38px compacted). Mobile unaffected. Visual regressions red→green. Final 92/92 browser regressions + 5/5 live API/PostgreSQL checks, including 24,000đ receipt, status reload, admin cancellation/stock restoration, lost request and login/recovery without duplicates. Earlier subpixel order-history fallback flake (64.000061 vs 64) passed on final run; no outside-scope edits. Sample text contrast >= 5.09:1, no horizontal overflow. 742 unit, typecheck, V1/V2/V3 build. Local sign-off; authenticated checkout rollout remains Screen 07.


## 3. Checklist Gate Bắt buộc cho Mỗi Màn hình trước khi Đánh dấu `VERIFIED`

1. **Tokens & Color Guard:** `0` raw `#hex` / `rgb()` / `hsl()`, `0` `font-size` hay `max-width` tự phát; dùng đúng biến từ `apps/storefront/src/assets/styles/design-tokens.css`.
2. **Page Structure & Form Rules:**
   - **Single Main Card (`--bg-surface`, `--radius-lg`)** chia cột/khối con bằng `1px solid var(--border-subtle)`.
   - **Breadcrumbs** đặt bên ngoài, ngay phía trên Main Card trên Desktop, thẳng hàng bề rộng khung Main Card.
   - **Form UI Kit & Validation:** `0` thẻ `<input>`, `<select>`, `<textarea>` HTML thô trong page; dùng UI Component Kit kèm rule validate JS/TS tường minh và thông báo lỗi inline.
3. **CTA & Smart State Machine:** Tối đa `1 .btn-primary` mỗi vùng quyết định; các nút bất đồng bộ khóa `lockWidth` (`Δwidth <= 1px`) trên cả Desktop & Mobile.
4. **Automated & Visual Verification:** PASS `npx vue-tsc --noEmit`, Vitest, Color Guard, `graphify:sync-check`, và kiểm tra trực quan Desktop (`1440px`) + Mobile (`390px`) đạt tương phản WCAG AA `>= 4.5:1`.
