# Storefront showroom polish — review gate

Base: master `ffc95ae522f8d1cde3e875931a303b0d6c01205b`. This branch updates the Vue Storefront, not the separate hosted Sites prototype.

- Scale down the existing campaign art; preserve image files and motion.
- Desktop navigation and icon actions; mobile menu remains available.
- Single existing /products route; no catalog left sidebar, one bottom-right category selector.
- Combo grids: 3 desktop, 2 tablet, 1 mobile; no outer card chrome.
- Real combo components inside the detail purchase panel, with loading/error state and retry.
- Ambient color wash from the first three available real component photographs. It is local to the product stage, not an exact extracted palette or a page-wide background.
- Search category chips use the existing API categories and scroll in one row.

## Required verification before merging

Use an isolated, properly seeded development API and configured Storefront environment. Do not reset a production database. Include actual combo component photos. Install dependencies and Chromium using the repository setup instructions. Then from repository root:

```sh
npm run lint:colors -- ffc95ae522f8d1cde3e875931a303b0d6c01205b HEAD
npm run typecheck
npm run test
npm run build -w @dopmart/storefront
npm run test:e2e -w @dopmart/storefront -- --project=viewport-1440 showroom-polish.spec.ts
```

The new browser spec captures home, search, combo list and combo detail screenshots for the desktop/mobile matrix (search skipped at 768, where existing inline search applies). Compare with screenshots from base on the same API, including other breakpoints, regular detail, cart, login and touch/keyboard behavior. Review gaps, clipping, focus, contrast and horizontal overflow. Do not merge before real browser verification.

## Current verification status

- GitHub source diff inspected; first commit uses only existing semantic color tokens (static lexical comparison, not an executed npm check).
- Push workflow on first commit: failure, run 49009005458; job logs returned 404 BlobNotFound, so the cause is unknown.
- Local git clone/network DNS unavailable in this environment; build, npm checks and Playwright/browser screenshots not executed here.
- New Playwright spec is committed for execution, not a recorded pass. No deployment or master merge.

## Follow-up
Mobile card title wrapping, badge placement, 44px quick-add, swipeable homepage combo shelf, component-only combo artwork, previous/next combo navigation, search focus and image decoding updated. Added 320px regression case. CI on base and initial PR reported failure with no recorded job steps. Annotation endpoint unavailable; exact cause remains unknown. No production deployment or merge. Existing legacy E2E assumptions about sidebar and card styling still require reconciliation and full execution.
