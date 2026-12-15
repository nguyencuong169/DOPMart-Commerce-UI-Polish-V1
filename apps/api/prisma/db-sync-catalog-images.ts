import 'dotenv/config';
import { copyFile, lstat, mkdir, readFile, realpath, rename, unlink, writeFile } from 'node:fs/promises';
import { createHash, randomUUID } from 'node:crypto';
import { constants } from 'node:fs';
import { dirname, resolve, sep } from 'node:path';
import { Client } from 'pg';

const upgrades = [
  '20261215_th_true_milk_180_box_webp.sql',
  '20261215_red_bull_single_can_webp.sql',
  '20261215_th_true_milk_110_box_webp.sql',
  '20261215_v43_api_packshots.sql',
  '20261215_short_catalog_names.sql',
  '20261215_unit_packshots_webp.sql',
];

// realpath comparisons use the volume's real root, including on Windows.
async function ensureLocalDirectory(root: string, folder: string) {
  if (!folder.startsWith(root + sep)) throw new Error('Invalid image destination');
  let current=root;
  for (const part of folder.slice(root.length+1).split(sep)) {
    current=resolve(current,part);
    try { await mkdir(current); } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
    }
    const stat=await lstat(current);
    if (!stat.isDirectory() || stat.isSymbolicLink()) throw new Error('Image destination must be a real directory: ' + current);
  }
}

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
  const assets = await Promise.all(files.map(async file => {
    const relative = file.slice('uploads/products/'.length);
    const source = resolve(sourceRoot, relative);
    const data = await readFile(source);
    if (data.length < 30 || data.toString('ascii', 0, 4) !== 'RIFF' ||
        data.toString('ascii', 8, 12) !== 'WEBP' || data.readUInt32LE(4) + 8 !== data.length) {
      throw new Error(`Invalid WebP: ${file}`);
    }
    return { relative, source, data };
  }));

  const db = new Client({ connectionString: process.env.DATABASE_URL });
  await db.connect();
  let copied=0, replaced=0;
  try {
    await db.query('BEGIN');
    await db.query("SET LOCAL lock_timeout TO '5s'");
    await db.query('SELECT pg_advisory_xact_lock(742019, 21)');
    const root = await mkdir(volumeRoot, { recursive: true }).then(() => realpath(volumeRoot));
    const realSource = await realpath(sourceRoot);
    const publicDirs = [root,realSource,resolve(process.env.CATEGORY_IMAGES_ROOT || 'uploads/categories'),resolve('uploads/content')];
    for (const dir of publicDirs.slice(2)) {
      const actual = await realpath(dir).catch(() => dir);
      if (actual !== dir) publicDirs.push(actual);
    }
    const inPublicDir = (path:string) => publicDirs.some(dir=>path===dir||path.startsWith(dir+sep));
    if (root !== realSource) {
      for (const {relative,source,data} of assets) {
        const dest = resolve(root, relative);
        await ensureLocalDirectory(root, dirname(dest));
        let existing: Buffer | undefined;
        try {
          const target = await lstat(dest);
          if (!target.isFile() || target.isSymbolicLink()) throw new Error(`Not a regular API image: ${relative}`);
          existing = await readFile(dest);
        } catch (error) {
          if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
        }
        if (existing?.equals(data)) continue;
        if (!existing) {
          await copyFile(source, dest, constants.COPYFILE_EXCL);
          copied++;
        } else {
          // Overwrite only the release-managed seed filenames, never UUID
          // uploads. Store the old bytes outside both served image roots.
          const backupDir = resolve(process.env.PRODUCT_IMAGE_BACKUPS_ROOT || root + '.backups');
          if (inPublicDir(backupDir))
            throw new Error('PRODUCT_IMAGE_BACKUPS_ROOT must be outside public image directories');
          await mkdir(backupDir, { recursive: true, mode: 0o700 });
          const backupRoot = await realpath(backupDir);
          if (inPublicDir(backupRoot))
            throw new Error('Backup directory resolves inside public image directories');
          const digest = createHash('sha256').update(existing).digest('hex');
          const backup = resolve(backupRoot, digest, relative);
          await ensureLocalDirectory(backupRoot, dirname(backup));
          try { await writeFile(backup, existing, { flag: 'wx', mode: 0o600 }); }
          catch (error) {
            if ((error as NodeJS.ErrnoException).code !== 'EEXIST' ||
                !(await lstat(backup)).isFile() || !(await readFile(backup)).equals(existing)) throw error;
          }
          const temp = resolve(dirname(dest), '.dop-' + randomUUID() + '.tmp');
          try {
            await writeFile(temp, data, { flag: 'wx' });
            await rename(temp, dest);
          } finally { await unlink(temp).catch(() => undefined); }
          replaced++;
        }
      }
    }
    for (const update of sql) await db.query(update);
    await db.query('COMMIT');
  } catch (error) {
    await db.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally {
    await db.end();
  }
  console.log(`DOP Mart: ${files.length} WebP assets verified, ${copied} copied, ${replaced} replaced with backups. Catalog paths synced; no reset.`);
}

sync().catch(error => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
