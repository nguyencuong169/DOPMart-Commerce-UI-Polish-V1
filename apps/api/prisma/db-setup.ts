import 'dotenv/config';
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import { delimiter, join, resolve } from 'node:path';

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

console.log('1/4  Checking PostgreSQL and preparing the application role/database...');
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

console.log('2/4  RESETTING public schema. ALL EXISTING TABLES AND DATA IN THIS DATABASE WILL BE DELETED.');
psqlRun(databaseName, ['-c', `DROP SCHEMA public CASCADE; CREATE SCHEMA public AUTHORIZATION ${quoteIdentifier(databaseUser)}; GRANT ALL ON SCHEMA public TO ${quoteIdentifier(databaseUser)};`]);

console.log('3/4  Applying the single canonical DDL and DML files...');
psqlRun(databaseName, ['-f', resolve(apiRoot, 'prisma/ddl.sql')]);
psqlRun(databaseName, ['-f', resolve(apiRoot, 'prisma/dml.sql')]);

console.log('4/4  Validating Prisma schema and generating Prisma Client...');
const npx = process.platform === 'win32' ? 'npx.cmd' : 'npx';
execFileSync(npx, ['prisma', 'validate'], { cwd: apiRoot, env: process.env, stdio: 'inherit', shell: process.platform === 'win32' });
execFileSync(npx, ['prisma', 'generate'], { cwd: apiRoot, env: process.env, stdio: 'inherit', shell: process.platform === 'win32' });
execFileSync(npx, ['tsx', 'prisma/db-smoke-check.ts'], { cwd: apiRoot, env: process.env, stdio: 'inherit', shell: process.platform === 'win32' });

console.log('DOPMart database recreated, initialized and verified against all Prisma models.');
