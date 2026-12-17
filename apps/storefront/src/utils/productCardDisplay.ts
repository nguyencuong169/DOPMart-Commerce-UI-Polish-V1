import type { Product, ProductUnit } from '../types';
import { discountPercent } from './discountPercent';

export type ShelfBadgeContext = 'default' | 'featured' | 'new' | 'combo' | 'deals';

export interface CardBadge {
  kind: 'sale' | 'new' | 'hot';
  label: string;
}

export interface StockDisplay {
  caption: string;
  isLow: boolean;
  isOut: boolean;
}

/**
 * Resolves the single high-signal badge for a product card.
 * Suppresses redundant shelf-echo badges (e.g. "Mới" on every card inside "Sản phẩm mới",
 * or "Nổi bật" on every card inside "Món ngon dành cho bạn") while always preserving
 * real discount badges.
 */
export function resolveCardBadge(
  product: Pick<Product, 'price' | 'oldPrice' | 'isNew' | 'isFeatured'>,
  context: ShelfBadgeContext = 'default',
): CardBadge | null {
  const discount = discountPercent(product.price, product.oldPrice);
  if (discount > 0) {
    return { kind: 'sale', label: `−${discount}%` };
  }
  if (product.isNew && context !== 'new') {
    return { kind: 'new', label: 'Mới' };
  }
  if (product.isFeatured && context !== 'featured' && context !== 'new') {
    return { kind: 'hot', label: 'Nổi bật' };
  }
  return null;
}

/**
 * Resolves the unit label paired with the displayed card price when the product
 * has multiple selling units (e.g. Lon vs Lốc 6 lon vs Thùng 24 lon) so customers
 * never confuse a multi-pack price with a single-item price.
 */
export function resolveCardPriceUnit(
  product: Pick<Product, 'price' | 'units'>,
): string | null {
  const units = product.units ?? [];
  if (units.length <= 1) return null;

  const matchedDefault =
    units.find((u) => u.isDefault) ??
    units.find((u) => u.price === product.price) ??
    units[0];

  if (!matchedDefault) return null;
  const label = matchedDefault.name.trim();
  return label || null;
}

/**
 * Formats a compact, single-line summary of available units for card metadata.
 */
export function formatUnitsSummary(units: ProductUnit[] | undefined): string {
  if (!units || units.length <= 1) return '';
  return units
    .map((u) => u.name.trim())
    .filter(Boolean)
    .join(' · ');
}

/**
 * Resolves the single spec line shown under a product title (pack size, weight
 * or volume). Combos have none here: their line is the contents list from
 * `resolveComboContents`.
 * Multi-unit products already show their default unit next to the price, so the
 * line lists only the other units and never repeats that label.
 */
export function resolveCardSpec(
  product: Pick<Product, 'category' | 'unit' | 'price' | 'units'>,
): string {
  if (product.category === 'combo') return '';
  const units = product.units ?? [];
  if (units.length > 1) {
    const priceUnit = resolveCardPriceUnit(product);
    return units
      .map((u) => u.name.trim())
      .filter((name) => name && name !== priceUnit)
      .join(' · ');
  }
  return product.unit?.trim() ?? '';
}

/**
 * Lists what a combo contains on one line, e.g. "2× Red Bull Extra + Xúc xích heo Ponnie".
 * The artwork shows each item once, so only this text tells a shopper how many of an item
 * the combo holds. A quantity of 1 is left implicit; unnamed items are skipped.
 */
export function resolveComboContents(
  lines: readonly { product: Pick<Product, 'name'>; quantity: number }[],
): string {
  return lines
    .map(({ product, quantity }) => {
      const name = product.name.trim();
      if (!name) return '';
      return quantity > 1 ? `${quantity}× ${name}` : name;
    })
    .filter(Boolean)
    .join(' + ');
}

/**
 * Builds the text a screen reader hears for a card control. The spec follows the
 * label, so the visible name stays at the start of the accessible name, and two
 * products that share a name remain distinguishable.
 */
export function withCardSpec(label: string, product: Pick<Product, 'category' | 'unit'>): string {
  if (product.category === 'combo') return label;
  const spec = product.unit?.trim();
  return spec && !label.toLowerCase().includes(spec.toLowerCase()) ? `${label}, ${spec}` : label;
}

/**
 * Resolves stock caption and semantic urgency flags (never color-only).
 */
export function resolveStockDisplay(quantity: number): StockDisplay {
  if (quantity <= 0) {
    return { caption: 'Hết hàng', isLow: false, isOut: true };
  }
  if (quantity <= 5) {
    return { caption: `Sắp hết · còn ${quantity}`, isLow: true, isOut: false };
  }
  return { caption: 'Còn hàng', isLow: false, isOut: false };
}
