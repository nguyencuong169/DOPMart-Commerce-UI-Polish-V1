import 'dotenv/config';
import { applyDatabaseProfile } from '../src/database-profile';
import { PrismaClient } from '@prisma/client';

applyDatabaseProfile();
const db = new PrismaClient();

async function main(): Promise<void> {
  await db.$connect();

  // Exercise catalog columns and units even when no products have been seeded.
  await Promise.all([
    db.storefrontSettings.findMany({ take: 1 }),
    db.category.findMany({ take: 1 }),
    db.partnerStore.findMany({ take: 1 }),
    db.partnerVoucher.findMany({ take: 1 }),
    db.sellerOrder.findMany({ take: 1 }),
    db.product.findMany({ take: 1, include: { inventory: true, units: true, partnerStore: true } }),
    db.productUnit.findMany({ take: 1 }),
    db.inventory.findMany({ take: 1 }),
    db.customer.findMany({ take: 1 }),
    db.staff.findMany({ take: 1 }),
    db.order.findMany({ take: 1, include: { items: true, combos: true } }),
    db.orderItem.findMany({ take: 1 }),
    db.promotion.findMany({ take: 1 }),
    db.savedVoucher.findMany({ take: 1 }),
    db.prepaidPlan.findMany({ take: 1 }),
    db.prepaidPurchase.findMany({ take: 1 }),
    db.prepaidCard.findMany({ take: 1 }),
    db.prepaidEntry.findMany({ take: 1 }),
    db.combo.findMany({
      take: 1,
      include: { items: { include: { product: { include: { inventory: true } } } } },
    }),
    db.comboItem.findMany({ take: 1 }),
    db.customerNotification.findMany({ take: 1 }),
    db.customerNotificationPreference.findMany({ take: 1 }),
    db.announcementCampaign.findMany({ take: 1 }),
    db.staffNotification.findMany({ take: 1, include: { reads: true } }),
    db.staffNotificationRead.findMany({ take: 1 }),
    db.staffSession.findMany({ take: 1, include: { staff: true } }),
    db.auditLog.findMany({ take: 1 }),
    db.stockReceipt.findMany({ take: 1, include: { items: true } }),
    db.stockReceiptItem.findMany({ take: 1 }),
    db.orderCostAdjustment.findMany({ take: 1 }),
    db.stockMovement.findMany({ take: 1 }),
    db.customerSession.findMany({ take: 1 }),
    db.customerPasskey.findMany({ take: 1 }),
    db.customerAuthChallenge.findMany({ take: 1 }),
    db.cartItem.findMany({ take: 1 }),
    db.cartRebuy.findMany({ take: 1 }),
    db.customerAddress.findMany({ take: 1 }),
    db.wishlistItem.findMany({ take: 1 }),
    db.savedPartnerVoucher.findMany({take:1}),
    db.orderCombo.findMany({ take: 1 }),
    db.groupOrder.findMany({ take: 1, include: { members: true, items: true } }),
    db.groupOrderMember.findMany({ take: 1 }),
    db.groupOrderItem.findMany({ take: 1 }),
    db.classifiedPost.findMany({ take: 1 }),
    db.classifiedReport.findMany({ take: 1 }),
    db.classifiedLike.findMany({ take: 1 }),
    db.classifiedComment.findMany({ take: 1, include: { likes: true, replies: true } }),
    db.classifiedCommentLike.findMany({ take: 1 }),
    db.classifiedImage.findMany({ take: 1 }),
  ]);

  console.log('Prisma database contract OK: all 49 models are queryable.');
}

main()
  .catch(error => {
    console.error('Prisma database contract failed:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await db.$disconnect();
  });
