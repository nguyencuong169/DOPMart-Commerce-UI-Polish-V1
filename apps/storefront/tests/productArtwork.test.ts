import { describe, expect, it } from 'vitest';
import { getProductArtwork } from '../src/utils/productArtwork';

describe('server-backed product images', () => {
  it('resolves only a server-managed Product.imagePath', () => {
    expect(getProductArtwork({ imagePath: '/uploads/products/0123456789abcdef0123456789abcdef/12345678-1234-1234-1234-123456789abc.webp' }))
      .toBe('http://localhost:3000/uploads/products/0123456789abcdef0123456789abcdef/12345678-1234-1234-1234-123456789abc.webp');
  });

  it('rejects external URLs, Base64, SVG, traversal, and malformed storage paths', () => {
    expect(getProductArtwork({ imagePath: 'https://cdn.example.com/product.webp' })).toBeNull();
    expect(getProductArtwork({ imagePath: 'data:image/png;base64,AAAA' })).toBeNull();
    expect(getProductArtwork({ imagePath: '/assets/product.svg' })).toBeNull();
    expect(getProductArtwork({ imagePath: '/uploads/products/../../secret.webp' })).toBeNull();
    expect(getProductArtwork({ imagePath: '/uploads/products/abc/image.webp' })).toBeNull();
  });

  it('does not invent an image when imagePath is absent', () => {
    expect(getProductArtwork({ imagePath: null })).toBeNull();
    expect(getProductArtwork(null)).toBeNull();
    expect(getProductArtwork(undefined)).toBeNull();
  });

  it('rejects non-product paths rather than falling back to static, SVG, or data URLs', () => {
    expect(getProductArtwork({ imagePath: '/assets/products/cola.webp' })).toBeNull();
  });
});
