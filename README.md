# DOP Mart — current production data policy

The Admin and Storefront run against the real API only. There is no runtime mock mode, mock API adapter, mock catalog, demo login or sample account. Vite does not override API mode, and build scripts / CI do not enable mock mode.

Product images are stored by the API under `uploads/products/`; the database stores the relative `imagePath`. Admin and Storefront resolve that path against `VITE_API_BASE_URL`. Storefront combo artwork is composed from the API images of its component products. Missing or failed images remain absent: no generated SVG artwork, Base64, stock image or placeholder-image fallback is used.

Guest cart storage is only a temporary persistence mechanism for the visitor's own cart selections; it is not a mock product/order database. Unit-test fixtures are isolated under `apps/storefront/tests/fixtures`. The API catalog seed is used for disposable QA databases only and is not imported by runtime application code. Do not run seed commands against production.

## Local API setup

Set `DATABASE_URL`, `JWT_SECRET`, `ADMIN_EMAIL` and `ADMIN_PASSWORD` in `apps/api/.env`. Configure `VITE_API_BASE_URL=http://localhost:3000/api` in the Admin and Storefront Vite environments. Run `npm install`, `npm run db:generate`, `npm run db:deploy`, `npm run admin:create -w @dopmart/api`, then start `npm run dev:api`, `npm run dev:admin` and `npm run dev:storefront`.

---

# DOP Mart V16

Based on V15. Storefront unchanged; Admin Orders now reads backend and updates order status. Other admin screens retain V15 behavior.

## Local setup

Run `npm install`, `docker compose up -d db`, copy apps/api/.env.example to apps/api/.env and configure DATABASE_URL and JWT_SECRET. Run `npm run db:generate`, `npm exec -w @dopmart/api -- prisma migrate dev --name commerce`, `npm run db:seed`, then configure ADMIN_EMAIL and ADMIN_PASSWORD and run `npm run admin:create -w @dopmart/api`. Run dev:api, dev:admin, dev:storefront separately from root.

## API (prefix /api)

POST customer/register {email,name,password}; POST customer/login {email,password} returns opaque token. Send Authorization: Bearer TOKEN to commerce endpoints. GET commerce/cart; PUT commerce/cart/:id {quantity} (0 removes); POST commerce/checkout {key,address,phone,recipient,payment:"cod",code?}; GET commerce/orders; POST commerce/logout. Checkout key should be unique per intended order and reused on retry. Admin staff token: GET admin/orders, PATCH admin/orders/:id {status}; GET admin/promotions, PUT admin/promotions/:code {kind,value,minimum,quantityLimit?,active,startsAt?,endsAt?}. Kinds fixed, percent, shipping; quantityLimit=0 means unlimited, cancelled orders do not consume a use. Shipping fee is provisional 15000 VND. No stacking. Order states pending -> confirmed -> shipping -> completed; pending/confirmed -> cancelled.

## Limitations

Backend source only, no full build or database runtime verified. Eight pure domain assertions passed in Node 22. Storefront checkout and customer login remain mock; promotions admin page remains mock. No flash sale, combo, payment gateway, customer refresh or rate limiting. Serializable transaction conflicts may require retry with same checkout key. No production deployment or GitHub push. Migration must be generated and tested locally. Existing V15 security limitations remain. Do not expose publicly.

## V17 integration

Set storefront `.env.local`: VITE_API_MODE=remote and VITE_API_BASE_URL=http://localhost:3000/api. Follow V16 database setup. Customer login uses email, registration requires 12-character password. Remote cart checks out all items, COD only, server quote required. Tokens are memory-only. Admin promotions now uses API. Account editing, wishlist, dashboard, CMS and legacy demo interactions remain incomplete. No runtime acceptance.

## V18 hardening

Single-process IP rate limiting (10 auth requests/minute), security headers, configurable CORS, production Swagger disabled by default, bounded JWT input, checkout conflict recovery, cancellation overflow protection and database indexes. No UI/CSS changes. Run `npm run test -w @dopmart/api`. CI workflow uses a disposable PostgreSQL database and db push (not a production migration). Remaining: distributed rate limiting, HTTPS/reverse proxy, refresh reuse detection, full integration and browser acceptance, lockfile and production migrations.

## V19 — acceptance candidate (NO-GO)

V18 source retained. New `qa/acceptance.mjs` exercises a disposable seeded database via HTTP, including authorization, cart, quote, checkout replay, cancellation and stock restoration. It creates test records; never run against production. Set QA_DISPOSABLE_DB=yes, ADMIN_EMAIL, ADMIN_PASSWORD and optionally API_BASE, then run `node qa/acceptance.mjs` with API running. CI includes this script and uploads available evidence. CI has not been executed. Existing Playwright suite covers nine storefront routes at three viewport widths in mock mode; admin screenshots and visual comparison with original HTML are outstanding. Local API unit runner: 11/11 passed. Dependency installation blocked (offline ENOTCACHED; online attempt timed out). No full build, database migration, HTTP acceptance, browser acceptance or performance benchmark verified. No GitHub push. See QA-RESULTS.txt.

## V19 RC2 mapping

See `qa/mapping/AUDIT.md`, `feature-matrix.csv`, `source-inventory.json`. Static audit only; application source unchanged.

## RC3 (partial backend completion)

Product metadata, category metadata, profile/address/wishlist, selected cart checkout, public homepage/promotions, banner/customer/dashboard endpoints. Existing admin and storefront unchanged. Run prisma migrate dev --name rc3_mapping after generating client. No migration generated here. Flash sales, combos, staff/settings, default addresses, payment and full integration remain pending. Banner assets must be local /assets/ paths.

## RC4 Admin integration

Product metadata, category icon/order, banner upsert, customer read-only list, dashboard metrics and inventory history now use RC3 APIs. Banner rendering in storefront is deferred. No new database migration. Staff/settings/reports remain mock. Runtime verification pending.

## RC5 — Scope cleanup and synchronization (partial)

Removed fake staff/settings pages and unused proposed service contract. Staff authentication, RBAC and security probe endpoints retained (acceptance depends on them). Categories, new/featured shelves, selected checkout, wishlist, profile, addresses and public promotions connected at source level. Remote account no longer initializes demo personal data. Combo bundle discount hidden in remote mode; standalone combo SKUs remain. No new payment integration. Banner API remains pending frontend integration; address default/edit, staff management, accurate cart quote, visual QA and full runtime acceptance remain pending. No production readiness claim.

## RC5.1

Connects homepage banner API as a separate strip (preserves original hero), address editing and selection, configurable admin API base, stale quote response protection, empty catalog navigation, and hides unsupported loyalty advertising. Removes unused admin/access probe and redundant homepage product queries (catalog is authoritative). Banner assets must be deployed separately under /assets; no upload service. Existing security probe retained for acceptance. No runtime build or browser validation: dependency installation blocked. Staff management, cart quote, actual bestseller ranking, combo rules and full UI QA remain open.

## RC5.2 — isolated demo database and staff management

Run from repository root after installing dependencies. Start local PostgreSQL using `docker compose up -d`. Create a separate database `dopmart_demo` (for example `docker compose exec postgres createdb -U dopmart dopmart_demo`, adjusting service name if necessary). Copy `apps/api/.env.example` to `apps/api/.env`, change DATABASE_URL database name to dopmart_demo, set JWT_SECRET to a random secret of at least 32 characters, ALLOW_DEMO_SEED=true and DEMO_PASSWORD to a private password of 12–256 characters. Run `npm run db:generate`, `npm run db:migrate -- --name init` (or run `npx prisma migrate dev --name init` inside apps/api), `npm run db:seed`, then `npm run db:demo`. Demo seed is local-only, non-production, non-destructive, and does not reset existing accounts or orders. Use super_admin@demo.invalid or customer1@demo.invalid with your configured password. Five staff roles, six customers, six orders across statuses, six addresses, six wishlist and cart entries, three vouchers. Existing catalog seed supplies 45 products and seven categories. No live database was initialized in this environment. Staff UI/API added, not runtime tested. Remaining RC5 cleanup and visual QA pending.

## Commerce UI Polish V1

CSS override and two Vue templates updated. Existing layout and API retained. No runtime validation.


## Group ordering (RC5.3)
Storefront group ordering uses a persistent server-side group session. The owner creates a group with a 15, 30 or 60-minute participation window; the owner's available products and managed combos from the personal cart are copied into the group as the owner's starting contribution. Members join with the private invite URL and edit only their own quantities. The owner can extend an open group, then explicitly lock it. Expiry locks the group without placing an order. Only the owner can quote and place one COD order for the aggregate group basket. The server rechecks current prices, active products and stock in a serializable transaction, requires the checkout total to match the latest quote, deducts stock once, and uses an idempotency key. Members must be signed in. Apply the committed migration before using the feature with `npm run db:generate` followed by `npm run db:deploy` (use `npm run db:migrate` only when creating new development migrations). Verify `DATABASE_URL` points to the intended database first. QA acceptance now includes the group invitation, membership, lock, quote, owner-only checkout, idempotency and stock-deduction flow. Runtime QA has not yet been confirmed in this environment.


## Database change discipline

Every database change must be delivered atomically in one pull request: update the Prisma schema, add a forward-only SQL migration, update API/domain contracts and Admin/Storefront types or fixtures that consume the changed field, and add regression coverage. Never rewrite an already-applied migration. Before merge, run `npm run db:validate -w @dopmart/api`, `npm run db:generate -w @dopmart/api`, `npm run test -w @dopmart/api`, and the API/Admin/Storefront typechecks/builds. Deploy with `prisma migrate deploy` only after verifying the target `DATABASE_URL`; do not reset or reseed production data to apply migrations.
