import { describe, expect, it } from 'vitest';
import { buildSearchCardTitles } from '../src/utils/searchCardTitle';

const product = (id: string, name: string, brand = 'TH true Milk', category = 'drinks', unit = 'Hộp 180ml') => ({ id, name, brand, category, unit, price: 11500 });

describe('search result card titles', () => {
  it('shortens recognizable fresh-milk names without dropping their sugar variant', () => {
    const phrase = 'Sữa tươi tiệt trùng TH true MILK bổ sung canxi dành cho cả gia đình';
    expect([...buildSearchCardTitles([
      product('low', `${phrase} ít đường`),
      product('no', `${phrase} không đường`.normalize('NFD')),
    ])]).toEqual([
      ['low', { main: 'TH true MILK', variant: 'ít đường' }],
      ['no', { main: 'TH true MILK', variant: 'không đường' }],
    ]);
  });

  it('does not collapse distinct matching variants into the same shortened name', () => {
    const first = 'Sữa tươi TH true MILK bổ sung canxi';
    const second = 'Sữa tươi TH true MILK Organic';
    const variants = buildSearchCardTitles([
      product('first', `${first} ít đường`),
      product('second', `${second} ít đường`),
      product('already-short', 'TH true MILK ít đường'),
    ]);
    expect(variants.get('first')).toEqual({ main: first, variant: 'ít đường' });
    expect(variants.get('second')).toEqual({ main: second, variant: 'ít đường' });
    expect(variants.get('already-short')?.main).toBe('TH true MILK');
  });

  it('can shorten the name if the pack size already distinguishes a matching alias', () => {
    const titles = buildSearchCardTitles([
      product('large', 'Sữa tươi tiệt trùng TH true MILK bổ sung canxi ít đường'),
      product('small', 'TH true MILK ít đường', 'TH true Milk', 'drinks', 'Hộp 110ml'),
    ]);
    expect(titles.get('large')).toEqual({ main: 'TH true MILK', variant: 'ít đường' });
    expect(titles.get('small')).toEqual({ main: 'TH true MILK', variant: 'ít đường' });
  });

  it('keeps the yogurt family and only recognizes the exact brand in the name', () => {
    const variants = buildSearchCardTitles([
      product('yogurt', 'Sữa chua Vinamilk bổ sung lợi khuẩn không đường', 'Vinamilk'),
      product('unknown', 'Sữa tươi TH true MilkPlus tiệt trùng ít đường', 'TH true Milk'),
      product('brand-special', 'Sữa tươi A.+ Milk hương vị truyền thống có đường', 'A.+ Milk'),
    ]);
    expect(variants.get('yogurt')).toEqual({ main: 'Sữa chua Vinamilk', variant: 'không đường' });
    expect(variants.get('unknown')).toEqual({ main: 'Sữa tươi TH true MilkPlus tiệt trùng', variant: 'ít đường' });
    expect(variants.get('brand-special')?.main).toBe('A.+ Milk');
  });

  it('leaves unrelated names, combos and uncertain claims alone', () => {
    const variants = buildSearchCardTitles([
      product('snack', 'Snack bắp vị caramel', '', 'snacks'),
      product('combo', 'Combo sữa ít đường', 'TH true Milk', 'combo'),
      product('no-claim', 'Sữa tươi TH true Milk', 'TH true Milk'),
      product('ambiguous', 'Sữa tươi TH true Milk ít đường vị dâu'),
    ]);
    expect(variants.size).toBe(0);
  });
});
