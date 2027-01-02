// Preload in the private CLI process only. PostgreSQL executes both ALTERs;
// failures are induced by a real competing connection or at the I/O boundary.
const fs = require('node:fs');
const { Client } = require('pg');
const fault = process.env.RESET_FIXTURE_FAULT;
// Freeze only the campaign clock in explicitly named disposable test cases.
if (fault?.startsWith('sync-opening-window')) Date.now = () => Date.parse('2026-12-28T10:00:00Z');
if (fault === 'sync-opening-expired') Date.now = () => Date.parse('2026-12-30T17:00:00Z');
const query = Client.prototype.query;
let renames = 0, syncing = false;
// Capture only the name explicitly assigned to this fixture's real pg_dump.
// The following hook uses real loopback PostgreSQL sessions, not mock results.
let dumpApplication, backupPeerInjected = false;
if (['sync-backup-owned-peer','sync-backup-unrelated-peer'].includes(fault)) {
  const childProcess = require('node:child_process');
  const exec = childProcess.execFileSync;
  childProcess.execFileSync = function(file, args, options) {
    if (args?.includes('--format=custom')) dumpApplication = options?.env?.PGAPPNAME;
    return exec.call(this, file, args, options);
  };
  require('node:module').syncBuiltinESMExports();
}

Client.prototype.query = async function (sql, ...args) {
  if (renames === 2 && fault === 'unknown' && String(sql).startsWith('SELECT datname, oid'))
    throw new Error('simulated unavailable recovery probe');
  const rename = typeof sql === 'string' && sql.startsWith('ALTER DATABASE ');
  if (rename && renames === 1 && fault === 'busy-candidate') {
    const name = sql.match(/^ALTER DATABASE "(dopmart-production-next-[\da-f-]+)" RENAME/)[1];
    const url = new URL(process.env.DATABASE_ADMIN_URL);
    url.pathname = '/' + name;
    const blocker = new Client({ connectionString: url.href });
    await blocker.connect();
    try {
      return await query.call(this, sql, ...args);
    } catch (error) {
      console.error('candidate rename SQLSTATE', error.code);
      throw error;
    } finally { await blocker.end(); }
  }
  if (syncing && sql === 'COMMIT' && fault === 'sync-rejected') throw new Error('simulated rejection before COMMIT');
  if (dumpApplication && !backupPeerInjected && String(sql).startsWith('SELECT pid, application_name FROM pg_stat_activity')) {
    backupPeerInjected = true;
    const url = new URL(process.env.DATABASE_ADMIN_URL);
    url.pathname = '/dopmart-production';
    const own = fault === 'sync-backup-owned-peer';
    const peer = new Client({ connectionString:url.href, application_name:own?dumpApplication:'fixture-unrelated-worker' });
    await peer.connect();
    try {
      const result = await query.call(this, sql, ...args);
      console.error('fixture backup peer observed:', own?'owned dump':'unrelated worker');
      // The owned peer closes shortly after the first observation. An unrelated
      // peer is already a safety violation even if it disconnects promptly.
      if (own) setTimeout(() => { void peer.end(); }, 150);
      else await peer.end();
      return result;
    } catch(error) { await peer.end(); throw error; }
  }
  const result = await query.call(this, sql, ...args);
  if (String(sql).includes('SET CONSTRAINTS ALL IMMEDIATE')) syncing = true;
  if (syncing && sql === 'COMMIT' && fault === 'sync-lost') throw new Error('simulated lost sync COMMIT');
  if (rename) renames++;
  if (sql === 'COMMIT' && renames) {
    console.error('committed renames', renames);
    if (renames === 2 && ['lost-ack', 'unknown'].includes(fault)) throw new Error('simulated lost COMMIT response');
  }
  return result;
};

if (['publish','sync-publish'].includes(fault) || ['profile','sync-profile'].includes(fault)) {
  const rename = fs.renameSync;
  fs.renameSync = (src, dest) => {
    if (['profile','sync-profile'].includes(fault) && dest === require('node:path').resolve('../..', '.env'))
      throw new Error('simulated root profile failure');
    if (['publish','sync-publish'].includes(fault) && String(dest).endsWith('PROD_LOGIN_ACCOUNTS.generated.md')) throw new Error('simulated publish failure');
    return rename(src, dest);
  };
  require('node:module').syncBuiltinESMExports();
}

// Only the private throwaway fixture uses this preload. The real CLI always
// requires a TTY and the full confirmation phrase when changes are pending.
if (fault?.startsWith('sync-')) {
  for (const stream of [process.stdin,process.stdout])
    Object.defineProperty(stream,'isTTY',{value:true, configurable:true});
  require('node:readline/promises').createInterface = () => ({
    question: async () => fault==='sync-cancel' ? '' : 'SYNC dopmart-production',
    close() {}
  });
  require('node:module').syncBuiltinESMExports();
  if (fault==='sync-backup-in-repo') process.env.DOPMART_BACKUP_DIR = require('node:path').resolve('../..', 'unexpected-backup');
  if (fault==='sync-no-dump') process.env.PG_DUMP_PATH = '/does-not-exist/dump';
  if (fault==='sync-no-restore') process.env.PG_RESTORE_PATH = '/does-not-exist/restore';
  if (fault==='sync-opening-drift') {
    const original=Client.prototype.query;
    Client.prototype.query=async function(sql,...args) {
      if (String(sql).includes('SET CONSTRAINTS ALL IMMEDIATE'))
        await original.call(this, `UPDATE public."Promotion" SET value=value+1 WHERE id='prod-opening-voucher5'`);
      return original.call(this,sql,...args);
    };
  }
  if (fault==='sync-drift') {
    const original = Client.prototype.query;
    Client.prototype.query = async function (sql,...args) {
      if (String(sql).includes('SET CONSTRAINTS ALL IMMEDIATE'))
        await original.call(this, 'UPDATE public."Product" SET price=price+1');
      return original.call(this,sql,...args);
    };
  }
}
