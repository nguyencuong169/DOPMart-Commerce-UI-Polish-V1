import { describe, expect, it } from 'vitest';
import { detailProductFloor, productFloorStyle } from '../src/utils/productFloor';

const photo = {
  left: 20, top: 10, width: 480, height: 360, naturalWidth: 500, naturalHeight: 500,
};
const src = (name: string) => '/uploads/products/sku-00058/' + name;

describe('detail floor footprint', () => {
  it('anchors below the real foot and narrows for a single carton', () => {
    const box = detailProductFloor(src('box.webp'), photo)!;
    const pack = detailProductFloor(src('packshot.webp'), photo)!;
    expect(box['--detail-floor-left']).toBe('260.00px');
    expect(parseFloat(box['--detail-floor-top'])).toBeGreaterThan(parseFloat(pack['--detail-floor-top']));
    expect(parseFloat(box['--detail-floor-width'])).toBeLessThan(parseFloat(pack['--detail-floor-width']));
  });
  it('uses the rendered contain length, including a tall non-square canvas and the audited optical scale', () => {
    const measured = detailProductFloor(src('box.webp'), {
      ...photo, naturalWidth: 100, naturalHeight: 500,
    })!;
    expect(parseFloat(measured['--detail-floor-top'])).toBeCloseTo(328.07, 1);
    expect(parseFloat(measured['--detail-floor-width'])).toBeCloseTo(188.46, 1);
  });
  it('provides distinct calibrated card footprints, not one generic shadow width', () => {
    const carton = productFloorStyle('uploads/products/sku-00058/box.webp')!;
    const pack = productFloorStyle('uploads/products/sku-00058/packshot.webp')!;
    expect(carton['--product-floor-width-ratio']).toBeLessThan(pack['--product-floor-width-ratio']);
    expect(carton['--product-floor-foot-ratio']).toBeGreaterThan(pack['--product-floor-foot-ratio']);
  });
  it('does not invent a floor for missing, unaudited or not yet rendered photos', () => {
    expect(detailProductFloor('', photo)).toBeUndefined();
    expect(detailProductFloor(src('new-photo.webp'), photo)).toBeUndefined();
    expect(detailProductFloor(src('box.webp'), { ...photo, naturalHeight: 0 })).toBeUndefined();
    expect(productFloorStyle(src('box.webp').slice(1))).toMatchObject({ '--product-floor-position': '81.92%' });
    expect(productFloorStyle('uploads/products/sku-00058/new-photo.webp')).toBeUndefined();
  });
});
