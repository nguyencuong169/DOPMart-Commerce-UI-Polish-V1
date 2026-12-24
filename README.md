# DOP Mart

## Runtime architecture

Admin and Storefront use the real API. There is no runtime mock mode, mock API adapter, mock catalog, or demo-login shortcut. Demo accounts are inserted only by the explicit database DML bootstrap. Product images are stored as files on the API host; the database stores only the relative `Product.imagePath`. Combo artwork is composed from current component-product images. No generated SVG, Base64, stock-image or placeholder fallback is used.

### One checkout and reporting API

- Development: `npm run dev` starts the API, Storefront and Admin. The API is Nest on port 3000.
- Built app: configure `DATABASE_URL` and `JWT_SECRET` in `apps/api/.env` (or inject them on the API host), then from the repository root run `npm run build`, then `npm start`. Root startup changes into `apps/api`, so it reuses the same API environment and relative upload paths. This uses the **same Nest API** and serves the built main Storefront; Admin and v43 can still be hosted separately. Production should use `NODE_ENV=production` and explicit `CORS_ORIGINS` for any separate frontends.
- Older launchers that invoke `server.ts` now use the same built Nest app. Existing databases must be configured through `DATABASE_URL`; the old Express `SQL_*` connection variables are not used. Do not run `db:setup` to switch runtimes.

See [checkout and revenue rules](docs/checkout-revenue.md) for reconciliation and acceptance checks.

## Vue 3 storefront prototype v43

[The v43 prototype](prototypes/storefront-v43/README.md) lives in `prototypes/storefront-v43/` with its own dependencies, Vite entry point, styles and build output. The homepage and its linked catalog views read the existing database through `/api`. The dev and preview servers proxy API and image requests to port 3000. V43 renders its own commerce screens and calls the real API in normal mode. Use `?demo=1` only for the isolated simulation.

| Service | Local URL |
| --- | --- |
| API | `http://localhost:3000/api` |
| Storefront | `http://localhost:5173` |
| Admin | `http://localhost:5174` |
| Vue 3 prototype v43 | `http://localhost:5175` |

With Node.js 22.18 or newer, run these commands from the repository root:

```sh
npm ci --prefix prototypes/storefront-v43
npm run dev:v43
```

To start all four services after the main app setup below, run `npm run dev:all:v43`. Starting the applications does not synchronize catalog images or seed the database. Run `npm run test:v43` or `npm run build:v43` to check the prototype separately.

## Local demo data

Install Node.js 22.18+, PostgreSQL and both dependency sets (`npm ci` and `npm ci --prefix prototypes/storefront-v43`).
Configure the local copy of `apps/api/.env` to use a **disposable** PostgreSQL database such as `dopmart_demo`, owned by the configured role, and set `JWT_SECRET`. Stop the API before resetting. If the role has CREATEDB, setup can create the database on first run. Otherwise create it once in pgAdmin.

```sh
npm run db:setup
npm run dev:all:v43
```

`db:setup` is the only demo reset command. It replaces the recognized demo database’s public schema in one transaction, runs `ddl.sql` and `dml.sql`, verifies the fixtures, and writes new credentials to the Git-ignored `TEST_LOGIN_ACCOUNTS.generated.md`. It does not require `psql` in PATH. Do not run setup after a pull if you want to keep using the existing DB. For the V43 UI on that DB, keep the current API configuration and start with `npm run dev:all:v43`.

Setup refuses an existing schema, non-local hosts and non-demo database names. It never drops data or synchronizes image files. The terminal and Git-ignored `TEST_LOGIN_ACCOUNTS.generated.md` show the demo logins.

The existing API DB remains authoritative. To build a demo from it, run the read-only export on the API host first. See [database workflow](docs/database-workflow.md) for commands, exactly what is exported and how to keep API image files available.

## Separate local and production pilot databases

Configure `DATABASE_URL_LOCAL` and `DATABASE_URL_PRODUCTION` in `apps/api/.env` (never commit credentials). The production URL must name `dopmart-production`. When only a local `DATABASE_URL` is supplied, production setup derives the separate production database on the same loopback server.

- `npm run db:local` / `npm run db:prod`: select the saved connection, then restart the API. The selected profile is saved as `DOPMART_DB_PROFILE` in the API .env; stale terminal URLs for known local/production profiles on the same server cannot override it. Unexpected targets fail closed. `npm run db:status` uses the same resolver, verifies the connected DB/schema and checks Product.createdAt without printing credentials. Environment-only deployments are unchanged; QA on a disposable database may explicitly select `DOPMART_DB_PROFILE=environment` in the test process. Start with the same `npm run dev` (or `npm run dev:all:v43`) after selecting a profile; separate profile-specific dev commands are unnecessary.
- `npm run db:setup`: same guarded demo setup; first select the local profile. The exact `dopmart-local` name is supported with the existing disposable-demo safeguards. Remove the legacy `DOPMART_CONFIRM_LOCAL_RESET=dopmart` if using another demo name.
- `npm run db:seed:production`: the single production bootstrap/reset command; uses `apps/api/prisma/ddl.sql` + `dml.production.sql`, generates fresh seed credentials and selects the production profile automatically. **Stop the API and close all connections to the production database first.** If the target is empty or missing, initialize it. If it is an existing recognized DOP Mart production database, enter exactly `RESET dopmart-production` when prompted. All historical orders, inventory changes, vouchers, stored-value balances, accounts and classifieds are absent from the new active DB; the old DB is retained under a unique `dopmart-production-backup-...` name. A new temporary DB is seeded and reconciled before the two names are swapped in one PostgreSQL transaction. Seed/swap failures leave the original DB intact; no connections are forcibly terminated. Do not run this command for routine schema upgrades. The archive is on the same PostgreSQL cluster, not a substitute for an independent backup. For deliberate noninteractive automation only, use `npm run db:seed:production -- --confirm-reset=dopmart-production`; the old persistent reset environment flag is refused.
- If the application role lacks `CREATEDB`, configure `DATABASE_ADMIN_URL` in the Git-ignored `apps/api/.env` (an authorized PostgreSQL role connected to `postgres`, same host and port as `DATABASE_URL_PRODUCTION`). The script creates the missing/candidate DB with the application role as owner and seeds only via the application connection. For an existing-DB replacement, the maintenance role also needs permission to rename both DBs; the app owner must otherwise have CREATEDB. Prefer the env file to passing secrets on the command line. You may alternatively pass `--admin-url` (forwarded by `npm run db:seed:production -- --admin-url=...`). For a missing DB only, on loopback an installed `psql` may use existing noninteractive PostgreSQL credentials on the exact specified host and port. Replacement requires a valid maintenance connection. No `sudo` or schema grants are attempted. Remove the admin URL after initialization.
- The approved production pilot contains 16 SKUs, 17 sale units, 66 physical units and the opening receipt PN-PROD-OPENING-01; 4 staff (one SUPER_ADMIN and three STORE_MANAGER: Hùng Cường, Tú Anh, Ngọc Ánh) and 3 customer accounts, no demo orders, promotions or combos; five prepaid plans available for purchase (100k, 200k, 300k, 500k and 1,000k). Initial randomly generated passwords are written to the Git-ignored `PROD_LOGIN_ACCOUNTS.generated.md`; protect the file and change the passwords upon handover.

- To update an **existing recognized production database** without resetting business data, stop the API, back up the database and credential report, then run `npm run db:sync:production` with an explicit `DATABASE_URL_PRODUCTION`. This applies the additive group-order allocation column and 15 performance indexes from the shared DDL, generates the matching Prisma Client, provisions or renames the four seed admin accounts, and adds five default prepaid gift-card denominations without overwriting existing prices. Existing passwords and roles are preserved; conflicts with non-seed identities, disabled staff or unexpected roles abort the transaction. The generated Markdown report includes new passwords and existing passwords only when the previous private report matches their current hashes. Otherwise it indicates that the password was not changed. It does not run the seed DML, reset the database or change the active profile. No separate SQL or Prisma generation command is needed. Never run the reset command for routine upgrades.

## In-app notifications

The Storefront bell shows checkout and delivery updates for a signed-in customer.
A group member opens the shared room; only the owner opens the personal order.
The Admin bell shows new online orders to staff with Orders access. Reading a
notice applies only to that account. The inbox shows the 50 newest notices and
counts all unread notices. An authenticated SSE stream refreshes the inbox
after checkout, a status change or a read receipt. PostgreSQL `LISTEN/NOTIFY`
carries only invalidation signals across API instances, after commit. The UI
reconnects and refreshes the authoritative inbox; the 30-second visible-tab
poll remains available if streaming is interrupted. No browser push, SMS or
email delivery is configured.

Run the API with a PostgreSQL URL that supports a session connection for
`LISTEN` (direct PostgreSQL or session pooling). Proxies must allow streaming
on `/api/commerce/notifications/events` and `/api/admin/notifications/events`
without buffering. The canonical DDL includes notification tables and indexes.
Checkout and order status changes write notifications in the same transaction.

QA: with a disposable local DB named `dopmart_qa_*` prepared by `db:setup`,
start its local API and run
`DOP_NOTIFICATIONS_FIXTURE=1 DOP_NOTIFICATIONS_API=http://127.0.0.1:3000/api node apps/api/tests/notifications.integration.mjs`
with the matching `DATABASE_URL`. The test creates synthetic customers and
orders and checks duplicate requests, rollback, permissions, read isolation
and SSE delivery. Set `DOP_NOTIFICATIONS_STREAM_API` to a second local API
against the same test database to verify delivery across instances.

### DOP Mart news and offers

Storefront customers can independently opt into **Tin DOP Mart** and
**Khuyến mãi** in Account → Thông báo, also linked from the in-app inbox.
Both are off by default and switching them off does not stop order alerts.

Admin **Tin DOP Mart** is available only to super admins and store managers.
They create/edit a draft, review the live count of subscribers, then confirm
publication. The database rechecks the draft revision and audience before
recording one notification per eligible account, in one transaction. A
changed draft or count must be reviewed again; retries do not duplicate sends.
Offers link to the Storefront deals page; a general news item may have no link.
Campaigns use the same SSE inbox; no email, SMS or browser push is sent.

The demo DML includes a draft and a historical campaign. Customers start with both subscriptions off.
For an end-to-end API check on a freshly seeded disposable database, run
`DOP_ANNOUNCEMENTS_FIXTURE=1 DOP_ANNOUNCEMENTS_API=http://127.0.0.1:3000/api node apps/api/tests/announcements.integration.mjs`
with the matching local `DATABASE_URL`. It publishes only synthetic test campaigns.
