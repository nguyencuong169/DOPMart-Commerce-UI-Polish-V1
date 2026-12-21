import { describe, expect, it } from 'vitest';
import { cardSellerLabel } from '../../commerce-seller-label';

describe('product-card seller byline', () => {
  it.each([
    ['Quầy Xế Chiều Demo', 'Xế Chiều Demo'],
    ['QUẦY: Ăn Nhẹ', 'Ăn Nhẹ'],
    ['  Quầy – Món ngon  ', 'Món ngon'],
    ['Quầy Hiên'.normalize('NFD'), 'Hiên'],
    ['DOP Mart', 'DOP Mart'],
    ['Nhà Quầy', 'Nhà Quầy'],
    ['Quầy', 'Quầy'],
    ['Quầy - ', 'Quầy -'],
    ['QuầyX', 'QuầyX'],
  ])('%s → %s', (full, compact) => expect(cardSellerLabel(full)).toBe(compact));
});
