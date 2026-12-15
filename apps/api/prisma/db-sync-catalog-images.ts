import 'dotenv/config';
import { copyFile, mkdir, readFile } from 'node:fs/promises';
import { constants } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { Client } from 'pg';

const upgrades = [
  '20261215_th_true_milk_180_box_webp.sql',
  '20261215_red_bull_single_can_webp.sql',
  '20261215_th_true_milk_110_box_webp.sql',
  '20261215_v43_api_packshots.sql',
  '20261215_short_catalog_names.sql',
  '20261215_unit_packshots_webp.sql',
];

async function sync() {
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required in apps/api/.env');
  const sourceRoot = resolve('uploads/products');
  const volumeRoot = resolve(process.env.PRODUCT_IMAGES_ROOT || sourceRoot);
  const sql = await Promise.all(upgrades.map(async file => {
    const text = await readFile(resolve('prisma/updates', file), 'utf8');
    // Run the versioned, standalone updates in one transaction without nesting.
    const match = /^\s*(?:--[^\n]*(?:\n|$)\s*)*BEGIN;([\s\S]*)COMMIT;\s*$/i.exec(text);
    if (!match) throw new Error(`Expected a transactional update in ${file}`);
    return match[1];
  }));
  const files = [...new Set(sql.join('\n').match(/(?<=')uploads\/products\/sku-\d+\/(?:studio-(?:product|cup|pack|carton)|box|can)\.webp(?=')/g))];
  if (files.length !== 21) throw new Error('Unexpected number of catalog WebP updates');
  for (const file of files) {
    const relative = file.slice('uploads/products/'.length);
    const source = resolve(sourceRoot, relative);
    const dest = resolve(volumeRoot, relative);
    const data = await readFile(source);
    if (data.length < 12 || data.toString('ascii', 0, 4) !== 'RIFF' ||
        data.toString('ascii', 8, 12) !== 'WEBP') throw new Error(`Invalid WebP: ${file}`);
    if (source !== dest) {
      await mkdir(dirname(dest), { recursive: true });
      try {
        await copyFile(source, dest, constants.COPYFILE_EXCL);
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
        if (!data.equals(await readFile(dest))) throw new Error(`Conflicting API image (not overwritten): ${file}`);
      }
    }
  }

  const db = new Client({ connectionString: process.env.DATABASE_URL });
  await db.connect();
  try {
    await db.query('BEGIN');
    await db.query("SET LOCAL lock_timeout TO '5s'");
    for (const update of sql) await db.query(update);
    await db.query('COMMIT');
  } catch (error) {
    await db.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally {
    await db.end();
  }
  console.log(`DOP Mart: ${files.length} WebP assets verified and catalog paths synced. No reseed.`);
}

sync().catch(error => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
