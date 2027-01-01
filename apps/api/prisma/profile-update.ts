import { lstatSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { parse } from 'dotenv';
import { DB_PROFILE_KEY, PRODUCTION_DATABASE as PROD_DB_NAME, databaseName as getDbName } from '../src/database-profile';

const DEFAULT_LOCAL_DB_NAME = 'dopmart-local';
export const ENV_CANDIDATES = [resolve('.env'), resolve('../..', '.env')];

function upsertEnvValue(content: string, key: string, value: string): string {
  const eol = content.includes('\r\n') ? '\r\n' : '\n';
  const pattern = new RegExp(`^\\s*(?:export\\s+)?${key}\\s*=`);
  const lines = content.split(/\r?\n/);
  let written = false;
  const next = lines.flatMap(line => {
    if (!pattern.test(line)) return [line];
    if (written) return [];
    written = true;
    return [`${key}=${value}`];
  });
  if (!written) {
    if (next.at(-1) === '') next.pop();
    next.push(`${key}=${value}`, '');
  }
  return next.join(eol);
}

function swapDbName(connectionUrl: string, newDbName: string): string {
  const parsed = new URL(connectionUrl);
  parsed.pathname = `/${encodeURIComponent(newDbName)}`;
  if (!parsed.searchParams.has('schema')) {
    parsed.searchParams.set('schema', 'public');
  }
  return parsed.href;
}

function snapshot(path: string) {
  const stat = lstatSync(path, { throwIfNoEntry: false });
  if (!stat) return undefined;
  if (!stat.isFile()) throw new Error('Đích profile phải là file .env thông thường: ' + path);
  return readFileSync(path, 'utf8');
}

// Stage both destinations before touching the database. Keep the previous
// contents private and on the same filesystem for compensating renames.
export function prepareProfile(target: 'production' | 'local', validatedProductionUrl?: string, validatedLocalUrl?: string) {
  const originals = ENV_CANDIDATES.map(snapshot);
  const primaryContent = originals[0] ?? originals[1] ?? '';
  const env = parse(primaryContent);
  const currentUrl = env.DATABASE_URL || process.env.DATABASE_URL;
  const currentDb = getDbName(currentUrl);
  const baseUrl = currentUrl
    || env.DATABASE_URL_LOCAL
    || env.DATABASE_URL_PRODUCTION
    || 'postgresql://dopmart:dopmart_local@127.0.0.1:5432/dopmart-local?schema=public';

  // Preserve current local URL the first time user switches away from local
  const savedLocalUrl = validatedLocalUrl || env.DATABASE_URL_LOCAL
    || (currentUrl && currentDb !== PROD_DB_NAME ? currentUrl : swapDbName(baseUrl, DEFAULT_LOCAL_DB_NAME));
  const pinned = env[DB_PROFILE_KEY] && process.env[DB_PROFILE_KEY] !== 'environment';
  const savedProdUrl = validatedProductionUrl || (pinned ? env.DATABASE_URL_PRODUCTION : process.env.DATABASE_URL_PRODUCTION?.trim() || env.DATABASE_URL_PRODUCTION) || swapDbName(baseUrl, PROD_DB_NAME);

  if (getDbName(savedProdUrl) !== PROD_DB_NAME || getDbName(savedLocalUrl) === PROD_DB_NAME)
    throw new Error('DATABASE_URL_LOCAL và DATABASE_URL_PRODUCTION phải là hai database riêng biệt; URL production phải trỏ đúng dopmart-production.');
  const nextUrl = target === 'production' ? savedProdUrl : savedLocalUrl;
  const nextDb = getDbName(nextUrl);

  const files: { path: string; dir: string; before?: string; after: string; published: boolean; keep: boolean }[] = [];
  function discard() {
    for (const f of files) {
      if (f.keep) continue;
      try { rmSync(f.dir, { recursive: true, force: true }); }
      catch { console.warn('Cần dọn thư mục profile tạm: ' + f.dir); }
    }
  }
  try {
    for (const [index, path] of ENV_CANDIDATES.entries()) {
      const before = originals[index];
      if (index > 0 && before === undefined) continue;
      let after = upsertEnvValue(before ?? primaryContent, 'DATABASE_URL_LOCAL', savedLocalUrl);
      after = upsertEnvValue(after, 'DATABASE_URL_PRODUCTION', savedProdUrl);
      after = upsertEnvValue(after, 'DATABASE_URL', nextUrl);
      after = upsertEnvValue(after, DB_PROFILE_KEY, target);
      const dir = mkdtempSync(join(dirname(path), '.dopmart-profile-'));
      files.push({ path, dir, before, after, published: false, keep: false });
      writeFileSync(join(dir, '.env'), after, { mode: 0o600, flag: 'wx' });
      if (before !== undefined) {
        mkdirSync(join(dir, 'previous'), { mode: 0o700 });
        writeFileSync(join(dir, 'previous', '.env'), before, { mode: 0o600, flag: 'wx' });
      }
    }
  } catch (error) { discard(); throw error; }

  function publish() {
    try {
      for (const f of files) {
        if (snapshot(f.path) !== f.before) throw new Error('File .env đã thay đổi trong khi chuẩn bị profile.');
        renameSync(join(f.dir, '.env'), f.path);
        f.published = true;
      }
    } catch (error) {
      for (const f of files.slice().reverse()) {
        if (!f.published) continue;
        try {
          if (snapshot(f.path) !== f.after) throw new Error('Profile đã bị sửa bởi tiến trình khác.');
          if (f.before === undefined) rmSync(f.path);
          else renameSync(join(f.dir, 'previous', '.env'), f.path);
        } catch {
          f.keep = true;
          console.error('Không thể hoàn tác ' + f.path + '. Kiểm tra thủ công thư mục ' + f.dir);
        }
      }
      throw error;
    }
  }
  return { publish, discard, nextDb, writePaths: files.map(f => f.path) };
}
