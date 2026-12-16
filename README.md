# DOP Mart

## Runtime architecture

Admin and Storefront use the real API. There is no runtime mock mode, mock API adapter, mock catalog, or demo-login shortcut. Demo accounts are inserted only by the explicit database DML bootstrap. Product images are stored as files on the API host; the database stores only the relative `Product.imagePath`. Combo artwork is composed from current component-product images. No generated SVG, Base64, stock-image or placeholder fallback is used.

### One checkout and reporting API

- Development: `npm run dev:all` (also `npm run dev`). The API is Nest on port 3000.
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
