import { ConflictException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';

/** Admin handles DOP merchandise and legacy partner stock only. */
export const adminManagedStock = {
  OR: [{ partnerStoreId: null }, { partnerStore: { is: { ownerCustomerId: null } } }],
} satisfies Prisma.ProductWhereInput;

/** Reuse at nested mutation boundaries; do not rely on a filtered UI list. */
export async function requireAdminManagedStock(tx: Prisma.TransactionClient, productId: string) {
  const ownerBound = await tx.product.findFirst({
    where: { id: productId, partnerStore: { ownerCustomerId: { not: null } } },
    select: { id: true },
  });
  if (ownerBound) throw new ConflictException('Sản phẩm do chủ gian hàng tự vận hành. Không thay đổi từ kho DOP.');
}

export async function requireLegacyPartnerTarget(tx: Prisma.TransactionClient, id: string) {
  const shop = await tx.partnerStore.findUnique({ where: { id }, select: { status: true, ownerCustomerId: true } });
  if (!shop || (shop.status !== 'ACTIVE' && shop.status !== 'PAUSED') || shop.ownerCustomerId) {
    throw new ConflictException('Chỉ có thể gán SKU DOP cho gian hàng liên kết do DOP quản lý.');
  }
}
