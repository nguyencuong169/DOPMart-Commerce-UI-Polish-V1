import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

const api = fileURLToPath(new URL('../', import.meta.url));
const tsx = import.meta.resolve('tsx');
const setup = join(api, 'prisma/db-setup-production.ts');
const dbSwitch = join(api, 'prisma/db-switch.ts');
const safeEnv = { ...process.env, DOPMART_DB_PROFILE: '', DATABASE_URL: '', DATABASE_URL_PRODUCTION: '', DATABASE_ADMIN_URL: '', DOPMART_PROD_DB_NAME: '', DOPMART_CONFIRM_PROD_RESET: '' };
const productionUrl = 'postgresql://test:test@127.0.0.1:1/dopmart-production?schema=public';
function refuse(args, env, expected) {
  const result = spawnSync(process.execPath, ['--import', tsx, setup, ...args], { cwd: api, env: { ...safeEnv, DOPMART_DB_PROFILE: 'environment', ...env }, encoding: 'utf8', timeout: 10000 });
  assert.equal(result.status, 1, result.error?.message);
  assert.match(result.stderr, expected);
}

test('reviewed production sync SQL checksums match canonical blocks', () => {
  const source = readFileSync(setup,'utf8');
  const guards = [...source.matchAll(/block\((ddl|dml),'([^']+)',\s*'([a-f0-9]{64})'\)/g)];
  assert.ok(guards.some(([, , name])=>name==='PREPAID_CARD_PRODUCTION_DML'));
  for(const [,kind,name,expected] of guards) {
    const sql=readFileSync(join(api,'prisma',kind==='ddl'?'ddl.sql':'dml.production.sql'),'utf8');
    const [before,rest,...duplicates]=sql.split('-- BEGIN '+name);
    assert.ok(before && rest && !duplicates.length, name);
    const [body,after,...extra]=rest.split('-- END '+name);
    assert.ok(body.trim() && after!==undefined && !extra.length, name);
    assert.equal(createHash('sha256').update(body.trim().replaceAll('\r\n','\n')).digest('hex'),expected,name);
  }
});

test('production bootstrap rejects ambiguous reset, wrong database and implicit remote profiles before connecting', () => {
  refuse(['--reset'], { DATABASE_URL_PRODUCTION: productionUrl }, /Không hỗ trợ reset/);
  refuse([], { DATABASE_URL_PRODUCTION: productionUrl, DOPMART_CONFIRM_PROD_RESET: 'yes' }, /Không hỗ trợ reset/);
  refuse(['--confirm-reset=wrong'], { DATABASE_URL_PRODUCTION: productionUrl }, /Xác nhận reset phải đúng/);
  refuse(['--confirm-reset=dopmart-production', '--confirm-reset=dopmart-production'], { DATABASE_URL_PRODUCTION: productionUrl }, /Xác nhận reset phải đúng/);
  refuse([], { DATABASE_URL_PRODUCTION: productionUrl, DOPMART_PROD_DB_NAME: 'dopmart-local' }, /chỉ chấp nhận database dopmart-production/);
  refuse([], { DATABASE_URL_PRODUCTION: productionUrl.replace('dopmart-production', 'dopmart-local') }, /phải trỏ đúng database/);
  refuse(['--confirm-reset=dopmart-production'], { DATABASE_URL_PRODUCTION: productionUrl.replace('dopmart-production', 'dopmart-local') }, /phải trỏ đúng database/);
  refuse([], { DATABASE_URL: 'postgresql://test:test@remote.invalid/dopmart-local' }, /DATABASE_URL_PRODUCTION rõ ràng/);
});

test('production sync requires an explicit production URL and cannot request reset', () => {
  refuse(['--sync','--confirm-reset=dopmart-production'], { DATABASE_URL_PRODUCTION: productionUrl }, /Không kết hợp/);
  refuse(['--check'], { DATABASE_URL_PRODUCTION: productionUrl }, /chỉ dùng với db:production/);
  refuse(['--sync','--confirm-sync=dopmart-production'], { DATABASE_URL_PRODUCTION: productionUrl }, /không hợp lệ/);
  refuse(['--sync','--check','--check'], { DATABASE_URL_PRODUCTION: productionUrl }, /không hợp lệ/);
  refuse(['--sync','--opening-offers','--backup'], { DATABASE_URL_PRODUCTION: productionUrl }, /không hợp lệ/);
  refuse(['--sync','--opening-offers','--opening-offers'], { DATABASE_URL_PRODUCTION: productionUrl }, /không hợp lệ/);
  refuse(['--opening-offers'], { DATABASE_URL_PRODUCTION: productionUrl }, /chỉ dùng với db:production/);
  refuse(['--select-production'], { DATABASE_URL_PRODUCTION: productionUrl }, /chỉ dùng với db:production/);
  refuse(['--sync','--select-production','--select-production'], { DATABASE_URL_PRODUCTION: productionUrl }, /không hợp lệ/);
  refuse(['--sync','--sync'], { DATABASE_URL_PRODUCTION: productionUrl }, /Không kết hợp/);
  refuse(['--sync'], { DATABASE_URL: productionUrl }, /yêu cầu DATABASE_URL_PRODUCTION rõ ràng/);
  refuse(['--sync'], { DATABASE_URL_PRODUCTION: productionUrl.replace('dopmart-production','dopmart-local') }, /phải trỏ đúng database/);
});

test('privileged bootstrap rejects different server, wrong maintenance DB, query overrides and malformed CLI flags', () => {
  const env = { DATABASE_URL_PRODUCTION: productionUrl };
  const adminUrl = 'postgresql://admin:test@127.0.0.1:1/postgres';
  refuse([], { ...env, DATABASE_ADMIN_URL: adminUrl.replace(':1/', ':2/') }, /cùng host và port/);
  refuse([], { ...env, DATABASE_ADMIN_URL: adminUrl.replace('127.0.0.1', 'remote.invalid') }, /cùng host và port/);
  refuse([], { ...env, DATABASE_ADMIN_URL: adminUrl.replace('/postgres', '/template1') }, /database quản trị postgres/);
  refuse([], { ...env, DATABASE_ADMIN_URL: `${adminUrl}?host=remote.invalid` }, /tham số kết nối không được hỗ trợ/);
  refuse([], { DATABASE_URL_PRODUCTION: `${productionUrl}&user=postgres` }, /tham số kết nối không được hỗ trợ/);
  refuse(['--admin-url'], env, /Thiếu URL/);
  refuse(['--admin-url='], env, /Thiếu URL/);
  refuse(['--admin-url', adminUrl.replace(':1/', ':2/')], env, /cùng host và port/);
  refuse([`--admin-url=${adminUrl.replace(':1/', ':2/')}`], env, /cùng host và port/);
  refuse(['--admin-url', adminUrl, `--admin-url=${adminUrl}`], env, /Chỉ cung cấp một tham số/);
});

test('DB profile switch preserves local connection in disposable environment and refuses identical production profile', () => {
  const root = mkdtempSync(join(tmpdir(), 'dopmart-profiles-'));
  try {
    const cwd = join(root, 'apps', 'api');
    mkdirSync(cwd, { recursive: true });
    const file = join(cwd, '.env');
    const local = 'postgresql://test:p%24%26@127.0.0.1:1/dopmart-local?schema=public';
    writeFileSync(file, `DATABASE_URL=${local}\nOTHER=preserved\n`);
    function run(target, expect = 0) {
      const runtimeEnv = { ...safeEnv }; delete runtimeEnv.DATABASE_URL;
      const result = spawnSync(process.execPath, ['--import', tsx, dbSwitch, target], { cwd, env: runtimeEnv, encoding: 'utf8', timeout: 10000 });
      assert.equal(result.status, expect, result.stderr);
      return result.stdout;
    }
    run('prod');
    const prod = local.replace('dopmart-local', 'dopmart-production');
    assert.ok(readFileSync(file, 'utf8').includes(`DATABASE_URL=${prod}\n`));
    assert.match(readFileSync(file, 'utf8'), /DOPMART_DB_PROFILE=production/);
    assert.match(run('status', 1), /Active DB name\s*: dopmart-production/);
    run('local');
    const restored = readFileSync(file, 'utf8');
    assert.ok(restored.includes(`DATABASE_URL=${local}\n`));
    assert.match(restored, /DOPMART_DB_PROFILE=local/);
    assert.ok(restored.includes('OTHER=preserved\n'));
    const invalid = `DATABASE_URL=${local}\nDATABASE_URL_LOCAL=${prod}\nDATABASE_URL_PRODUCTION=${prod}\n`;
    writeFileSync(file, invalid);
    run('prod', 1);
    assert.equal(readFileSync(file, 'utf8'), invalid);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('production setup profile uses the validated explicit URL, not a stale saved URL', () => {
  const root = mkdtempSync(join(tmpdir(), 'dopmart-profile-explicit-'));
  try {
    const cwd = join(root, 'apps', 'api');
    mkdirSync(cwd, { recursive: true });
    const file = join(cwd, '.env');
    const local = 'postgresql://demo:demo@localhost:5432/dopmart-local?schema=public';
    const stale = 'postgresql://demo:demo@localhost:5433/dopmart-production?schema=public';
    const selected = 'postgresql://test:test@localhost:5434/dopmart-production?schema=public';
    writeFileSync(file, `DATABASE_URL=${local}\nDATABASE_URL_PRODUCTION=${stale}\nOTHER=preserved\n`);
    const result = spawnSync(process.execPath, ['--import', tsx, dbSwitch, 'production'], {
      cwd, env: { ...safeEnv, DATABASE_URL_PRODUCTION: selected }, encoding:'utf8', timeout:10000,
    });
    assert.equal(result.status,0,result.stderr);
    const content=readFileSync(file,'utf8');
    assert.ok(content.includes(`DATABASE_URL=${selected}\n`));
    assert.ok(content.includes(`DATABASE_URL_PRODUCTION=${selected}\n`));
    assert.ok(content.includes(`DATABASE_URL_LOCAL=${local}\n`));
    assert.ok(content.includes('OTHER=preserved\n'));
  } finally { rmSync(root,{recursive:true,force:true}); }
});

test('status reports the API process override instead of the saved production URL, without credentials', () => {
  const root = mkdtempSync(join(tmpdir(), 'dopmart-status-'));
  try {
    const cwd = join(root, 'apps', 'api');
    mkdirSync(cwd, {recursive:true});
    writeFileSync(join(cwd,'.env'), 'DATABASE_URL=postgresql://test:secret_value@127.0.0.1:1/dopmart-production?schema=public\n');
    const override = 'postgresql://test:override_secret@127.0.0.1:1/dopmart-local?schema=public';
    const result = spawnSync(process.execPath, ['--import',tsx,dbSwitch,'status'], {
      cwd, env:{...safeEnv,DATABASE_URL:override}, encoding:'utf8', timeout:10000
    });
    assert.equal(result.status,1);
    assert.match(result.stdout,/Active DB name\s*: dopmart-local/);
    assert.match(result.stdout,/DB trong \.env API\s*: dopmart-production/);
    assert.match(result.stderr,/ghi đè/);
    assert.doesNotMatch(result.stdout+result.stderr,/secret_value|override_secret/);
  } finally { rmSync(root,{recursive:true,force:true}); }
});

test('production profile replaces stale inherited local DATABASE_URL without leaking secrets', () => {
  const root = mkdtempSync(join(tmpdir(), 'dopmart-pinned-'));
  try {
    const cwd = join(root,'apps','api'); mkdirSync(cwd,{recursive:true});
    const file=join(cwd,'.env');
    const local='postgresql://test:override_secret@127.0.0.1:1/dopmart?schema=public';
    const prod='postgresql://test:prod_secret@127.0.0.1:1/dopmart-production?schema=public';
    // Duplicate exports, root fallback, and Windows CRLF are supported.
    writeFileSync(join(root,'.env'), `DATABASE_URL=${local}\r\nexport DATABASE_URL=${local}\r\nDATABASE_URL_PRODUCTION=${prod}\r\nOTHER=preserved\r\n`);
    const env={...safeEnv,DATABASE_URL:local};
    const run=(target,extra={})=>spawnSync(process.execPath,['--import',tsx,dbSwitch,target],{cwd,env:{...env,...extra},encoding:'utf8',timeout:10000});
    const switched=run('prod');
    assert.equal(switched.status,0,switched.stderr);
    for(const path of [file,join(root,'.env')]){
      const content=readFileSync(path,'utf8');
      assert.equal([...content.matchAll(/^(?:export )?DATABASE_URL=/gm)].length,1);
      assert.ok(content.includes(`DATABASE_URL=${prod}`));
      assert.match(content,/DOPMART_DB_PROFILE=production/);
      assert.match(content,/OTHER=preserved/);
    }
    const status=run('status');
    assert.equal(status.status,1); // Deliberately disconnected port.
    assert.match(status.stdout,/Active DB name\s*: dopmart-production/);
    assert.match(status.stderr,/bỏ qua/);
    assert.doesNotMatch(status.stdout+status.stderr,/override_secret|prod_secret/);
    const qa=run('status',{DATABASE_URL:local.replace('/dopmart?','/dopmart_qa_fixture?')});
    assert.equal(qa.status,1);
    assert.match(qa.stderr,/tránh nhầm DB/);
    assert.doesNotMatch(qa.stdout,/Active DB name/);
    const explicit=run('status',{DATABASE_URL:local.replace('/dopmart?','/dopmart_qa_fixture?'),DOPMART_DB_PROFILE:'environment'});
    assert.match(explicit.stdout,/Active DB name\s*: dopmart_qa_fixture/);
  } finally {rmSync(root,{recursive:true,force:true});}
});

test('group allocation uses one shared additive DDL definition for bootstrap and sync', () => {
  const ddl = readFileSync(join(api, 'prisma/ddl.sql'), 'utf8');
  const schema = readFileSync(join(api, 'prisma/schema.prisma'), 'utf8');
  const source = readFileSync(setup, 'utf8');
  const block = ddl.split('-- BEGIN PRODUCTION_ADDITIVE_COLUMNS')[1]?.split('-- END PRODUCTION_ADDITIVE_COLUMNS')[0]?.trim();
  assert.equal(block, 'ALTER TABLE "GroupOrder" ADD COLUMN IF NOT EXISTS "memberAllocationSnapshot" JSONB;');
  assert.equal([...ddl.matchAll(/"memberAllocationSnapshot"/g)].length, 1);
  assert.match(schema, /memberAllocationSnapshot Json\?/);
  assert.match(source, /await db\.query\(additiveColumnSql\(ddl\)\)/);
  assert.match(source, /allocationColumn\?\.data_type !== 'jsonb' \|\| allocationColumn\?\.is_nullable !== 'YES'/);
});

test('Gift seed declares the approved five prices without overwriting existing plans', () => {
  const expectPrices=[[100000,100000],[200000,190000],[300000,280000],[500000,470000],[1000000,950000]];
  for(const [file,prefix] of [['dml.production.sql','prod'],['dml.sql','demo']]){
    const content=readFileSync(join(api,'prisma',file),'utf8');
    const matches=[...content.matchAll(new RegExp("'"+prefix+"-prepaid-[^']+','[^']+',(\\d+),(\\d+)","g"))];
    assert.deepEqual(matches.map(m=>[Number(m[1]),Number(m[2])]),expectPrices);
    assert.ok(content.includes("'"+prefix+"-prepaid-500-v2'"));
    assert.ok(content.includes("'"+prefix+"-prepaid-1000-v2'"));
    assert.match(content,/WHERE NOT EXISTS \(SELECT 1 FROM "PrepaidPlan" p WHERE p\."faceValue"=seed\.face\)/);
  }
});
