# Database workflow

This repository has one canonical Prisma schema at `apps/api/prisma/schema.prisma`. Root npm scripts are the supported entry points for local development and deployment.

## Local development

Prerequisites: Node.js 22, npm, Docker Compose and a disposable/local PostgreSQL database.

```bash
npm ci
docker compose up -d db
# Configure apps/api/.env with DATABASE_URL and JWT_SECRET (>= 32 chars).
npm run db:setup
``` 

`db:setup` is the one-command bootstrap: validate schema → apply committed migrations → generate Prisma Client → create any missing starter accounts (3 staff + 3 customers). It is safe to rerun: existing accounts are not overwritten. Newly generated passwords are written to `TEST_LOGIN_ACCOUNTS.md` at the repository root; keep it private and never commit it. The command does not run the QA fixture seed or reset existing data.

When schema changes are needed, edit `schema.prisma`, run `db:validate`, then `db:migrate`. Review the generated migration SQL before committing it. Prisma Migrate may generate the client automatically; run `db:generate` explicitly so the workflow remains clear and repeatable. Commit the schema, migration SQL and dependent application code together.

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
