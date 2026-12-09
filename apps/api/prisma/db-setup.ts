import 'dotenv/config';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import { delimiter, join, resolve } from 'node:path';

const apiRoot = process.cwd();
const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) throw new Error('DATABASE_URL is required in apps/api/.env');

const target = new URL(databaseUrl);
if (target.protocol !== 'postgresql:' && target.protocol !== 'postgres:') {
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
if (!/^[a-zA-Z_][a-zA-Z0-9_$]*$/.test(databaseName) || !/^[a-zA-Z_][a-zA-Z0-9_$]*$/.test(databaseUser)) {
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
const adminUser = process.env.PG_ADMIN_USER || 'postgres';
const adminEnv = { ...process.env };
if (process.env.PG_ADMIN_PASSWORD) adminEnv.PGPASSWORD = process.env.PG_ADMIN_PASSWORD;

function sqlLiteral(value: string) {
  return "'" + value.replace(/'/g, "''") + "'";
}
function sqlIdentifier(value: string) {
  return '"' + value.replace(/"/g, '""') + '"';
}
function query(sql: string) {
  return execFileSync(psql, [
    '-h', host, '-p', port, '-U', adminUser, '-d', 'postgres',
    '-v', 'ON_ERROR_STOP=1', '-tA', '-c', sql,
  ], { env: adminEnv, encoding: 'utf8', stdio: ['inherit', 'pipe', 'inherit'] }).trim();
}

console.log('1/5  Checking PostgreSQL and creating the application role/database when missing...');
const roleExists = query(`SELECT 1 FROM pg_roles WHERE rolname = ${sqlLiteral(databaseUser)}`);
if (!roleExists) {
  query(`CREATE ROLE ${sqlIdentifier(databaseUser)} LOGIN PASSWORD ${sqlLiteral(databasePassword)}`);
  console.log(`  Created role: ${databaseUser}`);
} else {
  console.log(`  Role already exists: ${databaseUser} (password unchanged)`);
}

const databaseExists = query(`SELECT 1 FROM pg_database WHERE datname = ${sqlLiteral(databaseName)}`);
if (!databaseExists) {
  query(`CREATE DATABASE ${sqlIdentifier(databaseName)} OWNER ${sqlIdentifier(databaseUser)}`);
  console.log(`  Created database: ${databaseName}`);
} else {
  console.log(`  Database already exists: ${databaseName} (data preserved)`);
}

function run(command: string, args: string[], label: string) {
  console.log(label);
  const result = spawnSync(command, args, { cwd: apiRoot, env: process.env, stdio: 'inherit', shell: process.platform === 'win32' });
  if (result.status !== 0) throw new Error(`${label} failed (exit ${result.status ?? 'unknown'})`);
}
const npx = process.platform === 'win32' ? 'npx.cmd' : 'npx';
run(npx, ['prisma', 'validate'], '2/5  Validating Prisma schema...');
run(npx, ['prisma', 'migrate', 'deploy'], '3/5  Applying committed migrations...');
run(npx, ['prisma', 'generate'], '4/5  Generating Prisma Client...');
run(npx, ['tsx', 'prisma/seed-base.ts'], '5/5  Creating base categories and missing starter accounts...');
run(npx, ['tsx', 'prisma/create-test-accounts.ts'], 'Creating any missing starter accounts...');

console.log('DOPMart database setup completed. Existing database records were preserved.');
