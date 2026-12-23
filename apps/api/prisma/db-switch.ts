import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

type TargetProfile = 'local' | 'production' | 'status';

const PROD_DB_NAME = 'dopmart-production';
const DEFAULT_LOCAL_DB_NAME = 'dopmart-local';

const ENV_CANDIDATES = [
  resolve(process.cwd(), '.env'),
  resolve(process.cwd(), '..', '..', '.env'),
];

function parseArg(): TargetProfile {
  const arg = process.argv[2]?.trim().toLowerCase();
  if (arg === 'production' || arg === 'prod' || arg === 'dopmart-production') return 'production';
  if (arg === 'local' || arg === 'dopmart-local') return 'local';
  if (arg === 'status' || arg === '--status' || !arg) return 'status';
  throw new Error(`Tham số không hợp lệ: "${arg}". Dùng: local | production | status`);
}

function readEnvMap(content: string): Record<string, string> {
  const map: Record<string, string> = {};
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim();
    const value = line.slice(eq + 1).trim().replace(/^["']|["']$/g, '');
    map[key] = value;
  }
  return map;
}

function upsertEnvValue(content: string, key: string, value: string): string {
  const regex = new RegExp(`^(${key}\\s*=).*$`, 'm');
  if (regex.test(content)) {
    return content.replace(regex, () => `${key}=${value}`);
  }
  const suffix = content.endsWith('\n') || content.length === 0 ? '' : '\n';
  return `${content}${suffix}${key}=${value}\n`;
}

function swapDbName(connectionUrl: string, newDbName: string): string {
  const parsed = new URL(connectionUrl);
  parsed.pathname = `/${encodeURIComponent(newDbName)}`;
  if (!parsed.searchParams.has('schema')) {
    parsed.searchParams.set('schema', 'public');
  }
  return parsed.href;
}

function getDbName(connectionUrl: string | undefined): string {
  if (!connectionUrl) return '(chưa cấu hình)';
  try {
    return decodeURIComponent(new URL(connectionUrl).pathname.slice(1)) || '(trống)';
  } catch {
    return '(URL không hợp lệ)';
  }
}

function resolveEnvFiles(): string[] {
  const existing = ENV_CANDIDATES.filter((p, idx, arr) => arr.indexOf(p) === idx && existsSync(p));
  if (existing.length > 0) return existing;
  return [ENV_CANDIDATES[0]];
}

function main() {
  const target = parseArg();
  const envFiles = resolveEnvFiles();
  const primaryEnvPath = envFiles[0];
  const primaryContent = existsSync(primaryEnvPath) ? readFileSync(primaryEnvPath, 'utf8') : '';
  const env = readEnvMap(primaryContent);

  const currentUrl = env.DATABASE_URL || process.env.DATABASE_URL;
  const currentDb = getDbName(currentUrl);

  if (target === 'status') {
    const profile = currentDb === PROD_DB_NAME ? 'dopmart-production' : 'dopmart-local';
    console.log(`Active DB profile : ${profile}`);
    console.log(`Active DB name    : ${currentDb}`);
    console.log(`Local saved URL   : ${getDbName(env.DATABASE_URL_LOCAL)}`);
    console.log(`Prod saved URL    : ${getDbName(env.DATABASE_URL_PRODUCTION)}`);
    console.log(`Env file(s)       : ${envFiles.join(', ')}`);
    return;
  }

  const baseUrl = currentUrl
    || env.DATABASE_URL_LOCAL
    || env.DATABASE_URL_PRODUCTION
    || 'postgresql://dopmart:dopmart_local@127.0.0.1:5432/dopmart-local?schema=public';

  // Preserve current local URL the first time user switches away from local
  const savedLocalUrl = env.DATABASE_URL_LOCAL
    || (currentUrl && currentDb !== PROD_DB_NAME ? currentUrl : swapDbName(baseUrl, DEFAULT_LOCAL_DB_NAME));
  const savedProdUrl = process.env.DATABASE_URL_PRODUCTION?.trim() || env.DATABASE_URL_PRODUCTION || swapDbName(baseUrl, PROD_DB_NAME);

  if (getDbName(savedProdUrl) !== PROD_DB_NAME || getDbName(savedLocalUrl) === PROD_DB_NAME)
    throw new Error('DATABASE_URL_LOCAL và DATABASE_URL_PRODUCTION phải là hai database riêng biệt; URL production phải trỏ đúng dopmart-production.');
  const nextUrl = target === 'production' ? savedProdUrl : savedLocalUrl;
  const nextDb = getDbName(nextUrl);

  for (const envPath of envFiles) {
    let content = existsSync(envPath) ? readFileSync(envPath, 'utf8') : '';
    content = upsertEnvValue(content, 'DATABASE_URL_LOCAL', savedLocalUrl);
    content = upsertEnvValue(content, 'DATABASE_URL_PRODUCTION', savedProdUrl);
    content = upsertEnvValue(content, 'DATABASE_URL', nextUrl);
    writeFileSync(envPath, content, 'utf8');
  }

  console.log(`Đã chuyển DATABASE_URL sang [${target === 'production' ? 'dopmart-production' : 'dopmart-local'}]: ${nextDb}`);
  console.log(`Đã cập nhật: ${envFiles.join(', ')}`);
  console.log('Lưu ý: Khởi động lại API (npm run dev:api hoặc npm run dev) để áp dụng kết nối DB mới.');
}

main();
