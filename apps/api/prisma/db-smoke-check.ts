import 'dotenv/config';
import { PrismaClient } from '@prisma/client';

const db = new PrismaClient();

async function main(): Promise<void> {
  await db.$connect();

  // Read every model through the generated Prisma Client. take: 0 validates
  // the mapped table/columns without requiring demo catalog rows.
  await Promise.all([
    db.category.findMany({ take: 0 }),
    db.product.findMany({ take: 0, include: { inventory: true } }),
    db.inventory.findMany({ take: 0 }),
    db.customer.findMany({ take: 0 }),
    db.staff.findMany({ take: 0 }),
    db.order.findMany({ take: 0, include: { items: true, combos: true } }),
    db.orderItem.findMany({ take: 0 }),
    db.promotion.findMany({ take: 0 }),
    db.combo.findMany({
      take: 0,
      include: { items: { include: { product: { include: { inventory: true } } } } },
    }),
    db.comboItem.findMany({ take: 0 }),
    db.staffSession.findMany({ take: 0, include: { staff: true } }),
    db.auditLog.findMany({ take: 0 }),
    db.stockReceipt.findMany({ take: 0, include: { items: true } }),
    db.stockReceiptItem.findMany({ take: 0 }),
    db.stockMovement.findMany({ take: 0 }),
    db.customerSession.findMany({ take: 0 }),
    db.cartItem.findMany({ take: 0 }),
    db.customerAddress.findMany({ take: 0 }),
    db.wishlistItem.findMany({ take: 0 }),
    db.banner.findMany({ take: 0 }),
    db.orderCombo.findMany({ take: 0 }),
    db.groupOrder.findMany({ take: 0, include: { members: true, items: true } }),
    db.groupOrderMember.findMany({ take: 0 }),
    db.groupOrderItem.findMany({ take: 0 }),
  ]);

  console.log('Prisma database contract OK: all 24 models and combo relations are queryable.');
}

main()
  .catch(error => {
    console.error('Prisma database contract failed:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await db.$disconnect();
  });
