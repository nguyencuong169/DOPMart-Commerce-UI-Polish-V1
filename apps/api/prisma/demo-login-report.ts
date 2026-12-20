import { writeFileSync, renameSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import { hashPassword } from '../src/security';
import { createTestAccountCredentials } from './test-account-credentials';

export function createDemoLoginReport(databaseName: string) {
  const accounts = createTestAccountCredentials();
  const hashes = Object.fromEntries(accounts.map(a => [a.email, hashPassword(a.password)]));
  const rows = accounts.map(a => `| ${a.role} | \`${a.email}\` | \`${a.password}\` |`).join('\n');
  const file = resolve('..', '..', 'TEST_LOGIN_ACCOUNTS.generated.md');
  const temp = resolve(file + '.' + randomUUID() + '.tmp');
  const report = `# Tài khoản DOP Mart demo\n\nDB: ${databaseName}. Tạo lúc ${new Date().toISOString()}. Chỉ dùng cho DB demo; không commit.\n\n| Vai trò | Username (email) | Password |\n|---|---|---|\n${rows}\n`;
  return {
    hashes,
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
