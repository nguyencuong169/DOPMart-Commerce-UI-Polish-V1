import { afterEach, describe, expect, it, vi } from 'vitest';
import { resolveAdminCategoryImageUrl, resolveAdminProductImageUrl } from '../src/utils/productImage';

afterEach(() => vi.unstubAllEnvs());

describe('admin image resolvers', () => {
  it('uses same-origin uploads without a configured API URL', () => {
    vi.stubEnv('VITE_API_BASE_URL', '');
    expect(resolveAdminProductImageUrl('uploads/products/item.webp')).toBe('/uploads/products/item.webp');
    expect(resolveAdminCategoryImageUrl('uploads/categories/drinks.webp')).toBe('/uploads/categories/drinks.webp');
  });

  it('uses a configured remote API origin', () => {
    vi.stubEnv('VITE_API_BASE_URL', 'https://api.example.com/api/');
    expect(resolveAdminCategoryImageUrl('uploads/categories/drinks.webp')).toBe('https://api.example.com/uploads/categories/drinks.webp');
  });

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

it('uses the transparent TH four-pack only for the original seeded JPEG', () => {
  vi.stubEnv('VITE_API_BASE_URL', 'https://api.example.com/api');
  const root = 'https://api.example.com/uploads/products/';
  expect(resolveAdminProductImageUrl('uploads/products/sku-00355/pack.jpg')).toBe(root + 'sku-00355/packshot.webp');
  for (const file of ['sku-00355/box.webp', 'sku-00058/pack.jpg', 'custom/upload.jpg']) {
    expect(resolveAdminProductImageUrl('uploads/products/' + file)).toBe(root + file);
  }
});
