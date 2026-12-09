import { describe, expect, it } from 'vitest';
import { resolveProductImageUrl, resolveCategoryImageUrl, getProductArtwork, NO_PRODUCT_ARTWORK } from '../src/utils/productArtwork';
import { discountPercent } from '../src/utils/discountPercent';

describe('server product image paths', () => {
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
    expect(discountPercent(19900, 20000)).toBe(0);
    expect(discountPercent(20000, 15000)).toBe(0);
    expect(discountPercent(20000, null)).toBe(0);
    expect(discountPercent(-1, 20000)).toBe(0);
  });
});
