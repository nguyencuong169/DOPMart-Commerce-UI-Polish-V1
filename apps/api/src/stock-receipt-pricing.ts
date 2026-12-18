import type { SellableProduct, SaleUnit } from './sale-unit.ts';

// ProductUnit has no separate enable flag. A configured sellable unit has a valid name and nonnegative price.
type ReceiptSaleUnit = SaleUnit & { sortOrder: number };
export function receiptBaseSaleUnit(product: Omit<SellableProduct, 'units'> & { baseUnit: string | null; units: ReceiptSaleUnit[] }) {
  const candidates = product.units.filter(unit => unit.multiplier === 1 && unit.name.trim() &&
    Number.isSafeInteger(unit.price) && unit.price >= 0);
  return candidates.find(unit => unit.name === product.unit) ??
    candidates.find(unit => unit.name === product.baseUnit) ??
    candidates.sort((a, b) => Number(!!b.isDefault) - Number(!!a.isDefault) ||
      a.sortOrder - b.sortOrder || a.id.localeCompare(b.id))[0] ?? null;
}

/** Allocate the actual invoice line total, then round the combined average once. */
export function receiptWeightedCost(
  oldQuantity: number, oldCost: number, quantity: number, unitCost: number, multiplier: number,
) {
  const denominator = BigInt(oldQuantity) + BigInt(quantity) * BigInt(multiplier);
  const numerator = BigInt(oldQuantity) * BigInt(oldCost) + BigInt(quantity) * BigInt(unitCost);
  return Number((numerator + denominator / 2n) / denominator);
}
