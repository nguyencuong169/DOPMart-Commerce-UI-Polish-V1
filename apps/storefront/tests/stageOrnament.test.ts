import { describe, expect, it } from 'vitest';
import { stageOrnament } from '../src/design-v3/stageOrnament';

describe('V3 new-arrival backdrop motif', () => {
  it.each([
    ['Snack Poca bắp xóc bơ', 'snacks', 'corn'],
    ['Bánh snack khoai tây', 'snacks', 'crisp'],
    ['Kẹo dẻo Zoo Jelly', 'candy', 'gummy'],
    ['TH true MILK ít đường', 'drinks', 'sky'],
    ['Sữa chua không đường', 'drinks', 'bubbles'],
    ['Kẹo bạc hà', 'candy', 'leaf'],
    ['Sản phẩm mới', 'dry', 'ripple'],
  ] as const)('uses one motif for %s', (name, category, motif) => {
    expect(stageOrnament({ name, category })).toBe(motif);
  });
});
