import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  chmodSync,
  createReadStream,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  realpathSync,
  renameSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve, isAbsolute, relative, sep } from 'node:path';
import type { Client } from 'pg';

function tools() {
  let dump = process.env.PG_DUMP_PATH;
  if (!dump && process.platform === 'win32') {
    const root = join(process.env.ProgramFiles || 'C:\\Program Files', 'PostgreSQL');
    if (existsSync(root)) {
      dump = readdirSync(root)
        .filter((v) => /^\d+$/.test(v) && Number(v) >= 16)
        .sort((a, b) => Number(b) - Number(a))
        .map((v) => join(root, v, 'bin', 'pg_dump.exe'))
        .find((p) => existsSync(p));
    }
  }
  const restore = process.platform === 'win32' ? 'pg_restore.exe' : 'pg_restore';
  return {
    dump: dump || 'pg_dump',
    restore: process.env.PG_RESTORE_PATH || (dump ? join(dirname(dump), restore) : restore),
  };
}

function backupEnvironment(url: URL) {
  // No inherited service, hostaddr, dbname, URL or routing options. Never use a shell.
  const env: NodeJS.ProcessEnv = {};
  for (const name of [
    'PATH',
    'SystemRoot',
    'WINDIR',
    'TEMP',
    'TMP',
    'HOME',
    'USERPROFILE',
    'APPDATA',
    'PGPASSFILE',
    'PGSSLMODE',
    'PGSSLROOTCERT',
    'PGSSLCERT',
    'PGSSLKEY',
  ]) {
    if (process.env[name]) env[name] = process.env[name];
  }
  Object.assign(env, {
    PGHOST: url.hostname.replace(/^\[|\]$/g, ''),
    PGPORT: url.port || '5432',
    PGDATABASE: 'dopmart-production',
    PGUSER: decodeURIComponent(url.username),
    PGCLIENTENCODING: 'UTF8',
    PGCONNECT_TIMEOUT: '10',
    PGOPTIONS: '-c default_transaction_read_only=on',
  });
  if (url.password) env.PGPASSWORD = decodeURIComponent(url.password);
  else if (process.env.PGPASSWORD) env.PGPASSWORD = process.env.PGPASSWORD;
  for (const k of ['sslmode', 'sslrootcert', 'sslcert', 'sslkey']) {
    const value = url.searchParams.get(k);
    if (value) env['PG' + k.toUpperCase()] = value;
  }
  if (url.searchParams.has('ssl') && !url.searchParams.has('sslmode'))
    throw new Error('Dùng sslmode tường minh để API và pg_dump dùng cùng cấu hình TLS.');
  return env;
}

export async function backup(db: Client, connection: string, oid: string, tables: string[]) {
  const { dump, restore } = tools();
  const env = backupEnvironment(new URL(connection));
  if (process.env.DOPMART_BACKUP_DIR && !isAbsolute(process.env.DOPMART_BACKUP_DIR))
    throw new Error('DOPMART_BACKUP_DIR cần đường dẫn tuyệt đối ngoài thư mục mã nguồn.');
  const base = resolve(process.env.DOPMART_BACKUP_DIR || join(homedir(), 'DOPMart-backups'));
  const repo = realpathSync(resolve('..', '..'));
  const insideRepo = (path: string) => {
    const child = relative(repo, path);
    return child === '' || (!child.startsWith('..' + sep) && child !== '..' && !isAbsolute(child));
  };
  if (insideRepo(base)) throw new Error('DOPMART_BACKUP_DIR phải nằm ngoài thư mục mã nguồn.');
  // Resolve the nearest existing ancestor before mkdir to reject a symlink
  // pointing into the repository without creating directories there first.
  let ancestor = base;
  while (!existsSync(ancestor)) ancestor = dirname(ancestor);
  if (insideRepo(resolve(realpathSync(ancestor), relative(ancestor, base))))
    throw new Error('DOPMART_BACKUP_DIR thực tế phải nằm ngoài thư mục mã nguồn.');
  mkdirSync(base, { recursive: true, mode: 0o700 });
  if (insideRepo(realpathSync(base))) throw new Error('DOPMART_BACKUP_DIR thực tế phải nằm ngoài thư mục mã nguồn.');
  const dir = mkdtempSync(join(base, new Date().toISOString().replace(/[:.]/g, '-') + '-'));
  const file = join(dir, 'dopmart-production.dump');
  const temp = file + '.partial';
  const {
    rows: [{ snapshot }],
  } = await db.query('SELECT pg_export_snapshot() AS snapshot');
  const options = { env, windowsHide: true, timeout: 600000, stdio: 'ignore' as const };
  try {
    execFileSync(
      dump,
      ['--no-password', '--format=custom', '--lock-wait-timeout=5000', '--snapshot=' + snapshot, '--file=' + temp],
      options,
    );
    if (statSync(temp).size < 16) throw new Error('empty');
    chmodSync(temp, 0o600);
    const list = execFileSync(restore, ['--list', temp], {
      ...options,
      stdio: 'pipe',
      encoding: 'utf8',
      maxBuffer: 16 * 1024 * 1024,
    });
    for (const table of tables) {
      if (!list.includes(' TABLE DATA public ' + table + ' ')) throw new Error('missing table');
    }
    // Decode the complete archive to a discarded stream. Never connect pg_restore to a DB here.
    execFileSync(restore, ['--file=-', temp], options);
    const hash = createHash('sha256');
    for await (const chunk of createReadStream(temp)) hash.update(chunk);
    const sha256 = hash.digest('hex');
    writeFileSync(file + '.sha256', sha256 + '  dopmart-production.dump\n', { flag: 'wx', mode: 0o600 });
    renameSync(temp, file);
    console.log('Backup đã kiểm tra (OID %s): %s', oid, file);
    return file;
  } catch {
    throw new Error(
      'Backup chưa đạt. Kiểm tra pg_dump, pg_restore, dung lượng và quyền tại ' +
        dir +
        '. Không dùng file .partial.',
    );
  }
}
