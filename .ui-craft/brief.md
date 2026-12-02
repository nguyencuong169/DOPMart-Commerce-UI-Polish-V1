# Design Brief

<!-- Always-loaded by the ui-craft skill. Keep this concise — it anchors every design decision. -->

## 1. Product identity

DOP Mart là cửa hàng trực tuyến bán đồ ăn vặt, snack và đồ uống văn phòng (bánh kẹo, bim bim, trà, cà phê, nước ngọt…) giúp nhân viên văn phòng mua đồ nhanh chỉ trong 2 phút — slogan "Small money · Big Happy" và "Ở nhà có vợ - ở công ty có DOP".

- **Brand:** DOP Mart — mini-mart văn phòng, định vị "tiền nhỏ, hạnh phúc lớn" với motto "Ở nhà có vợ - ở công ty có DOP".
- **Accent color:** coral #FF5B57 (primary CTAs, active states, combo cards); yellow #FFC531 (secondary accent); pantry-green #1E6F5C (success/status).
- **Neutral ramp:** warm gray-beige scale from gray-50 (#F7F5F0) canvas to gray-900 (#12110D) text — never pure black/white.
- **Typography:** body = Inter; display/heading = Be Vietnam Pro (Vietnamese-friendly). Sentence case by default; ALL CAPS reserved for 11-13px category kickers only (e.g. "DOP NEW").
- **Stack:** Vue 3 + Vite + plain CSS (CSS custom properties as design tokens), no Tailwind, no CSS-in-JS.
- **Signature detail:** cutout header, product-forward 3D/nổi bật artwork, corner arc + red combo cards, shelf sparkle icons.

## 2. Audience

Vietnamese office workers in IT outsourcing companies. Context: lunch break / snack craving during work hours. Device: primarily laptop/desktop, secondary mobile. Session length: ~2 minutes. Language: Vietnamese (copy in vi). Frequency: repeat orders expected.

## 3. Design intent

Product-first e-commerce UI: every surface exists to make products the star (model-like 3D presentation, not flat images). Editorial 2-column hero, category bar under hero, promo carousel, three product shelves (DOP NEW / DOP BEST SELLER / DOP COMBO), live search, load-error banner with retry. Tone is confident but approachable; design must feel distinct from generic Vietnamese e-commerce templates — no uniform 3-column icon grids, no purple/cyan gradients, no emoji-as-icons.

Principles (in conflict-resolution order):

1. **Sản phẩm là ngôi sao.** Mọi quyết định giao diện phục vụ việc làm nổi bật sản phẩm trước hết. (Overrides layout convenience.)
2. **Độc đáo trước sự phổ biến.** Không được theo khuôn mẫu web bán hàng thông thường; mỗi màn hình phải tạo dấu ấn riêng.
3. **Brand luôn được tôn vinh.** Banner làm nổi bật DOP Mart + slogan; header dạng cutout; typography riêng biệt (Be Vietnam Pro).
4. **Responsive mượt mà mọi thiết bị.** Desktop, tablet, mobile mượt mà tương đương, không hy sinh trải nghiệm trên bất kỳ thiết bị nào.
5. **Kiến trúc dễ mở rộng AI.** Giao diện thiết kế để tích hợp tính năng AI sâu sau này mà không làm lại từ đầu.

Success metric: người dùng thêm sản phẩm vào giỏ và hoàn tất đặt hàng; quay lại đặt hàng nhiều lần; dùng tính năng khám phá theo mood/thời tiết/thèm ăn.

## 4. Voice

Clear, direct, confident Vietnamese — casual but not slangy. Short CTAs with specific verbs ("Xem tất cả →", "Thêm vào giỏ", "Thử lại"). Sentence case; no em-dash flood; no generic "Learn more". Error/empty copy tells the user what happened and what to do next (cause + recovery action). Reading level stays accessible for a workplace snack run.

## 5. Constraints

- No Tailwind / no CSS-in-JS — plain CSS + CSS custom properties only.
- No multi-store / multi-branch expansion.
- No full social network (only "đăng giao vặt" light social feature).
- No complex checkout flow — purchase must complete in ~2 minutes.
- No emoji as feature icons; no purple/cyan gradients; no bounce/elastic easing; no uniform border-radius on everything.
- Accent budget: one accent color, ≤5 placements above the fold.
- Honor `prefers-reduced-motion`; entrance/exit ≤400ms, exit ~75% of enter duration.
- Dark mode supported via `[data-theme="dark"]` (near-black surfaces, not #000).

## 6. Learned constraints (optional, append-only)

Chưa có. (Corrections made during builds are recorded here, dated, with the *why* so they generalize. Learned constraints override skill defaults but never the a11y/correctness floor.)

## 7. a11y / correctness floor (non-negotiable; overrides any principle)

- Skip link present and keyboard-reachable.
- Focus-visible ring on all interactive elements (3px accent ring + offset).
- Error banner uses `role="alert"`, `aria-live="assertive"`, with a retry action.
- All interactive controls ≥44px touch target.
- tabular-nums on all prices; `text-wrap: balance` on headings.
- Images have `user-drag: none` inside interactive containers; `aria-hidden` decorative SVGs, `focusable="false"`.
- Color never the only signal for status/errors.
- APCA-aware contrast on text over colored surfaces.
