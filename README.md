# DOP Mart

## Runtime architecture

Admin and Storefront use the real API. There is no runtime mock mode, mock API adapter, mock catalog, or demo-login shortcut. Demo accounts are inserted only by the explicit database DML bootstrap. Product images are stored as files on the API host; the database stores only the relative `Product.imagePath`. Combo artwork is composed from current component-product images. No generated SVG, Base64, stock-image or placeholder fallback is used.

## Local development on Windows

1. Install Node.js 22 and PostgreSQL 16; ensure the PostgreSQL service is running.
2. Ensure `psql` is available in PATH or the standard PostgreSQL Windows installation folder.
3. Run `npm ci`.
4. Configure `apps/api/.env` with `DATABASE_URL`, `PG_ADMIN_USER`, `PG_ADMIN_PASSWORD`, and `JWT_SECRET` (at least 32 characters). Admin and Storefront use same-origin `/api` and `/uploads` by default. Their Vite dev servers forward both to port 3000, so frontend env files are optional.
5. Back up any existing database and verify the database name in `DATABASE_URL`.
6. Stop the API and rebuild the test database:
   ```powershell
   npm run db:setup
   ```
   **This replaces all tables and records in the target database's `public` schema.** Setup generates Prisma Client, applies the schema and seed files in one transaction, and checks the result as the application role. The seed includes the catalog and its bundled photos.
7. Start services with `npm run dev:all` or start the API and each frontend separately. Photos uploaded later live in the API image directory and must be restored alongside a copy of that database.

## Database source files

Tất cả file SQL được lưu UTF-8. Script `db:setup` ép `PGCLIENTENCODING=UTF8` cho mọi tiến trình `psql`, tránh Windows tự dùng bảng mã vùng như SJIS/CP932 khi chạy dữ liệu tiếng Việt.

- `apps/api/prisma/ddl.sql`: all tables, columns, data types, defaults, primary/foreign keys, unique constraints, checks and indexes.
- `apps/api/prisma/dml.sql`: seven canonical categories and three admin plus three demo customer accounts.
- `apps/api/prisma/dml-products.sql`: product catalog, image paths and opening stock.
- `apps/api/prisma/schema.prisma`: Prisma Client models matching the DDL.

After pulling database changes, rebuild the test database with `npm run db:setup`. Use `npm run db:generate` by itself to refresh Prisma Client without changing database data.

Do not run the destructive setup against production. Back up the database and product-image volume together.
