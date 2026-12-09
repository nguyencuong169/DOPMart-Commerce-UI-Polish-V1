# DOP Mart

## Runtime architecture

Admin and Storefront use the real API. There is no runtime mock mode, mock API adapter, mock catalog, or demo-login shortcut. Demo accounts are inserted only by the explicit database DML bootstrap. Product images are stored as files on the API host; the database stores only the relative `Product.imagePath`. Combo artwork is composed from current component-product images. No generated SVG, Base64, stock-image or placeholder fallback is used.

## Local development on Windows

1. Install Node.js 22 and PostgreSQL 16; ensure the PostgreSQL service is running.
2. Ensure `psql` is available in PATH or the standard PostgreSQL Windows installation folder.
3. Run `npm ci`.
4. Configure `apps/api/.env` with `DATABASE_URL`, `PG_ADMIN_USER`, `PG_ADMIN_PASSWORD`, and `JWT_SECRET` (at least 32 characters). Configure `apps/admin/.env.local` and `apps/storefront/.env.local` with `VITE_API_BASE_URL=http://localhost:3000/api`.
5. Back up any existing database and verify the database name in `DATABASE_URL`.
6. Run the only database bootstrap command:
   ```powershell
   npm run db:setup
   ```
   **This command is destructive:** it drops and recreates the target database's `public` schema. Every table and record in that schema is deleted before the new structure and initial data are inserted.
   The setup then smoke-tests all 24 Prisma models and the combo/product/inventory relations using the generated client. It stops if any mapped table, column or relation is missing.\n7. Start services with `npm run dev:api`, `npm run dev:admin`, `npm run dev:storefront`, or `npm run dev:all`.

## Database source files

Tất cả file SQL được lưu UTF-8. Script `db:setup` ép `PGCLIENTENCODING=UTF8` cho mọi tiến trình `psql`, tránh Windows tự dùng bảng mã vùng như SJIS/CP932 khi chạy dữ liệu tiếng Việt.

There are exactly two SQL files used to create the database:

- `apps/api/prisma/ddl.sql`: all tables, columns, data types, defaults, primary/foreign keys, unique constraints, checks and indexes.
- `apps/api/prisma/dml.sql`: seven canonical categories and three admin plus three demo customer accounts.

`apps/api/prisma/schema.prisma` remains the Prisma Client model definition and must be kept aligned with the DDL. It is not a database migration mechanism. Timestamped migration files and the old QA fixture seed have been removed.

Do not run the destructive setup against production. Back up the database and product-image volume together.
