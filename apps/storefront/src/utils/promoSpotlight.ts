import type { Product } from '../types';
import { discountPercent } from './discountPercent';

export type Promotion = { code: string; kind: string; minimum: number; value: number };
export type ComboDeal = { product: Product; percent: number };

/**
 * Headline voucher for the home banner: the easiest percent code to use (lowest minimum),
 * then the biggest discount. The API returns rows in database order, so never take the first one.
 */
export function pickHeadlineOffer(promotions: Promotion[]): Promotion | undefined {
  return promotions
    .filter(p => p.kind === 'percent' && p.value > 0 && p.value <= 100 && p.code)
    .sort((a, b) => a.minimum - b.minimum || b.value - a.value || a.code.localeCompare(b.code))[0];
}

/** Combos that can be bought right now, with the saving against buying each item separately. */
export function comboDealsOf(products: readonly Product[]): ComboDeal[] {
  return products
    .filter(product => product.category === 'combo' && (product.inventory?.quantity ?? 0) > 0)
    // Same helper as the card badge, so the banner never promises more than the cards show.
    .map(product => ({ product, percent: discountPercent(product.price, product.oldPrice) }));
}

/**
 * Spotlight combo: the deepest saving, cheaper first on a tie. The public listing has no sales
 * counts and combos carry no featured flag, so saving is the only signal available here.
 */
export function pickSpotlightCombo(deals: readonly ComboDeal[]): Product | null {
  return [...deals].sort((a, b) => b.percent - a.percent || a.product.price - b.product.price)[0]?.product ?? null;
}

export function maxComboSaving(deals: readonly ComboDeal[]): number {
  return Math.max(0, ...deals.map(deal => deal.percent));
}
