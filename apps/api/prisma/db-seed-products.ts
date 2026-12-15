import 'dotenv/config';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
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

function findPsql(): string {
  const executable = process.platform === 'win32' ? 'psql.exe' : 'psql';
  for (const directory of (process.env.PATH || '').split(delimiter)) {
    const candidate = join(directory, executable);
    if (existsSync(candidate)) return candidate;
  }
  if (process.platform === 'win32') {
    const root = 'C:\\Program Files\\PostgreSQL';
    if (existsSync(root)) {
      const versions = readdirSync(root).sort((a, b) =>
        b.localeCompare(a, undefined, { numeric: true }),
      );
      for (const version of versions) {
        const candidate = join(root, version, 'bin', executable);
        if (existsSync(candidate)) return candidate;
      }
    }
  }
  throw new Error('Cannot find psql. Add PostgreSQL <version>/bin to PATH and retry.');
}

const psql = findPsql();
const dmlProductsPath = resolve(apiRoot, 'prisma/dml-products.sql');
if (!existsSync(dmlProductsPath)) {
  throw new Error(`Missing product DML file: ${dmlProductsPath}`);
}

const appEnv: Record<string, string> = {
  ...process.env,
  PGPASSWORD: databasePassword,
  PGCLIENTENCODING: 'UTF8',
};

console.log(`Seeding products into ${databaseName} (${host}:${port}) from prisma/dml-products.sql...`);
execFileSync(
  psql,
  ['-h', host, '-p', port, '-U', databaseUser, '-d', databaseName, '-v', 'ON_ERROR_STOP=1', '--single-transaction', '-f', dmlProductsPath],
  { env: appEnv, stdio: 'inherit' },
);
const tsx = createRequire(resolve(apiRoot, 'package.json')).resolve('tsx/cli');
execFileSync(process.execPath, [tsx, 'prisma/db-sync-catalog-images.ts'], { cwd: apiRoot, stdio: 'inherit' });
console.log('DOPMart product catalog DML and canonical images applied successfully.');
