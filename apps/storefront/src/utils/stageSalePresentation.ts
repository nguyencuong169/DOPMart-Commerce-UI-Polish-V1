import type { CartItem, Product, ProductUnit } from '../types';
import { imageForSaleUnit } from './productArtwork';

/** Showcase the smallest actual purchasable pack, not the default bulk pack. */
export function stageUnit(product: Product): ProductUnit | undefined {
  let smallest: ProductUnit | undefined;
  for (const unit of product.units ?? []) {
    if (!smallest || (unit.multiplier - smallest.multiplier ||
        Number(smallest.isDefault) - Number(unit.isDefault) || unit.sortOrder - smallest.sortOrder) < 0) {
      smallest = unit;
    }
  }
  return smallest;
}
// Only an explicitly empty unit list proves a legacy base offer. An invalid
// or missing unit snapshot (or an unknown explicit pack) is not a base offer.
export function stageOfferId(product: Product, allowBase = false): string | undefined {
  const unit = stageUnit(product);
  if (unit?.id) return unit.id;
  if (allowBase && Array.isArray(product.units) && product.units.length === 0) return '';
}
// Guard the offered pack and price after a fresh read; availability is checked separately.
export function sameStageOffer(shown: Product, fresh: Product, allowBase = false) {
  if (shown.id !== fresh.id || shown.partnerStoreId !== fresh.partnerStoreId) return false;
  const a = stageUnit(shown), b = stageUnit(fresh);
  if (allowBase && stageOfferId(shown, true) === '' && stageOfferId(fresh, true) === '') {
    return shown.unit === fresh.unit && shown.price === fresh.price;
  }
  return !!a?.id && !!b?.id && a.id === b.id &&
    a.name === b.name && a.multiplier === b.multiplier && a.price === b.price;
}
export function stageStock(product: Product) {
  return Math.max(0, product.inventory?.availableQuantity ?? product.inventory?.quantity ?? 0);
}
export function stageAvailable(product: Product) {
  return stageStock(product) >= (stageUnit(product)?.multiplier ?? 1);
}
export function stageArtwork(product: Product): Product {
  return { ...product, imagePath: imageForSaleUnit(product, stageUnit(product)) };
}
function lineMatches(product: Product, line: CartItem) {
  return (line.productId ?? line.id.split(':')[0]) === product.id;
}
function lineUnit(product: Product, line: CartItem) {
  return product.units?.find(unit => unit.id === line.unitId) ??
    (!line.unitId ? product.units?.find(unit => unit.isDefault) ?? product.units?.[0] : undefined);
}
/** Retrieve only the showcased sale unit, never another pack of the same SKU. */
export function stageBasketLine(product: Product, lines: readonly CartItem[], unit = stageUnit(product), allowBase = false) {
  if (allowBase && !unit && stageOfferId(product, true) === '') {
    return lines.find(line => line.qty > 0 && lineMatches(product, line) &&
      !line.unitId && (line.unitMultiplier ?? 1) === 1);
  }
  if (!unit?.id) return undefined;
  return lines.find(line => line.qty > 0 && lineMatches(product, line) &&
    (line.unitId || lineUnit(product, line)?.id) === unit.id);
}
/** Same physical-stock budget as addToCart; the API still validates concurrent/group mutations. */
export function stageBasketState(product: Product, lines: readonly CartItem[], unit = stageUnit(product)) {
  let used = 0, quantity = 0;
  for (const line of lines) {
    if (!lineMatches(product, line)) continue;
    const resolvedUnit = lineUnit(product, line);
    used += line.qty * (line.unitMultiplier || resolvedUnit?.multiplier || 1);
    if ((line.unitId || resolvedUnit?.id || '') === (unit?.id ?? '')) quantity += line.qty;
  }
  return { quantity, atLimit: quantity >= 99 || stageStock(product) - used < (unit?.multiplier ?? 1) };
}
