import type { Product, ProductUnit } from '../types';
import { imageForSaleUnit } from './productArtwork';

// An actual selling unit, not a computed per-item price for a pack.
export function smallestHomeUnit(product: Pick<Product, 'category' | 'units'>): ProductUnit | undefined {
  if (product.category === 'combo') return;
  return product.units?.reduce<ProductUnit | undefined>((best, unit) => {
    if (!unit.id || !Number.isSafeInteger(unit.multiplier) || unit.multiplier < 1 ||
        !Number.isFinite(unit.price) || unit.price < 0) return best;
    if (!best) return unit;
    // Same tie-break as the API's shelf classification.
    const order = unit.multiplier - best.multiplier || Number(best.isDefault) - Number(unit.isDefault) ||
      unit.sortOrder - best.sortOrder || (unit.id < best.id ? -1 : Number(unit.id > best.id));
    return order < 0 ? unit : best;
  }, undefined);
}

export function homeUnitDisplay(product: Product, unit = smallestHomeUnit(product)): Product {
  return unit ? {
    ...product,
    unit: unit.name,
    price: unit.price,
    oldPrice: unit.oldPrice ?? null,
    imagePath: imageForSaleUnit(product, unit),
  } : product;
}

export function homeUnitDetailLink(id: string, unit?: ProductUnit) {
  return { name: 'pdp', query: unit ? { id, homeUnit: unit.id } : { id } };
}
