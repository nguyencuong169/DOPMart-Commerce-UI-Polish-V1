# Database workflow

The repository has one canonical Prisma schema at `apps/api/prisma/schema.prisma`. Root npm scripts are the supported entry points for common database operations. PostgreSQL is managed separately from the application; on Windows, use the installed PostgreSQL service.

## Local development

Prerequisites: Node.js 22, npm and a running PostgreSQL 16 instance.

Configure `apps/api/.env` with `DATABASE_URL`, `PG_ADMIN_USER=postgres`, optional `PG_ADMIN_PASSWORD` (leave blank to enter it interactively), `JWT_SECRET` (at least 32 characters), `ADMIN_EMAIL` and `ADMIN_PASSWORD`. The setup script uses the PostgreSQL administrator connection to create the application role and database when missing. Configure both Vite apps with `VITE_API_BASE_URL=http://localhost:3000/api`.

From the repository root:

```bash
npm ci
npm run db:setup
```

`db:setup` is the single bootstrap command: it connects to PostgreSQL, creates the application role/database if missing, validates schema → applies committed migrations → generates Prisma Client → inserts the 7 canonical categories → creates any missing starter accounts (3 staff + 3 customers). Existing database content and existing role passwords are preserved. It is safe to rerun: existing categories and accounts are not overwritten. New passwords are written to the ignored root file `TEST_LOGIN_ACCOUNTS.generated.md`; the tracked `apps/TEST_LOGIN_ACCOUNTS.md` contains identities only. No products, stock, promotions, orders or QA fixtures are fabricated.

Start the applications in separate terminals with `npm run dev:api`, `npm run dev:admin` and `npm run dev:storefront`. To start all three together, use `npm run dev:all`.

When schema changes are needed, edit `schema.prisma`, run `db:validate`, then `db:migrate`. Review the generated migration SQL before committing it. Run `db:generate` explicitly, then typecheck and tests. Commit the schema, migration SQL and dependent application code together.

## QA / deployment

1. Confirm the target database and credentials; never point QA seed at a database containing real data.
2. Take and verify a database backup. Back up the product image volume together with the database.
3. Run `npm run db:validate` and `npm run db:status`.
4. Run `npm run db:deploy` to apply only committed migrations.
5. Run `npm run db:status` again, then `npm run db:generate`, typecheck, build and smoke tests.
6. Run `npm run db:seed` only when `QA_DISPOSABLE_DB=yes` is explicitly set in a disposable QA environment.

Production deployment must not run `db:migrate` or `db:seed`. Build does not apply database migrations.

## P3009 recovery

P3009 means Prisma has a failed migration recorded in `_prisma_migrations`. Stop deployment and inspect `migration_name`, `logs`, `finished_at` and `rolled_back_at` for the failed row. Compare the actual database schema and data with that migration's SQL.

Use `prisma migrate resolve --rolled-back <migration>` only after confirming all partial effects were cleaned up. Use `prisma migrate resolve --applied <migration>` only after confirming every schema and data effect is already present and correct. Never delete migration history, reset a live database, or mark a migration applied merely to bypass P3009.
