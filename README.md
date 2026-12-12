# Pepsi Rebranding & E-Commerce Concept

Interactive web application built with **Vue 3** (`<script setup lang="ts">`), **Vue Router 4**, **Pinia**, **TypeScript**, and **Tailwind CSS v3**.

## Features

- **Dynamic Flavor Theme Engine:** `@property`-registered CSS custom properties (`--theme-bg`, `--theme-bg-2`, `--theme-primary`, `--theme-accent`, `--theme-surface`, `--theme-strip`, `--theme-cell-strip`, `--theme-badge`, `--theme-badge-strip`, `--theme-ink`) interpolate smoothly across all 8 Pepsi flavors (`Classic`, `Zero Sugar`, `Wild Cherry`, `Diet`, `Lime`, `Cherry Vanilla`, `Crystal`, `Cuba Libre`) plus the dark obsidian Pepsi Shop surface.
- **Fluid Route Curtain & Motion Design:** Destination-tinted gradient curtain panel (`RouteCurtain`) with pulsing brand mark intro and staggered `.rise` / `.can-in` entrance choreography so users never experience abrupt page reloads.
- **Procedural SVG Rebrand Art:** Metallic aluminum cans with the disc-and-offset-ring rebrand mark, condensation droplets, pointer-driven 3D specular sheen, and directional left cast shadows, plus container silhouettes (`0,3`–`2` L), PET cola bottle, T-shirt, and `"MORE"` skateboard deck graphics.
- **Complete Responsive Desktop & Mobile Surfaces:**
  - **Home (`/`):** Monumental cropped hero can, stepped full-bleed 3-column bento (`Never Go Out Of Style`, `Diet Pepsi 0 cal`, `Pepsi History` + junction Play reel trigger + notch `< >` flavor cycler), `01 ─ 02` vertical pager, and below-the-fold collection showcase.
  - **Products Catalogue (`/products`):** Desktop `4×2` showcase with left & right white vertical line-arrow category navigation (`All Flavors`, `Zero Sugar`, `Flavor Twists`), wheel/keyboard paging, and upright secondary side-can hover badges; compact `2×4` mobile grid with thin right-edge scroll track.
  - **Product Detail (`/products/:id`):** Left/right white line-arrow quick-switch + 8-tick vertical flavor ruler, exact `Nutrition Facts` 5-card bar (`cl` energy unit, fractional calorie daily values), interactive 6-volume ladder (`0,3`–`2` L), flush bottom-right corner spec badge, and dedicated one-screen mobile layout with top-right `i` ingredients/nutrition bottom sheet and `PRODUCTS` drawer.
  - **Pepsi Shop (`/shop`):** Split studio photo stage + flush bottom-right black price square (`$32` / `$78`) + Pepsi-blue panel with top-right `< >` product switcher and tile/text size selectors.
  - **What's New (`/whats-new`) & Brand Story (`/story`):** Rebrand highlights, 1893 heritage, and *More Experience* / *Outcome* design philosophy.
  - **Newsletter (`/newsletter`), Contact (`/contact`) & Legal (`/legal/:section`):** Flat translucent floating-label (`FloatField`) forms and concept notices.
  - **Slide-Over Cart Drawer:** Persistent Pinia cart (`localStorage`) with quantity controls and mock checkout.

## Getting Started

```bash
npm install
npm run dev
```

Default dev/preview server runs on port `5180`.

### Scripts

- `npm run dev` — Start Vite dev server
- `npm run typecheck` — Run `vue-tsc -b`
- `npm run build` — Typecheck and build production bundle to `dist/`
- `npm run preview` — Preview production build locally
