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
  // Images already stored as files no longer need the legacy database payload.
  const clearedExistingPaths = await prisma.product.updateMany({
    where: { imageData: { not: null }, imagePath: { not: null } },
    data: { imageData: null },
  });
  // Combo artwork is derived from component products and must never own a Base64 image.
  const clearedComboImages = await prisma.product.updateMany({
    where: { imageData: { not: null }, OR: [{ category: 'combo' }, { id: { startsWith: 'combo:' } }] },
    data: { imageData: null },
  });
  const remainingLegacyImages = await prisma.product.count({ where: { imageData: { not: null } } });
  const summary = { scanned: rows.length, migrated, skipped, clearedExistingPaths: clearedExistingPaths.count, clearedComboImages: clearedComboImages.count, remainingLegacyImages };
  process.stdout.write(JSON.stringify(summary) + '\\n');
  if (skipped > 0 || remainingLegacyImages > 0) {
    throw new Error('Legacy image migration incomplete. Resolve invalid or skipped Base64 images before deployment can be considered complete.');
  }
}

main().catch(error => {
  process.stderr.write(String(error) + '\n');
  process.exitCode = 1;
}).finally(async () => {
  await prisma.$disconnect();
});
