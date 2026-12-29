# Design Tokens

<!-- Always-loaded by the ui-craft skill. Document the actual token values used in this project.
     Keep in sync with your CSS variables, Tailwind config, or design-tokens file. -->

## Colors

<!-- Neutral ramp, accent color(s), semantic colors (success/error/warning), surface colors.
     Example:
     - Accent: #2563eb (blue-600) — used for CTAs, active states, links
     - Neutral: zinc ramp (zinc-50 to zinc-950)
     - Surface: zinc-50 (light), zinc-900 (dark)
     - Error: red-600 / Success: green-600 -->

## Typography

<!-- Font families, size scale, weight usage, line-height.
     Example:
     - Body: Inter, 14px/1.5, weight 400
     - Display: Inter, weight 600, tracking-tight above 24px
     - Mono: JetBrains Mono for code -->

## Spacing

<!-- Spacing scale (4px base, 8/12/16/24/32/48/64 steps or Tailwind scale).
     Note any deviations from the default scale.
     Example: "4px grid. Component padding: 12px (sm), 16px (md), 24px (lg)." -->

## Radius

<!-- Border-radius tokens for each element class.
     Example: inputs 6px, cards 10px, modals 14px, badges 4px, pill 9999px -->

## Shadows

<!-- Elevation shadow tokens.
     Example:
     - sm: 0 1px 2px rgba(0,0,0,0.05)
     - md: 0 4px 6px rgba(0,0,0,0.07), 0 2px 4px rgba(0,0,0,0.05)
     - lg: 0 10px 15px rgba(0,0,0,0.1), 0 4px 6px rgba(0,0,0,0.05) -->

## Storefront V1 (2026-12-28)

Source of truth: `apps/storefront/src/assets/styles/tokens/design-tokens.css`,
`overrides/commerce-v235.css` and the existing V1 component/page CSS. These
are not tokens for V3 or V43.

- Colors: the approved V1 cart/action red is #B82D35; hover and focus use the same red with distinct feedback. The DOP mark uses that red and exact black lettering. Use `--commerce-action`, `--commerce-action-hover`,
  `--commerce-paper`, `--commerce-canvas`, `--commerce-ink`,
  `--commerce-muted`, `--commerce-line`, and existing semantic status
  tokens. Hero and campaign artwork retain their approved colors.
- Functional typography: Be Vietnam Pro headings, Inter body/control/price.
  Page title 28/24/20px (desktop/phone/≤359px), weight 700;
  panel and section title 22/20/18px, weight 800; subheading 16/14px.
  UI body 14px/1.55; labels 13px/600; captions 12px; text-entry mobile 16px. Monetary totals
  and changing counts use tabular numbers. Source Serif 4 is retained for
  editorial board post titles and facts; campaign display and ticket
  value/brand art retain distinct roles.
- Spacing: existing 4px grid, 4/8/12/16/24/32px steps; 12px mobile inner gutter
  (8px narrow where defined). Main and navigation meet without outer gaps.
- Radius: panel/card 16px; media/control 10px; circular cart controls.
  Browse-card cart and quantity buttons use 40px desktop, 36px mobile, 34px on phones ≤359px disks within 44px targets. The exact-unit picker and transactional controls retain their approved geometry.
  Existing `--commerce-panel-shadow` and product floor-shadow calibration
  are retained. Product images preserve actual packaging proportions.
- Mobile shopping: packshot first; compact exact-unit metadata (seller identity on detail and accessible label), price
  and 44px icon add on the same rail; exact quantity uses two 44px targets.
  At very narrow card widths the quantity state may consume an extra line
  rather than overlap the price or shrink the touch targets. Partner/combo
  identities remain accessible; the low-stock caption occupies the reserved cream stage footer, below artwork and contact shadow.
- V1 message bar uses paper, semantic text/icon and DOP action accent
  rather than an ink-colored background; the optional CTA and dismiss
  have 44px targets. The unit picker uses exact sale-unit artwork
  (placeholder if absent), original exact-unit image in a 60–72px frame, unit label, availability,
  explicit price and one add action. On mobile detail, stock sits at the
  stage's lower left, aligned with zoom; title/seller stay left and
  current-unit price sits right. The quantity rail and Buy now use equal
  width and 44px height; do not conflate sale units.
