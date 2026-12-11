# Pepsi Rebranding & E-Commerce Concept

Interactive web application built with **Vue 3** (`<script setup lang="ts">`), **Vue Router 4**, **Pinia**, **TypeScript**, and **Tailwind CSS v3**.

## Features

- **Dynamic Flavor Theme Engine:** `@property`-registered CSS variables smoothly morph the background gradient, surface highlights, and accent bars across all 8 Pepsi flavors (`Classic`, `Zero Sugar`, `Wild Cherry`, `Diet`, `Lime`, `Cherry Vanilla`, `Crystal`, `Cuba Libre`) plus the dark-mode merch store.
- **Procedural SVG Product Art:** Metallic aluminum cans with flavor globes, condensation sheen, pointer-driven 3D tilt, and floor reflections, plus custom bottle/can size silhouettes, PET bottle, T-shirt, and skateboard graphics.
- **Responsive Desktop & Mobile Layouts:**
  - **Home (`/`):** Hero with oversized interactive can, flavor cycler, 3-column bento strip, and brand reel modal.
  - **Products (`/products`):** `4×2` desktop / `2×4` mobile grid with hover-revealed tilted side-can badges and floor shadows.
  - **Product Details (`/products/:id`):** Live-tweened Nutrition Facts, interactive 6-volume selector (`0.3`–`2` L), quick-switch `<`/`>` navigation, floating serving spec badge, and mobile bottom-sheet flavor drawer.
  - **Pepsi Shop (`/shop`):** Dark-mode merch capsule (`New Pepsi T-Shirt`, `Pepsi Skateboard`) with colorway carousels and option selectors.
  - **Newsletter (`/newsletter`) & Contact (`/contact`):** Dark-blue forms with client-side validation and confirmation states.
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
