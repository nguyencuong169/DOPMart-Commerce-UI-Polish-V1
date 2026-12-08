import { describe, expect, it } from 'vitest';
import { getProductArtwork } from '../src/utils/productArtwork';

describe('server-backed product images', () => {
  it('resolves only a server-managed Product.imagePath', () => {
    expect(getProductArtwork({ imagePath: '/uploads/products/abc/image.webp' }))
      .toBe('http://localhost:3000/uploads/products/abc/image.webp');
  });

  it('does not invent an image when imagePath is absent', () => {
    expect(getProductArtwork({ imagePath: null })).toBeNull();
    expect(getProductArtwork(null)).toBeNull();
    expect(getProductArtwork(undefined)).toBeNull();
  });

  it('rejects non-product paths rather than falling back to static, SVG, or data URLs', () => {
    expect(getProductArtwork({ imagePath: '/assets/products/cola.webp' })).toBeNull();
    expect(getProductArtwork({ imagePath: 'data:image/png;base64,AAAA' })).toBeNull();
    expect(getProductArtwork({ imagePath: 'data:image/svg+xml,<svg />' })).toBeNull();
  });
});
