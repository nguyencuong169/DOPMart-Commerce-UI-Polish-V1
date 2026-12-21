import { describe, expect, it } from 'vitest';
import { comboCardPackshots } from '../../combo-card-packshots';

describe('combo card packshots', () => {
  it('draws two independent slots for two of the same can', () => {
    expect(comboCardPackshots([{ product: 'Red Bull', quantity: 2 }])).toEqual({
      items: ['Red Bull', 'Red Bull'], remaining: 0,
    });
  });
  it('draws repeated and distinct packaging in one offer', () => {
    expect(comboCardPackshots([{ product: 'Red Bull', quantity: 2 }, { product: 'Pepsi', quantity: 1 }])).toEqual({
      items: ['Red Bull', 'Red Bull', 'Pepsi'], remaining: 0,
    });
  });
  it('uses at most four slots, retaining variety and announcing the real remainder', () => {
    expect(comboCardPackshots([{ product: 'Red Bull', quantity: 6 }, { product: 'Pepsi', quantity: 2 }])).toEqual({
      items: ['Red Bull', 'Red Bull', 'Red Bull', 'Pepsi'], remaining: 4,
    });
  });
  it('does not render invalid quantities', () => {
    expect(comboCardPackshots([{ product: 'invalid', quantity: 1.5 }])).toEqual({ items: [], remaining: 0 });
  });
});
