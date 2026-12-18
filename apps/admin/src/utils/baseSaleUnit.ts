import type { AdminProduct, AdminProductUnit } from '../domain';

type ProductPricing = Pick<AdminProduct, 'price' | 'unit' | 'baseUnit' | 'oldPrice' | 'units'>;

/** A configured pack price is never a fallback for one physical stock unit. */
export function baseSaleUnit(product: ProductPricing): AdminProductUnit | null {
  const units = product.units ?? [];
  if (!units.length) {
    return Number.isSafeInteger(product.price) && product.price >= 0
      ? { name: stockUnitName(product), multiplier: 1, price: product.price, oldPrice: product.oldPrice }
      : null;
  }
  const candidates = units.filter(unit => unit.multiplier === 1 && unit.name.trim() &&
    Number.isSafeInteger(unit.price) && unit.price >= 0);
  return candidates.find(unit => unit.name === product.unit) ??
    candidates.find(unit => unit.name === product.baseUnit) ??
    candidates.sort((a, b) => Number(!!b.isDefault) - Number(!!a.isDefault) ||
      (a.sortOrder ?? 0) - (b.sortOrder ?? 0) || (a.id ?? '').localeCompare(b.id ?? ''))[0] ?? null;
}

export function stockUnitName(product: ProductPricing): string {
  return (product.units?.length
    ? baseSaleUnit(product)?.name.trim() || product.baseUnit?.trim()
    : product.baseUnit?.trim() || product.unit?.trim()) || 'đơn vị cơ sở';
}
