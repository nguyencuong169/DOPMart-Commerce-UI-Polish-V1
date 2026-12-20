# Sân khấu màu chuyển động (Storefront V2 only)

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

Exact family swatches: red frame `#A8222D`, shopping/work paper `#FFF6E6`, offers `#9E1B27` on `#FFF1C9`, combos/group `#1F7A3A` on `#DCF1E3`, News `#13306B` on `#D3E2FD`, Community `#C2364F` on `#FFE4E0`. Reserve `#C8102E` for primary actions, with lighter supporting surfaces. Heading target: 900 italic Be Vietnam Pro; body: Inter. Desktop layout scales down to mobile; the exported desktop compositions are not rigid widths on mobile. Do not restart transitions between page sections; the separately approved component motion remains (100–150 ms press, 200 ms hover, 300 ms mood enter, 4.6 s pack float; reduce motion turns off loops).

Real data takes precedence over mock content. Do not show sample dates, counts, receipts, colleague posts, campaigns, preferences, or nonfunctional actions. DOP News reads only the authenticated shopper's delivered opt-in notices. There is no article or public feed endpoint. Community provides the empty/unavailable storefront treatment, not a live posting, moderation, or buying system. Mock imagery can serve as decoration where appropriate; commerce prices, packshots and inventory use existing product data.

Build both versions with `npm run build -w @dopmart/storefront`. V1 keeps `dist/assets`; V2 uses `dist-v2/assets-v2`. Run `qa/storefront-v2-source-shell.py` against a disposable fixture and dual preview at 320, 390, and 1440 px. V1 must not load V2 styles, have V2 routes, or change its default selection.

## Token rules

Tokens live in `assets/styles-v2/tokens/stage-v2.css`. `tests/stageDesignSystem.test.ts` enforces this section.

**Accent text: choose by ground, not by swatch.** Every pair clears 4.5:1.

| Role | Use on | Do not use on |
|---|---|---|
| `--v2-accent-on-deep` (gold) | navy, night, purple, DOP red, deals, deep red, wine, forest | primary, green, community |
| `--v2-accent-on-vivid` (cream) | primary, green, community | light papers |
| `--v2-accent-on-paper` (primary) | white, cream, mint, blush, shelf/green/community papers | any saturated stage |

Gold and yellow remain valid on green for display type of 24 px and up (3:1), such as the group headline.
Body text is white on navy, purple, DOP red, deals, primary, green, forest, community and shelf leaf; it is pepper on yellow, sun, orange, gold, coral, rose, olive and cream. Never white on orange or yellow. Do not fade small text with `opacity`; it silently lowers contrast.

**Labels** never go below `--v2-stage-label-size` (12 px). Exceptions: the logo wordmark, and the five-tab mobile bar under 360 px (11 px). `components/stage-type-floor-v2.css` applies the floor to captions on product cards, campaign and mobile navigation; the cart, checkout, account, order and group sheets set the token themselves, and so does any new V2 sheet.

**Radius:** `input` 14, `panel` 20, `card` 28, `feature` 36, `floor` 48, `pill`. Fluid `clamp()` radii from the artboards stay as they are.

**Motion:** `--v2-stage-press` 120 ms, `hover` 200 ms, `enter` 300 ms, `exit` 150 ms, with `--v2-stage-ease`. `--v2-motion-*` are aliases of these for the shared motion sheet.

**Product card tones** set `--v2-shelf-art` and `--v2-shelf-ink` together. Text inside the card inherits the ink, including unit and stock lines. The default tone is wrapped in `:where()` so that a per-product tone wins.

## Mood motion and measurement

`StageMood.vue` owns the active mood. The copy keeps its layout footprint while artwork transitions independently. Only opacity/transform change frame-to-frame on the artwork and stage color; avoid full-surface blend modes and live backdrop blur behind the solid V2 bars. Loops outside the active stage can pause when off-screen. Respect reduced motion and retain the explicit real-SKU/quantity action.

Use `qa/storefront-v2-motion-bench.py` to alternate the original ZIP and built revisions in the same Chromium session. The optional loopback fixture URLs are `DOP_MOTION_MOCK`, `DOP_MOTION_BEFORE`, and `DOP_MOTION_AFTER`; `DOP_MOTION_RUNS` is the number of fresh contexts per variant and viewport. The comparison uses the same decoded-image precondition and measures transition events and RAF gaps. A long RAF gap is a pacing proxy, not a count of presented frames on a physical screen. Run the functional motion suite separately to cover rapid inputs, state stability, reduced motion, real order/cart interactions, and product-detail motion.
