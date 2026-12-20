import type { CartItem, Product, ProductUnit } from '../types';
import { imageForSaleUnit, getProductArtwork } from '../utils/productArtwork';
import type { Promotion } from '../utils/promoSpotlight';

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
/** Same physical-stock budget as addToCart; the API still validates concurrent/group mutations. */
export function stageBasketState(product: Product, lines: readonly CartItem[]) {
  const unit = stageUnit(product);
  let used = 0, quantity = 0;
  for (const line of lines) {
    if (!lineMatches(product, line)) continue;
    const resolvedUnit = lineUnit(product, line);
    used += line.qty * (line.unitMultiplier || resolvedUnit?.multiplier || 1);
    if ((line.unitId || resolvedUnit?.id || '') === (unit?.id ?? '')) quantity += line.qty;
  }
  return { quantity, atLimit: quantity >= 99 || stageStock(product) - used < (unit?.multiplier ?? 1) };
}
export function pickMoodProduct(products: readonly Product[], scene: { id: string; sku: string; category: string }) {
  const available = products.filter(stageAvailable);
  const candidates = [
    available.find(p => p.id === scene.sku),
    ...(scene.id === 'sweet' ? available.filter(p => /zoo|jelly|kẹo dẻo/i.test(p.name)) : []),
    ...available.filter(p => p.category === scene.category),
  ].filter((p): p is Product => !!p);
  // Prefer a real packshot; if every candidate lacks one, show the real product with its empty artwork state.
  return candidates.find(p => !!getProductArtwork(stageArtwork(p))) ?? candidates[0];
}
const shelfAttributes = [
  'không đường', 'ít đường', 'tảo biển', 'bí đỏ', 'bắp ngọt', 'phô mai',
  'bạc hà', 'vị đào', 'vị dâu', 'vị nho',
] as const;

export function stageWord(product: Pick<Product, 'name' | 'variantLabel'>) {
  const source = [product.variantLabel, product.name]
    .filter(Boolean).join(' ').normalize('NFC').toLocaleLowerCase('vi');
  return shelfAttributes.find(attribute => {
    const suffix = attribute.endsWith('đường') ? '(?!\\s+(?:hóa học|tinh luyện|bổ sung|thêm))' : '';
    return new RegExp(`(?:^|[^\\p{L}\\p{N}])${attribute}${suffix}(?:$|[^\\p{L}\\p{N}])`, 'u').test(source);
  })?.toLocaleUpperCase('vi');
}

export function stageComboProductIds(product: Pick<Product, 'comboItems'>): string[] {
  return [...new Set((product.comboItems ?? []).map(line => line.productId).filter(Boolean))];
}

/** Pair mixed feature cards on a six-column shelf without changing which combos are featured. */
export function stageComboShelf(products: readonly Product[]): Product[] {
  const waiting = [...products];
  const result: Product[] = [];
  while (waiting.length) {
    const first = waiting.shift()!;
    const size = Math.max(2, Math.min(4, stageComboProductIds(first).length));
    const partner = waiting.findIndex(p =>
      Math.max(2, Math.min(4, stageComboProductIds(p).length)) === 6 - size
    );
    result.push(first);
    if (partner >= 0) result.push(waiting.splice(partner, 1)[0]!);
  }
  return result;
}
export type HomeOffer = Promotion & { status: string; startsAt?: string | null; endsAt?: string | null };
export function offerAvailable(offer: HomeOffer, now: number) {
  const starts = offer.startsAt == null ? -Infinity : Date.parse(offer.startsAt);
  const ends = offer.endsAt == null ? Infinity : Date.parse(offer.endsAt);
  return offer.status === 'available' && starts <= now && ends > now;
}
