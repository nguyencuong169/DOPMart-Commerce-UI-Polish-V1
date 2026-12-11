# Database workflow

The database bootstrap uses exactly two SQL files:
- `apps/api/prisma/ddl.sql`: complete PostgreSQL schema (tables, columns, constraints, foreign keys and indexes).
- `apps/api/prisma/dml.sql`: canonical initial categories and six demo accounts.

`schema.prisma` remains the Prisma Client model definition and must stay structurally aligned with `ddl.sql`. It is not a migration history.

## Windows setup

Tất cả file SQL được lưu UTF-8. Script `db:setup` ép `PGCLIENTENCODING=UTF8` cho mọi tiến trình `psql`, tránh Windows tự dùng bảng mã vùng như SJIS/CP932 khi chạy dữ liệu tiếng Việt.

Prerequisites: Node.js 22, PostgreSQL 16 service running, and `psql` available (the setup script also checks the standard PostgreSQL Windows installation directory).

Configure `apps/api/.env`:
```env
DATABASE_URL="postgresql://dopmart:YOUR_APP_PASSWORD@localhost:5432/dopmart?schema=public"
PG_ADMIN_USER=postgres
PG_ADMIN_PASSWORD=YOUR_POSTGRES_SUPERUSER_PASSWORD
JWT_SECRET="at-least-32-characters-long-random-secret"
```

Then run once from repository root:
```powershell
npm ci
npm run db:setup
```

**Destructive operation:** `db:setup` drops and recreates the `public` schema in the database named by `DATABASE_URL`. All existing tables and records in that schema are deleted. Back up first and verify the target database name before running. The script does not delete the PostgreSQL database or change an existing application-role password.

The setup applies `ddl.sql`, then `dml.sql`, then runs Prisma validation and client generation. No timestamped migration files are used.

Do not run QA fixture data against a real database. Product, inventory, promotion, order and combo business data are intentionally not fabricated by the initial DML.

## Updating an existing database without a reset

For verified nutrition labels, back up first and apply
`apps/api/prisma/patches/verified-nutrition-label.sql` using `psql` against the intended database with `ON_ERROR_STOP=1`, then regenerate Prisma Client (`npm run db:generate`) and restart the API. Run the patch before the updated API starts. This idempotent SQL adds one nullable JSONB column; it does not erase products, inventory or orders. Never use `db:setup` for this upgrade. Fresh setups already have the column in the canonical DDL.
