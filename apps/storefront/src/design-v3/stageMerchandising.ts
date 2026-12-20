import type { CartItem, Product, ProductUnit } from '../types';
import { imageForSaleUnit, getProductArtwork } from '../utils/productArtwork';
import type { Promotion } from '../utils/promoSpotlight';
import { packFamily } from './packTone';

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
/** A combo contains the default pack of each product, so show that pack, not a single unit. */
export function comboPartArtwork(product: Product): Product {
  return { ...product, imagePath: imageForSaleUnit(product, product.units?.find(unit => unit.isDefault) ?? stageUnit(product)) };
}
/** Keep the shelf order, but let a new brand and pack colour go first so a short row is not one product repeated. */
export function pickVaried(products: readonly Product[], count: number): Product[] {
  const picked: Product[] = [];
  const brands = new Set<string>(), tones = new Set<string>();
  const take = (match: (brand: string, tone: string) => boolean) => {
    for (const product of products) {
      if (picked.length >= count) return;
      const brand = product.brand.trim().toLowerCase() || product.id, tone = packFamily(stageArtwork(product));
      if (picked.includes(product) || !match(brand, tone)) continue;
      picked.push(product); brands.add(brand); tones.add(tone);
    }
  };
  take((brand, tone) => !brands.has(brand) && !tones.has(tone));
  take(brand => !brands.has(brand));
  take(() => true);
  return picked;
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
const stageWords: readonly [RegExp, string][] = [
  [/red bull|tăng lực|cà phê/i, 'TỈNH'],
  [/xylitol|cool air|bạc hà|kẹo gum/i, 'THE'],
  [/bánh gạo|snack/i, 'GIÒN'],
  [/xúc xích/i, 'ĐẬM'],
];
/** One word for how the product feels: by name when the category is too broad, then by category. */
export function stageWord(product: Product) {
  return stageWords.find(([name]) => name.test(product.name))?.[1]
    ?? ({ drinks: 'MÁT', snacks: 'GIÒN', candy: 'DẺO', nuts: 'BÙI', dry: 'BÙI', noodles: 'NÓNG', bakery: 'THƠM' } as Record<string,string>)[product.category] ?? 'MỚI';
}
export type HomeOffer = Promotion & { status: string; startsAt?: string | null; endsAt?: string | null };
export function offerAvailable(offer: HomeOffer, now: number) {
  const starts = offer.startsAt == null ? -Infinity : Date.parse(offer.startsAt);
  const ends = offer.endsAt == null ? Infinity : Date.parse(offer.endsAt);
  return offer.status === 'available' && starts <= now && ends > now;
}
