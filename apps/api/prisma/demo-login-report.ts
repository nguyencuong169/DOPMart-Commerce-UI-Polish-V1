import { existsSync, writeFileSync, renameSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';
import { randomBytes, randomUUID } from 'node:crypto';
import type { Client } from 'pg';
import { hashPassword } from '../src/security';
import { createTestAccountCredentials } from './test-account-credentials';

export const LOCAL_MIRROR_ACCOUNTS = [
  { kind: 'Admin', id: 'prod-staff-super', role: 'SUPER_ADMIN', name: 'DOP Mart · Quản trị hệ thống', email: 'dop_admin@dopmart.vn' },
  { kind: 'Admin', id: 'prod-staff-cuongnh', role: 'STORE_MANAGER', name: 'Hùng Cường', email: 'dop_cuongnh@dopmart.vn' },
  { kind: 'Admin', id: 'prod-staff-anhntt', role: 'STORE_MANAGER', name: 'Tú Anh', email: 'dop_anhntt@dopmart.vn' },
  { kind: 'Admin', id: 'prod-staff-anhltn', role: 'STORE_MANAGER', name: 'Ngọc Ánh', email: 'dop_anhltn@dopmart.vn' },
  { kind: 'User', id: 'prod-user-cuongnh', role: 'CUSTOMER', name: 'CuongNH_user', email: 'cuongnh_user@dopmart.vn' },
  { kind: 'User', id: 'prod-user-anhntt', role: 'CUSTOMER', name: 'AnhNTT_user', email: 'anhntt_user@dopmart.vn' },
  { kind: 'User', id: 'prod-user-anhltn', role: 'CUSTOMER', name: 'AnhLTN_user', email: 'anhltn_user@dopmart.vn' },
] as const;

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

export async function ensureLocalMirrorAccounts(db: Client, databaseName: string) {
  const staffEmails = LOCAL_MIRROR_ACCOUNTS.filter(a => a.kind === 'Admin').map(a => a.email);
  const userEmails = LOCAL_MIRROR_ACCOUNTS.filter(a => a.kind === 'User').map(a => a.email);
  const { rows: existingStaff } = await db.query<{ email: string }>('SELECT email FROM "Staff" WHERE email = ANY($1)', [staffEmails]);
  const { rows: existingUsers } = await db.query<{ email: string }>('SELECT email FROM "Customer" WHERE email = ANY($1)', [userEmails]);
  const existingStaffSet = new Set(existingStaff.map(r => r.email));
  const existingUserSet = new Set(existingUsers.map(r => r.email));

  let insertedCount = 0;
  const generated = LOCAL_MIRROR_ACCOUNTS.map(account => {
    const exists = account.kind === 'Admin' ? existingStaffSet.has(account.email) : existingUserSet.has(account.email);
    const password = exists ? null : randomBytes(24).toString('base64url');
    return { ...account, password };
  });

  for (const account of generated) {
    if (account.password === null) continue;
    const hash = hashPassword(account.password);
    if (account.kind === 'Admin') {
      const res = await db.query(
        'INSERT INTO "Staff" ("id", "email", "name", "role", "passwordHash", "active") VALUES ($1, $2, $3, $4, $5, true) ON CONFLICT ("email") DO NOTHING',
        [account.id, account.email, account.name, account.role, hash],
      );
      insertedCount += res.rowCount ?? 0;
    } else {
      const res = await db.query(
        'INSERT INTO "Customer" ("id", "email", "name", "passwordHash") VALUES ($1, $2, $3, $4) ON CONFLICT ("email") DO NOTHING',
        [account.id, account.email, account.name, hash],
      );
      insertedCount += res.rowCount ?? 0;
    }
  }

  const file = resolve('..', '..', 'PROD_LOGIN_ACCOUNTS_local.generated.md');
  const shouldWrite = insertedCount > 0 || !existsSync(file);
  const temp = resolve(`${file}.${randomUUID()}.tmp`);
  const adminRows = generated
    .filter(a => a.kind === 'Admin')
    .map(a => `| ${a.name} | \`${a.role}\` | \`${a.email}\` | \`${a.password ?? 'Đã có · mật khẩu không thay đổi'}\` |`)
    .join('\n');
  const userRows = generated
    .filter(a => a.kind === 'User')
    .map(a => `| ${a.name} | \`${a.role}\` | \`${a.email}\` | \`${a.password ?? 'Đã có · mật khẩu không thay đổi'}\` |`)
    .join('\n');
  const content = [
    '# Tài khoản DOP Mart Local',
    '',
    `- Database: \`${databaseName}\``,
    `- Tạo lúc: ${new Date().toISOString()}`,
    '- Lưu ý: File này đã được đưa vào `.gitignore` (không commit lên Git). Bộ tài khoản đồng bộ giống Production để test trên môi trường local.',
    '',
    '## Tài khoản Quản trị (Admin Portal)',
    '',
    '| Họ tên | Quyền | Username (email) | Password |',
    '|---|---|---|---|',
    adminRows,
    '',
    '## Tài khoản Người dùng (Storefront)',
    '',
    '| Tên tài khoản | Vai trò | Email đăng nhập | Password |',
    '|---|---|---|---|',
    userRows,
    '',
  ].join('\n');

  return {
    insertedCount,
    shouldWrite,
    stage() { if (shouldWrite) writeFileSync(temp, content, { encoding: 'utf8', mode: 0o600, flag: 'wx' }); },
    discard() { rmSync(temp, { force: true }); },
    publish() {
      if (!shouldWrite) return;
      renameSync(temp, file);
      console.log(`Đã xuất thông tin tài khoản Local tại: ${file}`);
    },
  };
}
