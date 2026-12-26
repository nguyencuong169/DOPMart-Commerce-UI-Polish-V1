import { ConflictException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
export async function releaseReservedInventory(tx: Prisma.TransactionClient, items: { productId: string; quantity: number; unitMultiplier?: number | null }[]) {
  const quantities = new Map<string, number>();
  for (const item of items) {
    const baseQty = item.quantity * (item.unitMultiplier ?? 1);
    quantities.set(item.productId, (quantities.get(item.productId) ?? 0) + baseQty);
  }
  for (const [productId, quantity] of quantities) {
    const current = await tx.inventory.findUnique({ where: { productId } });
    if (!current || current.reservedQuantity < quantity)
      throw new ConflictException("Cannot release reserved stock");
    const changed = await tx.inventory.updateMany({
      where: { productId, quantity: current.quantity, reservedQuantity: current.reservedQuantity },
      data: { reservedQuantity: { decrement: quantity } },
    });
    if (changed.count !== 1) throw new ConflictException("Inventory changed; retry");
  }
}

export async function restoreOrderComboQuota(tx:Prisma.TransactionClient,combos:{comboId:string;quantity:number}[]) {
  for(const combo of combos) {
    const restored=await tx.combo.updateMany({
      where:{id:combo.comboId,quantitySold:{gte:combo.quantity}},
      data:{quantitySold:{decrement:combo.quantity}},
    });
    if(restored.count!==1)throw new ConflictException('Cannot restore combo quota');
  }
}
