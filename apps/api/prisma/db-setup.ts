import 'dotenv/config';
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import { delimiter, join, resolve } from 'node:path';
import { createRequire } from 'node:module';

const apiRoot = process.cwd();
const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) throw new Error('DATABASE_URL is required in apps/api/.env');

const target = new URL(databaseUrl);
if (!['postgresql:', 'postgres:'].includes(target.protocol)) {
  throw new Error('DATABASE_URL must be a PostgreSQL connection URL');
}
const databaseName = decodeURIComponent(target.pathname.replace(/^\//, ''));
const databaseUser = decodeURIComponent(target.username);
const databasePassword = decodeURIComponent(target.password);
const host = target.hostname || 'localhost';
const port = target.port || '5432';
if (!databaseName || !databaseUser || !databasePassword) {
  throw new Error('DATABASE_URL must include database name, username and password');
}
if (![databaseName, databaseUser].every(value => /^[a-zA-Z_][a-zA-Z0-9_$]*$/.test(value))) {
  throw new Error('Database name and username must be simple PostgreSQL identifiers');
}

function findPsql() {
  const executable = process.platform === 'win32' ? 'psql.exe' : 'psql';
  for (const directory of (process.env.PATH || '').split(delimiter)) {
    const candidate = join(directory, executable);
    if (existsSync(candidate)) return candidate;
  }
  if (process.platform === 'win32') {
    const root = 'C:\\Program Files\\PostgreSQL';
    if (existsSync(root)) {
      const versions = readdirSync(root).sort((a, b) => b.localeCompare(a, undefined, { numeric: true }));
      for (const version of versions) {
        const candidate = join(root, version, 'bin', executable);
        if (existsSync(candidate)) return candidate;
      }
    }
  }
  throw new Error('Cannot find psql. Add PostgreSQL <version>/bin to Windows PATH, then reopen VS Code.');
}
const psql = findPsql();
const adminUser = process.env.PG_ADMIN_USER || databaseUser;
// Force UTF-8 for every psql process. Windows locales may otherwise default libpq to SJIS/CP932.
const adminEnv: Record<string, string> = { ...process.env, PGCLIENTENCODING: 'UTF8' };
if (process.env.PG_ADMIN_PASSWORD) adminEnv.PGPASSWORD = process.env.PG_ADMIN_PASSWORD;
// When running DDL/DML as the application user (dopmart), supply its password from DATABASE_URL
if (adminUser === databaseUser && !process.env.PG_ADMIN_PASSWORD) adminEnv.PGPASSWORD = databasePassword;
const quoteLiteral = (value: string) => "'" + value.replace(/'/g, "''") + "'";
const quoteIdentifier = (value: string) => '"' + value.replace(/"/g, '""') + '"';

function psqlRun(database: string, args: string[]) {
  execFileSync(psql, ['-h', host, '-p', port, '-U', adminUser, '-d', database, '-v', 'ON_ERROR_STOP=1', ...args], {
    env: adminEnv,
    stdio: 'inherit',
  });
}
function psqlQuery(database: string, sql: string) {
  return execFileSync(psql, ['-h', host, '-p', port, '-U', adminUser, '-d', database, '-v', 'ON_ERROR_STOP=1', '-tA', '-c', sql], {
    env: adminEnv,
    encoding: 'utf8',
    stdio: ['inherit', 'pipe', 'inherit'],
  }).trim();
}

console.log('1/5  Checking PostgreSQL and preparing the application role/database...');
const roleExists = psqlQuery('postgres', `SELECT 1 FROM pg_roles WHERE rolname = ${quoteLiteral(databaseUser)}`);
if (!roleExists) {
  psqlRun('postgres', ['-c', `CREATE ROLE ${quoteIdentifier(databaseUser)} LOGIN PASSWORD ${quoteLiteral(databasePassword)}`]);
  console.log(`  Created role: ${databaseUser}`);
} else {
  console.log(`  Role exists: ${databaseUser} (existing password preserved; it must match DATABASE_URL)`);
}
const dbExists = psqlQuery('postgres', `SELECT 1 FROM pg_database WHERE datname = ${quoteLiteral(databaseName)}`);
if (!dbExists) {
  psqlRun('postgres', ['-c', `CREATE DATABASE ${quoteIdentifier(databaseName)} OWNER ${quoteIdentifier(databaseUser)}`]);
  console.log(`  Created database: ${databaseName}`);
} else {
  console.log(`  Database exists: ${databaseName}`);
}

// Verify the application credentials before any destructive operation.
const appEnv = { ...process.env, PGPASSWORD: databasePassword, PGCLIENTENCODING: 'UTF8' };
execFileSync(psql, ['-h', host, '-p', port, '-U', databaseUser, '-d', databaseName, '-v', 'ON_ERROR_STOP=1', '-c', 'SELECT 1'], {
  env: appEnv,
  stdio: 'inherit',
});

console.log(`2/5  Resetting the public schema and seeding ${databaseName}...`);
const owner = quoteIdentifier(databaseUser);
psqlRun(databaseName, [
  '--single-transaction',
  '-c', `DROP SCHEMA public CASCADE; CREATE SCHEMA public AUTHORIZATION ${owner}; SET LOCAL ROLE ${owner};`,
  '-f', resolve(apiRoot, 'prisma/ddl.sql'),
  '-f', resolve(apiRoot, 'prisma/dml.sql'),
  '-f', resolve(apiRoot, 'prisma/dml-products.sql'),
  '-f', resolve(apiRoot, 'prisma/dml-combos-promotions.sql'),
]);

console.log('3/5  Generating local test-account credentials...');
const tsx = createRequire(resolve(apiRoot, 'package.json')).resolve('tsx/cli');
execFileSync(process.execPath, [tsx, 'prisma/db-seed-test-accounts.ts'], { cwd: apiRoot, stdio: 'inherit' });

console.log('4/5  Synchronizing canonical API product images...');
execFileSync(process.execPath, [tsx, 'prisma/db-sync-catalog-images.ts'], { cwd: apiRoot, stdio: 'inherit' });

console.log('5/5  Verifying the seeded database through Prisma Client...');
execFileSync(process.execPath, [tsx, 'prisma/db-smoke-check.ts'], { cwd: apiRoot, stdio: 'inherit' });

console.log('DOPMart database recreated, initialized and verified against all Prisma models.');
