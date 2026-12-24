import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parse } from 'dotenv';
import { Client } from 'pg';
import { DB_PROFILE_KEY, databaseName as getDbName, selectDatabase } from '../src/database-profile';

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
  return parse(content);
}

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

function resolveEnvFiles(): string[] {
  const existing = ENV_CANDIDATES.filter((p, idx, arr) => arr.indexOf(p) === idx && existsSync(p));
  if (existing.length > 0) return existing;
  return [ENV_CANDIDATES[0]];
}

async function main() {
  const target = parseArg();
  const envFiles = resolveEnvFiles();
  const primaryEnvPath = envFiles[0];
  const primaryContent = existsSync(primaryEnvPath) ? readFileSync(primaryEnvPath, 'utf8') : '';
  const env = readEnvMap(primaryContent);

  const currentUrl = env.DATABASE_URL || process.env.DATABASE_URL;
  const currentDb = getDbName(currentUrl);

  if (target === 'status') {
    // Use the same resolver as Nest and the operational database tools.
    const runtimeFile = ENV_CANDIDATES[0];
    const runtimeEnv = existsSync(runtimeFile) ? readEnvMap(readFileSync(runtimeFile, 'utf8')) : {};
    const override = process.env.DATABASE_URL;
    const selection = selectDatabase(runtimeEnv, process.env);
    const effectiveUrl = selection.url;
    const effectiveDb = getDbName(effectiveUrl);
    const profile = effectiveDb === PROD_DB_NAME ? 'dopmart-production' : effectiveDb === '(chưa cấu hình)' ? '(chưa cấu hình)' : 'local/khác';
    console.log(`Active DB profile : ${profile}`);
    console.log(`Active DB name    : ${effectiveDb}`);
    console.log(`DATABASE_URL source: ${selection.source === 'process' ? 'biến môi trường terminal/process' : runtimeFile + (selection.source === 'profile' ? ' (profile đã chọn)' : '')}`);
    console.log(`DB trong .env API : ${getDbName(runtimeEnv.DATABASE_URL)}`);
    console.log(`Local saved URL   : ${getDbName(env.DATABASE_URL_LOCAL)}`);
    console.log(`Prod saved URL    : ${getDbName(env.DATABASE_URL_PRODUCTION)}`);
    console.log(`Env file(s)       : ${envFiles.join(', ')}`);
    if (selection.ignoredOverride) console.warn('DATABASE_URL cũ trong terminal đã được bỏ qua theo profile trong .env.');
    else if (selection.source === 'process' && override !== undefined && override !== runtimeEnv.DATABASE_URL)
      console.warn('DATABASE_URL trong terminal đang ghi đè .env. Chọn db:prod hoặc db:local để cố định profile.');
    if (!effectiveUrl?.trim()) { process.exitCode = 1; return; }
    let parsed: URL;
    try {
      parsed = new URL(effectiveUrl);
      if (!['postgresql:', 'postgres:'].includes(parsed.protocol) || !parsed.hostname) throw new Error();
    } catch {
      console.error('DATABASE_URL không hợp lệ.');
      process.exitCode = 1;
      return;
    }
    const schema = parsed.searchParams.get('schema') || 'public';
    const client = new Client({ connectionString: effectiveUrl, connectionTimeoutMillis: 3000, query_timeout: 3000 });
    console.log(`DB server         : ${parsed.hostname}:${parsed.port || '5432'}`);
    try {
      await client.connect();
      const { rows: [state] } = await client.query(
        `SELECT current_database() AS database, $1::text AS schema,
          EXISTS (SELECT 1 FROM information_schema.columns
            WHERE table_schema=$1 AND table_name='Product' AND column_name='createdAt') AS created_at`, [schema]
      );
      console.log(`Connected DB      : ${state.database} / ${state.schema}`);
      console.log(`Product.createdAt : ${state.created_at ? 'OK' : 'THIẾU'}`);
      if (state.database !== effectiveDb) {
        console.error('DB kết nối thực tế không khớp database đã chọn.');
        process.exitCode = 1;
      }
      if (!state.created_at) {
        console.error('DB này không khớp schema catalog hiện tại. Chọn đúng DB đã setup; không tự thêm cột hoặc reset khi chưa xác nhận.');
        process.exitCode = 1;
      }
    } catch (error) {
      const code = (error as {code?:string}).code;
      console.error(`Không kiểm chứng được DB đang kết nối${typeof code === 'string' && /^[A-Z0-9_]+$/.test(code) ? ' (' + code + ')' : ''}.`);
      process.exitCode = 1;
    } finally { await client.end().catch(() => undefined); }
    return;
  }

  const baseUrl = currentUrl
    || env.DATABASE_URL_LOCAL
    || env.DATABASE_URL_PRODUCTION
    || 'postgresql://dopmart:dopmart_local@127.0.0.1:5432/dopmart-local?schema=public';

  // Preserve current local URL the first time user switches away from local
  const savedLocalUrl = env.DATABASE_URL_LOCAL
    || (currentUrl && currentDb !== PROD_DB_NAME ? currentUrl : swapDbName(baseUrl, DEFAULT_LOCAL_DB_NAME));
  const pinned = env[DB_PROFILE_KEY] && process.env[DB_PROFILE_KEY] !== 'environment';
  const savedProdUrl = (pinned ? env.DATABASE_URL_PRODUCTION : process.env.DATABASE_URL_PRODUCTION?.trim() || env.DATABASE_URL_PRODUCTION) || swapDbName(baseUrl, PROD_DB_NAME);

  if (getDbName(savedProdUrl) !== PROD_DB_NAME || getDbName(savedLocalUrl) === PROD_DB_NAME)
    throw new Error('DATABASE_URL_LOCAL và DATABASE_URL_PRODUCTION phải là hai database riêng biệt; URL production phải trỏ đúng dopmart-production.');
  const nextUrl = target === 'production' ? savedProdUrl : savedLocalUrl;
  const nextDb = getDbName(nextUrl);

  // Always publish the active profile to the API .env. If only a root .env
  // existed, preserve its settings when creating the API configuration.
  const writePaths = [...new Set([ENV_CANDIDATES[0], ...envFiles])];
  for (const envPath of writePaths) {
    let content = existsSync(envPath) ? readFileSync(envPath, 'utf8') : primaryContent;
    content = upsertEnvValue(content, 'DATABASE_URL_LOCAL', savedLocalUrl);
    content = upsertEnvValue(content, 'DATABASE_URL_PRODUCTION', savedProdUrl);
    content = upsertEnvValue(content, 'DATABASE_URL', nextUrl);
    content = upsertEnvValue(content, DB_PROFILE_KEY, target);
    writeFileSync(envPath, content, {encoding: 'utf8', mode: 0o600});
  }

  console.log(`Đã chuyển DATABASE_URL sang [${target === 'production' ? 'dopmart-production' : 'dopmart-local'}]: ${nextDb}`);
  console.log(`Đã cập nhật: ${writePaths.join(', ')}`);
  console.log('Lưu ý: Khởi động lại API (npm run dev:api hoặc npm run dev) để áp dụng kết nối DB mới.');
}

main().catch(error => { console.error(error instanceof Error ? error.message : 'Không thực hiện được thao tác DB profile.'); process.exitCode = 1; });
