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

1. Install dependencies: `npm ci`.
2. Start PostgreSQL: `docker compose up -d db`.
3. Configure `apps/api/.env` with `DATABASE_URL`, `JWT_SECRET`, `ADMIN_EMAIL` and `ADMIN_PASSWORD`.
4. Configure `VITE_API_BASE_URL=http://localhost:3000/api` in the Vite environment for Admin and Storefront.
5. Validate the Prisma schema and apply development migrations (creates a new migration when the Prisma schema changes):
   ```bash
   npm run db:validate
   npm run db:migrate
   ```
6. Generate the Prisma Client:
   ```bash
   npm run db:generate
   ```
7. Create the administrator:
   ```bash
   npm run admin:create -w @dopmart/api
   ```
8. Start the services in separate terminals:
   ```bash
   npm run dev:api
   npm run dev:admin
   npm run dev:storefront
   ```

## Database command contract

| Command | Purpose | Environment |
| --- | --- | --- |
| `npm run db:validate` | Validate `schema.prisma` without changing the database | Any |
| `npm run db:generate` | Generate Prisma Client from the schema; does not apply migrations | Any |
| `npm run db:status` | Show applied/pending/failed migration status | Configured database |
| `npm run db:migrate` | Create/apply development migrations with Prisma Migrate | Local development database only |
| `npm run db:deploy` | Apply committed migrations; never creates migration files | QA/staging/production deployment |
| `npm run db:seed` | Insert QA catalog, inventory, customers, orders and movements | Disposable QA database only |

Rules:
- Edit `apps/api/prisma/schema.prisma` as the canonical schema. Do not hand-edit an already-applied migration to change a deployed database; add a new migration instead.
- During development: `db:validate` → `db:migrate` → review generated SQL → `db:generate` → typecheck/tests.
- During deployment: back up the database (and product-image volume), check `db:status`, run `db:deploy`, then generate/build and run smoke tests.
- `db:deploy` is not part of `build`; build must never mutate a database.
- Never run `db:migrate` against production. Never run `db:seed` against production or a database containing real customer/order data.
- Seed requires the explicit environment flag `QA_DISPOSABLE_DB=yes`. Set it only in the isolated QA environment; the CI workflow does this automatically.
- If Prisma reports P3009, stop. Inspect the failed row and logs in `_prisma_migrations`, compare actual schema/data state, and only then decide whether to resolve the migration as rolled back or applied. Do not delete migration history or blindly rerun deployment.

## Verification

```bash
npm run check
npm run test:e2e -w @dopmart/storefront
```

GitHub Actions runs database-backed acceptance tests against a disposable PostgreSQL database.

## Test data boundary

- Storefront unit-test catalog fixtures live under `apps/storefront/tests/fixtures/` and are not imported by production source.
- `apps/api/prisma/seedCatalog.ts` and `apps/api/prisma/seed.ts` provide fixture data for disposable QA databases only. They are not runtime data providers.
- QA promotion codes are `QA10`, `QA20K` and `QAFREE`; they exist only in the disposable QA seed.

## Product image storage deployment

Configure `PRODUCT_IMAGES_ROOT` to a persistent volume shared by every API instance using the same database. Review `apps/api/PRODUCT_IMAGE_STORAGE.md` before deployment. Do not rely on an ephemeral container filesystem for uploaded product images.
