import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { ProductImageStorage } from '../src/product-image-storage';

const prisma = new PrismaClient();
const storage = new ProductImageStorage();

function normalizeLegacyImagePath(value: string): string {
  const relative = value.startsWith('/') ? value.slice(1) : value;
  if (relative.startsWith('uploads/products/')) return relative;
  try {
    const parsed = new URL(value);
    if (parsed.pathname.startsWith('/uploads/products/')) return parsed.pathname.slice(1);
  } catch { /* Keep unknown legacy formats unchanged so verification fails safely. */ }
  return value;
}

async function main() {
  const rows = await prisma.product.findMany({
    where: { imageData: { not: null }, category: { not: 'combo' }, NOT: { id: { startsWith: 'combo:' } } },
    select: { id: true, imageData: true, imagePath: true },
    orderBy: { id: 'asc' },
  });
  let migrated = 0;
  let verifiedExisting = 0;
  let skipped = 0;

  for (const row of rows) {
    // Never discard a legacy payload merely because imagePath is populated:
    // verify the actual file first, and repair missing files from the legacy data.
    const existingPath = row.imagePath ? normalizeLegacyImagePath(row.imagePath) : null;
    if (existingPath && await storage.exists(existingPath)) {
      const cleared = await prisma.product.updateMany({
        where: { id: row.id, imagePath: row.imagePath, imageData: row.imageData },
        data: { imagePath: existingPath, imageData: null },
      });
      if (cleared.count === 1) verifiedExisting++;
      else skipped++;
      continue;
    }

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
        where: { id: row.id, imagePath: row.imagePath, imageData: row.imageData },
        data: { imagePath: path, imageData: null },
      });
      if (result.count !== 1) {
        await storage.remove(path);
        skipped++;
        continue;
      }
      migrated++;
      if (row.imagePath && row.imagePath !== path) {
        const references = await prisma.product.count({ where: { imagePath: row.imagePath } });
        if (!references) await storage.remove(row.imagePath);
      }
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

  // Combo artwork is derived from component Products and must never own image data.
  const combos = await prisma.product.findMany({
    where: {
      OR: [{ category: 'combo' }, { id: { startsWith: 'combo:' } }],
      AND: [{ OR: [{ imageData: { not: null } }, { imagePath: { not: null } }] }],
    },
    select: { id: true, imageData: true, imagePath: true },
  });
  let clearedComboImages = 0;
  for (const combo of combos) {
    const result = await prisma.product.updateMany({
      where: { id: combo.id, imageData: combo.imageData, imagePath: combo.imagePath },
      data: { imageData: null, imagePath: null },
    });
    if (result.count === 1) {
      clearedComboImages++;
      if (combo.imagePath && !(await prisma.product.count({ where: { imagePath: combo.imagePath } }))) {
        await storage.remove(combo.imagePath);
      }
    } else skipped++;
  }

  const remainingLegacyImages = await prisma.product.count({ where: { imageData: { not: null } } });
  const comboImagePaths = await prisma.product.count({
    where: { OR: [{ category: 'combo' }, { id: { startsWith: 'combo:' } }], imagePath: { not: null } },
  });
  const productsWithPaths = await prisma.product.findMany({
    where: { imagePath: { not: null }, category: { not: 'combo' }, NOT: { id: { startsWith: 'combo:' } } },
    select: { id: true, imagePath: true },
  });
  let missingImageFiles = 0;
  for (const product of productsWithPaths) {
    let imagePath = product.imagePath;
    const normalized = normalizeLegacyImagePath(imagePath);
    if (normalized !== imagePath && await storage.exists(normalized)) {
      const changed = await prisma.product.updateMany({
        where: { id: product.id, imagePath },
        data: { imagePath: normalized },
      });
      if (changed.count === 1) imagePath = normalized;
    }
    if (imagePath.startsWith('/') || !(await storage.exists(imagePath))) {
      missingImageFiles++;
      process.stderr.write('MISSING image file: ' + product.id + ' -> ' + imagePath + '\n');
    }
  }
  const summary = { scanned: rows.length, migrated, verifiedExisting, clearedComboImages, skipped, remainingLegacyImages, comboImagePaths, missingImageFiles };
  process.stdout.write(JSON.stringify(summary) + '\n');
  if (remainingLegacyImages > 0 || skipped > 0 || comboImagePaths > 0 || missingImageFiles > 0) {
    throw new Error('Legacy image migration incomplete. Resolve invalid, skipped, missing files, combo-owned paths, or remaining Base64 images before deployment can be considered complete.');
  }
}

main().catch(error => {
  process.stderr.write(String(error) + '\n');
  process.exitCode = 1;
}).finally(async () => {
  await prisma.$disconnect();
});
