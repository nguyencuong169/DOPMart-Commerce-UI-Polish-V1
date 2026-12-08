import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { ProductImageStorage } from '../src/product-image-storage';

const prisma = new PrismaClient();
const storage = new ProductImageStorage();

async function main() {
  const rows = await prisma.product.findMany({
    where: { imageData: { not: null }, imagePath: null, category: { not: 'combo' }, NOT: { id: { startsWith: 'combo:' } } },
    select: { id: true, imageData: true },
    orderBy: { id: 'asc' },
  });
  let migrated = 0;
  let skipped = 0;
  for (const row of rows) {
    const match = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(row.imageData || '');
    if (!match) {
      skipped++;
      process.stderr.write('SKIP invalid legacy image: ' + row.id + '\n');
      continue;
    }
    let path: string | undefined;
    try {
      const buffer = Buffer.from(match[2], 'base64');
      path = await storage.save(row.id, buffer);
      const result = await prisma.product.updateMany({
        where: { id: row.id, imagePath: null, imageData: row.imageData },
        data: { imagePath: path, imageData: null },
      });
      if (result.count !== 1) {
        await storage.remove(path);
        skipped++;
        continue;
      }
      migrated++;
    } catch (error) {
      if (path) {
        try {
          const attached = await prisma.product.count({ where: { id: row.id, imagePath: path } });
          if (!attached) await storage.remove(path);
        } catch { /* Keep the file if commit status cannot be confirmed. */ }
      }
      skipped++;
      process.stderr.write('SKIP failed legacy image: ' + row.id + ' — ' + String(error) + '\n');
    }
  }
  process.stdout.write(JSON.stringify({ scanned: rows.length, migrated, skipped }) + '\n');
}

main().catch(error => {
  process.stderr.write(String(error) + '\n');
  process.exitCode = 1;
}).finally(async () => {
  await prisma.$disconnect();
});
