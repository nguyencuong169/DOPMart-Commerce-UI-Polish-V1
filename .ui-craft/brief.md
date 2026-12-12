# Brief — DOP Mart Admin

## 1. Product purpose
Hệ thống quản trị quầy POS giúp quản trị viên điều phối hóa đơn bán lẻ, duyệt nhanh đơn giao và xem/in biên lai giấy nhiệt 80mm ngay tại trạm POS với tinh thần "Small Money, Big Happy".

## 2. Primary user
Quản trị viên ca trực / thu ngân trưởng vận hành trực tiếp tại quầy tiện lợi & ăn vặt trên cả màn hình desktop lẫn thiết bị di động.

## 3. Principles
- **Ưu tiên tốc độ xử lý ca trực:** Lọc nhanh theo trạng thái, kênh bán, tìm kiếm tức thì bằng phím `/` và duyệt nhanh đơn chờ chỉ trong vài thao tác.
- **Ngôn ngữ biên lai giấy nhiệt 80mm nhất quán:** Mọi hóa đơn đều có thể mở dưới dạng phiếu thanh toán 80mm kèm tem dấu trạng thái trực quan.
- **Tối giản nhiễu, giữ độ tương phản cao:** Nền tối kết hợp viền nét đứt + cạnh nhấn giúp nhận diện nhanh trạng thái xử lý mà không làm rối mắt.
- **Thích ứng liền mạch Desktop & Mobile:** Thu gọn/mở rộng sidebar linh hoạt trên desktop và chuyển sang thẻ hóa đơn + Bottom Sheet + Bottom Nav trên mobile.

## 4. Success metric
- Lọc và duyệt các đơn chờ duyệt trong vài giây mà không cần rời khỏi màn hình quản lý đơn.
- Tìm đúng mã hóa đơn, khách hàng hoặc sản phẩm ngay lập tức bằng thanh tìm kiếm hoặc phím `/`.
- Mở xem trạng thái bill và kích hoạt in biên lai 80mm (hoặc tạo đơn POS mới) chính xác, không lỗi bố cục trên cả desktop và mobile.

## 5. Out of scope
- Không xử lý thanh toán cổng ngân hàng/ví điện tử thật hay tích hợp phần cứng máy in nhiệt vật lý trực tiếp từ trình duyệt.
- Không quản lý chi tiết tồn kho SKU, công thức/hạn mức khuyến mãi hay báo cáo tài chính chuyên sâu (đã tách riêng ở các phân hệ Sản phẩm, Khuyến mãi, Báo cáo).
- Không phân quyền chỉnh sửa hệ thống cấp cao, cấu hình máy chủ hoặc quản lý nhân sự đa chi nhánh trong giao diện quản lý đơn này.


## Shared Admin page spacing (2026-12-07)
- AdminShell `.pos-content` is the single owner of the page's outer gutters.
- Direct page roots using `.pos-workspace` must not add a second outer padding layer; normalize them with `.pos-route-frame > .pos-workspace { padding: 0; }`.
- Keep a consistent 16px vertical rhythm between sections (14px tablet, 12px narrow mobile). Internal card/table padding remains owned by the component.
- Reports, Categories, Inventory, and Combos use this single-gutter rule. Avoid adding page-specific horizontal margins or padding unless a documented layout requires it.
- Data tables scroll inside their own table/list region; the browser document must not become the scroll container.


## AdminShell action and period controls
- HTML files under `apps/admin/design-system` are the visual source of truth; reuse their button styles, not new page-specific variants.
- Register page-level actions through `provideHeaderActions` in the upper-right AdminShell, on the search row at desktop widths. Keep reset, refresh, bulk import and create actions out of product filter toolbars. Keep contextual row, modal and empty-state actions local.
- Ordinary header buttons follow `.pos-btn` from `products/dop_mart_design_system_products.html`; primary actions follow `.pos-btn--primary`. Chips are reserved for actual filter choices.
- Period selectors follow `.pos-period-group`, `.pos-period-btn` and `.active` from `customer/customer.html`: one dashed container, mono labels, neon selected state. Use Hôm nay / 7 ngày / Tháng này and preserve existing filtering logic. Do not add date filters to screens without meaningful date data.
- At narrow widths allow wrapping and 44px touch targets; never clip search or actions. Verify loading/disabled states and avoid duplicate page-level controls.

## Mandatory engineering contract — Admin (2026-12-07)

These rules apply to every new feature, bug fix, refactor, UI change and business-logic change affecting Admin, including related API, database and shared code. MUST read this document before implementation. MUST NOT introduce a divergent design or behavior silently. Explicit product requirements take precedence; document approved exceptions here.

### 1. Source of truth and reuse
- Inspect the current AdminShell, existing common components under `apps/admin/src/components/common`, shared styles/tokens, and the corresponding HTML template under `apps/admin/design-system` before editing.
- HTML templates define visual intent; existing common components define reusable implementation and interaction contracts. If they conflict, reconcile in the shared layer after checking affected screens; do not copy CSS into each page.
- Preserve existing POS visual language, typography, spacing, borders, icon sizes, semantic colors and responsive breakpoints. No arbitrary hex colors, new fonts, duplicate components or page-specific overrides without a documented reason.
- Use existing semantic tokens: primary/neon for main actions and success where appropriate, amber for warnings/pending, coral for destructive/error, sky for informational states, neutral/ghost for secondary actions. Match actual template/component variants; do not invent variant names.

### 2. Confirmation dialogs and feedback
- MUST reuse `PosModalSheet.vue` and the existing logout confirmation in `AdminShell.vue` as the canonical interaction and visual reference. Inspect actual props, slots, emits, focus and stacking behavior before integration.
- NEVER use native `window.confirm`, `window.alert`, `window.prompt` or custom duplicate confirmation markup for Admin actions.
- Confirm destructive or irreversible actions (delete/archive, cancel, sensitive state transitions, bulk mutations) with clear Vietnamese title, consequence, cancel and confirm actions. Use existing destructive tone where supported.
- Cancel, close, Escape and backdrop dismissal must not mutate data. Confirmation runs once; prevent double submissions, keep pending state visible, report API errors, and only show success after the server confirms. Restore focus after closing.
- Reuse existing toast, error, skeleton, empty-state and loading components. Do not replace a useful inline validation message with a generic toast.

### 3. Buttons, forms and layout
- Reuse `PosActGroup`, existing `.pos-btn` variants, `PosSelect`, common modal/form controls and shared tokens as applicable. Match the Combos form for input height, padding, border, focus, disabled/read-only and error styling; verify against the corresponding HTML.
- Page actions belong in AdminShell via `provideHeaderActions`; row actions remain in rows, form actions in form footers. Primary create/save, secondary cancel/reset and destructive delete must be visually distinct and consistent.
- Use existing period control style and Vietnamese labels; only add filters with meaningful data. Keep Dashboard recent orders as latest 10 by creation time, no status tabs; link to Orders for full management.
- One outer gutter owner (AdminShell). Tables and long lists scroll inside their cards; headers remain visible where appropriate. No clipped content or unintended document horizontal scroll. On mobile use existing card/bottom-sheet patterns, wrap actions, and maintain at least 44px touch targets.
- Use actual product artwork with fallback, accessible labels, keyboard focus, and adequate contrast. Never encode status solely by color.

### 4. Business logic and data integrity
- Trace UI -> store -> API -> database before changing behavior. Preserve API contracts, permissions, validation, transaction boundaries, audit history and existing workflows unless explicitly changing them.
- Remote mode uses server data as source of truth; do not silently substitute mock data. Keep loading, empty, failure and success distinct.
- Create/edit/delete must have explicit modes and correct IDs; create starts clean, edit loads selected record, cancel discards draft. Soft archive must not erase history. Inventory adjustments must use audited stock movements; initial stock and target must be validated, and progress/KPI/filter calculations must share the same definition.
- Validate both client and server; protect against duplicate submission, stale responses and race conditions. Persist changes and refresh affected views only after successful mutation. Do not report success for failed API requests.
- Any schema change requires a committed migration, regenerated client and migration verification on disposable data. Never reset production data.
- Deployment URLs must derive from configured environment or actual browser origin as appropriate; no hardcoded localhost in user-facing production links.

### 5. Mandatory acceptance gate
Before marking work complete:
1. Read this file and relevant HTML/common component implementations; inspect latest target branch.
2. Review diff for unrelated changes, broken template expressions, imports, types, event handlers, duplicate CSS and regressions.
3. Run affected workspace typecheck/build and relevant unit/integration tests using actual package scripts. For UI changes verify desktop, tablet and mobile (including 375px), keyboard/focus, scroll, loading, empty, error, success, and confirmation cancel/confirm. For CRUD verify create/edit/archive and reload; for API/schema changes verify migration and authorization.
4. Record test commands/results, files changed, assumptions, migration/deploy needs and known limitations in handoff. If a test cannot run, explicitly mark it NOT RUN and explain why; never claim visual/runtime verification based on source review alone.
5. Do not merge or deploy an unverified change as production-ready. If explicitly asked to commit unverified work, disclose blockers and remaining checks.
6. Update this document when an approved shared pattern or business invariant changes; keep relevant design-system Markdown in sync. Do not weaken the rules to make a change pass.

## Storefront design system — selects, navigation and merchandise
- Use DopSelect.vue (Reka UI) for all Storefront single-choice fields. Style both the trigger and the portalled listbox in apps/storefront/src/assets/styles/components/storefront-controls.css. Do not use an OS picker for catalog filters. Reuse semantic tokens for hover, highlighted, checked, disabled and focus states.
- Trigger: 44px height, 10px radius, paper surface, 14px text (16px on phones). Popup: paper surface, rounded corners, shadow, checkmark, readable wrapping and scroll within the viewport. Verify the OPEN list, selection, Escape, keyboard and touch at desktop and mobile widths. Keep the header search focus boundary neutral and visible.
- Reserve a row above product artwork for the wishlist and badge. Truncate card titles to one line with full name in the link and title. Sidebar groups have a distinct heading and subtle selection. Reserve filled action buttons for adding to cart.
- Give each select an accessible name. Show a short field label whenever the selected value alone is ambiguous (especially “Tất cả”). Use a single label rhythm for filters and sorting. Keep the result range once, left of pagination, wrapping on narrow screens.
- Desktop header actions and product-card cart buttons are 44px icon controls with accessible names. Use ink on light surfaces and paper on campaign surfaces. Use action text on hover and an explicit current state. Preserve quantity and success feedback.
- Sale, new and featured badges share shape, weight and height. Use action, success and warning fills respectively, with explicit text. Preserve sale > new > featured priority.

## Mandatory Storefront color contract
- Sources of truth: `apps/storefront/src/assets/styles/tokens/design-tokens.css` and existing commerce override tokens (including commerce-v27, v228 and v235). Commerce actions use `--commerce-action`, `--commerce-action-hover`, `--commerce-focus`; neutral, paper, canvas and disabled roles use existing commerce tokens. Do not introduce a parallel palette.
- Primary default uses action, hover/pressed uses action-hover, focus-visible uses focus, disabled uses disabled-bg/disabled-ink. Secondary uses existing neutral/paper and action/line roles. Selected states must be distinct and accessible; preserve success/busy states. Status colors are semantic only. Check text contrast, icons, borders, forms, dialogs and toasts at all states.
- No new raw hex or functional color literals in Storefront source. Use existing tokens, currentColor, transparent or token-based color-mix. Palette changes require explicit approval and reviewed guard changes. Preserve existing campaign/product image assets; do not recolor them as UI controls.
- CI compares raw color occurrence counts per changed source file against the base revision using `qa/storefront-color-tokens.mjs`. Existing legacy literals are grandfathered, not certified; migrate them progressively. The guard runs self-tests before the diff check. It reports files and color values, not exact source lines. Named colors, dynamically constructed values and same-count relocations are not comprehensively detected. The lexical check is not a full CSS parser or computed-style audit. Verify actual rendered states on mobile and desktop before claiming full compliance.


## Admin shared button and confirmation contract (2026-12-07)
- `PosButton.vue` and global Admin button rules in `receipt-base.css` are the canonical source for primary, secondary/ghost, warning (amber), destructive (coral), and informational (sky) actions.
- Use one primary action per decision area. Primary is solid neon; secondary is neutral/ghost with dashed border; warning is amber; destructive is coral; informational is sky. Never map amber to coral or use success green for destructive actions.
- `PosActGroup`, `PosDataTable`, AdminShell header actions and modal footers consume the same global tokens/states. Do not add component-scoped duplicate `.act-btn` or `.pos-btn` styling. Legacy aliases `act-btn--go`, `act-btn--danger` and `pos-btn--neon` remain supported for compatibility and map to primary/destructive semantics.
- Standard desktop button height is 36px; compact row actions are at least 30px; mobile touch actions are at least 44px. All variants share focus-visible, active, disabled and hover behavior.
- All Admin confirmations use `PosModalSheet.vue`: neutral cancel, tone-matched confirm, clear consequence text, pending/disabled state, Escape/backdrop cancellation without mutation, focus trap and focus restoration. Destructive confirmations use coral; caution confirmations use amber; normal save/continue uses primary.
- Do not create page-specific button palettes or duplicate modal implementations. Document any justified exception while keeping semantic colors and interaction states consistent.


### Admin button audit addendum (2026-12-07)
- Every actionable Admin button must use `pos-btn` for normal/form/modal actions or `act-btn` for compact table/row actions. Never leave a native unclassified `<button>` or use legacy generic classes such as `.primary`.
- Specialized controls (filter tabs, period selectors, chips, navigation, pagination and icon-only close/remove controls) may retain their semantic component class, but must have a visible keyboard focus, disabled state and adequate hit area. Target at least 44px on mobile.
- Pagination arrows use the shared compact action style. Period selectors and mini filter tabs use the shared global styles in `receipt-base.css`; do not redefine them in page-scoped CSS.
- Keep destructive actions coral, warning actions amber, normal progression primary/neon, and cancel/back/secondary actions neutral. Confirm dialogs continue to use `useConfirmDialog` + `PosModalSheet`, not browser-native dialogs.

### Admin action-state and drawer audit addendum (2026-12-07)
- Shared `PosButton`, `PosActGroup` and `PosDataTable` actions support explicit disabled/loading states; loading prevents repeat activation and exposes `aria-busy`. Use the loading state for asynchronous mutations instead of changing labels alone.
- Row actions may use boolean or row-derived `disabled` / `loading` states. Keep action visibility (`condition`) separate from permission/availability (`disabled`).
- `PosRightDrawer` is a detail/edit panel, not a confirmation-dialog substitute. Its footer follows the shared neutral cancel + tone-matched confirm pattern; while busy, close/cancel/confirm controls are disabled. Clicking inside the panel must not dismiss it; Escape/backdrop close without confirming, and keyboard focus stays within the panel and returns to the trigger.
- Destructive or irreversible decisions still use `useConfirmDialog` + `PosModalSheet`; do not promote drawer footer buttons into a second confirmation pattern.

### Admin shared component polish (2026-12-08)
- Inventory adjustments and stock receipts must trim required text, validate integer quantities/costs and safe totals, and lock all editable controls while a mutation is pending. Separate a successful stock mutation from a later refresh failure so users are never prompted to repeat an already-applied adjustment.
- Combo editor inputs and panel actions remain disabled while saving; its footer submit action must retain the explicit `form="combo-create-form"` association when rendered outside the form.

- CRUD forms must reject blank/whitespace-only required values and show field/form feedback without silently substituting demo customer data. Disable editable controls and close actions during pending saves; use `PosButton` loading/disabled states for primary form actions.
- Promotion numeric fields must distinguish a deliberate `0` from an empty or invalid value. Validate safe integers and business bounds before submitting; never use truthy fallback (`||`) for numeric form values.

- Form controls share one Admin contract in `legacy-override.css`: 40px desktop / 44px mobile minimum height, consistent border/radius/padding, visible focus ring, explicit invalid, disabled and read-only states, and reduced-motion handling. Keep login/auth styles isolated from the Admin workspace.
- `PosSelect` supports `id`, `name`, `required`, `disabled` and `invalid` props with matching accessible attributes; use it for shared select UI rather than adding page-specific select chrome.

- `PosButton.vue` is the single button implementation used by confirmation and detail-drawer default footers. Keep semantic tones (`primary/neon`, `amber`, `coral`, `sky`, `ghost`) and explicit `disabled` / `loading` states; do not add parallel button variants.
- Shared loading indicators for `.pos-btn__loading` and `.act-btn__loading` live in `receipt-base.css`. `PosActGroup` and `PosDataTable` consume the same global spinner styling; component-scoped duplicate spinner rules are not allowed.
- Modal, drawer and right-panel roots expose `aria-busy` while a mutation is pending. Default confirm actions use `PosButton` so disabled/loading semantics stay consistent.
- `PosSkeleton` announces loading through a polite status region. `PosStatusTag` honors both supported compact-size props (`size="sm"` and legacy `small`).

### Admin overlay and action consistency audit (2026-12-07)
- `PosRightPanel`, `PosRightDrawer` and `PosModalSheet` are modal interaction surfaces: provide a visible-heading accessible name, `aria-modal`, Escape/backdrop dismissal where appropriate, focus containment, and focus restoration. Use `PosRightPanel` for the established page detail/edit panels; use `PosModalSheet` for short confirmations and focused forms. Do not create one-off overlay behavior in pages.
- `PosRightPanel` footer actions must follow the same hierarchy as modal footers: neutral/ghost for close or cancel, semantic primary/tone action for commit. Keep the footer wrapping on narrow screens and the body independently scrollable.
- Action tone `ghost` is supported by both shared button families; it must remain visually neutral rather than inheriting primary styling. Keep `primary/neon`, `amber`, `coral/danger`, and `sky` semantics consistent.
- Do not ship visible action controls with empty handlers. If an action is not implemented, remove it or clearly present it as unavailable; never label a no-op control as a working action.


### Admin print and inventory interaction (2026-12-07)
- A control labeled “In” or “Print” must invoke the browser print flow for the actual printable artifact; closing a drawer or showing a success toast is not printing. For 80mm receipts, isolate the receipt in print media and hide application chrome, drawer controls and unrelated content.
- Inventory mutation forms must prevent duplicate submissions, expose a pending state, disable editable controls while saving, and keep history/refresh controls available with an explicit loading state. Refresh history only after a successful audited stock movement; do not hide the history section while it is loading.

- Content rendered with Vue `v-html` does not compile Vue directives such as `@click`; use real Vue template controls or explicit event delegation with stable `data-action` attributes. Never assume event directives embedded in HTML strings are interactive.


### Combo management parity and validation (2026-12-07)
- Desktop table actions and mobile combo-card actions must expose the same available operations (detail, edit, enable/pause, delete). While a mutation is pending, disable all row actions to prevent duplicate requests.
- Mobile action groups must wrap within the card width; metadata should occupy its own row and action buttons should use a two-column layout without horizontal overflow.
- Combo edit APIs must validate the effective date range after merging partial updates with persisted dates. Validate edited names/descriptions at the API boundary and normalize names before persistence.


### Promotion data integrity and KPI accuracy (2026-12-07)
- KPI cards must use the domain metric they claim to represent. Do not substitute inventory counts/value for promotion revenue, combo counts, or realized discount totals. If reliable transaction aggregates are unavailable, show truthful counts from persisted promotion/combo records instead of estimating financial values.
- Keep API values separate from display formatting. Date strings formatted for locale display must never be sent back in mutation payloads; status toggles and edits should use the persisted ISO timestamps from the source record.


### Cost accounting and stock receipt concurrency (2026-12-07)
- Combo margin must use the product's persisted average cost only when `costKnown=true`. Never substitute retail price for cost; if any component cost is unknown, show margin as unavailable rather than a fabricated estimate.
- Stock receipt confirmation updates both inventory quantity and weighted-average cost. Serialize confirmations so concurrent receipts cannot overwrite one another; on a serialization conflict, ask the operator to refresh and retry.
- Do not display voucher usage, quota progress, realized savings, or other financial aggregates unless the backend persists enough transaction data to calculate them. Use an explicit “not recorded” state instead of placeholder zeroes or mixed-unit totals.
- Admin combo availability counts must use the server-resolved availability reason (date range, daily hours, stock and quantity limit), not only the persisted `status` / `isActive` flags.


## Inventory and order KPI integrity
- Cancelling an order restores stock at each order line's `unitCostAtSale`; recompute the product weighted-average cost from current stock plus returned quantities when both costs are known. If any returned line cost is unknown, or current non-empty stock already has unknown cost, keep `costKnown=false`. Aggregate returns per SKU into one audited stock movement.
- Weighted-average inventory cost must use exact integer arithmetic for quantity × unit-cost products; JavaScript floating-point multiplication can lose precision near the database `Int` limits. Round the positive weighted average to the nearest VND using half-up rounding.
- Dashboard low-stock counts, replenishment lists, progress meters, and target quantities must use each product's persisted `target` (with the store's existing fallback), never a global hard-coded threshold.
- Order-list monetary totals must exclude cancelled orders and must not display fabricated growth rates or payment-channel splits when those metrics are not persisted and calculated from source data.


## Revenue and gross-profit metric definitions
- Dashboard completed-order revenue is the persisted order total for completed orders: after voucher discount and including the shipping fee. Label it as customer-paid amount, not merchandise sales or net revenue.
- Dashboard gross profit before voucher is calculated from order-item sale-price allocations minus `unitCostAtSale`; it excludes voucher effects and shipping income/cost. Label those exclusions explicitly and show no gross-profit value if any completed line has unknown cost.
- The Dashboard revenue KPI must open the order list for reconciliation; `/reports` currently presents inventory valuation, not a sales report.

### Seed inventory and ledger consistency
- The repeatable API seed must create opening inventory and its opening StockMovement only when an Inventory row is first created. Re-running seed must never overwrite live/test stock balances while retaining historical orders and movements.
- Any retained one-off product/inventory setup script must create the product, opening Inventory row and matching positive StockMovement in one transaction; no direct inventory write may bypass the ledger.
- Seed orders that deduct stock must validate every line before creating the order, then update balances and create matching StockMovement rows in the same transaction. Insufficient stock must abort the seed transaction rather than leave an order without its stock deduction.

- Order fulfillment acceptance coverage must verify that checkout deducts stock once, transitions through confirmed/shipping/completed do not mutate stock, and cancellation attempts from shipping/completed are rejected without restoring stock.

### Managed combo stock and validation invariants
- Managed combos are offers over physical product SKUs, never independent inventory balances. Checkout and group checkout must aggregate component demand across standalone items and every selected combo before any stock deduction.
- A combo order stores component OrderItems and an OrderCombo snapshot. Cancellation restores the stored component quantities and combo sold quota exactly once, independent of later combo edits.
- Legacy `/combos` and admin `/admin/combos` write endpoints must enforce equivalent validation for status, discount, dates, names, and item composition; partial date updates must preserve a valid effective date range.

### Voucher and order financial snapshots
- Quote responses expose total discount plus separate merchandise and shipping discounts. Storefront must render each reduction in its matching summary row; shipping vouchers must not appear as merchandise coupon savings.
- Every newly created order stores voucher code, kind, configured value and split discount amounts as immutable checkout-time snapshots. Historical orders predating this migration retain a legacy fallback classification only; original voucher identity/type cannot be reconstructed reliably.
- Keep Order.discount equal to merchandiseDiscount + shippingDiscount. Quote, normal checkout and group checkout use the same server-side calculation and persist the same snapshot.

### Combo SKU revenue allocation and gross profit
- When every combo component has an explicit discount percentage, allocate the persisted combo sale price across components in proportion to their discounted component totals; otherwise allocate by retail component totals. Use exact integer arithmetic and assign the final rounding remainder to the last component so saved OrderItem line totals equal the combo price exactly.
- The combo admin preview and checkout OrderItems must use the same allocation rule. Updating a combo price while explicit component discounts are stored must preserve the exact sum of those discounted component totals; reject inconsistent edits.
- `unitCostAtSale` is captured from each component SKU at checkout and is the cost basis for completed-order gross-profit reporting; combo edits and later product price changes must not rewrite historical order line amounts.

### Remaining Admin screens review addendum (2026-12-08)
- Product CSV import must use the same numeric rules as the single-product form: a deliberate zero is not an empty value. Preview validation, warning counts, per-row failures and final import totals must remain distinct; partial failures must never be reported as a fully successful import.
- Category create/edit forms normalize IDs and required text before sending; validate slug format, name length and safe-integer sort order. Disable row actions and editable controls while a category mutation is pending. A category with linked products must remain protected both in the UI and at the API boundary.
- Banner management validates internal asset paths and internal navigation links, previews the selected image, and keeps the editor available when preview validation fails. A successful save followed by a failed list refresh must be reported as “saved, refresh failed”, not as a failed save. Do not silently replace an unsaved banner draft.
- Order receipts must reflect the actual order status. Never label pending, confirmed or shipping orders as paid/completed; remove hardcoded operator names, POS terminal identifiers and store addresses unless sourced from persisted configuration.
- Dashboard period requests must be sequenced so a slower response for an older period cannot overwrite the latest selected period. Errors from stale requests must not replace the current period's result.
- For all reviewed Admin screens, distinguish initial loading, mutation pending, empty data, API failure and successful mutation followed by refresh failure. UI copy must describe the real operation and persisted data, not imply unsupported capabilities.
- Product create/update, archive and stock-adjust APIs are successful mutations independently of the subsequent catalog refresh. Store methods return an explicit `refreshFailed` result; pages must report “saved/updated, refresh failed” and must not invite users to repeat an already-applied mutation.
- CSV import parses quoted fields including embedded line breaks, rejects unclosed quoted fields and oversized files, and disables file/template/close controls while importing. A zero product price remains valid when explicitly supplied.
- Category and banner save/delete flows must likewise separate mutation success from a failed follow-up list refresh; do not show a mutation-failed message after the server has already committed the change.
- Dashboard low-stock alerts must navigate to inventory or stock-receipt workflows, not order management. KPI labels must describe the full counted population (including out-of-stock SKUs where included), and revenue KPI tags must not be labeled as catalog metrics.
- Order slips identify the order ID and current order status; avoid invoice/payment wording when the underlying record is only an order or is not completed.
