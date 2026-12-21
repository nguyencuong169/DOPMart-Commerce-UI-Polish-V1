import { describe, expect, it } from 'vitest';
import type { Product, ProductUnit, CartItem } from '../src/types';
import { wishlistDefaultUnit, wishlistDisplay, filterWishProducts, planWishlistSelection } from '../src/utils/wishlistSelection';
import { homeUnitDetailLink, smallestHomeUnit } from '../src/utils/homeSaleUnit';
import { purchasePlan } from '../src/utils/productPurchase';
import { calculateCartTotals } from '../src/utils/cartTotals';
import { resolveSaleUnit } from '../../api/src/sale-unit';

const can: ProductUnit = {
  id: 'can', productId: 'drink', name: 'Lon 250ml', multiplier: 1, price: 12500,
  oldPrice: 15000, imagePath: 'uploads/products/fixture/can.webp', isDefault: false, sortOrder: 1,
};
const pack: ProductUnit = {
  ...can, id: 'pack', name: 'Lốc 6 lon', multiplier: 6, price: 70700, oldPrice: null,
  imagePath: 'uploads/products/fixture/pack.webp', isDefault: true, sortOrder: 2,
};
const drink = {
  id: 'drink', name: 'Red Bull fixture', category: 'drinks', unit: can.name, price: can.price,
  oldPrice: can.oldPrice, imagePath: can.imagePath, units: [can, pack], inventory: {quantity: 7},
} as Product;

describe('saved product sale-unit contract (shared V1/V2/V3)', () => {
  it('uses the default pack for artwork, price, discount, detail link and batch total', () => {
    expect(wishlistDefaultUnit(drink)).toBe(pack);
    expect(wishlistDisplay(drink)).toMatchObject({unit: pack.name, price: pack.price, oldPrice: null, imagePath: pack.imagePath});
    expect(homeUnitDetailLink(drink.id, wishlistDefaultUnit(drink))).toEqual({name: 'pdp', query: {id: 'drink', homeUnit: 'pack'}});
    expect(planWishlistSelection([drink.id], [drink], []).total).toBe(70700);
    expect(filterWishProducts([drink], 'sale', [])).toEqual([]);
    expect(smallestHomeUnit(drink)).toBe(can);
    expect(drink.price).toBe(can.price);
  });
  it('uses the same stock budget and exact unit in individual and bulk purchases', () => {
    const cart: CartItem[] = [{id: 'drink:can', productId: 'drink', unitId: 'can', unitMultiplier: 1, qty: 1, checked: true, stock: 7}];
    expect(purchasePlan(drink, cart, 1, wishlistDefaultUnit(drink))).toMatchObject({canAdd: true, addSubtotal: 70700});
    expect(planWishlistSelection([drink.id], [drink], cart).total).toBe(70700);
    cart[0].qty = 2;
    expect(purchasePlan(drink, cart, 1, wishlistDefaultUnit(drink)).canAdd).toBe(false);
    expect(planWishlistSelection([drink.id], [drink], cart)).toMatchObject({eligible: [], total: 0, skipped: 1});
    expect(filterWishProducts([{...drink, inventory: {quantity: 5}}], 'available', [])).toEqual([]);
  });
  it('uses only the selected unit discount and never borrows a different pack image', () => {
    const offer = {...drink, oldPrice: null, units: [can, {...pack, oldPrice: 75000, imagePath: null}]};
    expect(wishlistDisplay(offer)).toMatchObject({price: 70700, oldPrice: 75000, imagePath: null});
    expect(filterWishProducts([offer], 'sale', [])).toEqual([offer]);
  });
  it('carries the explicit pack identity and server unit price through cart and checkout', () => {
    const unit = wishlistDefaultUnit(drink)!;
    const serverUnit = resolveSaleUnit(drink, unit.id)!;
    const cart: CartItem[] = [{
      id: 'drink:pack', productId: 'drink', unitId: unit.id, unitName: serverUnit.name,
      unitMultiplier: serverUnit.multiplier, unitPrice: serverUnit.price, checked: true, qty: 1, stock: 1,
    }];
    const totals = calculateCartTotals(cart, [drink], null);
    expect(totals.selectedItems[0]).toMatchObject({id: 'drink:pack', unitName: 'Lốc 6 lon', unitPrice: 70700, lineTotal: 70700});
    expect(totals.selectedItems[0].product.imagePath).toBe(pack.imagePath);
    expect(totals.subtotal).toBe(70700);
    expect(totals.grandTotal).toBe(70700);
    // The same server resolver is used by personal and group order plans.
    expect(resolveSaleUnit(drink, cart[0].unitId)).toMatchObject({id: 'pack', multiplier: 6, price: 70700});
    expect(resolveSaleUnit(drink, 'removed')).toBeNull();
  });
  it('keeps a legacy product or a combo as-is and chooses a real fallback unit', () => {
    const legacy = {...drink, units: undefined};
    const combo = {...drink, category: 'combo'};
    expect(wishlistDisplay(legacy)).toBe(legacy);
    expect(wishlistDisplay(combo)).toBe(combo);
    expect(wishlistDefaultUnit({...drink, units: [{...pack, isDefault: false}, can]})).toBe(can);
  });
});
