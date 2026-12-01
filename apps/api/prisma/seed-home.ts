import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
const db = new PrismaClient();
async function run() {
  await db.banner.createMany({
    data: [
      { title: 'Giáng Sinh 2026', image: '/assets/banner-xmas.jpg', href: '/deals', active: true, sortOrder: 1 },
      { title: 'Tết Âm Lịch', image: '/assets/banner-tet.jpg', href: '/catalog', active: true, sortOrder: 2 },
      { title: 'Khuyến mãi tháng 12', image: '/assets/banner-promo.jpg', href: '/deals', active: true, sortOrder: 3 },
    ],
    skipDuplicates: true,
  });
  await db.promotion.createMany({
    data: [
      { code: 'FREESHIP', kind: 'shipping', value: 20000, minimum: 199000, active: true },
      { code: 'DOP10', kind: 'percent', value: 10, minimum: 299000, active: true },
      { code: 'COMBO30', kind: 'fixed', value: 15000, minimum: 100000, active: true },
    ],
    skipDuplicates: true,
  });
  console.log('Home seed complete: banners + promotions');
}
run().catch(e => { console.error(e); process.exitCode = 1 }).finally(() => db.$disconnect());
