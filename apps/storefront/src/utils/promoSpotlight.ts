import type { Product } from '../types';
import { discountPercent } from './discountPercent';

export type Promotion = { code: string; kind: string; minimum: number; value: number };
export type TimedPromotion = Promotion & {startsAt?: string|null; endsAt?: string|null; active?: boolean};
const validDate = (value: unknown): boolean => value === undefined || value === null ||
  typeof value === 'string' && Number.isFinite(Date.parse(value));
const validMoney = (value: unknown): value is number => typeof value === 'number' &&
  Number.isSafeInteger(value) && value >= 0 && value <= 100_000_000;
export function validPromotionSnapshot(rows: unknown): rows is TimedPromotion[] {
  if (!Array.isArray(rows)) return false;
  const seen=new Set<string>();
  return rows.every(row=>{
    if (!row || typeof row !== 'object' || typeof row.code !== 'string' || !row.code.trim() ||
        row.code.length > 50 || seen.has(row.code) || !['percent','fixed','shipping'].includes(row.kind) ||
        !validMoney(row.minimum) || !validMoney(row.value) ||
        (row.kind !== 'shipping' && row.value===0) || (row.kind==='percent' && row.value>100) ||
        (row.active!==undefined && typeof row.active!=='boolean') ||
        !validDate(row.startsAt) || !validDate(row.endsAt) ||
        (row.startsAt && row.endsAt && Date.parse(row.startsAt)>=Date.parse(row.endsAt))) return false;
    seen.add(row.code);
    return true;
  });
}
export function currentlyAdvertisablePromotions(rows: readonly TimedPromotion[], now: number): TimedPromotion[] {
  return rows.filter(row=>row.kind!=='shipping' && row.active!==false &&
    (!row.startsAt || Date.parse(row.startsAt)<=now) && (!row.endsAt || Date.parse(row.endsAt)>now));
}
export type ComboDeal = { product: Product; percent: number };

/**
 * Headline voucher for the home banner: the easiest percent code to use (lowest minimum),
 * then the biggest discount. The API returns rows in database order, so never take the first one.
 */
export function pickHeadlineOffer(promotions: Promotion[]): Promotion | undefined {
  return promotions
    .filter(p => p.kind === 'percent' && Number.isSafeInteger(p.value) && p.value > 0 && p.value <= 100 && p.code && validMoney(p.minimum))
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
