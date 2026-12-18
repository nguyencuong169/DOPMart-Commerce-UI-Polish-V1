import type { AdminProduct } from '../domain';
import { baseSaleUnit } from './baseSaleUnit';

export function inventoryValuation(products: AdminProduct[]) {
  let value = 0n, knownRetail = 0n, unknownCostCount = 0, unknownBasePriceCount = 0;
  const activeItems = products.filter(product => product.active);
  for (const product of activeItems) {
    if (product.stock <= 0) continue;
    const physical = BigInt(product.stock);
    const cost = product.costPrice;
    const price = baseSaleUnit(product)?.price;
    if (product.costKnown && cost !== undefined && Number.isSafeInteger(cost) && cost >= 0) {
      value += physical * BigInt(cost);
    } else {
      unknownCostCount += 1;
    }
    if (price === undefined) {
      unknownBasePriceCount += 1;
    } else {
      knownRetail += physical * BigInt(price);
    }
  }
  const retailValue = unknownBasePriceCount ? null : knownRetail;
  return {
    count: activeItems.length,
    unknownCostCount,
    unknownBasePriceCount,
    value,
    retailValue,
    potentialProfit: retailValue === null || unknownCostCount ? null : retailValue - value,
  };
}
