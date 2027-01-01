import { existsSync, readFileSync } from 'node:fs';
import { parse } from 'dotenv';
import { Client } from 'pg';
import { execFileSync } from 'node:child_process';
import { assertExperienceTarget } from './demo-target';
import { ENV_CANDIDATES, prepareProfile } from './profile-update';
import { databaseName as getDbName, selectDatabase } from '../src/database-profile';

type TargetProfile = 'local' | 'production' | 'status';

const PROD_DB_NAME = 'dopmart-production';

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
      console.warn('DATABASE_URL trong terminal đang ghi đè .env. Chọn db:production hoặc db:local để cố định profile.');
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

  const options = [...new Set(process.argv.slice(3))];
  const allowedLocalOptions = new Set(['--experience', '--switch-only']);
  if (options.length && (target !== 'local' || options.some(o => !allowedLocalOptions.has(o))))
    throw new Error('Tham số profile không hợp lệ.');
  const useExperience = target === 'local' && options.includes('--experience') && !options.includes('--switch-only');
  let experienceUrl:string|undefined;
  if(useExperience) {
    // Explicit command: derive an independent database from the local
    // connection, not the production profile. Never overwrite the prior DB.
    const local=env.DATABASE_URL_LOCAL || (getDbName(env.DATABASE_URL)!==PROD_DB_NAME ? env.DATABASE_URL : undefined);
    if(!local || getDbName(local)===PROD_DB_NAME) throw new Error('Cấu hình DATABASE_URL_LOCAL trước khi khởi tạo DB trải nghiệm.');
    const url=new URL(local);
    url.pathname='/dopmart_demo_experience';
    experienceUrl=url.href;
    assertExperienceTarget(experienceUrl);
    // Only select the profile after creation, reconciliation and smoke pass.
    execFileSync(process.execPath,['--import','tsx','prisma/db-setup.ts','--experience'],{
      stdio:'inherit',env:{...process.env,DATABASE_URL:experienceUrl,DOPMART_DB_PROFILE:'environment'}
    });
  }
  const update = prepareProfile(target,undefined,experienceUrl);
  const { nextDb, writePaths } = update;
  try { update.publish(); } finally { update.discard(); }

  console.log(`Đã chuyển DATABASE_URL sang [${target === 'production' ? 'dopmart-production' : 'dopmart-local'}]: ${nextDb}`);
  console.log(`Đã cập nhật: ${writePaths.join(', ')}`);
  console.log('Lưu ý: Khởi động lại API (npm run dev:api hoặc npm run dev) để áp dụng kết nối DB mới.');
}

main().catch(error => { console.error(error instanceof Error ? error.message : 'Không thực hiện được thao tác DB profile.'); process.exitCode = 1; });
