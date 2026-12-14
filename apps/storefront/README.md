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
