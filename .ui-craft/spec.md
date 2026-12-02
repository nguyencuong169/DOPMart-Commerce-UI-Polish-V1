# Composition Spec

Defines `.ui-craft/spec.md` — the durable "what" between brief (why) and build (how). Created by `/shape` Step 6, consumed by `/sddesign` and `/craft`. Sits beside `brief.md` in `.ui-craft/` and is committed to the repo.

---

## Per-Surface Template

Copy this block for each new surface. Fill every subsection — leave none empty or the acceptance bar is undefined.

```markdown
## Surface: <name>

### Composition

**Recipe:** `recipe-<type>.md` → <Variant name>
**Why:** <one line citing the brief principle or constraint that drove this choice>

### Layout skeleton

Desktop
┌──────────────────────────────────────────────┐
│ [region]               [region]     [region] │
├──────────────────────────────────────────────┤
│  ┌────────────────┐   ┌───────────────────┐  │
│  │ <content area> │   │ <content area>    │  │
│  └────────────────┘   └───────────────────┘  │
└──────────────────────────────────────────────┘

Mobile
┌──────────────┐
│ [region] [☰] │
├──────────────┤
│ <content>    │
└──────────────┘

### Component inventory

| Region | Component | Contract ref |
|--------|-----------|--------------|
| header | Nav bar | components.md → Nav bar |
| hero | Headline + CTA | components.md → Buttons |
| … | … | … |

### State lattice

| State | Required / Optional / N-A | Notes |
|-------|--------------------------|-------|
| idle | Required | default, data present |
| loading | Required | skeletons mirror final layout |
| empty | Required | first-run or no data |
| error | Required | cause + recovery action |
| partial | Optional — only if widgets can fail independently | |
| conflict | N-A | no collaborative editing on this surface |
| offline | Optional — only if writes are queued | |
| success | Required | confirmation after primary action |

See [state-design.md](state-design.md) for state contracts and CRAFT_LEVEL thresholds.

### Acceptance bar

Drawn from the recipe's acceptance criteria. All items must be green before build reports done.

- [ ] <recipe checklist item 1>
- [ ] <recipe checklist item 2>
- [ ] <recipe checklist item 3>
```

---

## Surface: HomePage

### Composition

**Recipe:** `recipe-landing.md` → Product-forward
**Why:** Brief principle "Sản phẩm là ngôi stars" — giao diện phải làm nổi bật sản phẩm như model 3D, không chỉ ảnh phẳng. Product-forward landing places product visuals front and center in the hero and combo cards.

### Layout skeleton

Desktop
┌─────────────────────────────────────────────────────────────────┐
│ [DOP cutout header]   [search]   [cart / user]                │
├─────────────────────────────────────────────────────────────────┤
│  Hero: slogan "Small money · Big Happy"      [hero artwork]    │
│  "Ở nhà có vợ - ở công ty có DOP"                                │
├─────────────────────────────────────────────────────────────────┤
│  Promo banners: [Giáng Sinh 2026][Tết Âm Lịch][Khuyến mãi 12]   │
├─────────────────────────────────────────────────────────────────┤
│  Category row: [Bánh kẹo][Combo][Đồ khô][Đồ uống]...            │
├─────────────────────────────────────────────────────────────────┤
│  DOP NEW: [sp1][sp2][sp3][sp4]   [Xem tất cả →]               │
│         shelf: 7 sản phẩm, 4 cột desktop                        │
├─────────────────────────────────────────────────────────────────┤
│  DOP BEST SELLER: [sp1][sp2][sp3][sp4]                        │
├─────────────────────────────────────────────────────────────────┤
│  DOP COMBO: [combo1][combo2][combo3][combo4]                   │
│         card đỏ, corner arc, giỏ hàng icon                     │
├─────────────────────────────────────────────────────────────────┤
│  PromoBanner (dual)                                             │
└─────────────────────────────────────────────────────────────────┘

Mobile
┌──────────────────────┐
│ [DOP logo]   [☰][cart]│
├──────────────────────┤
│      HERO (stacked)  │
│  Slogan              │
├──────────────────────┤
│  Promo banners (vuốt)│
├──────────────────────┤
│  Category row (vuốt) │
├──────────────────────┤
│  DOP NEW: [sp1][sp2] │
│  2 cột, nút Xem thêm │
├──────────────────────┤
│  DOP BEST SELLER:... │
├──────────────────────┤
│  DOP COMBO: [c1][c2] │
│  vuốt ngang          │
└──────────────────────┘

### Component inventory

| Region | Component | Contract ref |
|--------|-----------|--------------|
| header | HeroBanner (cutout, staggered entrance) | components.md → Buttons, motion |
| promo-banners | PromoBanner | components.md → Banners |
| category-row | CategoryBar | components.md → Navigation |
| shelf-new | ProductGrid + shelf-cta | components.md → Product cards |
| shelf-best-seller | ProductGrid + inline-link | components.md → Product cards |
| shelf-combo | combo-card (red, corner arc, cart icon) | components.md → Cards |
| dual-promo | PromoBanner | components.md → Banners |
| error-banner | load-error (retry button) | components.md → Alerts |
| search | search results grid | components.md → Product cards |

### State lattice

| State | Required / Optional / N-A | Notes |
|-------|--------------------------|-------|
| idle | Required | default, data present on first paint |
| loading | Required | skeletons mirror final layout, 200ms delay |
| empty | Required | no products/combos; doubles as onboarding hint |
| error | Required | specific cause + "Thử lại" recovery action |
| partial | Optional | banner API failed while products loaded — handled gracefully |
| conflict | N-A | no collaborative editing on storefront |
| offline | Optional | queue writes, reconcile on reconnect — not in v1 scope |
| success | Required | light toast after add-to-cart, no redirect |

See [state-design.md](state-design.md) for state contracts and CRAFT_LEVEL thresholds.

### Acceptance bar

Drawn from recipe-landing.md acceptance criteria. All items must be green before build reports done.

- [ ] Hero headline 48–80px equivalent, tight tracking (-0.03em), sentence case
- [ ] One accent color (coral #FF5B57), ≤5 placements above the fold
- [ ] Dual CTAs on hero, specific verb labels (not "Learn more")
- [ ] Social proof / banner strip below hero
- [ ] Every section answers one question (NEW / BEST SELLER / COMBO)
- [ ] Mobile-first: 375px breakpoint, 2-column shelves on mobile
- [ ] Loading skeletons mirror final layout
- [ ] Empty states have CTA or onboarding hint
- [ ] Error state has recovery action (retry button)
- [ ] tabular-nums on all prices
- [ ] text-wrap: balance on headings, pretty on body
- [ ] Keyboard navigation: skip link, focus rings, enter/space on cat cards
- [ ] prefers-reduced-motion respected on entrance animations
- [ ] Images have `user-drag: none` inside interactive containers
- [ ] Corner arc signature detail present on combo cards
