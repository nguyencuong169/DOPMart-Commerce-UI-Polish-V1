import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parse } from 'dotenv';

export const PRODUCTION_DATABASE = 'dopmart-production';
export const DB_PROFILE_KEY = 'DOPMART_DB_PROFILE';

export function readDatabaseEnv(cwd = process.cwd()): Record<string, string> {
  const file = resolve(cwd, '.env');
  return existsSync(file) ? parse(readFileSync(file, 'utf8')) : {};
}

export function databaseName(value: string | undefined): string {
  if (!value) return '(chưa cấu hình)';
  try { return decodeURIComponent(new URL(value).pathname.slice(1)) || '(trống)'; }
  catch { return '(URL không hợp lệ)'; }
}

type DbSelection = {url: string | undefined; source: 'profile' | 'process' | 'file'; ignoredOverride: boolean};

// A profile deliberately selected by fresh db:sync:production/db:seed:production/db:prod/db:local is
// durable across PowerShell/VS Code restarts. Environment-only deployments
// keep their original precedence. An explicit QA override must never silently
// redirect test traffic to a live database.
export function selectDatabase(file: Record<string, string>, env: NodeJS.ProcessEnv): DbSelection {
  const profile = file[DB_PROFILE_KEY]?.trim();
  const override = env.DATABASE_URL;
  if (!profile || env[DB_PROFILE_KEY] === 'environment') {
    return {url: override ?? file.DATABASE_URL, source: override !== undefined ? 'process' : 'file', ignoredOverride: false};
  }
  if (profile !== 'production' && profile !== 'local')
    throw new Error('DOPMART_DB_PROFILE trong .env không hợp lệ. Chạy db:prod hoặc db:local.');
  const url = file.DATABASE_URL;
  const saved = file[profile === 'production' ? 'DATABASE_URL_PRODUCTION' : 'DATABASE_URL_LOCAL'];
  let parsed: URL;
  try { parsed = new URL(url ?? ''); }
  catch { throw new Error('Profile database chưa có DATABASE_URL hợp lệ trong .env.'); }
  if (!['postgresql:', 'postgres:'].includes(parsed.protocol) || !parsed.hostname ||
      [...parsed.searchParams.keys()].some(key => ['host','port','dbname','user','password','options'].includes(key)) ||
      (parsed.searchParams.has('schema') && parsed.searchParams.get('schema') !== 'public') ||
      (profile === 'production') !== (databaseName(url) === PRODUCTION_DATABASE) ||
      (saved && saved !== url))
    throw new Error('DATABASE_URL không khớp profile đã chọn. Chạy db:prod hoặc db:local; không reset dữ liệu.');
  if (override && override !== url) {
    // Ignore only a stale known local/production profile on the same server.
    // Arbitrary test/QA or another server must fail closed rather than hit production.
    let old: URL;
    try { old = new URL(override); }
    catch { throw new Error('DATABASE_URL terminal không hợp lệ; bỏ biến đó trước khi khởi động.'); }
    const other = file[profile === 'production' ? 'DATABASE_URL_LOCAL' : 'DATABASE_URL_PRODUCTION'];
    const sameServer = old.hostname === parsed.hostname && (old.port || '5432') === (parsed.port || '5432');
    const name = databaseName(override);
    const stale = sameServer && (override === other ||
      (profile === 'production' && ['dopmart', 'dopmart-local', PRODUCTION_DATABASE].includes(name)));
    if (!stale) throw new Error('DATABASE_URL terminal khác profile đã chọn. Dừng để tránh nhầm DB; bỏ biến cũ hoặc chọn profile đúng. QA dùng DOPMART_DB_PROFILE=environment.');
  }
  return {url, source: 'profile', ignoredOverride: override !== undefined && override !== url};
}

export function applyDatabaseProfile(): DbSelection {
  const selection = selectDatabase(readDatabaseEnv(), process.env);
  if (selection.url !== undefined) process.env.DATABASE_URL = selection.url;
  if (selection.ignoredOverride)
    console.warn('[DOP Mart] Bỏ DATABASE_URL cũ từ terminal; sử dụng profile đã chọn trong apps/api/.env.');
  return selection;
}
