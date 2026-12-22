import type { Prisma } from '@prisma/client';

// Checkout and the seller dashboard count exactly the same consumed uses.
export function sellerVoucherUsesWhere(partnerStoreId: string): Prisma.SellerOrderWhereInput {
  return { partnerStoreId, status: { not: 'cancelled' }, discount: { gt: 0 } };
}
