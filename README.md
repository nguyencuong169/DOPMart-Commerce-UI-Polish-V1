# DOP Mart

## Runtime architecture

Admin and Storefront use the real API. There is no runtime mock mode, mock API adapter, mock catalog, demo login, or sample login account. Vite configuration and package scripts do not force mock mode.

Product image storage:
- API accepts product image uploads and stores the file under `uploads/products/`.
- Database stores only the relative `Product.imagePath`.
- Admin and Storefront resolve the relative path against `VITE_API_BASE_URL`.
- Combo artwork is composed only from the image paths of its component products.
- Missing/failed images remain absent. No generated product SVG, Base64 image, stock image, or product-image placeholder fallback is used.

Guest cart persistence stores only the visitor's own selected items while unauthenticated. It is not a product catalog, order history, or API substitute.

## Local development

1. Install dependencies: `npm install`.
2. Configure `apps/api/.env` with `DATABASE_URL`, `JWT_SECRET`, `ADMIN_EMAIL` and `ADMIN_PASSWORD`.
3. Configure `VITE_API_BASE_URL=http://localhost:3000/api` in the Vite environment for Admin and Storefront.
4. Generate Prisma Client and apply migrations:
   ```bash
   npm run db:generate
   npm run db:deploy
   ```
5. Create the administrator from the environment variables:
   ```bash
   npm run admin:create -w @dopmart/api
   ```
6. Start the services:
   ```bash
   npm run dev:api
   npm run dev:admin
   npm run dev:storefront
   ```

## Verification

```bash
npm run typecheck
npm run test
npm run build
npm run test:e2e -w @dopmart/storefront
```

GitHub Actions also runs database-backed acceptance tests against a disposable PostgreSQL database.

## Test data boundary

- Storefront unit-test catalog fixtures live under `apps/storefront/tests/fixtures/` and are not imported by production source.
- `apps/api/prisma/seedCatalog.ts` and `apps/api/prisma/seed.ts` provide catalog, inventory, customer, order and promotion fixtures for disposable QA databases only. They are not runtime data providers. Never run `npm run db:seed` against production.
- QA promotion codes are `QA10`, `QA20K` and `QAFREE`; they exist only in the disposable QA seed.

## Product image storage deployment

Configure `PRODUCT_IMAGES_ROOT` to a persistent volume shared by every API instance using the same database. Review `apps/api/PRODUCT_IMAGE_STORAGE.md` before deployment. Do not rely on an ephemeral container filesystem for uploaded product images.
