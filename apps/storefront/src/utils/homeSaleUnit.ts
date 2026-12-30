import type { Product, ProductUnit } from '../types';
import { imageForSaleUnit } from './productArtwork';
import { stockLimit } from './guestCart';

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

// Ordinary V1 browse cards and detail prefer the default sellable unit.
export function browseSaleUnit(product: Product): ProductUnit | undefined {
  if (product.category === 'combo') return;
  const units = product.units ?? [];
  const preferred = units.find(unit => unit.isDefault) ?? units[0];
  if (!preferred || !product.inventory || units.length < 2 || stockLimit(product, preferred.multiplier) > 0) return preferred;
  return units.find(unit => stockLimit(product, unit.multiplier) > 0) ?? preferred;
}

export function browseOfferPrices(product: Product): Pick<Product, 'price' | 'oldPrice'> {
  const unit = smallestHomeUnit(product) ?? browseSaleUnit(product);
  return unit ? {price:unit.price,oldPrice:unit.oldPrice??null} : product;
}

// Catalog search and filter describe the actual offer on the card, not a
// different default multipack. Keep the product identity itself unchanged.
export function catalogSearchOffer(product:Product):Pick<Product,'price'|'oldPrice'|'unit'> {
  const unit=smallestHomeUnit(product)??browseSaleUnit(product);
  return unit?{price:unit.price,oldPrice:unit.oldPrice??null,unit:unit.name}:product;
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
