import { describe, expect, it } from 'vitest';
import { productToneFromPixels } from '../src/utils/productTone';

describe('Studio product tone', () => {
  it('ignores transparent pixels, shadows and pale backgrounds', () => {
    const pixels = Array.from({ length: 12 }, () => [255,255,255,255]).flat();
    pixels.push(30,20,1,255, 220,160,22,255, 239,170,20,255, 20,70,240,50);
    expect(productToneFromPixels(new Uint8ClampedArray(pixels))).toBe('amber');
  });
  it('selects distinct shades for different packaging', () => {
    expect(productToneFromPixels(new Uint8ClampedArray([222,40,63,255]))).toBe('rose');
    expect(productToneFromPixels(new Uint8ClampedArray([60,144,237,255]))).toBe('sky');
    expect(productToneFromPixels(new Uint8ClampedArray([26,175,80,255]))).toBe('green');
  });
  it('uses slate for neutral packaging and blue if no pixels are available', () => {
    expect(productToneFromPixels(new Uint8ClampedArray([120,115,116,255]))).toBe('slate');
    expect(productToneFromPixels(new Uint8ClampedArray([120,115,116,0]))).toBe('blue');
  });
});
