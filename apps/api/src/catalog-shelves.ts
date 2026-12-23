import type { Prisma, PrismaClient } from '@prisma/client';
import { isNewProduct } from './commerce-domain.ts';

/** "Nổi bật" = the top sellers of the last 30 days, by physical pieces delivered. */
export const FEATURED_TOP_SELLERS = 5;

type ShelfProduct = {
 id:string; createdAt:Date; price:number; oldPrice:number|null;
 units:{id:string; multiplier:number; price:number; oldPrice:number|null; isDefault:boolean; sortOrder:number}[];
 inventory:{quantity:number; reservedQuantity:number}|null;
};
type Shelf = 'new'|'sale'|'best';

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

export function catalogShelf(p: ShelfProduct, ranks: ReadonlyMap<string, number>, now = new Date()) {
 const isNew = isNewProduct(p.createdAt, now);
 const smallest = p.units.filter(u=>u.multiplier>0&&u.price>=0).sort((a,b)=>
  a.multiplier-b.multiplier || Number(b.isDefault)-Number(a.isDefault) || a.sortOrder-b.sortOrder ||
  (a.id===b.id?0:a.id<b.id?-1:1))[0];
 const price = smallest?.price??p.price, old = smallest ? smallest.oldPrice : p.oldPrice;
 const stock = (p.inventory?.quantity??0)-(p.inventory?.reservedQuantity??0);
 const rank = ranks.get(p.id);
 // Shelf precedence is shared across both storefronts.
 const homeShelf: Shelf|null = stock < (smallest?.multiplier??1) ? null :
  old!==null && old>price ? 'sale' : isNew ? 'new' : rank!==undefined ? 'best' : null;
 return {homeShelf,bestSellerRank:homeShelf==='best'?rank!:null,salesRank:rank??null,isNew,isFeatured:rank!==undefined&&rank<=FEATURED_TOP_SELLERS};
}
