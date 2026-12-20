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

Build with `npm run build:storefront:v2`. The default V1 build keeps `dist/assets`; V2 uses `dist-v2/assets-v2`. Run `qa/storefront-v2-source-shell.py` against a disposable fixture and dual preview at 320, 390, and 1440 px. V1 must not load V2 styles, have V2 routes, or change its default selection.

## Mood motion and measurement

`StageMood.vue` owns the active mood and supplies the export's original opacity/transform state. `components/mood-zip-v2.css` carries the motion from the scene in `Main.dc.html`: background/color transitions, swap poses and easing, two-copy marquee, bob, breathe and wobble. References are scoped and namespaced so they cannot leak into V1 or other V2 pages. Keep actual product data/actions, responsive sizing, offscreen pausing and reduced-motion support. No Web Animations color overlay stands in for the export's CSS. The ribbon has its original continuous movement but retains the user's choice not to transition color between separate sections.

Use `qa/storefront-v2-motion-bench.py` to alternate the original ZIP and built revisions in the same Chromium session. The optional loopback fixture URLs are `DOP_MOTION_MOCK`, `DOP_MOTION_BEFORE`, and `DOP_MOTION_AFTER`; `DOP_MOTION_RUNS` is the number of fresh contexts per variant and viewport. The comparison uses the same decoded-image precondition and measures transition events and RAF gaps. A long RAF gap is a pacing proxy, not a count of presented frames on a physical screen. Run the functional motion suite separately to cover rapid inputs, state stability, reduced motion, real order/cart interactions, and product-detail motion.
