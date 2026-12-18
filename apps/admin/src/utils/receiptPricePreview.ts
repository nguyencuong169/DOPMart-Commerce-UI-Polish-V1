import { retailPriceFromCost } from '../domain';

export function receiptPricePreview(
  product: { stock: number; costKnown?: boolean; costPrice?: number; hasBaseSalePrice?: boolean },
  quantity: number,
  unitCost: number,
  multiplier: number,
) {
  const mult = multiplier > 0 ? multiplier : 1;
  const baseAddedQty = quantity * mult;
  const baseAddedCost = Math.round(unitCost / mult);
  // Use the invoice's total as numerator, not a per-base-unit rounded estimate.
  const nextCost = product.stock === 0 || product.costKnown === true
    ? invoiceWeightedCost(product.stock, product.costPrice ?? 0, quantity, unitCost, mult)
    : null;
  const nextPrice = nextCost !== null && nextCost > 0 && nextCost <= 1_800_000_000 && product.hasBaseSalePrice !== false
    ? retailPriceFromCost(nextCost) : null;
  return { mult, baseAddedQty, baseAddedCost, nextCost, nextPrice };
}

function invoiceWeightedCost(
  stock: number, stockCost: number, quantity: number, unitCost: number, multiplier: number,
): number {
  const denominator = BigInt(stock) + BigInt(quantity) * BigInt(multiplier);
  const numerator = BigInt(stock) * BigInt(stockCost) + BigInt(quantity) * BigInt(unitCost);
  return Number((numerator + denominator / 2n) / denominator);
}
