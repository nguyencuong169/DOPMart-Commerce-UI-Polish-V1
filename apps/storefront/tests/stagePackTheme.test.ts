import { describe, expect, it } from 'vitest';
import { stageCloud, stagePackTone, stageToneFromPixels } from '../src/design-v2/stagePackTheme';

const image = (id: string, file = 'packshot.webp') => ({
  id, imagePath: `uploads/products/${id}/${file}`,
});

const pixels = (...runs: [number, number, number, number, number][]) => new Uint8ClampedArray(
  runs.flatMap(([n, ...pixel]) => Array.from({length:n}, () => pixel).flat()),
);

describe('Homepage V2 packshot paint', () => {
  it('shares the audited colors without using the slot index', () => {
    expect(stagePackTone(image('sku-12880'))).toBe('pumpkin');
    expect(stagePackTone(image('sku-20219', 'studio-product.webp'))).toBe('cobalt');
    expect(stagePackTone(image('sku-23291'))).toBe('squid');
    expect(stagePackTone({id:'sku-23291',imagePath:'uploads/products/another/pack.webp'})).toBeUndefined();
  });
  it('applies the sky only to TH carton variants with audited artwork', () => {
    expect(stageCloud(image('sku-00058','box.webp'))).toBe('zero');
    expect(stageCloud(image('sku-00362','box.webp'))).toBe('small');
    expect(stageCloud(image('sku-00362'))).toBeUndefined();
    expect(stageCloud(image('sku-13828','studio-cup.webp'))).toBeUndefined();
  });
  it('extracts a dominant hue and ignores white/transparent background pixels', () => {
    expect(stageToneFromPixels(pixels([110,255,255,255,255],[38,244,95,32,255],[35,25,220,210,0]))).toBe('pumpkin');
    expect(stageToneFromPixels(pixels([60,28,92,223,255],[22,43,41,41,255]))).toBe('cobalt');
    expect(stageToneFromPixels(pixels([100,255,255,255,255],[2,230,56,31,255]))).toBeUndefined();
  });
});
