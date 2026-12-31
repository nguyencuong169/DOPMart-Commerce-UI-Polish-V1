# Hướng dẫn Chuẩn hóa & Đại tu Giao diện DOP Mart (Vue 3 + TypeScript + Pure CSS)

Tài liệu này mô tả bộ công cụ AI Skills, cấu hình MCP và quy trình thực chiến 5 bước để nâng cấp giao diện **DOP Mart** (`apps/storefront` & `apps/admin`) theo kiến trúc **Vue 3 `<script setup lang="ts">` + Pure CSS Design Tokens** (tuyệt đối không dùng Tailwind CSS), bảo toàn 100% logic nghiệp vụ và hợp đồng kiểm thử hiện có.

---

## 1. Tổng quan Bộ công cụ đã cài đặt

| Nhóm | Gói Skill / MCP | Lệnh gọi nhanh | Số skill / Vai trò chính trong DOP Mart |
| --- | --- | --- | --- |
| **Vue 3 Architecture & Refactor** | `vuejs-ai/skills` | `/vue-best-practices`, `/create-adaptable-composable`, `/vue-pinia-best-practices`, `/vue-router-best-practices` | **8 skills** — Chuẩn hóa Composition API (`<script setup lang="ts">`), tách composable dùng chung, tối ưu reactivity/Pinia và kiểm thử Vue 3. |
| **Redesign & Visual Audit** | `nutlope/hallmark` | `/hallmark redesign <path>`, `/hallmark audit` | **1 skill** — Đại tu bố cục & phân cấp thị giác cho trang/component có sẵn mà vẫn giữ nguyên 100% props, emits, API và kiểm thử visual qua `sloplint`. |
| **Tẩy "AI Slop" (9 bước)** | `heydamir/unslop` | `/unslop` | **1 skill** — Hậu kỳ theo thứ tự 9 bước: spacing, color, icons, copy, typography, layout, details, visuals, motion để loại bỏ cảm giác "giao diện AI tạo sẵn". |
| **Quét DOM & Dọn rác UI** | `una/unslop-ui` | `/unslop-ui` | **1 skill** — Rà 50 thói quen lỗi của UI AI (gradient/shadow thừa, quá nhiều CTA cạnh tranh, lệch căn lề, layout shift, toast/dialog chồng chéo). |
| **Độ sắc nét & Craft UI** | `pbakaus/impeccable` | `/impeccable` | **1 skill** — Tinh chỉnh visual hierarchy, độ sắc nét bề mặt, UX copy, accessibility và chuẩn hóa hệ thống Design Tokens. |
| **Motion & Micro-interaction** | `emilkowalski/skills` | `/improve-animations`, `/fix-layout-shift`, `/choreograph`, `/emil-design-eng`, `/gestures` | **17 skills** — Thiết kế chuyển động tự nhiên, transition GPU-accelerated (`transform`/`opacity`) bằng Pure CSS, xử lý CLS và cảm giác chạm mobile. |
| **Đồ họa Isometric Vector** | `lucasmarkes/hairline` | `/hairline-create`, `/hairline-adopt` | **2 skills** — Tạo đồ họa SVG nét mảnh isometric tương tác chuột nhẹ, tương thích trực tiếp DOM/Vue 3 cho Empty State, Hero và DOP Gift. |
| **Tham khảo UI & SVG** | `21st MCP` (`.mcp.json`) | Gọi tool MCP `21st` (`https://21st.dev`) | Tham khảo bố cục hiện đại và lấy SVG minh họa. **Bắt buộc dịch hoàn toàn React/Tailwind sang Vue 3 + Pure CSS** theo luật trong `AGENTS.md`. |
| **Visual Render / E2E** | `playwright` (`@playwright/test`) | `npx playwright ...` | Chụp ảnh đối chiếu Desktop (`1440px`) & Mobile (`390px`), kiểm tra layout shift và trạng thái tương tác thực tế. |

> **Lưu ý quy tắc đồng bộ:** Toàn bộ luật **Strict Pure CSS**, **21st MCP Translation Rule**, **Safety Gate** (`npx vue-tsc --noEmit`, `npm run lint:colors`) và **Graphify** đã được đồng bộ giống nhau tại 3 file: `AGENTS.md`, `CLAUDE.md` và `GEMINI.md`.

---

## 2. Quy trình thực chiến 5 Bước (End-to-End Workflow)

### Bước 1: Audit & Chuẩn hóa kiến trúc Component Vue 3 + Refactoring Code

- **Mục tiêu & Ý nghĩa kỹ thuật:**
  Phải làm sạch cấu trúc code **trước khi** chạm vào thẩm mỹ. Nếu đại tu giao diện trên một SFC monolith (1.500–2.000 dòng) có logic trộn lẫn template và CSS cứng, AI rất dễ làm rụng event/API hoặc phát sinh bug ngầm. Tách composable, chuẩn hóa TypeScript và gom màu/spacing về `design-tokens.css` giúp tạo một nền móng an toàn trước khi redesign.
- **Skill / Công cụ sử dụng:**
  `vuejs-ai/skills` (`/vue-best-practices`, `/create-adaptable-composable`, `/vue-pinia-best-practices`), kết hợp `/graphify query` để tra kiến trúc trước khi đọc code.
- **Câu lệnh Prompt mẫu (áp dụng cho `CatalogPage.vue` & `CartPage.vue`):**
  ```text
  Trước tiên chạy /graphify query "CatalogPage và CartPage dùng composable, store và CSS nào?".
  Sau đó dùng /vue-best-practices và /create-adaptable-composable để rà soát apps/storefront/src/pages/CatalogPage.vue và CartPage.vue:
  1. Tách logic lặp (lọc, phân trang, đồng bộ dữ liệu khi tab active) sang composable chuẩn TypeScript trong apps/storefront/src/composables/.
  2. Thay toàn bộ mã màu/size/spacing cứng trong <style scoped> bằng biến :root trong apps/storefront/src/assets/styles/design-tokens.css.
  3. Tuyệt đối KHÔNG dùng Tailwind, KHÔNG đổi props/emits/API calls.
  4. Chạy `npx vue-tsc --noEmit` trong apps/storefront và báo cáo trước/sau.
  ```
- **Tiêu chí nghiệm thu (Definition of Done):**
  - [ ] Component dùng `<script setup lang="ts">` với kiểu dữ liệu rõ ràng, không dùng `any` mới.
  - [ ] Logic dùng chung đã tách sang composable có cleanup đầy đủ (`onUnmounted`).
  - [ ] 100% style là Pure CSS dùng Design Tokens, `npm run lint:colors` đạt 0 vi phạm.
  - [ ] `npx vue-tsc --noEmit` đạt **0 lỗi**; toàn bộ hành vi giỏ hàng/lọc sản phẩm giữ nguyên.

---

### Bước 2: Đại tu Bố cục & Thẩm mỹ tổng thể (Layout & Visual Redesign)

- **Mục tiêu & Ý nghĩa kỹ thuật:**
  Khi code đã sạch và an toàn, bước này giải quyết các vấn đề lớn về **bố cục (layout hierarchy), điểm nhấn thị giác (focal point), khoảng thở và cảm giác thương hiệu** cho DOP Mart (tông *Warm Oat Pantry & Spiced Paprika*), thay vì chỉ chỉnh lặt vặt từng pixel.
- **Skill / Công cụ sử dụng:**
  `/hallmark redesign`, `21st MCP` (tham khảo bố cục/SVG rồi dịch sang Vue 3 + Pure CSS), `lucasmarkes/hairline` (`/hairline-create` cho Empty State / DOP Gift).
- **Câu lệnh Prompt mẫu (áp dụng cho `HomePage.vue` & `PrepaidCardsPage.vue` — DOP Gift):**
  ```text
  Dùng /hallmark redesign cho apps/storefront/src/pages/PrepaidCardsPage.vue (màn hình DOP Gift) theo đúng hệ màu Warm Oat Pantry & Spiced Paprika trong apps/storefront/src/assets/styles/design-tokens.css:
  1. Gom bố cục thành phân cấp rõ ràng: Hero thẻ quà tặng nổi bật -> Lưới chọn mệnh giá & thiết kế thẻ -> Cột tóm tắt đơn hàng gọn gàng. Mỗi vùng chỉ có duy nhất 1 .btn-primary.
  2. Dùng /hairline-create tạo 1 minh họa SVG vector nét mảnh isometric tương tác chuột nhẹ cho trạng thái trống "Chưa có thẻ quà tặng" (thuần SVG + Vue 3 + Pure CSS).
  3. Nếu tham khảo ý tưởng bố cục từ 21st MCP, bắt buộc dịch 100% sang Vue 3 <script setup lang="ts"> + Pure CSS.
  4. Bảo toàn 100% logic chọn thẻ, thanh toán, nhận thông báo và chạy `npx vue-tsc --noEmit`.
  ```
- **Tiêu chí nghiệm thu (Definition of Done):**
  - [ ] Phân cấp thị giác rõ ràng (chỉ 1 Primary CTA mỗi vùng quyết định; nút phụ dùng `.btn-secondary` / `.btn-ghost`).
  - [ ] Không có class Tailwind hay mã React/JSX sót lại sau khi dịch từ 21st MCP.
  - [ ] Minh họa Hairline hiển thị sắc nét, tôn trọng `prefers-reduced-motion`.
  - [ ] Chạy `npx vue-tsc --noEmit` đạt **0 lỗi** và build thành công `npm run build -w @dopmart/storefront`.

---

### Bước 3: Tinh chỉnh vi tương tác & Tẩy sạch "AI Slop" (Micro-polish)

- **Mục tiêu & Ý nghĩa kỹ thuật:**
  Sau bước redesign lớn, giao diện thường vẫn còn các dấu vết "AI làm" (bóng đổ quá dày, chữ kicker in hoa rải khắp nơi, khoảng cách card không đều, hover giật hoặc quá phô trương). Bước này gọt bỏ toàn bộ chi tiết thừa và chuẩn hóa chuyển động vật lý mượt mà để sản phẩm có độ hoàn thiện như sản phẩm retail thật.
- **Skill / Công cụ sử dụng:**
  `/impeccable`, `/unslop`, `/unslop-ui`, và `emilkowalski/skills` (`/improve-animations`, `/choreograph`, `/fix-layout-shift`).
- **Câu lệnh Prompt mẫu (áp dụng cho `HomePage.vue` & `ProductCard.vue`):**
  ```text
  Thực hiện vòng tinh chỉnh hậu kỳ cho apps/storefront/src/pages/HomePage.vue và apps/storefront/src/components/ProductCard.vue:
  1. Chạy /unslop và /unslop-ui để phát hiện & loại bỏ gradient thừa, shadow nặng, badge/pill cạnh tranh quá mức, câu chữ dài dòng kiểu AI và lỗi lệch căn lề.
  2. Chạy /impeccable để chuẩn hóa tỷ lệ typography tiếng Việt (dấu sắc nét, line-height thoáng), đường viền phân tách bằng --border-subtle và tương phản nút đạt WCAG 2.2 AA.
  3. Chạy /improve-animations và /fix-layout-shift để mọi hover, thêm giỏ hàng, mở drawer chỉ animate `transform` và `opacity` bằng Pure CSS (`--motion-fast`/`--motion-base`, `--ease-out`), có `@media (prefers-reduced-motion: reduce)`.
  ```
- **Tiêu chí nghiệm thu (Definition of Done):**
  - [ ] Không còn gradient/glow vô nghĩa, không còn emoji trang trí thừa trong nhãn nút hoặc tiêu đề.
  - [ ] Toàn bộ animation chạy trên GPU (`transform`, `opacity`), không animate `width`/`height`/`top`/`left` gây reflow.
  - [ ] Focus ring bàn phím (`:focus-visible`) rõ ràng với độ tương phản ≥ 3:1 trên mọi control tương tác.
  - [ ] Không phát sinh layout shift (CLS) khi ảnh sản phẩm tải hoặc khi chuyển trạng thái nút thêm giỏ.

---

### Bước 4: Rà soát Responsive (Desktop & Mobile) và Trải nghiệm UX thực tế

- **Mục tiêu & Ý nghĩa kỹ thuật:**
  Người dùng nội bộ DOP Mart đặt đồ ăn vặt chủ yếu trên **điện thoại (390px)** xen kẽ **máy tính văn phòng (1440px)**. Một màn hình đẹp ở trạng thái "đủ dữ liệu" có thể vỡ hoàn toàn khi mạng chập chờn, giỏ hàng trống, hết hàng hoặc bị bấm liên tục hai lần.
- **Skill / Công cụ sử dụng:**
  `/impeccable` (edge cases & responsive), `/mobile-native` & `/gestures` (`emilkowalski/skills`), và `Playwright` chụp đối chiếu `1440x900` vs `390x844`.
- **Câu lệnh Prompt mẫu (áp dụng cho `CartPage.vue` & `CatalogPage.vue`):**
  ```text
  Kiểm tra toàn diện UX thực tế và Responsive cho apps/storefront/src/pages/CartPage.vue và CatalogPage.vue ở cả Desktop (1440px) và Mobile (390px):
  1. Kiểm tra touch target tối thiểu 44x44px cho nút cộng/trừ số lượng, nút lọc và bottom navigation/sticky dock trên Mobile; không bị che bởi thanh điều hướng dưới cùng (safe-area-inset-bottom).
  2. Rà soát đủ 4 trạng thái UI: Loading (skeleton đồng bộ số cột), Empty State (có hành động tiếp theo rõ ràng), Error/Offline (có nút thử lại), và Pending (chống double-submit bằng DopAsyncButton / SmartCartButton).
  3. Chụp ảnh kiểm thử Desktop 1440px và Mobile 390px bằng Playwright để xác nhận không bị tràn ngang (horizontal overflow).
  ```
- **Tiêu chí nghiệm thu (Definition of Done):**
  - [ ] Không có thanh cuộn ngang ngoài ý muốn ở độ rộng `390px` và `360px`.
  - [ ] Mọi control tương tác trên mobile đạt kích thước chạm tối thiểu `44px` (`--btn-height-md`).
  - [ ] Chống double-submit hoạt động chuẩn trên nút thêm giỏ, lưu voucher, thanh toán và xác nhận đơn.
  - [ ] Trạng thái rỗng, lỗi mạng và đang tải hiển thị mạch lạc, thông báo lỗi tiếng Việt tự nhiên, không phô kỹ thuật.

---

### Bước 5: Tối ưu Performance & Nghiệm thu tổng thể

- **Mục tiêu & Ý nghĩa kỹ thuật:**
  Khóa chốt chất lượng trước khi merge lên `master`: đảm bảo giao diện đẹp không đánh đổi bằng tốc độ tải trang, kích thước bundle CSS/JS hay phá vỡ các nhánh V2/V3 song song của monorepo.
- **Skill / Công cụ sử dụng:**
  `vuejs-ai/skills` (`/vue-best-practices`), `/hallmark audit` (`sloplint --render`), `npm run lint:colors`, `npx vue-tsc --noEmit`, `npm run build`, và `/graphify --update`.
- **Câu lệnh Prompt mẫu (nghiệm thu toàn diện trước khi push):**
  ```text
  Thực hiện kiểm tra nghiệm thu Bước 5 cho các trang V1 vừa nâng cấp:
  1. Rà soát tối ưu performance: đảm bảo ảnh dưới màn hình đầu dùng `loading="lazy"` + kích thước `width`/`height` cố định (tránh CLS), route/modal nặng được lazy-load, không có watcher/computed dư thừa gây re-render liên tục.
  2. Chạy đầy đủ cổng an toàn:
     - `npx vue-tsc --noEmit` (trong apps/storefront)
     - `npm run lint:colors`
     - `npm run build -w @dopmart/storefront` (xác nhận build pass cả V1, V2, V3)
     - Chạy `/hallmark audit` (và `sloplint --render` nếu dev server đang chạy tại http://localhost:5173)
  3. Chạy `/graphify --update` để đồng bộ graphify-out/ rồi lập bảng báo cáo nghiệm thu Trước / Sau.
  ```
- **Tiêu chí nghiệm thu (Definition of Done):**
  - [ ] `npx vue-tsc --noEmit` đạt **0 lỗi**.
  - [ ] `npm run lint:colors` đạt **0 vi phạm** mã màu cứng.
  - [ ] `npm run build -w @dopmart/storefront` build thành công cả 3 bản **V1, V2, V3** không tăng bất thường kích thước bundle.
  - [ ] `/hallmark audit` / kiểm tra trực quan đạt yêu cầu; `graphify-out/` đã được cập nhật đồng bộ.

---

## 3. Bảng tra cứu lỗi thường gặp & Cách xử lý nhanh

| Lỗi thường gặp khi AI sửa code | Nguyên nhân gốc | Cách xử lý nhanh |
| --- | --- | --- |
| **Lọt class Tailwind (`flex`, `gap-4`, `text-sm`, `bg-white`) vào `.vue`** | AI tham khảo từ 21st MCP hoặc thói quen mặc định React/Tailwind. | Nhắc AI tuân thủ mục *Strict Pure CSS* trong `AGENTS.md`; chuyển toàn bộ sang class ngữ nghĩa trong `<style scoped>` dùng biến `--space-*`, `--bg-*`, `--text-*`. |
| **Lỗi CI `npm run lint:colors` báo mã màu hex cứng** | AI viết trực tiếp `#FFFFFF`, `#C24234`, `rgba(...)` trong CSS/Vue thay vì token. | Thay bằng semantic token trong `apps/storefront/src/assets/styles/design-tokens.css` (hoặc `color-mix(in srgb, var(--...) X%, transparent)`). |
| **Mất nền, vỡ bố cục hoặc hỏng nhánh V2/V3** | Sửa selector global không có scope V1 hoặc ghi đè thứ tự cascade trong `main.css`. | Giữ nguyên thứ tự import trong `apps/storefront/src/assets/styles/main.css` (được bảo vệ bởi `v1StyleCascade.test.ts`); luôn chạy `npm run build -w @dopmart/storefront` để kiểm tra cả V1/V2/V3. |
| **Redesign làm mất sự kiện click, v-model hoặc gọi sai API** | AI viết lại toàn bộ `<template>` từ đầu và bỏ quên directive (`@submit.prevent`, `:disabled`, `v-if`, slot). | Luôn dùng `/hallmark redesign` kèm ràng buộc bảo toàn 100% `props`, `emits`, `v-model` và kiểm tra diff bằng `git diff` + `npx vue-tsc --noEmit`. |
| **Mất vòng focus bàn phím hoặc nút bấm vô tình submit form** | AI thêm `outline: none` hoặc viết `<button>` thiếu `type="button"` trong `<form>`. | Thay bằng `:focus-visible { outline: var(--focus-outline); outline-offset: 2px; }` và bắt buộc ghi rõ `type="button"` hoặc `type="submit"` cho mọi `<button>`. |
| **Lỗi `puppeteer-core` không tìm thấy khi chạy kiểm thử visual** | Dự án hiện dùng `playwright` làm engine mặc định, chưa cài `puppeteer-core`. | Dùng `playwright` sẵn có trong `apps/storefront`, hoặc cài bổ sung bằng `npm i -D puppeteer-core` nếu script riêng yêu cầu. |
| **Pre-commit hook chặn commit vì Graphify chưa đồng bộ** | Hook `.husky/pre-commit` chạy `npm run graphify:sync-check` phát hiện file `src/` mới sửa. | Chạy `/graphify --update`, sau đó `git add graphify-out/` rồi commit lại bình thường. |
