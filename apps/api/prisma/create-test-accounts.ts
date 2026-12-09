import 'dotenv/config';
import { randomBytes } from 'node:crypto';
import { unlink, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { PrismaClient } from '@prisma/client';
import { hashPassword } from '../src/security';

const db = new PrismaClient();

const staffAccounts = [
  { email: 'tu.anh.admin@dopmart.vn', name: 'Tú Anh', role: 'SUPER_ADMIN' },
  { email: 'hung.cuong.admin@dopmart.vn', name: 'Hùng Cường', role: 'STORE_MANAGER' },
  { email: 'ngoc.anh.admin@dopmart.vn', name: 'Ngọc Anh', role: 'PRODUCT_MANAGER' },
] as const;

const customerAccounts = [
  { email: 'customer01@dopmart.vn', name: 'Khách hàng kiểm thử 01' },
  { email: 'customer02@dopmart.vn', name: 'Khách hàng kiểm thử 02' },
  { email: 'customer03@dopmart.vn', name: 'Khách hàng kiểm thử 03' },
] as const;

function temporaryPassword() {
  return `DOP-${randomBytes(18).toString('base64url')}!a9`;
}

async function main() {
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required');

  const staffEmails = staffAccounts.map((account) => account.email);
  const customerEmails = customerAccounts.map((account) => account.email);
  const allEmails = [...staffEmails, ...customerEmails];

  const [existingStaff, existingCustomers] = await Promise.all([
    db.staff.findMany({ where: { email: { in: allEmails } }, select: { email: true } }),
    db.customer.findMany({ where: { email: { in: allEmails } }, select: { email: true } }),
  ]);

  const staffSet = new Set(existingStaff.map((account) => account.email));
  const customerSet = new Set(existingCustomers.map((account) => account.email));

  for (const email of staffEmails) {
    if (customerSet.has(email)) throw new Error(`Account email exists in Customer instead of Staff: ${email}`);
  }
  for (const email of customerEmails) {
    if (staffSet.has(email)) throw new Error(`Account email exists in Staff instead of Customer: ${email}`);
  }

  const pendingStaff = staffAccounts.filter((account) => !staffSet.has(account.email));
  const pendingCustomers = customerAccounts.filter((account) => !customerSet.has(account.email));
  const credentials = [
    ...pendingStaff.map((account) => ({
      role: account.role,
      name: account.name,
      username: account.email,
      password: temporaryPassword(),
    })),
    ...pendingCustomers.map((account) => ({
      role: 'CUSTOMER',
      name: account.name,
      username: account.email,
      password: temporaryPassword(),
    })),
  ];

  if (credentials.length === 0) {
    console.log('All 3 admin and 3 customer accounts already exist. No changes made.');
    return;
  }

  const output = resolve(process.cwd(), '../../TEST_LOGIN_ACCOUNTS.generated.md');
  const lines = [
    '# DOP Mart – tài khoản khởi tạo',
    '',
    '> Mật khẩu chỉ được tạo cho tài khoản mới trong lần chạy này. Lưu file an toàn, không commit hoặc chia sẻ công khai. Mật khẩu trong database chỉ lưu dưới dạng scrypt hash.',
    '',
    '| Vai trò | Tên | Username (email) | Password khởi tạo |',
    '|---|---|---|---|',
    ...credentials.map((account) => `| ${account.role} | ${account.name} | \`${account.username}\` | \`${account.password}\` |`),
    '',
    'Đổi mật khẩu sau lần đăng nhập đầu tiên.',
    '',
  ];

  // Write credentials first. If the file already exists, stop before changing the DB.
  await writeFile(output, lines.join('\n'), { encoding: 'utf8', flag: 'wx', mode: 0o600 });

  try {
    await db.$transaction(async (tx) => {
      for (const account of pendingStaff) {
        const credential = credentials.find((item) => item.username === account.email);
        if (!credential) throw new Error(`Missing generated credentials for ${account.email}`);
        await tx.staff.create({
          data: {
            email: account.email,
            name: account.name,
            role: account.role,
            active: true,
            passwordHash: hashPassword(credential.password),
          },
        });
      }

      for (const account of pendingCustomers) {
        const credential = credentials.find((item) => item.username === account.email);
        if (!credential) throw new Error(`Missing generated credentials for ${account.email}`);
        await tx.customer.create({
          data: {
            email: account.email,
            name: account.name,
            passwordHash: hashPassword(credential.password),
          },
        });
      }
    });
  } catch (error) {
    await unlink(output).catch(() => undefined);
    throw error;
  }

  console.log(`Created ${pendingStaff.length} admin and ${pendingCustomers.length} customer account(s).`);
  console.log(`One-time credentials saved locally to: ${output}`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
