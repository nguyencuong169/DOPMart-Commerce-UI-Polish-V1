import { retailPriceFromCost, weightedAverageCost } from '../domain';

export function receiptPricePreview(
  product: { stock: number; costKnown?: boolean; costPrice?: number },
  quantity: number,
  unitCost: number,
  multiplier: number,
) {
  const mult = multiplier > 0 ? multiplier : 1;
  const baseAddedQty = quantity * mult;
  const baseAddedCost = Math.round(unitCost / mult);
  // Same decision as stock receipt confirmation: partially known cost is not an average.
  const nextCost = product.stock === 0
    ? baseAddedCost
    : product.costKnown === true
      ? weightedAverageCost(product.stock, product.costPrice ?? 0, baseAddedQty, baseAddedCost)
      : null;
  const nextPrice = nextCost !== null && nextCost > 0 ? retailPriceFromCost(nextCost) : null;
  return { mult, baseAddedQty, baseAddedCost, nextCost, nextPrice };
}
