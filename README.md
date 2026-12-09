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

## Local development (Windows)

1. Install Node.js 22 and PostgreSQL 16, then ensure the PostgreSQL service is running on port 5432.
2. Ensure the PostgreSQL Windows service is running and `psql` is available (the setup script searches the standard installation folder).
3. Install dependencies: `npm ci`.
4. Configure `apps/api/.env` with `DATABASE_URL`, `PG_ADMIN_USER` (normally `postgres`), optional `PG_ADMIN_PASSWORD` (leave blank to enter it when prompted), `JWT_SECRET` (at least 32 characters), `ADMIN_EMAIL` and `ADMIN_PASSWORD`.
5. Configure `apps/admin/.env.local` and `apps/storefront/.env.local` with `VITE_API_BASE_URL=http://localhost:3000/api`.
6. Initialize or update the database:
   ```bash
   npm run db:setup
   ```
   This single command connects to local PostgreSQL, creates the application role and database if missing, validates the schema, applies committed migrations, generates Prisma Client, inserts the 7 canonical categories, and creates any missing 3 staff + 3 customer starter accounts. Existing roles, databases, passwords and data are preserved.
7. Newly generated passwords are written to the ignored root file `TEST_LOGIN_ACCOUNTS.generated.md`. The tracked `apps/TEST_LOGIN_ACCOUNTS.md` lists account identities only. No products, inventory, orders, promotions or QA fixtures are inserted.
8. Start each service in a separate terminal:
   ```bash
   npm run dev:api
   npm run dev:admin
   npm run dev:storefront
   ```
   Or start all three together with `npm run dev:all`.

## Database command contract

| Command | Purpose | Environment |
| --- | --- | --- |
| `npm run db:setup` | Create missing PostgreSQL role/database, deploy migrations, generate Prisma Client, seed canonical categories and create missing starter accounts | Local/dev database only |
| `npm run db:validate` | Validate `schema.prisma` without changing the database | Any |
| `npm run db:generate` | Generate Prisma Client; does not apply migrations | Any |
| `npm run db:status` | Show applied/pending/failed migration status | Configured database |
| `npm run db:migrate` | Create/apply development migrations with Prisma Migrate | Local development database only |
| `npm run db:deploy` | Apply committed migrations; never creates migration files | QA/staging/production deployment |
| `npm run db:seed` | Insert QA catalog, inventory, customers, orders and movements | Disposable QA database only |

Rules:
- Edit `apps/api/prisma/schema.prisma` as the canonical schema. Do not hand-edit an already-applied migration to change a deployed database; add a new migration instead.
- For first-time local setup, use `npm run db:setup` after PostgreSQL and `apps/api/.env` are ready. For schema development, use `db:validate` → `db:migrate` → review generated SQL → `db:generate` → typecheck/tests.
- During deployment: back up the database and product-image volume, check `db:status`, run `db:deploy`, then generate/build and run smoke tests.
- `db:deploy` is not part of `build`; build must never mutate a database.
- Never run `db:migrate` against production. Never run `db:seed` against production or a database containing real customer/order data.
- The 3 starter staff accounts use least-privilege roles (`SUPER_ADMIN`, `STORE_MANAGER`, `PRODUCT_MANAGER`); 3 customer accounts are created separately. Existing accounts are preserved and the setup can be rerun safely. Generated passwords are saved to the ignored local file. Base seed inserts only canonical categories; it does not run QA seed or invent product/stock/order data.
- QA seed requires the explicit environment flag `QA_DISPOSABLE_DB=yes`. Set it only in the isolated QA environment; the CI workflow does this automatically.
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
