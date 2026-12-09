import { describe, expect, it } from 'vitest';
import { resolveAdminCategoryImageUrl, resolveAdminProductImageUrl } from '../src/utils/productImage';

describe('admin image resolvers', () => {
  it('resolves valid product and category paths against API origin', () => {
    expect(resolveAdminProductImageUrl('uploads/products/abc/item.webp')).toContain('/uploads/products/abc/item.webp');
    expect(resolveAdminCategoryImageUrl('uploads/categories/drinks.webp')).toContain('/uploads/categories/drinks.webp');
  });

  it('rejects emojis, cross-prefix paths, external URLs and path traversal', () => {
    expect(resolveAdminCategoryImageUrl('🍜')).toBe('');
    expect(resolveAdminCategoryImageUrl('uploads/products/item.webp')).toBe('');
    expect(resolveAdminCategoryImageUrl('https://example.com/cat.webp')).toBe('');
    expect(resolveAdminCategoryImageUrl('uploads/categories/../secret.webp')).toBe('');
    expect(resolveAdminCategoryImageUrl('uploads/categories\\secret.webp')).toBe('');
  });
});
