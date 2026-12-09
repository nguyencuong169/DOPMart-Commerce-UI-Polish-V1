import 'dotenv/config';
import { PrismaClient } from '@prisma/client';

const db = new PrismaClient();

// Canonical empty-store taxonomy. Product, stock, promotion and order data are
// deliberately not fabricated here; they are added through the real Admin flows.
const CATEGORIES = [
  { id: 'drinks', name: 'Đồ uống', icon: 'uploads/categories/drinks.webp', sortOrder: 1 },
  { id: 'snacks', name: 'Snack', icon: 'uploads/categories/snacks.webp', sortOrder: 2 },
  { id: 'noodles', name: 'Mì & Ăn liền', icon: 'uploads/categories/noodles.webp', sortOrder: 3 },
  { id: 'candy', name: 'Bánh kẹo', icon: 'uploads/categories/candy.webp', sortOrder: 4 },
  { id: 'dry', name: 'Đồ khô', icon: 'uploads/categories/dry.webp', sortOrder: 5 },
  { id: 'combo', name: 'Combo', icon: 'uploads/categories/combo.webp', sortOrder: 6 },
  { id: 'sale', name: 'Ưu đãi', icon: 'uploads/categories/sale.webp', sortOrder: 7 },
] as const;

async function main() {
  await db.$transaction(async (tx) => {
    for (const category of CATEGORIES) {
      await tx.category.upsert({
        where: { id: category.id },
        create: category,
        update: {},
      });
      await tx.category.updateMany({
        where: { id: category.id, icon: '' },
        data: { icon: category.icon },
      });
    }
  });

  const [categories, products, inventory, staff, customers] = await Promise.all([
    db.category.count(),
    db.product.count(),
    db.inventory.count(),
    db.staff.count(),
    db.customer.count(),
  ]);

  console.log('Base database seed complete.');
  console.log(JSON.stringify({ categories, products, inventory, staff, customers }, null, 2));
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
