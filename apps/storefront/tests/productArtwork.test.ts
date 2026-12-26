import { afterEach, describe, expect, it, vi } from 'vitest';
import { resolveProductImageUrl, resolveCategoryImageUrl, getProductArtwork, imageForSaleUnit, NO_PRODUCT_ARTWORK } from '../src/utils/productArtwork';
import { discountPercent } from '../src/utils/discountPercent';

afterEach(() => vi.unstubAllEnvs());

describe('server product image paths', () => {
  it('uses same-origin uploads without a configured API URL', () => {
    vi.stubEnv('VITE_API_BASE_URL', '');
    expect(resolveProductImageUrl('uploads/products/coca.webp')).toBe('/uploads/products/coca.webp');
    expect(resolveCategoryImageUrl('uploads/categories/drinks.webp')).toBe('/uploads/categories/drinks.webp');
  });

  it('uses a configured remote API origin', () => {
    vi.stubEnv('VITE_API_BASE_URL', 'https://api.example.com/api/');
    expect(resolveProductImageUrl('uploads/products/coca.webp')).toBe('https://api.example.com/uploads/products/coca.webp');
  });

  it('resolves only API-relative product paths', () => {
    expect(resolveProductImageUrl('uploads/products/coca.webp')).toContain('uploads/products/coca.webp');
    expect(getProductArtwork({ imagePath: 'uploads/products/redbull.webp' })).toContain('uploads/products/redbull.webp');
  });
  it('returns no artwork for missing, external, or unsafe paths', () => {
    expect(getProductArtwork(null)).toBe(NO_PRODUCT_ARTWORK);
    expect(getProductArtwork({ imagePath: null })).toBe('');
    expect(resolveProductImageUrl('https://example.com/image.webp')).toBe('');
    expect(resolveProductImageUrl('uploads/products/../../secret.webp')).toBe('');
    expect(resolveProductImageUrl('/uploads/products\\\\secret.webp')).toBe('');
  });
});

describe('server category image paths', () => {
  it('resolves only API-relative category paths', () => {
    expect(resolveCategoryImageUrl('uploads/categories/drinks.webp')).toContain('/uploads/categories/drinks.webp');
    expect(resolveCategoryImageUrl('uploads/categories/sale.webp')).toContain('/uploads/categories/sale.webp');
  });
  it('returns empty for emoji, product paths, external URLs, or traversal', () => {
    expect(resolveCategoryImageUrl('')).toBe('');
    expect(resolveCategoryImageUrl(null)).toBe('');
    expect(resolveCategoryImageUrl('🥤')).toBe('');
    expect(resolveCategoryImageUrl('uploads/products/coca.webp')).toBe('');
    expect(resolveCategoryImageUrl('https://example.com/drinks.webp')).toBe('');
    expect(resolveCategoryImageUrl('uploads/categories/../../secret.webp')).toBe('');
    expect(resolveCategoryImageUrl('uploads/categories\\secret.webp')).toBe('');
  });
});

describe('actual discount', () => {
  it('only advertises valid discounts and rounds down', () => {
    expect(discountPercent(15000, 20000)).toBe(25);
    expect(discountPercent(7100, 10000)).toBe(29);
    expect(discountPercent(19900, 20000)).toBe(0);
    expect(discountPercent(20000, 15000)).toBe(0);
    expect(discountPercent(20000, null)).toBe(0);
    expect(discountPercent(-1, 20000)).toBe(0);
  });
});

it('renders the API path verbatim instead of substituting another file', () => {
  vi.stubEnv('VITE_API_BASE_URL', 'https://api.example.com/api');
  const root = 'https://api.example.com/uploads/products/';
  expect(resolveProductImageUrl('uploads/products/sku-00355/pack.jpg')).toBe(root + 'sku-00355/pack.jpg');
  for (const file of ['sku-00355/box.webp', 'sku-00058/pack.jpg', 'custom/upload.jpg']) {
    expect(resolveProductImageUrl('uploads/products/' + file)).toBe(root + file);
  }
});

it('never uses the product cover for a selected unit with no image', () => {
  const product = { imagePath: 'uploads/products/demo/pack.webp' };
  expect(imageForSaleUnit(product)).toBe(product.imagePath);
  expect(imageForSaleUnit(product, { imagePath: null })).toBeNull();
  expect(imageForSaleUnit(product, { imagePath: 'uploads/products/demo/single.webp' })).toBe('uploads/products/demo/single.webp');
});
