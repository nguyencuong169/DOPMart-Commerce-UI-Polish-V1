import { randomBytes } from 'node:crypto';

const testAccounts = [
  { kind: 'staff', role: 'SUPER_ADMIN', email: 'tu.anh.admin@dopmart.vn' },
  { kind: 'staff', role: 'STORE_MANAGER', email: 'hung.cuong.admin@dopmart.vn' },
  { kind: 'staff', role: 'PRODUCT_MANAGER', email: 'ngoc.anh.admin@dopmart.vn' },
  { kind: 'staff', role: 'WAREHOUSE_STAFF', email: 'warehouse@demo.example' },
  { kind: 'staff', role: 'SALES_STAFF', email: 'sales@demo.example' },
  { kind: 'staff', role: 'STAFF', email: 'staff@demo.example' },
  { kind: 'customer', role: 'CUSTOMER', email: 'customer01@dopmart.vn' },
  { kind: 'customer', role: 'CUSTOMER', email: 'customer02@dopmart.vn' },
  { kind: 'customer', role: 'CUSTOMER', email: 'customer03@dopmart.vn' },
] as const;

export function createTestAccountCredentials() {
  return testAccounts.map(account => ({
    ...account,
    password: randomBytes(32).toString('base64url'),
  }));
}
