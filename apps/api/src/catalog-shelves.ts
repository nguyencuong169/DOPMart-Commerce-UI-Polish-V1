import type { Prisma, PrismaClient } from '@prisma/client';
import { isNewProduct } from './commerce-domain.ts';

/** "Nổi bật" = the top sellers of the last 30 days, by physical pieces delivered. */
export const FEATURED_TOP_SELLERS = 5;
export const HOME_NEW_LIMIT = 6;
export const DEFAULT_HOT_LIMIT = 6;
export const DEFAULT_BEST_SELLER_LIMIT = 6;

export type ShelfProduct = {
 id:string; createdAt:Date; price:number; oldPrice:number|null;
 units:{id:string; multiplier:number; price:number; oldPrice:number|null; isDefault:boolean; sortOrder:number}[];
 inventory:{quantity:number; reservedQuantity:number}|null;
};
export type Shelf = 'new'|'sale'|'best';
export type ShelfAssignment = {
 homeShelf: Shelf | null;
 bestSellerRank: number | null;
 salesRank: number | null;
 isNew: boolean;
 isFeatured: boolean;
};

export async function rankCatalogSales(db: Pick<PrismaClient | Prisma.TransactionClient,'$queryRaw'>) {
 // Quantities are physical pieces, including goods sold inside a paid combo.
 // No order/customer data (or absolute sales volumes) leave the public API.
 const ranked = await db.$queryRaw<{id:string}[]>`
  SELECT i."productId" AS id FROM "OrderItem" i JOIN "Order" o ON o.id=i."orderId"
  LEFT JOIN "SellerOrder" part ON part.id=i."sellerOrderId" AND part."orderId"=o.id
  CROSS JOIN LATERAL (VALUES (
    CASE WHEN i."sellerOrderId" IS NULL THEN o.status ELSE part.status END,
    CASE WHEN i."sellerOrderId" IS NULL THEN COALESCE(o."completedAt",o."createdAt") ELSE part."completedAt" END
  )) delivered(status, recognized_at)
  WHERE delivered.status='completed'
    AND delivered.recognized_at >= (CURRENT_TIMESTAMP AT TIME ZONE 'UTC') - INTERVAL '30 days'
    AND delivered.recognized_at <= (CURRENT_TIMESTAMP AT TIME ZONE 'UTC')
  GROUP BY i."productId" HAVING SUM(i.quantity::bigint*i."unitMultiplier")>0
  ORDER BY SUM(i.quantity::bigint*i."unitMultiplier") DESC, i."productId" ASC
 `;
 return new Map(ranked.map(({id},i)=>[id,i+1]));
}

function smallestUnit(p: ShelfProduct) {
 return p.units.filter(u=>u.multiplier>0&&u.price>=0).sort((a,b)=>
  a.multiplier-b.multiplier || Number(b.isDefault)-Number(a.isDefault) || a.sortOrder-b.sortOrder ||
  (a.id===b.id?0:a.id<b.id?-1:1))[0];
}

function isSellable(p: ShelfProduct) {
 const smallest = smallestUnit(p);
 const stock = (p.inventory?.quantity??0)-(p.inventory?.reservedQuantity??0);
 return stock >= (smallest?.multiplier??1);
}

function newestFirst(a: ShelfProduct, b: ShelfProduct) {
 return b.createdAt.getTime() - a.createdAt.getTime() || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
}

/** Deterministic 32-bit FNV-1a hash for stable daily fallback selection. */
function stableHash(input: string): number {
 let h = 0x811c9dc5;
 for (let i = 0; i < input.length; i++) {
  h ^= input.charCodeAt(i);
  h = Math.imul(h, 0x01000193);
 }
 return h >>> 0;
}

export function catalogShelf(p: ShelfProduct, ranks: ReadonlyMap<string, number>, now = new Date()): ShelfAssignment {
 const isNew = isNewProduct(p.createdAt, now);
 const smallest = smallestUnit(p);
 const price = smallest?.price??p.price, old = smallest ? smallest.oldPrice : p.oldPrice;
 const stock = (p.inventory?.quantity??0)-(p.inventory?.reservedQuantity??0);
 const rank = ranks.get(p.id);
 // Shelf precedence is shared across both storefronts.
 const homeShelf: Shelf|null = stock < (smallest?.multiplier??1) ? null :
  old!==null && old>price ? 'sale' : isNew ? 'new' : rank!==undefined ? 'best' : null;
 return {homeShelf,bestSellerRank:homeShelf==='best'?rank!:null,salesRank:rank??null,isNew,isFeatured:rank!==undefined&&rank<=FEATURED_TOP_SELLERS};
}

/**
 * Assigns home shelves and DOP Hot (isFeatured) across a catalog listing.
 * When a fresh or low-volume database has fewer than 6 DOP Hot or DOP Best Seller
 * records from real 30-day sales, fills the remaining slots up to 6 using sellable
 * products outside the top-6 DOP New shelf (and outside DOP Deals for Best Seller)
 * so home shelves never show empty or duplicate DOP New items.
 */
export function assignCatalogShelves(
 products: readonly ShelfProduct[],
 ranks: ReadonlyMap<string, number>,
 now = new Date(),
 seed = now.toISOString().slice(0, 10),
): Map<string, ShelfAssignment> {
 const result = new Map<string, ShelfAssignment>();
 const sellableIds = new Set<string>();
 for (const p of products) {
  result.set(p.id, catalogShelf(p, ranks, now));
  if (isSellable(p)) sellableIds.add(p.id);
 }

 // Top 6 products displayed on the DOP New shelf (same order as Storefront newestFirst).
 const displayedNewIds = new Set(
  products
   .filter(p => result.get(p.id)?.homeShelf === 'new')
   .sort(newestFirst)
   .slice(0, HOME_NEW_LIMIT)
   .map(p => p.id),
 );

 // 1. DOP Best Seller: keep real best sellers, then fill defaults up to 6 excluding DOP New & DOP Deals.
 const realBest = products.filter(p => result.get(p.id)?.homeShelf === 'best');
 let nextBestRank = realBest.reduce((max, p) => Math.max(max, result.get(p.id)?.bestSellerRank ?? 0), 0);
 const bestNeeded = Math.max(0, DEFAULT_BEST_SELLER_LIMIT - realBest.length);
 if (bestNeeded > 0) {
  const bestCandidates = products
   .filter(p => {
    if (!sellableIds.has(p.id)) return false;
    if (displayedNewIds.has(p.id)) return false;
    const shelf = result.get(p.id)?.homeShelf;
    return shelf !== 'sale' && shelf !== 'best';
   })
   .sort((a, b) => {
    const rankA = ranks.get(a.id) ?? Infinity;
    const rankB = ranks.get(b.id) ?? Infinity;
    if (rankA !== rankB) return rankA - rankB;
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
   });
  for (const p of bestCandidates.slice(0, bestNeeded)) {
   const current = result.get(p.id)!;
   result.set(p.id, {
    ...current,
    homeShelf: 'best',
    bestSellerRank: ++nextBestRank,
   });
  }
 }

 // 2. DOP Hot (isFeatured): keep real top sellers, then fill randomly (daily deterministic seed)
 // up to 6 using sellable products outside the displayed DOP New shelf.
 const realHotCount = products.filter(p => sellableIds.has(p.id) && result.get(p.id)?.isFeatured).length;
 const hotNeeded = Math.max(0, DEFAULT_HOT_LIMIT - realHotCount);
 if (hotNeeded > 0) {
  const hotCandidates = products
   .filter(p => sellableIds.has(p.id) && !result.get(p.id)?.isFeatured && !displayedNewIds.has(p.id))
   .sort((a, b) => {
    const rankA = ranks.get(a.id) ?? Infinity;
    const rankB = ranks.get(b.id) ?? Infinity;
    if (rankA !== rankB) return rankA - rankB;
    return stableHash(`${seed}:hot:${a.id}`) - stableHash(`${seed}:hot:${b.id}`) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
   });
  for (const p of hotCandidates.slice(0, hotNeeded)) {
   const current = result.get(p.id)!;
   result.set(p.id, {
    ...current,
    isFeatured: true,
   });
  }
 }

 return result;
}
