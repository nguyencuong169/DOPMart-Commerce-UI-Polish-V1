import { describe, expect, it } from 'vitest';
import { resolveProductImageUrl, getProductArtwork, getProductThumbnail, makeProductSvgDataUrl, makeProductThumbnailUrl, compactProductArtwork, NO_PRODUCT_ARTWORK } from '../src/utils/productArtwork';
import { discountPercent } from '../src/utils/discountPercent';

describe('server product image paths', () => {
  it('resolves only API-relative product paths', () => {
    expect(resolveProductImageUrl('/uploads/products/coca.webp')).toContain('/uploads/products/coca.webp');
    expect(getProductArtwork({ imagePath: '/uploads/products/redbull.webp' })).toContain('/uploads/products/redbull.webp');
    expect(getProductThumbnail({ imagePath: '/uploads/products/coca.webp' })).toContain('/uploads/products/coca.webp');
  });
  it('returns no artwork for missing, external, or unsafe paths', () => {
    expect(getProductArtwork(null)).toBe(NO_PRODUCT_ARTWORK);
    expect(getProductArtwork({ imagePath: null })).toBe('');
    expect(resolveProductImageUrl('https://example.com/image.webp')).toBe('');
    expect(resolveProductImageUrl('/uploads/products/../../secret.webp')).toBe('');
    expect(resolveProductImageUrl('/uploads/products\\\\secret.webp')).toBe('');
  });
  it('never creates static, SVG, or generated fallback artwork', () => {
    expect(makeProductSvgDataUrl('cola')).toBe('');
    expect(makeProductThumbnailUrl('combo_office')).toBe('');
    expect(compactProductArtwork('')).toBe('');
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
