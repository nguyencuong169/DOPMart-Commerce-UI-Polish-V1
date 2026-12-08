import { describe, expect, it } from 'vitest';
import { getProductArtwork, makeProductSvgDataUrl, getProductThumbnail, makeProductThumbnailUrl, compactProductArtwork, NO_PRODUCT_ARTWORK } from '../src/utils/productArtwork';
import { discountPercent } from '../src/utils/discountPercent';
import { PRODUCTS } from '../src/data/mockData';
import { PRODUCTS as API_PRODUCTS } from '../../api/prisma/mockData';

describe('product artwork', () => {
  it('uses the API image path ahead of legacy Base64 and static artwork', () => {
    const path = '/uploads/products/SKU-ID01/current.webp';
    expect(getProductArtwork({ name: 'Coca-Cola 330ml', unit: 'Lon 330ml', artType: 'cola-bottle', imagePath: path, imageData: 'data:image/webp;base64,AA==' })).toBe('http://localhost:3000' + path);
  });
  it('keeps legacy Base64 artwork visible when no server path exists', () => {
    const legacy = 'data:image/webp;base64,AA==';
    expect(getProductArtwork({ name: 'Legacy product', unit: 'Gói', artType: 'unknown', imageData: legacy })).toBe(legacy);
  });
  it('resolves real catalog assets instead of an unrelated brand', () => {
    expect(getProductArtwork({ name: 'Coca-Cola 330ml', unit: 'Lon 330ml', artType: 'cola-bottle' })).toBe(makeProductSvgDataUrl('cola'));
    expect(getProductArtwork({ name: "Lay’s Classic 44g", unit: 'Gói', artType: 'chocopie' })).toBe(makeProductSvgDataUrl('classic44'));
    expect(makeProductSvgDataUrl('peanuts')).not.toBe(NO_PRODUCT_ARTWORK);
  });
  it('resolves the four new packshots even with legacy artwork codes', () => {
    const cases = [
      { name: 'Pepsi 330ml', unit: 'Lon 330ml', artType: 'cola-bottle', key: 'pepsi-330' },
      { name: 'Bánh Quy Oreo 100g', unit: 'Hộp 100g', artType: 'chocopie', key: 'oreo-100' },
      { name: 'Choco Pie 12 cái', unit: 'Hộp 12 cái (396g)', artType: 'chocopie', key: 'choco-pie-12' },
      { name: 'Bánh Quy Bơ Danisa 200g', unit: 'Hộp 200g', artType: 'chocopie', key: 'danisa-200' },
    ];
    for (const product of cases) {
      expect(getProductArtwork(product)).toBe(makeProductSvgDataUrl(product.key));
      expect(getProductArtwork(product)).not.toBe(NO_PRODUCT_ARTWORK);
    }
  });
  it('has artwork for every existing mock and API fixture product', () => {
    for (const product of [...PRODUCTS, ...API_PRODUCTS]) {
      expect(getProductArtwork(product), product.name).not.toBe(NO_PRODUCT_ARTWORK);
    }
  });
  it('preserves the placeholder for unknown pack sizes and unmapped products', () => {
    expect(getProductArtwork({ name: 'Pepsi 1.5L', unit: 'Chai', artType: 'coca' })).toBe(NO_PRODUCT_ARTWORK);
    expect(getProductArtwork({ name: 'Oreo 50g', unit: 'Gói', artType: 'chocopie' })).toBe(NO_PRODUCT_ARTWORK);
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

describe('V2.17 compact product artwork',()=>{
  it('uses matching compact packshots for every catalog entry',()=>{
    for(const product of [...PRODUCTS,...API_PRODUCTS]){
      const original=getProductArtwork(product);
      const compact=getProductThumbnail(product);
      expect(compact,product.name).not.toBe(original);
      expect(compact,product.name).toContain('-card.webp');
    }
  });
  it('keeps fallback branding and unknown pack sizes safe',()=>{
    expect(getProductThumbnail({name:'Pepsi 1.5L',unit:'Chai',artType:'coca'})).toBe(NO_PRODUCT_ARTWORK);
    expect(compactProductArtwork(NO_PRODUCT_ARTWORK)).toBe(NO_PRODUCT_ARTWORK);
    expect(makeProductThumbnailUrl('combo_office')).toContain('combo-office-card');
  });
});
