import { expect, it } from 'vitest';
import { matchesAdminSearch } from '../src/utils/adminSearch';

it('matches search terms case-insensitively and regardless of Vietnamese diacritics', () => {
  expect(matchesAdminSearch('nguyen', 'Nguyễn Hùng')).toBe(true);
  expect(matchesAdminSearch('don', 'Đơn hàng DOP Mart')).toBe(true);
  expect(matchesAdminSearch('sku nuoc', 'SKU', ['Nước uống'])).toBe(true);
  expect(matchesAdminSearch('missing', 'Nguyễn Hùng')).toBe(false);
  expect(matchesAdminSearch('  ', 'anything')).toBe(true);
});
