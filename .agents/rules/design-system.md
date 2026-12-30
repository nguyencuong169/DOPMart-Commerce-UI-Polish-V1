---
trigger: always_on
---
# DOP Mart Design System Rules (Storefront V1)
- Strictly forbid hardcoded colors (`#hex`, `rgb()`, `hsl()`, `oklch()`), arbitrary `font-size`, or custom container widths in Storefront V1 (`apps/storefront/src/`); ONLY use semantic CSS variables from `apps/storefront/src/assets/styles/design-tokens.css` (preserving approved campaign SVG artwork, independent V2/V3/V43 stage styles, and `apps/admin` POS design system per `AGENTS.md`).
- Follow `docs/DESIGN_SYSTEM_RULES.md` for CTA hierarchy: maximum ONE `btn-primary` per card or content block; secondary actions must use `btn-secondary`, `btn-ghost`, or semantic links (`--link-default` / `--link-hover`).
