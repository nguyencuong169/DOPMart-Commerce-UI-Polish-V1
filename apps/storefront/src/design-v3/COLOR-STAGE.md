# Sân khấu màu chuyển động (Storefront V3)

V3 is a separate copy of the V2 stage for the owner to judge; V2 stays as it is on master. Open it with `?ui=v3` or the footer links. Class names and tokens keep the `v2-` prefix: it names the stage system, not the version. "V2 surface" in the table below means that same stage.

Design source: Claude **DOP Mart · Sân khấu màu chuyển động**, entire-project ZIP from the DOP Mart conversation. Use the original artboards as the layout and motion source rather than a screenshot or the old Homepage-only export.

| ZIP source | V2 surface |
|---|---|
| `DS.dc.html`, `Spec.dc.html`, `States.dc.html` | V2 palette, typography, CSS motion, reduced motion, and loading/error/empty/success patterns |
| `Main.dc.html` | `/`, existing campaign hero retained per design |
| `Products.dc.html`, `Detail.dc.html` | `/products?category=snacks`, `/product?id=sku-12880` |
| `Combos.dc.html`, `Deals.dc.html`, `Group.dc.html` | `/products?category=combo`, `/deals`, `/group-orders` and active room |
| `Cart.dc.html`, `Checkout.dc.html` | `/cart`, `/checkout` (review before place-order) |
| `Auth.dc.html`, `Account.dc.html`, `Orders.dc.html`, `Notify.dc.html` | `/login`, `/account`, `/orders`, `/account?tab=notifications` |
| `Community.dc.html`, `News.dc.html` | `/community`, `/news` (V2 only) |

Exact family swatches: red frame `#A8222D`, shopping/work paper `#FFF6E6`, offers `#9E1B27` on `#FFF1C9`, combos/group `#1F7A3A` on `#DCF1E3`, News `#13306B` on `#D3E2FD`, Community `#C2364F` on `#FFE4E0`. Reserve `#C8102E` for primary actions, with lighter supporting surfaces. Heading target: 700 (`--v2-weight-bold`) italic Be Vietnam Pro, never heavier; body: Inter. Desktop layout scales down to mobile; the exported desktop compositions are not rigid widths on mobile. Do not restart transitions between page sections; the separately approved component motion remains (100–150 ms press, 200 ms hover, 300 ms mood enter, 4.6 s pack float; reduce motion turns off loops).

Real data takes precedence over mock content. Do not show sample dates, counts, receipts, colleague posts, campaigns, preferences, or nonfunctional actions. DOP News reads only the authenticated shopper's delivered opt-in notices. There is no article or public feed endpoint. Community provides the empty/unavailable storefront treatment, not a live posting, moderation, or buying system. Mock imagery can serve as decoration where appropriate; commerce prices, packshots and inventory use existing product data.

Build all versions with `npm run build -w @dopmart/storefront`. V1 keeps `dist/assets`, V2 uses `dist-v2/assets-v2` and V3 uses `dist-v3/assets-v3`. Run `qa/storefront-v2-source-shell.py` against a disposable fixture and dual preview at 320, 390, and 1440 px. V1 must not load V2 styles, have V2 routes, or change its default selection.

## Token rules

Tokens live in `assets/styles-v3/tokens/stage-v2.css`. `tests/stageDesignSystem.test.ts` enforces this section.

**Accent text: choose by ground, not by swatch.** Every pair clears 4.5:1.

| Role | Use on | Do not use on |
|---|---|---|
| `--v2-accent-on-deep` (gold) | navy, night, purple, DOP red, deals, deep red, wine, forest | primary, green, community |
| `--v2-accent-on-vivid` (cream) | primary, green, community | light papers |
| `--v2-accent-on-paper` (primary) | white, cream, mint, blush, shelf/green/community papers | any saturated stage |

Gold and yellow remain valid on green for display type of 24 px and up (3:1), such as the group headline.
Body text is white on navy, purple, DOP red, deals, primary, green, forest, community and shelf leaf; it is pepper on yellow, sun, orange, gold, coral and cream. Never white on orange or yellow. Do not fade small text with `opacity`; it silently lowers contrast.

**Labels** never go below `--v2-stage-label-size` (12 px). Exception: the logo wordmark only. `components/stage-type-floor-v2.css` applies the floor to captions on product cards, campaign and mobile navigation; the cart, checkout, account, order and group sheets set the token themselves, and so does any new V2 sheet.

**Type system (V3 only):** three weights, `--v2-weight-regular` 400, `--v2-weight-semibold` 600, `--v2-weight-bold` 700 (display, prices). Never 650/750/850 or above 700. UI sizes are `--v2-stage-label-size` 12 px (meta), `--v2-text-secondary` 14 px, `--v2-text-body` 16 px; headings step 18, 20, 24, 28 px, and display sizes stay fluid `clamp()` values from the artboards. Display lines keep `line-height` 1.1 or more (Vietnamese marks stack), tracking is never tighter than −0.02 em (the giant decorative words at 100 px and up are exempt), and mobile inputs are 16 px so iOS does not zoom. Primary content (names, prices, form values, buttons) is body or secondary, never 12 px. The PDP buys in this order: add to cart (filled), buy now (outlined), group order (text link).

**Radius:** `input` 14, `panel` 20, `card` 28, `feature` 36, `floor` 48, `pill`. Fluid `clamp()` radii from the artboards stay as they are. The legacy aliases (`--commerce-*-radius`, `--radius-*`) point at this scale; a raw radius of 8 px or more fails `stageDesignSystem.test.ts`.

**Motion:** `--v2-stage-press` 120 ms, `hover` 200 ms, `enter` 300 ms, `exit` 150 ms, with `--v2-stage-ease`. `--v2-motion-*` and `--motion-fast` are aliases of these. Loops and decorative ambient motion longer than 400 ms are outside this scale.

**Product card tones** set `--v2-shelf-art` and `--v2-shelf-ink` together. Text inside the card inherits the ink, including unit and stock lines. The default tone is wrapped in `:where()` so that a per-product tone wins.

**The paper is the pack's own colour, at full strength.** `design-v3/packTone.ts` measures the hue and lightness of the printed area in OKLCH (white areas, logos and shadows do not count), then takes nearly all the chroma a screen can show for that hue. It returns inline variables: `--v2-tone-paper`, `--v2-tone-glow` (a brighter step of the same hue, never white), `--v2-tone-ink` (white or pepper, at least 5:1 on the paper) and `--v2-pack-width`. Put `data-v2-tone="pack"` on the element with `:style="stageTone(product)"`. Do not add `nth-child` or per-SKU colours to a sheet.

These colours are measurements of product photos, not interface colours, so they are the one approved exception to the token-only rule. Buttons, text, badges and section grounds still use tokens.

Known, audited photo paths use the audited [hue, lightness] table; a new upload (including a replacement for the same SKU) is sampled once in the browser and stays neutral until sampling succeeds. Do not reuse a stale color by SKU alone. `PackStageCard.vue` is the common V3 card shell for homepage and shared ProductCard commerce surfaces. It uses the selected unit artwork’s color and a verified packaging motif from `packCardDesign.ts`; unknown artwork gets the sampled color only, or a neutral paper if no reliable color is available. `stageTones()` remains for non-card editorial ensembles only.

Keep text out of the glow. It is centred on the pack (34% from the top) and ends above the copy.

**One pack size.** `--v2-pack-unit` is the box a real-size ratio of 1 fills, on shelves, deals, combos and the cart. `--v2-pack-feature` (1.5 units) is for the new-arrival stage only. `apps/product-photo-size.ts` holds the real-size ratio, the clear space under the pack and its visible width; apply `--photo-scale` and `--photo-foot` so all packs stand on one floor. There is no second scale for rows or combos. The full-resolution zoom is the only place without it. A photo that is not in the table keeps its native size, so add new SKUs there.

**Consistent combo display.** Dedicated combo list grids use equal-width columns (three on desktop, two on tablet, one on small mobile) and a common artwork height and two-line title allowance, including Deals, combo search results, recommendations on combo detail, and all-combo wishlist grids. The same full-card artwork, two-line title without the redundant seller label and side-by-side price and cart action also apply to mixed grids, without forcing equal widths there. Homepage editorial shelves retain their variable widths; cart rows and order thumbnails remain compact. A shelf that mixes singles and combos uses twelve tracks: three for a single, two per combo product. `fillComboRows()` orders variable-width shelves into full rows (2 + 4, 3 + 3, 2 + 2 + 2) unless the shopper chose a sort order. Within the card artwork, two packs share one row; three stand in three equal vertical panels; four use four quadrants. The pack paper follows its panel and two- and three-pack plus signs follow the vertical panel joins, while four packs use exactly one plus at the center crossing. The square artwork canvas is fitted against the measured printed silhouette, not its transparent margins, with calibrated proportions and the centered panel as its boundary; two-product cards use the available space while the three- and four-product arrangements stay inside that same height. Copy sits on one white panel so no line crosses a seam. The visible packs are ordered deterministically to minimize adjacent same-color panels without changing quantities or purchase order; if all colors match, retain the original arrangement. A combo shows the default pack of each item, because that is what the customer receives.

**Pack shadow.** The pack floats 7% above the floor. `--v2-pack-shadow` has three falls: a tight edge, a body and a soft distance. `--v2-pack-floor` is the ellipse on the floor, as wide as the pack. Both are tinted with the paper (`--v2-pack-shade`), never grey. Use these variables; do not write a new `drop-shadow`.

Paint the floor with `.product-media::after` on singles and `.commerce223-combo-slot::after` on combos. The older product-card sheet hides `::after`, so the rule must keep `display:block`. A clipped slot needs room under the pack: set `--v2-slot-foot`, which the ellipse uses as its ground line.

**Browse shelves show singles.** The catalogue without a keyword and the suggestion shelves in the cart and account list single products. Filter-only browsing may link to matching combos. A keyword search includes both products and combos, under separate headings on the same page, with one count and pagination. Combos live at `/products?category=combo`, on the home and deals stages, and on shelves whose title says combo.

**Shared V3 card.** The card itself has one continuous packaging-derived ground, with an optional verified expanded packaging scene (e.g. the TH carton sky, Red Bull condensation/metal, Xylitol label’s real fruit details). The scene imagery is newly generated from the reviewed pack reference, not a photo of the product duplicated behind it. Match exact calibrated artwork paths, so the same pack photo shared by two sellers gets the same background. The lower color field is measured from the scene for a contrast-safe continuous fade. The bright area fades to a contrast-safe base before seller, name and price; unknown/replaced artwork uses sampled color without speculative imagery, or neutral paper if sampling is impossible. Decorative words are behind the pack, never in the purchase information, and factual attributes such as ÍT ĐƯỜNG come only from the title. There is no duplicate pack photo, logo, inner tile, wash over a photo, or cast floor ellipse/drop-shadow. The homepage New stage retains its original proportions and responsive motion. Combo has one ground per visible item and a neutral copy tray, with real quantities and plus signs. Compact list rows retain their own design. All purchase logic remains shared with V1/V43, while the V3 shell and CSS are isolated.

**V3 detail stage.** Use the same pack paint, verified motif and factual decorative word as the common card, resolved against the currently displayed sale-unit artwork. Expand the scene across the product showcase and fade into its own print colour behind the buying panel, which stays on readable paper. For an unknown replacement photo, sample the new artwork or use neutral paper; never inherit the old motif by product ID. Combo details have one full-bleed artwork area per visible pack, plus signs and the actual repeated packs. Desktop four-pack layouts use two rows of two, both visible within the initial viewport; narrower screens and smaller combos retain columns. The final print color continues behind the buying panel on desktop; all column colors extend behind it on mobile. No inset photo rectangle or unrelated cream surround. Keep the zoom dialog neutral and preserve product sizing, selection, availability and purchase actions. The detail stage does not add a second photo tile or floor ellipse.

**Auth and Deals.** V3 mounts only the active auth form at every width. Voucher tickets keep their eligibility and save control with compact padding. Catalog, including the Combo route, keeps its own treatment.

**Category navigation.** V3 catalog and combo shelves share one strip immediately below the hero. It pins below the masthead (and the group-shopping signal when present); filters remain in the document flow. On narrow screens the strip scrolls horizontally to keep the selected category visible without scrolling the page.

**Short desktop catalog.** From 1024 CSS pixels wide up to 820 CSS pixels high, trim the banner’s vertical padding and move its smaller decorative word to the right. The category rail, heading type, cards, mobile and dedicated Combo hero retain their own sizing.

**Catalog tools.** Above the results, show the result count once, then Sắp xếp and Lọc. Lọc opens a nonmodal anchored panel on desktop or a modal sheet on mobile. Keep quick filter, stock, price, brand, combo ingredients when available, and display mode in the panel. Count only actual filters; clearing them preserves sort. Other screens keep direct access to their distinct task or status controls (Orders, Wishlist, Notifications, Partner Market).

**Seller discovery (V3 only).** Keep the seller identity with the product copy on the shelf, stage cards and shared header search, using the inherited card ink and caption role, never a new color. A missing or invalid logo uses the native store icon, not another seller’s artwork. The source control composes with the catalog keyword and category; the header preserves an explicitly chosen seller scope when it sends a new query. On product detail the linked seller opens its own booth in the existing community market (`/community?shop=<id>#v2-office-shops`), not the general product list. The “Mọi gian hàng” link restores the market list. Closed hours and out-of-stock are distinct, and the backend remains the source of purchase availability.

**Page motion** has three moves, all in `components/stage-page-motion-v3.css`:

1. The stage opens: header copy, panels and cards rise 20 px and appear once, in steps of 45 ms, at most four steps.
2. The set slides in: lower sections and packs settle over the first 200–240 px of scroll. It uses `translate` only, so text is never faint, and browsers without scroll timelines show the final state.
3. The prop answers: chips press to 96%, a saved heart pops, the 404 can and the combo spotlight float.

Do not put a transform on an element that holds a fixed sheet. All motion is off with reduced motion.

**Word behind a new product** is how it feels (MÁT, TỈNH, THE, GIÒN, DẺO, ĐẬM, BÙI, NÓNG, THƠM). `stageWord()` picks it by name, then by category, and falls back to MỚI. It is decoration and hidden from screen readers.

**Home rhythm:** mood (yellow) → week (light blue) → new (navy) → deals (red) → combos (mint) → group (green) → colleague stalls (cream) → notice board (Community red panel on its own paper) → footer. Two touching sections never share a ground, and a saturated stage is followed by a paper where the order allows it. Colleague stalls and the notice board are separate subjects and stay separate blocks.

**Navigation (V3 only).** Do not render breadcrumbs, including in shared routes. Keep a single task-specific return link where it protects the user’s place (the group-room hub or the product’s browsing origin). Never reserve a breadcrumb row when no link is available.

**Gian hàng của tôi (V3 only).** Use a compact wine mast, cream working surface, and a gold selected tab. Keep fulfillment and editing controls on paper with the canonical action token. Keep inventory rows compact with real packshots. Give vouchers a blush amount stub and reports distinct green/blue metric surfaces. Do not add a campaign hero to this working screen. Seller controls and business logic are shared; styling belongs exclusively to the matching version. Keep the shared seller controls stylesheet-free so V43 styles them natively. From 1024 CSS pixels, edit product and stock in a right-side modal without moving the filtered table. Use the existing draft confirmation for Escape and Close, and restore editing focus to the row or filter. Keep stock a visible row action when the workspace has room. A working shop starts in Products & inventory with a per-owner/shop last-tab preference; direct order links take precedence. Narrow viewports retain inline forms and the existing entry tab.

## Mood motion and measurement

`StageMood.vue` owns the active mood. The copy keeps its layout footprint while artwork transitions independently. Only opacity/transform change frame-to-frame on the artwork and stage color; avoid full-surface blend modes and live backdrop blur behind the solid V2 bars. Loops outside the active stage can pause when off-screen. Respect reduced motion and retain the explicit real-SKU/quantity action.

Use `qa/storefront-v2-motion-bench.py` to alternate the original ZIP and built revisions in the same Chromium session. The optional loopback fixture URLs are `DOP_MOTION_MOCK`, `DOP_MOTION_BEFORE`, and `DOP_MOTION_AFTER`; `DOP_MOTION_RUNS` is the number of fresh contexts per variant and viewport. The comparison uses the same decoded-image precondition and measures transition events and RAF gaps. A long RAF gap is a pacing proxy, not a count of presented frames on a physical screen. Run the functional motion suite separately to cover rapid inputs, state stability, reduced motion, real order/cart interactions, and product-detail motion.
