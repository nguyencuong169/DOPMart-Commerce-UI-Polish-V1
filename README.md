# DOP Mart

**Already set up?** Run `npm run dev` for local development. For Windows setup, an uncertain target or an existing database, start with the [DOP Mart database guide](docs/database-workflow.md). Never reset a database as part of a routine pull.

## Runtime architecture

Admin and Storefront use the real API. There is no runtime mock mode, mock API adapter, mock catalog, or demo-login shortcut. Demo accounts are inserted only by the explicit database DML bootstrap. Product images are stored as files on the API host; the database stores only the relative `Product.imagePath`. Combo artwork is composed from current component-product images. No generated SVG, Base64, stock-image or placeholder fallback is used.

### One checkout and reporting API

- Development: `npm run dev` starts the API, Storefront and Admin. The API is Nest on port 3000.
- Built app: configure `DATABASE_URL` and `JWT_SECRET` in `apps/api/.env` (or inject them on the API host), then from the repository root run `npm run build`, then `npm start`. Root startup changes into `apps/api`, so it reuses the same API environment and relative upload paths. This uses the **same Nest API** and serves the built main Storefront; Admin and v43 can still be hosted separately. Production requires `NODE_ENV=production` and explicit `CORS_ORIGINS` for any separate frontends. See the [production security checklist](apps/storefront/deploy/PRODUCTION_SECURITY.md) before exposing the shop. The existing development LAN/IP workflow is retained; use `DOP_DEV_LAN=0` for localhost-only sessions and exact `DOP_DEV_ALLOWED_HOSTS` for custom DNS names. Never expose dev/preview ports to the internet.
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

To start all four services after initial setup, run `npm run dev:all:v43`. Starting the applications does not synchronize catalog images or seed the database. Run `npm run test:v43` or `npm run build:v43` to check the prototype separately.

## Database operations

Use the [database guide](docs/database-workflow.md) to select a profile, initialize a disposable demo, review an existing production database or plan a deliberate replacement. For a new or existing production database, use `npm run db:production`. It initializes a new database with the production baseline or checks, backs up and reconciles an existing database, asking before changes, then selects the production profile on success. All database npm scripts live at the root. Destructive reset is a documented DBA-only direct entry point, not an npm script. Store database credentials only on the API host. The [Windows setup guide](SETUP_AND_TEST_GUIDE.md) covers installation and application startup.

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
