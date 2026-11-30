import { describe, it, expect } from 'vitest';
import { mockCatalog } from '../src/services/catalog';
import { formatMoney } from '../src/utils/formatMoney';
describe('catalog', () => {
  it('returns independent product copies', async () => { const a = await mockCatalog.list(); const b = await mockCatalog.list(); expect(a.length).toBeGreaterThan(0); expect(a[0]).not.toBe(b[0]); });
  it('returns null for unknown products', async () => { expect(await mockCatalog.detail('unknown')).toBeNull(); });
  it('formats VND', () => { expect(formatMoney(25000)).toBe('25.000đ'); });
});
