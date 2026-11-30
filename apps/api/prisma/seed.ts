import { PrismaClient } from '@prisma/client';
import { CATEGORIES, PRODUCTS } from './mockData';
const db = new PrismaClient();
async function seed() {
  await db.$transaction(async tx => {
    for (const c of CATEGORIES) await tx.category.upsert({where:{id:c.id},create:c,update:{}});
    for (const p of PRODUCTS) {
      await tx.product.upsert({where:{id:p.id},create:p,update:{}});
      await tx.inventory.upsert({where:{productId:p.id},create:{productId:p.id,quantity:45},update:{}});
    }
  });
}
seed().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>db.$disconnect());
