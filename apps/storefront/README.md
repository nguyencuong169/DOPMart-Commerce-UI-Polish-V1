# DOP Mart Vue 3 — Polish V4

Run `npm install`, `npm run dev`, `npm run typecheck`, `npm run build`.

V4 migrates product detail, cart and checkout markup from runtime HTML strings to Vue templates. Shared cart totals composable, reactive checkout state, v-model form, product grid and original CSS. Orders remain local demo records; no real payment. Checkout delivery details and payment selection are saved with the demo order. Existing legacy navigation, coupon modal, SVG illustrations, other pages and runtime business actions remain. Coupon behavior is still demo pricing; invalid manual codes are rejected. Existing shipping and coupon discount rules are retained otherwise, including possible combined shipping discounts. Bundle discount is displayed as in V3 but not applied by cart pricing. No production readiness claim.

Validation: structural template checks and ZIP integrity only; dependencies unavailable locally, no browser/build verification. No Git changes.

## V5 — Account, login and orders
- Native Vue templates for LoginPage, AccountPage and OrdersPage; shared reactive auth and orders state integrated with existing checkout.
- Demo login only; passwords are not stored or verified. No real authentication or access control. Account profile is saved locally; demo data is shared within the browser.
- Account dashboard markup was simplified; original CSS classes are reused but visual parity is not verified. Legacy account modals and navigation remain.
- Orders support search, status filtering, pagination, expandable item details and existing rebuy action.
- Build/typecheck/browser tests not verified in this environment. Pinia and full runtime removal remain future work.

## V6
Home and Deals use Vue templates, reactive filters, slider lifecycle and shared grids. Original SVGs extracted into components. Legacy bridge remains for navigation, modals, search inputs and commerce actions. Voucher amounts remain demo values; no backend. Build/typecheck/browser validation pending.


## V7 architecture migration
- Real Vue Router page components and persistent DefaultLayout with RouterView. Unknown URLs redirect to home.
- Pinia setup-store adapters register the six existing reactive modules; legacy exports remain for compatibility. Runtime still owns cart mutations, modal DOM and some navigation effects.
- Page visibility now follows route mounting rather than DOM toggling. Page-local state resets on navigation.
- No backend/auth security changes. Build and browser verification required.

## V8 — Design system
- CSS split into 21 ordered modules; concatenated source is identical to V7. Do not reorder imports without visual regression testing.
- Shared PriceDisplay, QuantitySelector and EmptyState are integrated. BaseButton and BaseInput are available but not migrated globally.
- Typed currency formatter and product data. Strict mode was already enabled in V7; legacy runtime still uses @ts-nocheck.
- Static CSS parsing and archive integrity checked; build, typecheck and visual regression not verified.

## V9 — Production engineering scaffold

- Node 22 recommended. `npm install`, `npm run dev`; `npm run check` runs typecheck, unit tests and build. After building, run `npx playwright install chromium` and `npm run test:e2e` (27 route/viewport smoke cases, screenshots in test-results).
- Copy `.env.example` to `.env.local` if configuring the catalog service. The new service supports mock and remote adapters; existing storefront pages still consume local mock data directly. Switching the environment does NOT switch the entire UI to a backend. Remote endpoints `/products` and `/products/:id` and auth/order interfaces are proposals, not verified contracts. No real login or payment.
- Routes use dynamic imports. Existing compatibility runtime remains. CSS and page templates are unchanged.
- Docker: `docker build -t dopmart .` then `docker run --rm -p 8080:80 dopmart`. Nginx serves SPA routes; `/api/` intentionally returns 501 until configured. Vite env is public and build-time only; never put secrets there.
- GitHub Actions workflow is supplied but not executed or pushed. No lockfile generated; after successful install commit package-lock.json and switch CI/Docker to npm ci.
- Verification: standalone TypeScript compile of HTTP client, contracts, product types/data and currency utility, plus Node assertions. Full Vue build, Vitest, Playwright, Docker and CI are unverified because offline npm install failed (ENOTCACHED).

## V10 — Release candidate 1 (not release-approved)
- Remote mode loads and validates the product list before mounting; mock remains default. Remote authentication/orders are not implemented. Existing product IDs should be preserved by backend; invalid saved cart IDs are discarded. Remote empty lists are rejected because legacy UI assumes at least one product.
- Shared typed cart calculation used by page and legacy checkout; unknown IDs ignored, coupon bounded, existing demo shipping policy retained. Cart quantity capped on add/change. Old modal checkout now routes to checkout instead of constructing an invalid order.
- Added cart and product validation unit tests and browser page-error assertions.
- Verification: standalone strict TypeScript compilation of product data, cart totals and validation passed; 8 Node assertions passed. npm install --offline failed ENOTCACHED (@playwright/test). Full Vue typecheck, build, Vitest, Playwright, Docker and pixel comparison NOT verified. No lockfile. Legacy runtime and inline modal handlers remain. Do not deploy as production commerce until these gates pass and backend validates prices, stock, auth and payments.

## RC2 QA
Fixed stock cap and duplicate FREESHIP discount in cartTotals. Independent strict TypeScript compilation and 11 Node assertions passed. Full build and browser tests blocked by npm registry DNS (EAI_AGAIN) and missing offline cache (ENOTCACHED). Shipping remains free by default as in RC1; voucher minimum order policy not implemented.


## Storefront UI consistency (Phase 1–2)

- Use `--commerce-content-max` and `--commerce-content-gutter` for outer content rails; retain full-bleed campaign artwork and existing inner checkout grids.
- Use `CommercePageHeading` and `SectionHeader` for standard headings; campaign and auth artwork retain their own hierarchy.
- Use `DopSelect` for custom selects, preserving keyboard interaction and existing change events. Shared controls use `--commerce-touch`, `--commerce-control-radius`, `--commerce-control-line`, and `--commerce-focus`.
- Preserve `VoucherTicket` and existing eligibility/checkout logic; do not duplicate voucher presentation.
- Verify desktop and mobile routes, keyboard focus, reduced motion, sticky header and fixed purchase rails before merging. Visual QA and CI are required; source inspection alone is not acceptance.
