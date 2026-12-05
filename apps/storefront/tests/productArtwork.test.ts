import { describe, expect, it } from 'vitest';
import { getProductArtwork, makeProductSvgDataUrl, NO_PRODUCT_ARTWORK } from '../src/utils/productArtwork';
import { discountPercent } from '../src/utils/discountPercent';

describe('product artwork', () => {
  it('resolves real catalog assets instead of an unrelated brand', () => {
    expect(getProductArtwork({ name: 'Coca-Cola 330ml', unit: 'Lon 330ml', artType: 'cola-bottle' })).toBe(makeProductSvgDataUrl('cola'));
    expect(getProductArtwork({ name: "Lay’s Classic 44g", unit: 'Gói', artType: 'chocopie' })).toBe(makeProductSvgDataUrl('classic44'));
    expect(makeProductSvgDataUrl('peanuts')).not.toBe(NO_PRODUCT_ARTWORK);
  });
  it('uses an honest placeholder if matching artwork is missing', () => {
    expect(getProductArtwork({ name: 'Pepsi 330ml', unit: 'Lon', artType: 'coca' })).toBe(NO_PRODUCT_ARTWORK);
    expect(getProductArtwork({ name: 'Choco Pie 12 cái', unit: 'Hộp', artType: 'chocopie' })).toBe(NO_PRODUCT_ARTWORK);
    expect(makeProductSvgDataUrl('unknown')).toBe(NO_PRODUCT_ARTWORK);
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
