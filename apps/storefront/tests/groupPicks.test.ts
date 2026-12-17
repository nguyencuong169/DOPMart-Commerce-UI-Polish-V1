import { describe, expect, it } from 'vitest';
import { pickGroupProducts } from '../src/utils/groupPicks';
import type { Product } from '../src/types';

const item = (id: string, category: string, extra: Partial<Product> = {}) =>
  ({ id, name: id, category, isFeatured: false, ...extra }) as Product;
const ids = (list: Product[]) => list.map(product => product.id);

describe('pickGroupProducts', () => {
  const catalog = [
    item('s1', 'snacks'), item('s2', 'snacks', { isFeatured: true }),
    item('d1', 'drinks'), item('d2', 'drinks'),
    item('k1', 'dry'), item('c1', 'candy'),
  ];

  it('mixes snack, drink and dry goods, preferring a featured product', () => {
    expect(ids(pickGroupProducts(catalog))).toEqual(['s2', 'd1', 'k1']);
  });

  it('skips products that a shelf already shows', () => {
    const picks = pickGroupProducts(catalog, new Set(['s2', 'd1']));
    expect(ids(picks)).toEqual(['s1', 'd2', 'k1']);
  });

  it('fills a missing category with a different category, not a second product of the same one', () => {
    const picks = pickGroupProducts(catalog, new Set(['k1']));
    expect(ids(picks)).toEqual(['s2', 'd1', 'c1']);
  });

  it('keeps categories apart: two variants of one product do not fill the banner', () => {
    const gums = [item('g1', 'candy', { isFeatured: true }), item('g2', 'candy'), item('s1', 'snacks'), item('n1', 'noodles')];
    expect(ids(pickGroupProducts(gums))).toEqual(['s1', 'g1', 'n1']);
  });

  it('repeats a shelf product only when too few others exist', () => {
    const small = [item('s1', 'snacks'), item('d1', 'drinks'), item('k1', 'dry')];
    expect(ids(pickGroupProducts(small, new Set(['k1'])))).toEqual(['s1', 'd1', 'k1']);
    expect(ids(pickGroupProducts(small, new Set(['s1', 'd1', 'k1'])))).toEqual(['s1', 'd1', 'k1']);
  });

  it('returns what it has for a tiny catalog and does not mutate its input', () => {
    const input = [item('s1', 'snacks')];
    const copy = [...input];
    expect(ids(pickGroupProducts(input))).toEqual(['s1']);
    expect(pickGroupProducts([])).toEqual([]);
    expect(input).toEqual(copy);
  });
});
