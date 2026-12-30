import { describe, expect, it } from 'vitest';
import type { Product, ProductUnit } from '../src/types';
import { homeUnitDetailLink, homeUnitDisplay, smallestHomeUnit, browseSaleUnit, browseOfferPrices } from '../src/utils/homeSaleUnit';
import { purchasePlan } from '../src/utils/productPurchase';

const box: ProductUnit = {
  id: 'box', productId: 'milk', name: 'Hộp 110ml', multiplier: 1, price: 7000,
  oldPrice: null, imagePath: 'uploads/products/milk/box.webp', isDefault: false, sortOrder: 1,
};
const pack: ProductUnit = {
  ...box, id: 'pack', name: 'Lốc 4 hộp', multiplier: 4, price: 27400,
  oldPrice: 30000, imagePath: 'uploads/products/milk/pack.webp', isDefault: true,
};
const milk = {
  id: 'milk', category: 'drinks', unit: pack.name, price: pack.price, oldPrice: pack.oldPrice,
  imagePath: pack.imagePath, units: [pack, box], inventory: { quantity: 6 },
} as Product;
describe('V1 homepage sale unit', () => {
  it('shows and links the smallest sellable unit without changing the product', () => {
    expect(smallestHomeUnit(milk)).toBe(box);
    expect(homeUnitDisplay(milk)).toMatchObject({ unit: box.name, price: 7000, oldPrice: null, imagePath: box.imagePath });
    expect(homeUnitDetailLink(milk.id, box)).toEqual({ name: 'pdp', query: { id: 'milk', homeUnit: 'box' } });
    expect(milk).toMatchObject({ unit: pack.name, price: 27400, oldPrice: 30000, imagePath: pack.imagePath });
  });
  it('uses the smallest sold pack if there is no single and never borrows another unit photo', () => {
    const two = { ...box, id: 'two', multiplier: 2, imagePath: null };
    const product = { ...milk, units: [{ ...box, multiplier: 0 }, pack, two] };
    expect(smallestHomeUnit(product)).toBe(two);
    expect(homeUnitDisplay(product).imagePath).toBeNull();
  });
  it('keeps combos and legacy single-item listings unchanged', () => {
    const combo = { ...milk, category: 'combo' };
    const legacy = { ...milk, units: undefined };
    expect(homeUnitDisplay(combo)).toBe(combo);
    expect(homeUnitDisplay(legacy)).toBe(legacy);
    expect(homeUnitDetailLink(combo.id).query).toEqual({ id: combo.id });
  });
  it('counts only boxes in the visible stepper while packs consume shared stock', () => {
    const rows = [
      { id: 'milk:pack', productId: 'milk', unitId: 'pack', qty: 1, stock: 1, checked: true },
      { id: 'milk:box', productId: 'milk', unitId: 'box', qty: 1, stock: 6, checked: true },
    ];
    expect(purchasePlan(milk, rows, 1, smallestHomeUnit(milk))).toMatchObject({ inCart: 1, limit: 2, maxAdd: 1 });
    rows[1].qty++;
    expect(purchasePlan(milk, rows, 1, smallestHomeUnit(milk))).toMatchObject({ inCart: 2, limit: 2, canAdd: false });
  });
});


it('keeps card listing prices on the smallest unit even when the default pack is sellable', () => {
  const pack = {id:'pack',productId:'qa',name:'Lốc 6',price:60000,oldPrice:80000,multiplier:6,isDefault:true,sortOrder:0};
  const single = {id:'single',productId:'qa',name:'Lon',price:12000,oldPrice:null,multiplier:1,isDefault:false,sortOrder:1};
  const product={id:'qa',category:'drinks',price:60000,oldPrice:80000,units:[pack,single],inventory:{quantity:8,availableQuantity:2}} as Product;
  expect(browseSaleUnit(product)?.id).toBe('single');
  expect(browseOfferPrices(product)).toEqual({price:12000,oldPrice:null});
  expect(browseSaleUnit({...product,inventory:{quantity:8,availableQuantity:8}})?.id).toBe('pack');
  expect(browseOfferPrices({...product,inventory:{quantity:8,availableQuantity:8}})).toEqual({price:12000,oldPrice:null});
});
