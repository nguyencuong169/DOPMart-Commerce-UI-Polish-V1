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
    expect(photo('00355/packshot.webp').edge).toBe(photo('00058/pack.webp').edge);
    expect(photo('00355/packshot.webp').edge).toBeGreaterThan(photo('00362/packshot.webp').edge);
  });

  it('keeps the same sizes across flavors and distinguishes single units from packs', () => {
    expect(photo('12255/packshot.webp').edge).toBe(photo('12880/packshot.webp').edge);
    expect(photo('00334/studio-product.webp').edge).toBe(photo('20219/studio-product.webp').edge);
    expect(photo('04990/can.webp').edge).toBe(photo('07617/can.webp').edge);
    expect(photo('04990/can.webp').edge).toBeLessThan(photo('04990/pack.webp').edge);
    expect(photo('05823/studio-cup.webp').edge).toBeLessThan(photo('05823/studio-product.webp').edge);
  });

  it('normalizes upright peanut, snack and rice-cracker bags without stretching their artwork', () => {
    const snack = photo('23352/packshot.webp');
    for (const file of ['22348/packshot.webp', '23291/packshot.webp', '24908/packshot.webp', '22331/packshot.webp']) {
      const bag = photo(file);
      expect(bag.bag).toBe(true);
      expect(bag.edge).toBe(snack.edge);
    }
    expect(photo('26191/packshot.webp').bag).toBe(true);
    expect(Math.abs(photo('26191/packshot.webp').edge - snack.edge)).toBeLessThan(0.02);
    expect(photo('04990/can.webp').bag).toBe(false);
    expect(photo('00355/box.webp').bag).toBe(false);
  });

  it('keeps legacy WebP paths and larger case units on the same scale', () => {
    for (const [legacy, current] of [
      ['05823/packshot.webp', '05823/studio-product.webp'],
      ['13828/packshot.webp', '13828/studio-product.webp'],
      ['80022/packshot.webp', '80022/studio-product.webp'],
      ['07617/pack.webp', '07617/studio-pack.webp'],
    ]) {
      expect(photo(legacy).edge).toBe(photo(current).edge);
    }
    expect(photo('00355/studio-carton.webp').edge).toBeGreaterThan(photo('00355/packshot.webp').edge);
    expect(photo('07617/studio-carton.webp').edge).toBeGreaterThan(photo('07617/studio-pack.webp').edge);
  });

  it('puts packs of different heights on one floor and reports the width a row must fit', () => {
    for (const file of ['04990/can.webp','00334/studio-product.webp','12880/packshot.webp','00058/packshot.webp']) {
      const size = photo(file);
      expect(size.foot).toBeGreaterThanOrEqual(0);
      expect(size.foot).toBeLessThan(.3);
      expect(size.width).toBeGreaterThan(0);
      expect(size.width).toBeLessThanOrEqual(1);
    }
    expect(photo('00058/packshot.webp').width).toBeGreaterThan(photo('04990/can.webp').width);
  });

  it('matches only the known asset on any API host', () => {
    expect(productPhotoSize('https://api.example.com/uploads/products/sku-00355/box.webp?v=2')).toEqual(photo('00355/box.webp'));
    expect(productPhotoSize('/uploads/products/sku-00355/new.webp')).toBeUndefined();
    expect(productPhotoSize('/uploads/categories/sku-00355/box.webp')).toBeUndefined();
    expect(productPhotoSize()).toBeUndefined();
  });
});
