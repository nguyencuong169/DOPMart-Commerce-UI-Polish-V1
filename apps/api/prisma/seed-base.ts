import 'dotenv/config';
import { PrismaClient } from '@prisma/client';

const db = new PrismaClient();

// Canonical empty-store taxonomy. Product, stock, promotion and order data are
// deliberately not fabricated here; they are added through the real Admin flows.
const CATEGORIES = [
  { id: 'drinks', name: 'Đồ uống', sortOrder: 1 },
  { id: 'snacks', name: 'Snack', sortOrder: 2 },
  { id: 'noodles', name: 'Mì & Ăn liền', sortOrder: 3 },
  { id: 'candy', name: 'Bánh kẹo', sortOrder: 4 },
  { id: 'dry', name: 'Đồ khô', sortOrder: 5 },
  { id: 'combo', name: 'Combo', sortOrder: 6 },
  { id: 'sale', name: 'Ưu đãi', sortOrder: 7 },
] as const;

async function main() {
  await db.$transaction(async (tx) => {
    for (const category of CATEGORIES) {
      await tx.category.upsert({
        where: { id: category.id },
        create: category,
        update: {},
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
