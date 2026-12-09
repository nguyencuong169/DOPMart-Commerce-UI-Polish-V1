# DOP Mart Storefront

## Runtime data policy

The Storefront has one data source: the real API configured by `VITE_API_BASE_URL` (defaults to `http://localhost:3000/api` for local development). There is no mock API adapter, mock catalog, demo login, sample account, or local fake order history.

Products, categories, combos, promotions, customer profile, addresses, wishlist and orders are read from API endpoints. Product images are rendered only from the API-provided `imagePath` under `uploads/products/`. Combo artwork is composed only from the images of its real component products. Missing or failed images stay absent; there is no SVG, Base64, stock-art or generated-artwork fallback.

Guest cart persistence in browser storage is intentional and contains only the visitor's own selections until login; it is not a product-data source and is synchronized with the API after authentication.

## Development

From the repository root:

```bash
npm install
npm run dev:api
npm run dev:storefront
```

Configure `apps/storefront/.env.local` with:

```env
VITE_API_BASE_URL=http://localhost:3000/api
```

Build and verify:

```bash
npm run typecheck -w @dopmart/storefront
npm run test -w @dopmart/storefront
npm run build -w @dopmart/storefront
npm run test:e2e -w @dopmart/storefront
```

The files under `tests/fixtures` are isolated unit-test fixtures and are not imported by production runtime code. The API's `prisma/seedCatalog.ts` is used only by the disposable QA/database seed workflow; it is not a runtime fallback or mock adapter.
