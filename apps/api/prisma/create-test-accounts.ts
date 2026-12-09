import 'dotenv/config';
import { randomBytes } from 'node:crypto';
import { writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { PrismaClient } from '@prisma/client';
import { hashPassword } from '../src/security';

const db = new PrismaClient();

const staffAccounts = [
  { email: 'tu.anh.admin@dopmart.vn', name: 'Tú Anh', role: 'SUPER_ADMIN' },
  { email: 'hung.cuong.admin@dopmart.vn', name: 'Hùng Cường', role: 'SUPER_ADMIN' },
  { email: 'ngoc.anh.admin@dopmart.vn', name: 'Ngọc Anh', role: 'SUPER_ADMIN' },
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

  const emails = [...staffAccounts, ...customerAccounts].map((a) => a.email);
  const [existingStaff, existingCustomers] = await Promise.all([
    db.staff.findMany({ where: { email: { in: emails } }, select: { email: true } }),
    db.customer.findMany({ where: { email: { in: emails } }, select: { email: true } }),
  ]);
  const existing = new Set([...existingStaff, ...existingCustomers].map((a) => a.email));
  if (existing.size) {
    throw new Error(`Refusing to overwrite existing accounts: ${[...existing].join(', ')}. Check them manually first.`);
  }

  const credentials: { role: string; name: string; username: string; password: string }[] = [];
  for (const account of staffAccounts) {
    credentials.push({ role: 'SUPER_ADMIN', name: account.name, username: account.email, password: temporaryPassword() });
  }
  for (const account of customerAccounts) {
    credentials.push({ role: 'CUSTOMER', name: account.name, username: account.email, password: temporaryPassword() });
  }

  try {
    await db.$transaction(async (tx) => {
      for (let i = 0; i < staffAccounts.length; i++) {
        const account = staffAccounts[i];
        const credential = credentials[i];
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
      for (let i = 0; i < customerAccounts.length; i++) {
        const account = customerAccounts[i];
        const credential = credentials[staffAccounts.length + i];
        await tx.customer.create({
          data: {
            email: account.email,
            name: account.name,
            passwordHash: hashPassword(credential.password),
          },
        });
      }
    });

    const lines = [
      '# DOP Mart – tài khoản kiểm thử',
      '',
      '> Chỉ dùng cho môi trường development/test. Mật khẩu được sinh ngẫu nhiên khi chạy script và chỉ lưu ở file local này. Không gửi file lên Git, không dùng các tài khoản này trên production.',
      '',
      '| Vai trò | Tên | Username (email) | Password khởi tạo |',
      '|---|---|---|---|',
      ...credentials.map((c) => `| ${c.role} | ${c.name} | \`${c.username}\` | \`${c.password}\` |`),
      '',
      'Mật khẩu trong DB chỉ được lưu dưới dạng scrypt hash. Hãy đổi mật khẩu sau khi kiểm thử nếu tiếp tục sử dụng tài khoản.',
      '',
    ];
    const output = resolve(process.cwd(), '../../TEST_LOGIN_ACCOUNTS.md');
    await writeFile(output, lines.join('\n'), { encoding: 'utf8', flag: 'wx' });
    console.log(`Created ${credentials.length} test accounts. Credentials saved to ${output}`);
  } catch (error) {
    throw error;
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
}).finally(() => db.$disconnect());
