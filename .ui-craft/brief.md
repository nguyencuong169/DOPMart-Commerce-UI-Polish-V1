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
- Register actions through `provideHeaderActions`. Data-view controls (search, sort, reset, refresh and periods) stay with the dataset; exports stay with the report/filter scope. Use a `ModuleAction` for independent tasks (create or bulk import): render it under the active module in the expanded desktop sidebar, or in the shared Tác vụ sheet on mobile and the compact sidebar rail. Never show an empty task menu or duplicate these actions in the data toolbar. Keep contextual row, modal and empty-state actions local.
- Keep stable accessible navigation names when the sidebar displays only icons. When a layout change closes an open task picker, move keyboard focus to its visible launcher, matching submenu action or current module; never close or move focus out of an editor already launched. A regular drawer preserves its draft across resize; only an anchored header popover may close when its layout changes. When closing a task editor after resize, restore focus to the equivalent visible launcher if the original was replaced. For row actions, pair the desktop and mobile controls by record ID and action. Restore to that exact visible control; if the record is no longer rendered, focus the list or page heading without changing the current filter or page.
- The mobile navigation drawer is inert while hidden. When open, it owns keyboard focus and makes the page under it inert; dismiss it back to the launcher, or focus the new page heading after choosing another route. Returning from a nested confirmation may restore focus to a control inside its still-open parent dialog, never behind an unrelated active dialog.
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
- Register module tasks and shell-level data controls via `provideHeaderActions`; row actions remain in rows and form actions in footers. Resume and reconciliation remain visible beside the relevant draft or pending alert, never hidden in Tác vụ. The task sheet must release focus before launching an editor and preserve route-owned permission, busy and confirmation rules. Primary create/save, secondary cancel/reset and destructive delete must be visually distinct and consistent.
- Use existing period control style and Vietnamese labels; only add filters with meaningful data. On Dashboard, preview the all-date actionable queue, ordered by pending → confirmed → shipping, oldest first within each status; show up to five rows on desktop and three on mobile. Link to Orders backlog for management; do not put order mutations or status tabs on Dashboard. Its Hôm nay / 7 ngày / Tháng này selector lives in the sales results panel and does not filter the operations or the fixed seven-day chart.
- One outer gutter owner (AdminShell). Tables and long lists scroll inside their cards; headers remain visible where appropriate. No clipped content or unintended document horizontal scroll. On mobile use existing card/bottom-sheet patterns, wrap actions, and maintain at least 44px touch targets.
- Use actual product artwork with fallback, accessible labels, keyboard focus, and adequate contrast. Never encode status solely by color.

### 4. Business logic and data integrity
- Trace UI -> store -> API -> database before changing behavior. Preserve API contracts, permissions, validation, transaction boundaries, audit history and existing workflows unless explicitly changing them.
- Remote mode uses server data as source of truth; do not silently substitute mock data. Keep loading, empty, failure and success distinct.
- Create/edit/delete must have explicit modes and correct IDs; create starts clean, edit loads selected record, cancel discards draft. Soft archive must not erase history. Inventory adjustments must use audited stock movements; initial stock and target must be validated, and progress/KPI/filter calculations must share the same definition.
- Validate both client and server; protect against duplicate submission, stale responses and race conditions. Persist changes and refresh affected views only after successful mutation. Do not report success for failed API requests.
- For the DOP Mart test database, maintain schema and all demo fixtures in `prisma/ddl.sql` and `prisma/dml.sql`, aligned with the ORM schema. Use `db:setup` as the single database bootstrap. Regenerate the client and verify `db:setup` on disposable data. Never reset production data.
- Deployment URLs must derive from configured environment or actual browser origin as appropriate; no hardcoded localhost in user-facing production links.

### 5. Mandatory acceptance gate
Before marking work complete:
1. Read this file and relevant HTML/common component implementations; inspect latest target branch.
2. Review diff for unrelated changes, broken template expressions, imports, types, event handlers, duplicate CSS and regressions.
3. Run affected workspace typecheck/build and relevant unit/integration tests using actual package scripts. For UI changes verify desktop, tablet and mobile (including 375px), keyboard/focus, scroll, loading, empty, error, success, and confirmation cancel/confirm. For CRUD verify create/edit/archive and reload; for API/schema changes verify the DDL/DML bootstrap, schema parity and authorization.
4. Record test commands/results, files changed, assumptions, migration/deploy needs and known limitations in handoff. If a test cannot run, explicitly mark it NOT RUN and explain why; never claim visual/runtime verification based on source review alone.
5. Do not merge or deploy an unverified change as production-ready. If explicitly asked to commit unverified work, disclose blockers and remaining checks.
6. Update this document when an approved shared pattern or business invariant changes; keep relevant design-system Markdown in sync. Do not weaken the rules to make a change pass.

## Mandatory Storefront color contract
- Sources of truth: `apps/storefront/src/assets/styles/tokens/design-tokens.css` and existing commerce override tokens (including commerce-v27, v228 and v235). Commerce actions use `--commerce-action`, `--commerce-action-hover`, `--commerce-focus`; neutral, paper, canvas and disabled roles use existing commerce tokens. Do not introduce a parallel palette.
- Primary default uses action, hover/pressed uses action-hover, focus-visible uses focus, disabled uses disabled-bg/disabled-ink. Secondary uses existing neutral/paper and action/line roles. Selected states must be distinct and accessible; preserve success/busy states. Status colors are semantic only. Check text contrast, icons, borders, forms, dialogs and toasts at all states.
- No new raw hex or functional color literals in Storefront source. Use existing tokens, currentColor, transparent or token-based color-mix. Palette changes require explicit approval and reviewed guard changes. Preserve existing campaign/product image assets; do not recolor them as UI controls.
- CI compares raw color occurrence counts per changed source file against the base revision using `qa/storefront-color-tokens.mjs`. Existing legacy literals are grandfathered, not certified; migrate them progressively. The guard runs self-tests before the diff check. It reports files and color values, not exact source lines. Named colors, dynamically constructed values and same-count relocations are not comprehensively detected. The lexical check is not a full CSS parser or computed-style audit. Verify actual rendered states on mobile and desktop before claiming full compliance.


- Storefront V3: pick accent text by ground through `--v2-accent-on-deep`, `--v2-accent-on-vivid` or `--v2-accent-on-paper`, keep labels at `--v2-stage-label-size` or larger, and reuse the stage radius/motion tokens. Rules and exceptions: `apps/storefront/src/design-v3/COLOR-STAGE.md` (Token rules), enforced by `apps/storefront/tests/stageDesignSystem.test.ts`.
- Storefront V3 product cards: take the paper from the pack's own printed colour at full strength (`data-v2-tone="pack"` with `stageTone()` from `design-v3/packTone.ts`), never from the card position; use equal-width lanes on dedicated combo lists and variable-width cards on mixed/editorial shelves; size every pack from `--v2-pack-unit` and `apps/product-photo-size.ts`; use the shared `--v2-pack-shadow` and `--v2-pack-floor`. Approved exception (requested by the owner on 2026-12-20): the card papers are computed from product photos at runtime, so they are not tokens. Interface colours still are. Details: COLOR-STAGE.md (Token rules). V3 cards share PackStageCard, with one continuous packaging-derived ground, optional audited artwork motif, and a sampled-colour or neutral fallback. Across V3, never add a second inner tile, floor ellipse, or drop-shadow over the product stage; list rows keep their own compact layout.
- Storefront V1 awning and authentication: preserve the original shared header and hero; the awning and shop illustration belong only in authentication. Login/register share stable dimensions and switch modes through a single plain text action beneath the primary CTA; no duplicate mode tabs. Inputs, labels, focus and CTA reuse the shared V1 rules. Use the original dark footer palette with compact desktop columns and a mobile disclosure; keep the dual-build V3 switch available on desktop and mobile, including existing checkout/cart guards. Direct /register and legacy /login?mode=register retain the same auth intent, validation and redirect contract. V3 and V43 keep their own styles.
- Storefront V1 product listing: one white surface encompasses the title, right-aligned category/sort/filter tools and grid. Collapse the category list to one menu when the tools no longer fit. Keep each facet in one place, show only active filter chips below the row, and retain visible keyboard focus. Apply only to listings that share these semantics, not editorial home, detail, checkout or other version styles.
- Storefront V1 empty basket: no checkout steps while there is nothing to pay for. The basket status comes first as one row (icon, title, one line, actions) built like the group-order row below it, whose button turns to an outline so shopping stays the only solid action. The row says loading or failed until the basket has really been read (`personalCartRead`); never call an unread basket empty.
- Storefront V1 photos and grids: a product stage shows the paper sweep (`commerce-photo-wait`) until its image carries `data-loaded`, and its floor shadow appears only under a loaded pack. V1 catalog pages hold 24 products (`PAGE_SIZE`); ordinary V1 shopping grids use five cards on a full desktop rail (viewport ≥1280px and usable rail ≥1000px), a shared 16px gap and common recommendation media height. Smaller rails retain responsive columns, product carousels use five wide slots, and dedicated combo geometry remains separate. Home shelves, DOP Deals included, preview whole rows and every shelf head uses the same "Xem tất cả" text link with an arrow, visible on phones. The combo grid's "Xem tất cả combo" cell stays as the row filler.
- V1 transparent-background retail bag photos: calibrate audited upright peanut/snack/rice-cracker bags by their visible longest edge, not transparent canvas size or net weight. Use one soft downward silhouette shadow for those decoded photos; replace, rather than stack with, the floor ellipse. Other pack shapes retain their own floor treatment. V3 and V43 keep their own shadows and layout.
- V1/V3/V43 combo cards: the real packshot is the hero. Draw one view of the authoritative pack per included quantity, through four visible slots with an honest +N beyond. Do not print the component list below the artwork; exact composition stays in product detail and accessibility. In V1 mixed shelves, combo and single-product cards use a matching photo-stage baseline and aligned purchase row. V1 and V3 card artwork uses two side-by-side packs, three in a triangle and four in a 2 × 2 grid, with full unoccluded photos; V3 retains packaging-derived colour panels; its dedicated combo lists use the same compact artwork height and standard-width lanes, while mixed and editorial shelves retain variable spans. V43 retains its native blue showcase, but uses a centered two-pack split, three-pack triangle and four-pack grid without overlapping or cropping; on narrow phones the combo catalog uses one wider lane. Display quantity is not purchase stock or an authoring rule.
- Storefront V1 office board (`ClassifiedFeed.vue`, gated by `v1Board`): a colleague wears one avatar tone (`authorTone`) everywhere: posts, comments, the reply box, stories and the leaderboard. One reaction button carries the top emoji and the total, a picker beside it offers the other three, and the comment total sits inside `Bình luận`; there is no separate counts row (V1 and V3). Hot flags come from `hotPostIds` (engagement of at least 4, one flag per five posts, three at most), and a #tag becomes a hot topic only after two posts use it. Count changes from polling stay silent; only the user's own reaction is announced, through one polite status line.
- Storefront V1 office board layout (editorial timeline): the board reads like a small tech magazine on `--commerce-canvas`. The page ground carries three aurora glows (`--commerce-action`, `--commerce-promo-gold`, `--commerce-status-info` mixed with transparent) at the top. They fade to plain ivory by 860px, or 520px under 1280px. From 1280px a faint 22px dot grid shows only in the band above the timeline, never behind the side columns, whose small text needs a plain ground. The board uses the shared `--commerce-page-gutter`, so its edge lines up with the other V1 pages; its content stops at 1440px and is centred beyond that. From 1280px the timeline column is a light paper panel over the ground. Headings, post titles, fact values, ranks and points use Source Serif 4 (600/700, self-hosted Vietnamese, Latin and Latin Extended subsets in `src/assets/fonts/source-serif-4`, OFL in `public/licenses`) through `--cf-serif`; everything else stays Be Vietnam Pro. Never fall back to Georgia: it breaks Vietnamese stacked marks. Posts are one continuous timeline divided by hairlines, never cards. An entry reads person and time, category, title, fact (a sale or budget in large action red), three folded lines of text, then one action row; the first photo is a square cover on the right with an honest `1/N`, and the photo viewer always shows whole images. From 768px the avatar sits in its own column, and a thread line joins it to open replies. Body text stops at 65ch. #tags are underlined red links, the category is a grey `#Chuyên mục` label, and post facts are one unboxed line directly under the title, above the body. `--commerce-action` is the only accent: links, the chosen reaction ring, Hot, the open channel mark and Đăng bài. Category colour is not used. Góc DOP sections are ruled, not boxed. From 1280px the board is a three-column workspace: the left column holds the title, views, search, the Góc DOP switch, Đăng bài and the channels (`#` name and a decorative `aria-hidden` count). It sticks under the header. The timeline sits between hairline column rules in the middle, Góc DOP is on the right, and closing Góc DOP gives its whole track to the timeline. Keep the DOM order (views, search, switch, Đăng bài, channels) so focus order matches what people see. Below 1280px the bar is a full-width ruled strip above the feed. The feed opens with the colleague's own composer prompt, and a zero comment total stays hidden. Góc DOP scrolls on its own under the header; on phones, where it sits below the feed, its hot topics open the feed as one scrolling strip (V1 and V3). Leaderboard tallies stay on one line with heart and comment icons. V1 board fields and the search pill use an ink focus ring, because `--commerce-focus` red looks like a field error. "Tất cả" is only selected when no #tag or colleague filter is on, and picking a filter brings its chip into view (V1 and V3). V3 is one column of cards.
- Storefront office board behaviour (V1 and V3, `ClassifiedPostActions.vue` and `utils/classified*.ts`): each post offers one next step, taken from its category and contact (`contactAction`: Nhắn Zalo, Gọi điện, Gửi email, or a reply such as Hỏi nhận); the author gets Sửa or Gia hạn 7 ngày. Copy link, who reacted, Báo cáo, Kết thúc and Xóa live in the ⋯ menu. A new post never assumes a chuyên mục. Its text is kept as a draft on the device per account for seven days (never photos), so closing it says `Lưu nháp và đóng`; leaving an edit with changes asks first. View, chuyên mục, #tag, colleague and search live in the address (`xem`, `muc`, `the`, `nguoi`, `tim`). Polling updates counts in place but never inserts posts above the reader: a pill offers `N bài mới`. On phones the title row is compact, the chuyên mục chips stick under the store header, and Đăng bài floats above the bottom navigation, shrinking to its icon once the page scrolls.
- Storefront design versions: V1 is the default, V2 is the approved stage design, V3 is the owner's review copy. Put new stage work in `design-v3/` and `assets/styles-v3/`, gate it in shared components with `__STOREFRONT_DESIGN__ === 'v3'`, and leave `design-v2/` and `styles-v2/` as they are on master. Class names and tokens keep the `v2-` prefix in both. See `docs/storefront-design-versions.md`.
- Storefront V3 motion: page entrances, scroll moves and press states live in `styles-v3/components/stage-page-motion-v3.css`, with stage duration tokens, inside `prefers-reduced-motion:no-preference`. Scroll moves change `translate` only, never opacity.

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

### Admin overlay and action consistency audit (2026-12-07)
- `PosRightPanel`, `PosRightDrawer` and `PosModalSheet` are modal interaction surfaces: provide a visible-heading accessible name, `aria-modal`, Escape/backdrop dismissal where appropriate, focus containment, and focus restoration. Use `PosRightPanel` for the established page detail/edit panels; use `PosModalSheet` for short confirmations and focused forms. Do not create one-off overlay behavior in pages.
- `PosRightPanel` footer actions must follow the same hierarchy as modal footers: neutral/ghost for close or cancel, semantic primary/tone action for commit. Keep the footer wrapping on narrow screens and the body independently scrollable.
- Action tone `ghost` is supported by both shared button families; it must remain visually neutral rather than inheriting primary styling. Keep `primary/neon`, `amber`, `coral/danger`, and `sky` semantics consistent.
- Do not ship visible action controls with empty handlers. If an action is not implemented, remove it or clearly present it as unavailable; never label a no-op control as a working action.


### Header notification inbox (2026-12-19)
- The Storefront and Admin notification bells open a nonmodal panel beneath the bell at their desktop breakpoints. The panel aligns its right edge with the bell, keeps a viewport gutter, and scrolls the inbox rather than the page. The bell toggles it; an outside click or Escape closes it. Escape and explicit close return focus to the bell.
- Keep the original mobile bottom sheet and focus containment. In browsers without native popover support, keep the original panel/dialog. Admin reuses `PosRightPanel` with an opt-in header anchor; other panels and confirmations keep their existing presentation.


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
- Stock receipt confirmation updates inventory quantity, weighted-average cost, and automatically sets `Product.price` to `115%` of the new weighted-average `costPrice` (half-up rounded to the nearest 100 VND when `nextCost > 0`). Serialize confirmations so concurrent receipts cannot overwrite one another; on a serialization conflict, ask the operator to refresh and retry.
- Public and customer endpoints (`/products`, `/products/:id`, `/combos`, `/combos/:id`, `/commerce/cart`, `/commerce/wishlist`, `/commerce/orders`, checkout responses) must never expose `costPrice`, `costKnown`, or `unitCostAtSale`.
- Do not display voucher usage, quota progress, realized savings, or other financial aggregates unless the backend persists enough transaction data to calculate them. Use an explicit “not recorded” state instead of placeholder zeroes or mixed-unit totals.
- Admin combo availability counts must use the server-resolved availability reason (date range, daily hours, stock and quantity limit), not only the persisted `status` / `isActive` flags.


## Inventory and order KPI integrity
- Checkout reserves available stock by increasing `Inventory.reservedQuantity`; it does not reduce physical `Inventory.quantity`. Cancelling a pending/confirmed order releases its reservation without changing physical stock or weighted-average cost. Only the transition to `completed` (successfully delivered) decrements physical quantity and reserved quantity together, with one negative `StockMovement` per SKU. Aggregate component quantities per SKU.
- Weighted-average inventory cost must use exact integer arithmetic for quantity × unit-cost products; JavaScript floating-point multiplication can lose precision near the database `Int` limits. Round the positive weighted average to the nearest VND using half-up rounding.
- Dashboard low-stock counts, replenishment lists, progress meters, and target quantities must use each product's persisted `target` (with the store's existing fallback), never a global hard-coded threshold.
- Order-list monetary totals must exclude cancelled orders and must not display fabricated growth rates or payment-channel splits when those metrics are not persisted and calculated from source data.


## Revenue and gross-profit metric definitions
- Internal office delivery shipping fee is `0` VND across `quote`, checkout, group checkout, and Storefront totals.
- Completed orders record `Order.completedAt`; Dashboard and `/reports` completed-order aggregates bucket by `completedAt` (falling back to `createdAt` only when `completedAt` is null for legacy rows).
- Dashboard and `/reports` report net merchandise revenue (`subtotal - merchandiseDiscount`), COGS (`unitCostAtSale * quantity`), and realized gross profit after voucher (`netMerchandiseRevenue - COGS`), hiding gross profit when any completed line has unknown cost (`unitCostAtSale = null`). Legacy `completedOrderRevenue` and `completedOrderGrossProfitBeforeVoucher` remain exposed for API compatibility.
- The Dashboard revenue KPI opens `/reports` for the same selected period. Revenue summary, paginated completed-order detail and its own CSV reconcile by the Vietnam business calendar; keep the inventory valuation CSV separate. Keep orders created in period distinct from orders completed in period, with no mixed-cohort ratio. Net shipping, if present on a historical order, is separate from net merchandise revenue.

### Seed inventory and ledger consistency
- The repeatable API seed must create opening inventory and its opening StockMovement only when an Inventory row is first created. Re-running seed must never overwrite live/test stock balances while retaining historical orders and movements.
- Any retained one-off product/inventory setup script must create the product, opening Inventory row and matching positive StockMovement in one transaction; no direct inventory write may bypass the ledger.
- Seed orders must validate available stock (`quantity - reservedQuantity`) before creation. Completed fixtures decrement physical quantity and write matching StockMovement rows; pending/confirmed/shipping fixtures increase reservedQuantity only. Insufficient stock must abort the seed transaction.

- Order fulfillment acceptance coverage must verify that checkout reserves stock without reducing physical quantity, cancellation releases reservations, transitions through confirmed/shipping leave physical quantity unchanged, and only `completed` decrements physical quantity exactly once. Cancellation from shipping/completed remains rejected.

### Managed combo stock and validation invariants
- Managed combos are offers over physical product SKUs, never independent inventory balances. Checkout and group checkout must aggregate component demand across standalone items and every selected combo before reserving available stock. Physical quantity is deducted only when delivery succeeds.
- A combo order stores component OrderItems and an OrderCombo snapshot. Cancellation releases its reserved component quantities and combo quota exactly once, independent of later combo edits; successful delivery deducts the stored component quantities from physical inventory.
- Legacy `/combos` and admin `/admin/combos` write endpoints must enforce equivalent validation for status, discount, dates, names, and item composition; partial date updates must preserve a valid effective date range.

### Voucher and order financial snapshots
- Quote responses expose total discount plus separate merchandise and shipping discounts. Storefront must render each reduction in its matching summary row; shipping vouchers must not appear as merchandise coupon savings.
- Every newly created order stores voucher code, kind, configured value and split discount amounts as immutable checkout-time snapshots. Historical orders predating this migration retain a legacy fallback classification only; original voucher identity/type cannot be reconstructed reliably.
- Keep Order.discount equal to merchandiseDiscount + shippingDiscount. Quote, normal checkout and group checkout use the same server-side calculation and persist the same snapshot. Checkout validates the reviewed total before the first write; both storefronts also send the review token tied to the basket and voucher. Changed quotes require explicit reconfirmation. A code that reduces the actual payable amount by 0 VND is not a redemption and must not consume quota. Keep historical snapshots intact.

### Combo SKU revenue allocation and gross profit
- When every combo component has an explicit discount percentage, allocate the persisted combo sale price across components in proportion to their discounted component totals; otherwise allocate by retail component totals. Use exact integer arithmetic and assign the final rounding remainder to the last component so saved OrderItem line totals equal the combo price exactly.
- The combo admin preview and checkout OrderItems must use the same allocation rule. Updating a combo price while explicit component discounts are stored must preserve the exact sum of those discounted component totals; reject inconsistent edits.
- `unitCostAtSale` is captured from each component SKU at checkout and is the cost basis for completed-order gross-profit reporting; combo edits and later product price changes must not rewrite historical order line amounts.

## Learned constraints (2026-12-13)
- **Preserve Cyber POS Receipt dashed-border signature in Admin:** Keep the established `.receipt-ticket` dashed border + accent left edge visual motif across DOP Mart Admin rather than flattening workspace panels to generic SaaS solid hairlines. When polishing Admin toward SaaS quality, focus on readable accented Vietnamese panel titles (replacing `[ALL_CAPS_SNAKE_CASE]` codes), honest zero-baseline charts, and clean operator UX (removing placeholder `"Soon"` items and hardcoded timestamps).
- **Storefront-first polish priority:** Apply Commerce/SaaS conversion polish on `apps/storefront` first while strictly respecting the Storefront semantic color token contract (`qa/storefront-color-tokens.mjs`) and Playwright card/hero invariants.


### Admin operational polish
- Order status-tab counts share the time range, search, and channel scope of the list, before the selected status is applied. Empty states distinguish a status with zero results from an empty base scope. Prefer product/actual combo names in the list; show historical SKU if no name can be resolved.
- Combo availability tabs default to every creation date. An optional **Ngày tạo** filter must never be presented as a sales validity interval; status badges remain based on the effective server availability. The catalog picker must identify both the SKU and its selling unit; it does not change the selected item ID or unit logic.
- Inventory separates **Tồn hiện tại** from **Lịch sử nhập/xuất** using one local tab bar. The history period control belongs to the history tab; do not apply it to current stock. Display quantity, reservation and availability in the same base stock unit.
- The existing wide XLSX preview and printable receipt are specialized overlays, not alternate confirmation patterns. Share keyboard containment and focus restoration through `useDialogFocus`; suspend the parent trap while its `PosModalSheet` confirmation is open. Actual bulk mutations still require the shared confirmation.

### Admin catalog and receipt follow-up
- Existing-SKU catalog forms and XLSX metadata updates never write physical stock. The XLSX stock cell is for new SKUs only; use audited inventory movements or stock receipts for changes after creation.
- XLSX writes use the exact file digest and worksheet row; a durable receipt is stored in the same PostgreSQL transaction as the product and stock audit. Receipt replay returns the original SKU without applying any writes. Unknown outcomes pause the batch; retries send unresolved rows with the same identities. Do not deduplicate unrelated files by product name.
- In the receipt draft, manual unit cost belongs to the specific line, SKU and purchase unit. Confirm a change of SKU or unit after manual entry, keeping the old value for later without reinterpreting it in the new unit. Navigating back to the on-page list preserves the unsaved draft until it is saved or the operator leaves the page.
- At `/reports`, period filters and revenue export belong to Doanh thu; category search and inventory export belong to Tồn kho. Revenue links keep their `period` when switching tabs. Do not imply that the stock valuation is historical.
- Current worklists start with actionable records. Dashboard worklists precede charts, catalog KPIs remain available on demand, receipt/category forms start explicitly from their lists, and Customers uses one shared search.

### Admin critique follow-up: readable operational states
- Account chrome and the current-staff marker read the authenticated session; never hardcode an operator or role. Treat displayed roles as labels, not an authorization mechanism.
- Orders use one filter scope for action counts; suppress urgent calls to action when the queue is empty. At touch widths, use a compact action strip plus status/channel selectors above the worklist; keep monetary scope visible in the list footer. Show and print 80 mm receipts from the existing detail panel.
- Dashboard restock links target the Inventory exception list (`focus=reorder`, optional exact `sku`). Count and prioritize active SKU against persisted physical-stock targets, and display holds and availability separately. Receiving details are read-only; only the draft action can post stock. Manual adjustments show before/after in the same stock unit.
- Customer history is read-only and scoped to the persisted customer relation. Do not infer loyalty or orders from contact text or show actions without a matching API.

### Admin database reconciliation — orders, inventory and combo sale controls
- The Admin Orders page uses the scoped, paginated `/admin/orders/worklist` endpoint. Constrain to the Vietnam-time range, channel and search before counting statuses; then apply the selected status before summing non-cancelled order value and paging. Stable tie-break is order ID. Keep the existing latest-orders endpoint compatible with Dashboard. Dashboard order links retain the selected period.
- Base-unit catalog price and inventory retail valuation use a configured multiplier-1 ProductUnit, never a default pack price. A legacy product with no unit rows may use its saved product price; if configured rows lack a valid base unit, reveal an unknown price and suppress affected retail/profit aggregates. Use physical stock for valuation; holds are not inventory write-offs.
- On receiving stock with known existing cost (or zero current stock), calculate weighted cost using the actual invoice line total and round the new average once in whole đồng. Apply the 115% pricing rule to the product's base projection and the actual base unit in the same transaction. Keep larger packs' configured prices/default flag, historical order prices, and existing unknown-cost guard intact. The public product headline follows the resolved default unit so a pack label is never paired with the base price. Do not retroactively reprice past receipts.
- A status-only pause never requires a price rewrite and cannot unarchive a hidden combo. Re-enabling an explicit line-discount combo must validate against current sellable SKU prices. Do not change order snapshots, existing reservations or quota when toggling.
- Dashboard catalog statistics use persisted categories and permissions. A section hidden by role must not issue forbidden requests or expose figures through client-only workarounds. The mobile reports total uses precisely the same filtered scope and unknown-value rules as desktop and CSV.

### Orders-focused operational UX
- “Cần xử lý · mọi ngày” is a separate actionable scope for pending, confirmed and shipping orders. Filter and paginate that scope at the server, oldest first. It is not a revenue/statistics period. “Theo kỳ” keeps the selected Vietnam date range and the existing newest-first history.
- Make exact-ID search dismissible in-place and keep mobile pagination accessible before the first order on multi-page results. Show the complete Vietnam date whenever the worklist spans multiple days; receipts always show the date.
- Concurrent order status changes return a typed 409 and refresh the visible list and open receipt without retrying the mutation automatically. Preserve one fulfillment stock movement per SKU and no duplicate audit.

### Orders action review and source labels
- Use the common confirmation sheet for **Chuyển sang đang giao**, **Xác nhận đã giao** and **Hủy đơn**. Show the actual order ID, recipient and saved total, make the consequence explicit, and send the status reviewed by the operator as `expectedStatus`. A concurrent change must block stale confirmations even when the requested transition could remain legal. Apply only one inventory/usage/audit transition and announce confirmed success; give keyboard focus back to the current panel or list if the row disappears.
- A failed refresh can retain only the previous **matching** list/scope as labeled, read-only data. Do not show a previous search state as the current results, change stock, or issue a stale receipt. Keep a refresh action in the receipt and restore keyboard focus when it recovers.
- Only the server checkout can mark new orders as `dop_app`. Legacy orders with no trustworthy source stay unknown; a persisted group link is sufficient evidence for App. Do not show POS or GrabFood in the Orders selector before those channels are recorded. The canonical DDL defines this column as nullable with no default. Preserve unknown sources on historical records.
- The Orders finder covers persisted recipient/name/phone, account buyer name/email/phone, and common formatted Vietnam phone numbers. The list shows the account name separately only when it differs from the recipient. Keep touch controls at least 44 px and focus cues visible; historical receipts show missing fields without inventing prices or taxes.

### Order artwork and historical revenue
- Admin order thumbnails use the saved line's SKU and sale unit, not the product name or a current default pack. Catalog artwork is a current reference, not an archived sale image. If the unit image is missing or cannot be matched safely, show a neutral placeholder. Recent orders show a representative line; the detail drawer shows each line, including combo components. Screen-only thumbnails must not enter the 80 mm print document.
- Dashboard, daily chart, revenue rows and CSV share the same saved-amount reconciliation. The persisted order total remains authoritative. If a positive unclassified reduction has no remaining delivery charge to allocate to, deduct it from net merchandise revenue without counting it as a classified voucher. If the merchandise/delivery split is not supportable, mark those amounts and affected margin unknown; do not show a partial period or day as an exact total. No historical writes or new migration are needed for this rule.
- Product thumbnails on the screen-only bill are borderless with transparent backing over white paper; Dashboard thumbnails retain their normal surface. The screen bill uses a 13 px reading size, 12 px supporting text and 16 px totals at ordinary font settings, with a wider usable column on narrow phones. Keep those screen styles out of the thermal print layout. Dashboard recent orders open the exact ID in the Orders drawer regardless of the current date filter. Use this single drawer and print path to avoid displaying different channels, statuses, combo receipts, or totals for the same order.
- For bill display with a complete saved monetary breakdown, derive an unclassified reduction from the saved total and the recorded components; do not show a stale aggregate discount in addition. If components cannot be reconciled, flag the split and keep the saved total. With missing components, show only saved amounts.

### Orders realtime and receipt actions
- Orders uses the existing authenticated Admin event stream. Treat order changes and reconnect as invalidations; batch reads of the active filters and the open order, retaining queued events during reads, status confirmation, mutations or a hidden tab. Preserve the 15-second fallback, exact reviewed status on writes, and stale-data guards.
- On desktop and the mobile bottom sheet, only the receipt body scrolls; keep the order title and actions in view. Do not include the drawer header, controls or scroll container in the 80 mm print output.

### Customer directory scope
- Customers uses the server-paginated Admin worklist. Search runs before tier facets and pagination; Vietnamese phone formatting and country prefix match the same saved account without changing its phone number. Overview describes all registered customers, and the footer describes the active filters, never just one page of rows.
- A customer's recorded order count and read-only history include all DOP-fulfilled statuses. Mixed orders are shown using only the DOP scope; seller-only orders are excluded. Tier counts use delivered DOP orders only: 0–2 delivered, regular from 3, VIP from 10. This does not grant loyalty points or alter any saved order.

### Category image changes
- Save category details first without unlinking the current image if an upload or removal is pending. When the metadata write succeeded but the image request was not acknowledged, say so and retry only the image operation. A failure to reload the list is not a failed save.
- A category image change may reclaim only a managed uploaded file after its last reference is gone and the database write committed. Recheck under the category-image lock; never reclaim seeded artwork, a shared file, or a file whose references cannot be verified.

### Inventory adjustment recovery and movement history
- Manual adjustments post the reviewed physical and reserved quantities and a stable operation ID. Persist the pending request before sending it. After a timeout or lost response, retry that same operation only; backend checks the ledger receipt before the current balance. No duplicate balance change, cost change, movement, or audit entry. If no receipt exists and stock or holds have changed, reject the stale operation and require review.
- Movement history applies the Vietnam period and search on the server before pagination; use a stable newest-first order. A failed read of the same scope can retain clearly labeled old results, but a changed scope never presents results from the previous search.

### Stock receipt worklist and confirmation recovery
- The worklist searches and paginates on the server by creation date in Vietnam, with an explicit all-time scope. Old drafts and confirmed receipts remain discoverable. The legacy API list stays compatible.
- A confirm timeout or conflict must trigger a read of the exact receipt, not a second confirm. If confirmed, sync its visible row and drawer; if unreadable, disable confirmation pending read-only reconciliation. Preserve the server's single stock movement, cost formula and confirmation transaction.

## Phiếu chỉnh sửa voucher
- Hiển thị và nhập lịch theo giờ Việt Nam (UTC+7); giữ timestamp gốc nếu ô lịch không đổi. Validation hiện tại ô và trả focus về ô sai.
- Admin PATCH chỉ gửi điều khoản thay đổi, kèm ảnh chụp trạng thái ban đầu để máy chủ từ chối ghi đè khi phiên khác đã chỉnh sửa. Khi xung đột, yêu cầu tải lại trước khi chỉnh tiếp; không tự gửi lại. Lượt đã dùng là số liệu đọc, không thuộc nội dung form.
- Không thay lịch, giá trị hay trạng thái khi chỉ sửa một trường khác. Giữ tuyến PUT tương thích cho các luồng hiện có.

### Announcement draft history and navigation
- Campaign search applies to full history, before pagination; keep the legacy list contract. Conflict and uncertain publish recovery read the exact campaign by ID, preserving revision checks and explicit audience confirmation. No automatic publication retry.
- Leaving a dirty announcement through the editor, sidebar or browser Back uses the shared draft-discard confirmation. Cancelling keeps the editor and its unsaved text; confirming leaves server state unchanged.

### Thermal print for vouchers and combos
- Khuyến mãi prints the selected voucher/combo slip through the same isolated 80 mm renderer as Orders. Use a numeric, content-sized PDF height; print rules exist only until the browser closes the preview. Preserve the on-screen drawer and the existing slip data; never print the Admin shell.
- On promo paper, keep the offer/price prominent, give item names a full-width row, and group only short metadata in two columns. Keep the existing on-screen slips and Orders print typography unchanged.

### Admin Reports workbook
- Doanh thu and Tồn kho download XLSX with a summary and detail sheet. Revenue refreshes the visible page and builds the file from the very same repeatable-read snapshot; retain the existing date range and preserve the current page when possible. A result from an abandoned tab/period must not download or overwrite another view.
- Inventory exports the displayed filtered rows and totals. Record Vietnam dates and amounts as Excel dates/numbers; leave unknown amounts blank, and preserve identifiers and numbers beyond Excel's exact integer precision as text. Keep the legacy CSV API compatible, but do not offer it as an Admin report action.
- In Báo cáo, **Xuất Excel** is the active panel’s primary action; **Làm mới** uses the shared secondary action. Retain navigation/period styles. Emphasize net revenue and gross profit over reconciliation details; on mobile show missing-price counts only when nonzero, without changing desktop/export values.
- Report emphasis uses existing colors semantically: sky for net merchandise revenue and aggregate inventory at cost; green for profit, coral for loss, amber when a value cannot be shown. Display textual sign/reason and delivered-order count beside the period; colors are never the only cue. Show inventory totals before categories without adding a duplicate KPI panel.

### Staff editor
- Create staff with one-column labeled controls in the shared modal sheet. A duplicate-email conflict belongs to the email field; associate it with the control and return focus to that field, preserving the rest of the form.
- Protect unsaved inline access edits and an unsaved create form on in-app navigation and browser Back via the shared discard confirmation. Cancelling keeps the drafts. Confirming a discard never saves changes or affects existing sessions.
- Staff permission saves must send the access state the admin reviewed (role and enabled flag); the API compares it atomically before saving. A stale editor blocks further writes for that row until reloaded, targets that employee only, and leaves unrelated drafts, sessions and audit entries intact on conflict.

### Gian hàng liên kết tự vận hành

- Gian hàng mới gắn tài khoản chủ quầy và chờ DOP duyệt. DOP duyệt hoặc đổi trạng thái nhận đơn; không sửa hồ sơ, sản phẩm, tồn kho, giá hay voucher của chủ quầy. Gian hàng chưa gắn tài khoản giữ luồng quản trị cũ.
- Danh mục kho DOP và API ghi sản phẩm, hình ảnh, điều chỉnh tồn, phiếu nhập và cấu hình Combo phải loại SKU do chủ gian hàng tự vận hành. Chủ gian hàng theo dõi tồn và giao hàng trên phần đơn của mình. Không ghi phiếu nhập hay tính giá vốn thay chủ quầy.
- Màn Đơn hàng, chuông quản trị, lịch sử giao dịch khách hàng và biên lai 80mm chỉ có phần do DOP xử lý. Đơn gộp được đánh dấu phạm vi DOP; tổng tiền, trạng thái và nút thao tác không đại diện phần do gian hàng tự giao.
- Bảng doanh thu riêng của gian hàng liên kết chỉ cấp cho Super Admin và Quản lý cửa hàng. Dùng các phần đơn đã giao thuộc quầy tự vận hành, theo `completedAt` và khung giờ Việt Nam, tính tiền hàng sau giảm giá, không tính phí giao. Dùng số đã lưu lúc đặt đơn, không ghép lại qua giá hiện hành. Không hiển thị thông tin người nhận ở bảng tổng hợp và chưa thu phí sàn.

## Stored-value gift flow (2026-12-24)
- Keep gift face value, purchase price, actual tender debit, remaining balance, and amount due separate. Show only committed balances in the wallet and notifications; checkout balance-after is a projection until confirmed. Never change or invent the settlement calculation in a UI.
- A successful request shows its exact ID and amount adjacent to the create CTA, with a copy action. Admin managers receive an in-app task and can open the exact request. Buyer and recipient open their authorized request or card from the notification; never put gift claim tokens in notification URLs or login query strings. Live messages invalidate authoritative wallet/worklist snapshots; preserve in-progress confirmation drafts. Visible-tab fallback supports a disconnected stream. Ledger balance-after comes from the authoritative full ledger before pagination and order links open the exact order.
- Storefront versions share the financial and notification contract while retaining their own layouts. The mobile V3 toast is top-anchored and sized to its content, never stretched between viewport edges.
- Gift request UI is a single state card after creation (including reload while pending), never a second live create form. A deliberate "Tạo yêu cầu khác" action restores the editor; it does not submit. Short references are display-only: copy and exact deep links retain the complete ID. Wallet history keeps each transaction label/amount on the first row, order reference/date and balance-after beneath. Financial notices present safe, text-only lines and bold currency amounts; unrelated notice content retains its normal presentation. Customer checkout and receipt emphasize global COD (including any partner subtotal), never the DOP-only due. A quote is not a committed payment.

## V1 group invitation and closed-room state (2026-12-24)
- Keep the shared storefront header, breadcrumb, footer and the active-room cart layout. An unjoined invitation or a cancelled/expired room uses one focused, centered card (max 520px, full available width on phones), not an empty cart or separate full-width CTA. Name the host and group; present one primary action and a clearly separate return path. Show the countdown only while the invitation is open. A cancelled room must not suggest a pending order or continue to display its old cart, progress steps or checkout controls.
- If joining fails, refresh the authoritative room state before offering retry; a transient failure must not be described as cancellation. Keep the owner cancellation confirmation and existing personal cart/room permissions. V2/V3/V43 retain their independent stage layouts.

## V1/V3 completed group packing and tracking (2026-12-24)
- A placed group is a read-only delivery/packing board, not the editable group cart. Place actual order progress and COD in a compact summary; phones show cost breakdown on demand to prioritize the products. One column per member; put the viewer's own share first, then the host and other members, with horizontal scroll and previous/next controls if needed. Use the version's own visual system and actual pack artwork; no account layout replacement. Individual group history remains accessible after delivery and the owner order detail repeats the same allocation, not an unlabeled aggregate list.
- Record immutable member line allocations with exact quantities, selected units, prices, combo component quantities and seller attribution at successful checkout. Member subtotals are before order-level discounts/fees; the payment total is the actual persisted order total. For legacy orders reconcile retained group lines with historical receipt data only. Do not present current prices or guessed allocations as historical. When no retained lines exist, explicitly show the aggregate receipt with no per-person attribution.
- A successful first group checkout atomically removes all products from the owner's personal cart; no other member cart or failed/cancelled checkout is modified. Retrying a committed order must not clear a later personal cart. Refresh the owner storefront cart on confirmed ORDERED state, and never retry the order merely because the cart reload failed. Existing DB upgrades use the additive group allocation SQL, never a destructive seed reset.

### Group confirmation and compact receipt strip (V1/V3)
- Chốt món is a reversible-before-submit, irreversible-after-success decision. Use a centered native modal for both the owner and member: own quantity and provisional subtotal, one clear warning, consequences based on role/last-ready state, primary "Chốt món", secondary "Tiếp tục chọn món". Escape/backdrop/close dismiss without writing; while a request is pending prevent multiple submits and dismissals, surface retryable errors inside the modal, and reconcile closed/ready room status. Restore focus on dismissal and move focus to the next relevant status/form on completion.
- The placed-order receipt uses a concise three-part desktop strip (group/order reference, fulfillment progress/actions, amount); cost breakdown is on demand. Constrain the board to the number of member columns for one to three participants while four or more retain the full available width. On phones put actual order status/total first, then the allocation rail, with actions after the products. Display zero due if the order is canceled, and the known non-cancelled amount prominently for partial cancellation, with original totals in details.

### V1 order-flow reliability and checkout (Dec 24)
- Locked group checkout: equal delivery/order panels on desktop; include the current member and every other member, their actual products, quantities and subtotals. Amount and one content-fit primary CTA stay together; mobile uses a safe-area payment rail. Keep group status, confirmation, and tracking behavior.
- Validate signed-in delivery phone on the server, preserve a failed cart snapshot and expose retry, and never report a successful undo until confirmed. Group creation retries reuse the same per-customer operation in the same tab, including reload; successful creation clears that operation.
- Preserve existing voucher/Gift exclusivity, COD, and V3/V43 layouts; no database migration.

- V1 locked group header: group name, room status and actual synchronization indicator together; secondary personal-shopping link at the end of the title row. Progress uses a separate three-part row with completed, current and pending treatments. A locked member sees “Chờ trưởng nhóm đặt đơn” at step two with no payment permissions.
