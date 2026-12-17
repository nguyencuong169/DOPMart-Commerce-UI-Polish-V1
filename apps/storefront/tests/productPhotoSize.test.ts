import { describe, expect, it } from 'vitest';
import { productPhotoSize } from '../../product-photo-size';
import { resolveProductImageUrl } from '../src/utils/productArtwork';

const photo = (file: string) => productPhotoSize(resolveProductImageUrl('uploads/products/sku-' + file))!;

describe('visible packaging size', () => {
  it('keeps the two 180 ml cartons equal despite different transparent margins', () => {
    const a = photo('00058/box.webp');
    const b = photo('00355/box.webp');
    expect(a.scale * 187).toBeCloseTo(b.scale * 186);
    expect(a.edge).toBeGreaterThan(photo('00362/box.webp').edge);
    expect(photo('00355/pack.jpg').edge).toBe(photo('00058/pack.webp').edge);
    expect(photo('00355/pack.jpg').edge).toBeGreaterThan(photo('00362/packshot.webp').edge);
  });

  it('keeps the same sizes across flavors and distinguishes single units from packs', () => {
    expect(photo('12255/packshot.webp').edge).toBe(photo('12880/packshot.webp').edge);
    expect(photo('00334/studio-product.webp').edge).toBe(photo('20219/studio-product.webp').edge);
    expect(photo('04990/can.webp').edge).toBe(photo('07617/can.webp').edge);
    expect(photo('04990/can.webp').edge).toBeLessThan(photo('04990/pack.webp').edge);
    expect(photo('05823/studio-cup.webp').edge).toBeLessThan(photo('05823/studio-product.webp').edge);
  });

  it('matches only the known asset on any API host', () => {
    expect(productPhotoSize('https://api.example.com/uploads/products/sku-00355/box.webp?v=2')).toEqual(photo('00355/box.webp'));
    expect(productPhotoSize('/uploads/products/sku-00355/new.webp')).toBeUndefined();
    expect(productPhotoSize('/uploads/categories/sku-00355/box.webp')).toBeUndefined();
    expect(productPhotoSize()).toBeUndefined();
  });
});
