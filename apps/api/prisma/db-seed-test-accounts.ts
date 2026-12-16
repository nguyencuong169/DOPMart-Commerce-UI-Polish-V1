import { writeFileSync, renameSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import type { Client } from 'pg';
import { hashPassword } from '../src/security';
import { createTestAccountCredentials } from './test-account-credentials';

export async function seedTestAccounts(db: Client, databaseName: string) {
  const accounts = createTestAccountCredentials();
  for (const account of accounts) {
    const table = account.kind === 'staff' ? 'Staff' : 'Customer';
    const result = await db.query(`UPDATE "${table}" SET "passwordHash" = $1 WHERE email = $2`,
      [hashPassword(account.password), account.email]);
    if (result.rowCount !== 1) throw new Error('Missing demo account: ' + account.email);
  }
  const rows = accounts.map(a => `| ${a.role} | \`${a.email}\` | \`${a.password}\` |`).join('\n');
  const file = resolve('..', '..', 'TEST_LOGIN_ACCOUNTS.generated.md');
  const temp = resolve(file + '.' + randomUUID() + '.tmp');
  const report = `# Tài khoản DOP Mart demo\n\nDB: ${databaseName}. Tạo lúc ${new Date().toISOString()}. Chỉ dùng cho DB demo; không commit.\n\n| Vai trò | Username (email) | Password |\n|---|---|---|\n${rows}\n`;
  return {
    stage() { writeFileSync(temp, report, { encoding:'utf8', mode:0o600, flag:'wx' }); },
    discard() { rmSync(temp, { force: true }); },
    publish() {
      try {
        renameSync(temp, file);
      } catch {
        throw new Error(`Demo DB committed. Could not replace the login report; current credentials are in ${temp}.`);
      }
      console.log(`Tài khoản test: ${file}`);
    },
  };
}
