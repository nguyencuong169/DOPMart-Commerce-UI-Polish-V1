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

/** A correction changes the invoice value, not the number of units in stock.
 * The immutable basis avoids cumulative rounding on repeated corrections.
 */
export type ReceiptCostBasis = { quantity: number; value: string; originalUnitCost: number; source?: 'CONFIRMATION' | 'LEGACY' };
export function receiptCostBasis(oldQuantity: number, oldCost: number, quantity: number, unitCost: number, multiplier: number): ReceiptCostBasis {
  return { quantity: oldQuantity + quantity * multiplier,
    value: String(BigInt(oldQuantity) * BigInt(oldCost) + BigInt(quantity) * BigInt(unitCost)), originalUnitCost: unitCost };
}
export function correctedReceiptCost(basis: ReceiptCostBasis, quantity: number, newUnitCost: number): number {
  const denominator = BigInt(basis.quantity);
  const numerator = BigInt(basis.value) + BigInt(quantity) * (BigInt(newUnitCost) - BigInt(basis.originalUnitCost));
  if (denominator <= 0n || numerator < 0n) throw new RangeError('Invalid receipt valuation');
  const value = (numerator + denominator / 2n) / denominator;
  if (value > 2147483647n) throw new RangeError('Receipt valuation exceeds integer limit');
  return Number(value);
}
