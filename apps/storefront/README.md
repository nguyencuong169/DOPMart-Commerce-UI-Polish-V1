# DOP Mart Storefront

## Runtime data policy

The Storefront uses the real API. It defaults to same-origin `/api`, with Vite forwarding local API and image requests to port 3000.

Products, categories, combos, promotions, customer profile, addresses, wishlist and orders are read from API endpoints. Product images are rendered only from the API-provided `imagePath` under `uploads/products/`. Combo artwork is composed only from the images of its real component products. Missing or failed images stay absent; there is no SVG, Base64, stock-art or generated-artwork fallback.

Guest cart persistence in browser storage is intentional and contains only the visitor's own selections until login; it is not a product-data source and is synchronized with the API after authentication.

## Development

From the repository root:

```bash
npm install
npm run dev:api
npm run dev:storefront
```

Set `VITE_API_BASE_URL` only when the browser should use a different API origin. In a same-origin deployment, route `/api` and `/uploads` to the API host.

Build and verify:

```bash
npm run typecheck -w @dopmart/storefront
npm run test -w @dopmart/storefront
npm run build -w @dopmart/storefront
npm run test:e2e -w @dopmart/storefront
```

The files under `tests/fixtures` are isolated unit-test fixtures and are not imported by production runtime code. Initial database records are created only by `apps/api/prisma/dml.sql`; there is no Prisma TypeScript seed workflow.

## Storefront page rhythm

Use the shared `.container` for the outer page rail. In
`src/assets/styles/overrides/commerce-v235.css`, the commerce tokens define
page entry/exit space, breadcrumb rhythm, and three heading roles:
`--commerce-page-title-font`, `--commerce-section-title-font`, and
`--commerce-panel-title-font`. Shared treatments are wired in
`src/assets/styles/components/commerce-rhythm.css`. Reuse the role appropriate
to the content rather than sizing headings per route.

Campaign headings on Home and Deals are a separate display treatment, not an
extra page title. Cart and checkout keep the step navigator as the visible
orientation cue. On phones, catalog category pills can carry the category
context; search still shows the actual query. Authentication uses the title of
the current task as the page heading, with the brand promise as supporting
copy. Keep the common page edges while allowing narrower forms and
full-bleed imagery inside them.

Use the compact gap, stack, and panel-padding tokens for secondary commerce
components. Remove unused wrappers and excess padding without shrinking
touch targets or changing artwork frames. Keep empty states centered with an
explicit next action when no results or records are the primary content.
