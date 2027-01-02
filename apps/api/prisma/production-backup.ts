import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { snapshot } from './production-reconcile';
import type { Shape } from './production-schema';
import { digest, mediaHashes, mediaPaths, verifyMedia } from './production-media';
import {
  chmodSync,
  lstatSync,
  readFileSync,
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

const dumpName = 'dopmart-production.dump';
type Manifest = {
  version: 1;
  database: 'dopmart-production';
  oid: string;
  created: string;
  sha256: string;
  shape: Shape;
  rows: Record<string, string>;
  media: Record<string, string>;
};

export function requiredDirectory(key: string) {
  const dir = process.env[key];
  if (!dir || !isAbsolute(dir) || !lstatSync(dir).isDirectory())
    throw new Error(key + ' cần thư mục tuyệt đối, không phải liên kết.');
  return realpathSync(dir);
}

export async function verifyBackup() {
  const dir = requiredDirectory('DOPMART_ARCHIVE_DIR');
  const file = join(dir, dumpName);
  const meta = join(dir, 'manifest.json');
  if ((await digest(meta)) !== readFileSync(meta + '.sha256', 'utf8').trim())
    throw new Error('Sai SHA-256 manifest.');
  const saved: Manifest = JSON.parse(readFileSync(meta, 'utf8'));
  if (
    saved.version !== 1 ||
    saved.database !== 'dopmart-production' ||
    !saved.shape?.tables?.length ||
    saved.sha256 !== (await digest(file)) ||
    readFileSync(file + '.sha256', 'utf8').trim() !== saved.sha256 + '  ' + dumpName
  )
    throw new Error('Sai manifest hoặc SHA-256 dump.');
  await verifyMedia(saved.media, join(dir, 'media'));
  console.log('Backup khớp SHA-256. Số ảnh:', Object.keys(saved.media).length);
  return saved;
}

// Never generate SQL from a manifest. Only inspect tables accepted by the schema contract.
export async function compareBackup(db: Client, shape: Shape, saved: Manifest, label: string) {
  const current = await snapshot(db, shape.tables, false, true);
  const changed = [...new Set([...Object.keys(current), ...Object.keys(saved.rows)])].filter(
    (table) => current[table] !== saved.rows[table],
  );
  if (changed.length || !isDeepStrictEqual(shape, saved.shape))
    throw new Error(label + ' lệch mốc backup: ' + (changed.join(', ') || 'schema') + '. Dừng chuyển DB.');
  if (!isDeepStrictEqual(await mediaPaths(db), Object.keys(saved.media).sort()))
    throw new Error(label + ' lệch danh sách ảnh.');
}

export async function backup(db: Client, connection: string, oid: string, shape: Shape) {
  const { dump, restore } = tools();
  const env = backupEnvironment(new URL(connection));
  // Isolate the name of this invocation's single pg_dump connection. Its
  // client process can exit before PostgreSQL has removed the backend.
  const dumpApplication = 'dopmart-dump-' + randomUUID();
  env.PGAPPNAME = dumpApplication;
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
  if (insideRepo(realpathSync(base)))
    throw new Error('DOPMART_BACKUP_DIR thực tế phải nằm ngoài thư mục mã nguồn.');
  const dir = mkdtempSync(join(base, new Date().toISOString().replace(/[:.]/g, '-') + '-'));
  const file = join(dir, dumpName);
  const temp = file + '.partial';
  const {
    rows: [{ snapshot: snapshotId }],
  } = await db.query('SELECT pg_export_snapshot() AS snapshot');
  const options = { env, windowsHide: true, timeout: 600000, stdio: 'ignore' as const };
  try {
    const images = join(dir, 'media');
    mkdirSync(images, { mode: 0o700 });
    const media = await mediaHashes(await mediaPaths(db), { copyTo: images });
    const rows = await snapshot(db, shape.tables, false, true);
    execFileSync(
      dump,
      [
        '--no-password',
        '--format=custom',
        '--lock-wait-timeout=5000',
        '--snapshot=' + snapshotId,
        '--file=' + temp,
      ],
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
    for (const table of shape.tables) {
      if (!list.includes(' TABLE DATA public ' + table + ' ')) throw new Error('missing table');
    }
    // Decode the complete archive to a discarded stream. Never connect pg_restore to a DB here.
    execFileSync(restore, ['--file=-', temp], options);
    const sha256 = await digest(temp);
    await verifyMedia(media, images);
    await verifyMedia(media);
    // Do not confuse the just-finished dump's own teardown with an API or
    // worker reconnecting. Still require zero peers before continuing and
    // fail immediately for any connection not named by this invocation.
    const deadline = Date.now() + 3000;
    for (;;) {
      await db.query('SELECT pg_stat_clear_snapshot()');
      const peers = await db.query<{pid:number; application_name:string}>(
        'SELECT pid, application_name FROM pg_stat_activity WHERE datname=current_database() AND pid<>pg_backend_pid()',
      );
      if (!peers.rowCount) break;
      if (peers.rows.some(peer => peer.application_name !== dumpApplication))
        throw new Error('Có kết nối mới khi sao lưu.');
      if (Date.now() >= deadline) throw new Error('Kết nối pg_dump chưa đóng. Dừng để kiểm tra trước khi nâng cấp.');
      await new Promise(resolve => setTimeout(resolve, 20));
    }
    const manifest: Manifest = {
      version: 1,
      database: 'dopmart-production',
      oid,
      created: new Date().toISOString(),
      sha256,
      shape,
      rows,
      media,
    };
    const meta = join(dir, 'manifest.json');
    const writeOptions = { flag: 'wx', mode: 0o600 };
    writeFileSync(file + '.sha256', sha256 + '  ' + dumpName + '\n', writeOptions);
    writeFileSync(meta + '.partial', JSON.stringify(manifest, null, 2) + '\n', writeOptions);
    writeFileSync(meta + '.sha256', (await digest(meta + '.partial')) + '\n', writeOptions);
    renameSync(temp, file);
    renameSync(meta + '.partial', meta);
    console.log('Backup đã kiểm tra (OID %s): %s', oid, file);
    return file;
  } catch (error) {
    if (error instanceof Error && !('cmd' in error)) console.error(error.message);
    throw new Error(
      'Backup chưa đạt. Kiểm tra pg_dump, pg_restore, dung lượng và quyền tại ' +
        dir +
        '. Không dùng file .partial.',
    );
  }
}
