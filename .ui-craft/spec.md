# .ui-craft/spec.md — Surface Spec

## Surface: `apps/storefront/src/pages/HomePage.vue` (DOP Mart home)

**Framework:** Vue 3 + Vite + plain CSS (no Tailwind)
**Language:** Vietnamese (`lang="vi"`)
**Primary user action:** Add a product to cart (`actions.addToCart`); every section surfaces a purchasable item.
**Primary user:** Mobile-first Vietnamese shopper; mobile breakpoint `< 768px`; 2-column shelves on mobile.

### Composition (ASCII layout — Desktop)
```
┌──────────────────────────────────────────────────────────────────┐
│ skip-link                                                      [#top]                                                   │
├──────────────────────────────────────────────────────────────────┤
│  HeroBanner (editorial 2-col hero)                                                            │
├──────────────────────────────────────────────────────────────────┤
│  CategoryBar (core nav row)                                               │                                             │
├──────────────────────────────────────────────────────────────────┤
│  PromoCarousel                                                          │                                             │
├──────────────────────────────────────────────────────────────────┤
│  [load-error banner · "Thử lại"]        [search results · query + count]   (v-show query) │
├──────────────────────────────────────────────────────────────────┤
│  DOP NEW: [editorial header-card]   [product grid · 4 col]     │
│         [see-more · mobile only]                                 │                                             │
├──────────────────────────────────────────────────────────────────┤
│  PromoBanner (dual)                                                   │                                             │
├──────────────────────────────────────────────────────────────────┤
│  DOP BEST SELLER shelf [product grid · "Xem tất cả →"]                    │                                             │
├──────────────────────────────────────────────────────────────────┤
│  DOP COMBO shelf [combo cards · corner arc · cart icon · "Xem tất cả combo →"]││
└──────────────────────────────────────────────────────────────────┘
```

### Content Inventory
| Tier | Item |
|------|------|
| P0 | Skip link ("Bỏ qua nội dung chính") |
| P0 | HeroBanner |
| P0 | CategoryBar |
| P0 | PromoCarousel |
| P0 | DOP NEW shelf (header-card + product grid) |
| P0 | Product cards (open / wish / add-to-cart) |
| P0 | Load-error banner (cause + "Thử lại" retry) |
| P1 | PromoBanner (dual) |
| P1 | DOP BEST SELLER shelf |
| P1 | DOP COMBO shelf (badge, name, media, was/now price, cart CTA) |
| P1 | Search results section |
| P2 | commerce-kicker labels, sparkle SVG, description text |

### State Lattice (CRAFT_LEVEL 7)
| State | Required | Notes |
|-------|----------|-------|
| idle | Required | Default resting state |
| loading | Required | Skeletons mirror final layout; driven by `productsLoading` |
| empty | Required | No products/combos — onboarding hint (gap: not yet explicitly rendered) |
| error | Required | `load-error` banner: specific cause + "Thử lại" recovery |
| success | Required | Light toast after add-to-cart; no redirect |
| partial | Optional | Banner API failed while products loaded — per-tile |
| conflict | N-A | No collaborative editing |
| offline | Optional | Not in v1 scope |

### Motion Shape (CRAFT_LEVEL ≥ 7)
- HeroBanner enters first with staggered entrance (title → kicker → CTA), ~300–400ms ease-out.
- Section shelves enter one after another (stagger ~60–80ms) top-to-bottom: CategoryBar → PromoCarousel → DOP NEW → PromoBanner → DOP BEST SELLER → DOP COMBO.
- Combo cards and product cards fade/scale in within their section; see-more toggle slides up.
- All entrance motion respects `prefers-reduced-motion` (reduced to fade or none).
- No scroll-linked or magnetic-cursor motion at this level.

### Typography Hierarchy Plan (CRAFT_LEVEL ≥ 7)
- **Display:** Hero headline, 48–80px equivalent, tight tracking (-0.03em), sentence case.
- **Headline:** Section headings (`section-heading`, `shelf-title`) with kicker (`commerce-kicker`) above; `text-wrap: balance`.
- **Body:** Product descriptions / shelf desc (`shelf-desc`); `text-wrap: pretty`.
- **Label:** Prices use `tabular-nums`; kicker labels and CTAs small, uppercase-adjacent.
- Language: Vietnamese (`vi`); diacritics accommodated in line height.

### Color / Accent
- Accent: coral #FF5B57; ≤5 placements above the fold.
- Canvas: warm ivory/warm white, not pure #fff.
- Text: warm near-black.

### Acceptance Bar
- [ ] Hero renders with editorial 2-column layout on desktop, stacked on mobile
- [ ] CategoryBar renders below hero as core navigation row
- [ ] PromoCarousel renders below CategoryBar
- [ ] DOP NEW shelf: header-card + product grid (4 col desktop, 2 col mobile); see-more toggle on mobile
- [ ] DOP BEST SELLER shelf renders with "Xem tất cả →"
- [ ] DOP COMBO shelf renders combo cards with badge/name/media/price/cart CTA + "Xem tất cả combo →"
- [ ] Load-error banner shows specific cause + "Thử lại" retry only on failure
- [ ] Search results section shows query + count, hidden when empty
- [ ] Skip link present and functional
- [ ] All entrance motion respects `prefers-reduced-motion`
- [ ] Prices use `tabular-nums`; headings use `text-wrap: balance`

### Open Questions (to resolve before build sign-off)
- Accent color — coral #FF5B57: brand-locked or to be confirmed?
- Typography — existing tokens or new system? Vietnamese diacritics accommodated?
- Responsive breakpoints — code hardcodes `< 768px`; spec targets 375px mobile. Minimum supported width?
- Stack — plain CSS only (per surface), or Motion/GSAP opt-in?
- Data source — stores/services backed by real API or mock?
- Keyboard / a11y beyond baseline — skip link present; confirm focus rings, enter/space on cards, `aria-live` on error banner sufficient?
