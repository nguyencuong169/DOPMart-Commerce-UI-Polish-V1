import { describe, expect, it } from 'vitest';
import { buildProductDisplayNames } from '../src/utils/productDisplayName';
import { framePackshotAlpha, naturalPackshotFit } from '../src/utils/packshotFrame';

function product(id: string, name: string, unit = '', category = 'drinks') {
  return { id, name, unit, category };
}

describe('catalog presentation', () => {
  it('keeps flavor and pack counts while dropping redundant packaging', () => {
    const names = buildProductDisplayNames([
      product('can', 'Nước tăng lực Red Bull Extra lon 250ml', 'Lon 250ml'),
      product('pack', 'Lô 6 nước tăng lực Red Bull lon 250ml', 'Lốc 6 lon 250ml'),
      product('gum', 'Kẹo gum Lotte Xylitol việt quất 55.1g', 'Hũ 55.1g', 'candy'),
      product('combo', 'Combo Red Bull + Snack 250ml', '', 'combo'),
    ]);
    expect(Object.fromEntries(names)).toEqual({
      can: 'Red Bull Extra',
      pack: 'Red Bull · ×6',
      gum: 'Xylitol việt quất',
      combo: 'Combo Red Bull + Snack 250ml',
    });
  });

  it('uses sizes to distinguish equivalent short names and preserves the original source', () => {
    const small = product('a', 'Lốc 4 hộp sữa TH true Milk ít đường 110ml');
    const large = product('b', 'Lốc 4 hộp sữa TH true Milk ít đường 180ml');
    const names = buildProductDisplayNames([small, large]);
    expect(names.get('a')).toBe('Sữa TH ít đường · ×4 · 110 ml');
    expect(names.get('b')).toBe('Sữa TH ít đường · ×4 · 180 ml');
    expect(small.name).toContain('TH true Milk');
  });

  it('recenters the visible subject and ignores isolated alpha noise', () => {
    const side = 64;
    const pixels = new Uint8ClampedArray(side * side * 4);
    for (let y = 12; y < 52; y++) for (let x = 5; x < 37; x++) pixels[(y * side + x) * 4 + 3] = 255;
    pixels[3] = 255;
    const fit = framePackshotAlpha(pixels, side);
    expect(fit.scale).toBeCloseTo(.88 / (40 / 64));
    expect(fit.x).toBeGreaterThan(0);
    expect(fit.y).toBeCloseTo(0);
  });

  it('keeps non-measurable images in ordinary contain mode', () => {
    expect(framePackshotAlpha(new Uint8ClampedArray(64 * 64 * 4), 64)).toEqual(naturalPackshotFit);
  });
});
