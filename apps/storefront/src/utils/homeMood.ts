import type { CartItem, Product } from '../types';
import { homeUnitDisplay, smallestHomeUnit } from './homeSaleUnit';
import { belongsToProduct, canonicalCartUnit, purchasePlan } from './productPurchase';
import { matchesCatalogSource } from './v1SellerDisplay';

export const moodIntents = [
  { id: 'pair', label: 'Snack + nước', categories: ['drinks', 'snacks'] },
  { id: 'meal', label: 'Bữa phụ', categories: ['noodles', 'drinks'] },
  { id: 'sweet', label: 'Đồ ngọt', categories: ['candy', 'drinks'] },
] as const;
export type MoodIntent = typeof moodIntents[number]['id'];
export const moodBudgets = [30000, 50000, 70000] as const;
export type MoodBudget = typeof moodBudgets[number];
export type MoodPick = { product: Product; unitId: string; multiplier: number; price: number };
export type MoodPair = { key: string; items: readonly [MoodPick, MoodPick]; total: number };

function validPrice(price: number) { return Number.isSafeInteger(price) && price >= 0; }

/** Only actual DOP selling units: no fictitious bundles or cross-seller fulfilment. */
function moodPick(product: Product): MoodPick | undefined {
  if (!product.id || product.category === 'combo' ||
      (product as Product & { active?: boolean }).active === false ||
      !matchesCatalogSource(product, 'dop')) return;
  const unit = smallestHomeUnit(product);
  if (product.units?.length && !unit) return; // an invalid unit is not a legacy base SKU
  const display = homeUnitDisplay(product, unit);
  if (!validPrice(display.price)) return;
  return { product: { ...display }, unitId: unit?.id ?? '', multiplier: unit?.multiplier ?? 1, price: display.price };
}

function canAdd(product: Product, lines: readonly CartItem[], pick: MoodPick) {
  const unit = pick.unitId ? product.units?.find(u => u.id === pick.unitId) : undefined;
  return (!pick.unitId || !!unit) && purchasePlan(product, lines, 1, unit).canAdd;
}

/** Re-read the same SKU and smallest unit; never substitute a different product or price. */
export function stillMatchesMoodPick(pick: MoodPick, products: readonly Product[], lines: readonly CartItem[], requireCapacity = true) {
  const product = products.find(p => p.id === pick.product.id);
  if (!product) return false;
  const current = moodPick(product);
  return !!current && current.unitId === pick.unitId && current.multiplier === pick.multiplier &&
    current.price === pick.price && current.product.category === pick.product.category &&
    (!requireCapacity || canAdd(product, lines, current));
}

/** A confirmed increment is historical, not evidence that the line still
 * exists. Check every acknowledged pick against the same latest basket.
 * Guest totals use the live catalogue, never stored historical price hints. */
export type MoodConfirmedPick = { pick: MoodPick; quantity: number };
export function confirmedMoodPicksMatch(
  confirmed: readonly MoodConfirmedPick[], products: readonly Product[], lines: readonly CartItem[], guest: boolean,
): boolean {
  return confirmed.every(({pick,quantity}) => {
    const product = products.find(item=>item.id===pick.product.id);
    if (!product || !Number.isSafeInteger(quantity) || quantity<1 ||
      !stillMatchesMoodPick(pick,products,lines,false)) return false;
    const exact = lines.filter(line=>belongsToProduct(line,product) &&
      canonicalCartUnit(line,product)===pick.unitId);
    return exact.length===1 && exact[0]!.qty===quantity &&
      (guest || (exact[0]!.unitPrice===pick.price && exact[0]!.unitMultiplier===pick.multiplier));
  });
}

/** Completed acknowledgement is immutable; its displayed estimate is not.
 * Only compare meaningful current terms and capacity of the acknowledged
 * quantities, not whether another item could be added. */
export function completedMoodPicksMatch(
  confirmed: readonly MoodConfirmedPick[], products: readonly Product[], lines: readonly CartItem[], guest: boolean,
): boolean {
  return confirmedMoodPicksMatch(confirmed,products,lines,guest) && confirmed.every(({pick,quantity})=>{
    const product=products.find(item=>item.id===pick.product.id);
    if(!product)return false;
    const current=homeUnitDisplay(product);
    const stock=product.inventory?.availableQuantity??product.inventory?.quantity;
    const exact=lines.find(line=>belongsToProduct(line,product) && canonicalCartUnit(line,product)===pick.unitId);
    return current.name===pick.product.name && current.unit===pick.product.unit &&
      (current.oldPrice??null)===(pick.product.oldPrice??null) &&
      typeof stock==='number' && stock>=quantity*pick.multiplier &&
      (guest || !!exact && exact.stock>=quantity);
  });
}

export function selectMoodPairs(products: readonly Product[], lines: readonly CartItem[], intent: MoodIntent, budget: number): MoodPair[] {
  const categories = moodIntents.find(i => i.id === intent)?.categories;
  if (!categories || !moodBudgets.some(value => value === budget)) return [];
  // Each category is distinct. Keep the cheapest eligible choices first so a finite
  // bounded pairing list cannot hide the only affordable pair in a large catalogue.
  const picks = products.flatMap(product => {
    const pick = moodPick(product);
    return pick && categories.some(c => c === product.category) && canAdd(product, lines, pick) ? [pick] : [];
  });
  const byCategory = (category: string) => [...new Map(picks.filter(p => p.product.category === category)
    .sort((a,b) => a.price - b.price).map(p => [p.product.id,p])).values()].slice(0,40);
  const pairs: MoodPair[] = [];
  for (const first of byCategory(categories[0])) for (const second of byCategory(categories[1])) {
    const total = first.price + second.price;
    if (first.product.id === second.product.id || total > budget) continue;
    pairs.push({ key: JSON.stringify([first.product.id,first.unitId,second.product.id,second.unitId]), items:[first,second], total });
  }
  return pairs.sort((a,b) => a.total - b.total).slice(0,60);
}

/** Two normal cart operations, not an atomic bundle. Stop at the first failed or
 * uncertain operation. The caller must present the basket for explicit review. */
export async function addMoodPair(pair: MoodPair, hooks: {
  prepare: (index: number) => Promise<boolean>;
  add: (pick: MoodPick) => Promise<boolean>;
}): Promise<{ confirmed: number; review: boolean }> {
  let confirmed = 0;
  try {
    for (const [index,pick] of pair.items.entries()) {
      if (!await hooks.prepare(index)) return { confirmed, review: confirmed > 0 };
      // Even false can signify a write that committed before a timeout.
      if (!await hooks.add(pick)) return { confirmed, review: true };
      confirmed++;
    }
    return { confirmed, review: false };
  } catch {
    return { confirmed, review: true };
  }
}
