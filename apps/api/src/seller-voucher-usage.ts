import type { Prisma } from '@prisma/client';

// Checkout and the seller dashboard count exactly the same consumed uses.
export function sellerVoucherUsesWhere(partnerStoreId: string): Prisma.SellerOrderWhereInput {
  return { partnerStoreId, status: { not: 'cancelled' }, discount: { gt: 0 } };
}

type CappedVoucher = { id: string; code: string; quantityLimit: number };

export async function sellerVoucherUsage(
  db: Pick<Prisma.TransactionClient, 'sellerOrder'>, storeId: string, vouchers: readonly CappedVoucher[],
): Promise<Array<{ id: string; usedCount: number }>> {
  const capped = vouchers.filter(voucher => voucher.quantityLimit > 0);
  if (!capped.length) return [];
  const usage = await db.sellerOrder.groupBy({
    by: ['voucherCode'],
    where: { ...sellerVoucherUsesWhere(storeId), voucherCode: { in: capped.map(voucher => voucher.code) } },
    _count: { _all: true },
  });
  const byCode = new Map(usage.map(row => [row.voucherCode, row._count._all]));
  return capped.map(voucher => ({ id: voucher.id, usedCount: byCode.get(voucher.code) ?? 0 }));
}
