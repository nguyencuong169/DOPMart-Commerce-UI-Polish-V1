import { describe, expect, it } from 'vitest';
import type { PartnerStorePublic, Product, ProductUnit } from '../src/types';
import { selectHomeCommunityOffers } from '../src/utils/homeCommunity';

function product(id: string, partnerStoreId: string, availableQuantity = 5): Product {
  const unit = (unitId: string, multiplier: number, price: number): ProductUnit => ({
    id: unitId, productId: id, name: multiplier === 1 ? 'Gói' : 'Lốc',
    multiplier, price, oldPrice: null, imagePath: null, isDefault: multiplier > 1, sortOrder: multiplier,
  });
  return {
    id, name: 'Món ' + id, partnerStoreId, category: 'snack', price: 24000,
    units: [unit(id + '-pack', 3, 24000), unit(id + '-single', 1, 9000)],
    inventory: { quantity: 20, availableQuantity },
  } as Product;
}
function store(id: string, previewProducts: Product[], patch: Partial<PartnerStorePublic> = {}): PartnerStorePublic {
  return {
    id, name: 'Gian hàng ' + id, status: 'ACTIVE', isOpenNow: true,
    availability: 'open', previewProducts, ...patch,
  } as PartnerStorePublic;
}
describe('V1 community public shop previews', () => {
  it('uses precise smallest sale unit pricing and prefers unique public shops', () => {
    const products = [
      store('one', [product('a', 'one'), product('b', 'one')]),
      store('two', [product('c', 'two')]),
      store('three', [product('d', 'three')]),
    ];
    expect(selectHomeCommunityOffers(products)).toEqual([
      { storeId: 'one', storeName: 'Gian hàng one', productId: 'a', productName: 'Món a',
        unitId: 'a-single', unitName: 'Gói', price: 9000 },
      { storeId: 'two', storeName: 'Gian hàng two', productId: 'c', productName: 'Món c',
        unitId: 'c-single', unitName: 'Gói', price: 9000 },
    ]);
  });
  it('never presents paused, pending, closed, archived, or inconsistent seller listings', () => {
    const stores = [
      store('one', [product('a', 'one')], { status: 'PAUSED', availability: 'paused' }),
      store('two', [product('b', 'two')], { status: 'PENDING', availability: 'pending' }),
      store('three', [product('c', 'three')], { isOpenNow: false, availability: 'outside_hours' }),
      store('four', [product('d', 'four')], { status: 'ARCHIVED', availability: 'archived' }),
      store('five', [product('e', 'one')]),
    ];
    expect(selectHomeCommunityOffers(stores)).toEqual([]);
  });
  it('excludes unavailable, unknown, insufficient pack stock, invalid units, and combos', () => {
    const insufficient = product('pack', 'one', 2);
    insufficient.units = insufficient.units!.filter(unit => unit.multiplier > 1);
    const unknown = product('unknown', 'one');
    unknown.inventory = {quantity: 20};
    expect(selectHomeCommunityOffers([store('one', [
      product('unavailable', 'one', 0),
      unknown,
      insufficient,
      {...product('invalid', 'one'), units: [{ ...product('invalid', 'one').units![0], price: -1000 }]},
      {...product('combo', 'one'), category: 'combo'},
    ])])).toEqual([]);
  });
  it('deduplicates listings and returns at most two real items or an honest empty state', () => {
    const a = product('a', 'one');
    expect(selectHomeCommunityOffers([store('one', [a, a, product('b', 'one'), product('c', 'one')])])
      .map(item => item.productId)).toEqual(['a', 'b']);
    expect(selectHomeCommunityOffers([])).toEqual([]);
  });
});
