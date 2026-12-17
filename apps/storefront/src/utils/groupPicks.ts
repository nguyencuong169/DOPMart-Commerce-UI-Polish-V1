import type { Product } from '../types';

/** A group order mixes something to share, something to drink and something to keep at the desk. */
const PICK_CATEGORIES = ['snacks', 'drinks', 'dry'] as const;

/**
 * Round-robin over categories, so the first products are as different from each other as the pool
 * allows: snacks, drinks and dry goods lead, then any other category, then second helpings.
 * Within a category a featured product comes first, then catalog order.
 */
function spread(pool: readonly Product[]): Product[] {
  const byCategory = new Map<string, Product[]>(PICK_CATEGORIES.map(category => [category, []]));
  for (const product of pool) {
    const list = byCategory.get(product.category) ?? [];
    list.push(product);
    byCategory.set(product.category, list);
  }
  const lists = [...byCategory.values()]
    .filter(list => list.length)
    .map(list => [...list.filter(product => product.isFeatured), ...list.filter(product => !product.isFeatured)]);
  const ordered: Product[] = [];
  for (let round = 0; lists.some(list => round < list.length); round++) {
    for (const list of lists) if (round < list.length) ordered.push(list[round]);
  }
  return ordered;
}

/**
 * Picks the products suggested inside the group-order banner.
 * `shownElsewhere` holds the ids already on the page's shelves: suggesting one of those would repeat a
 * card the shopper has just seen. Repeats are used only when too few other products qualify.
 * `candidates` must already be filtered to what can be shown (in stock, has artwork).
 */
export function pickGroupProducts(
  candidates: readonly Product[],
  shownElsewhere: ReadonlySet<string> = new Set(),
  limit = 3,
): Product[] {
  const unseen = spread(candidates.filter(product => !shownElsewhere.has(product.id)));
  if (unseen.length >= limit) return unseen.slice(0, limit);
  return [...unseen, ...spread(candidates.filter(product => shownElsewhere.has(product.id)))].slice(0, limit);
}
