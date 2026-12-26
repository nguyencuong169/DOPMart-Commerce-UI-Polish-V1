import { createHash } from 'node:crypto';
import {
  constants,
  copyFileSync,
  createReadStream,
  existsSync,
  lstatSync,
  mkdirSync,
  realpathSync,
} from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import type { Client } from 'pg';
import { categoryRoot, classifiedRoot, productRoots } from '../src/media-roots';

export async function digest(file: string) {
  if (!lstatSync(file).isFile()) throw new Error('Không phải file thường: ' + file);
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(file)) hash.update(chunk);
  return hash.digest('hex');
}

// Only copy live references. Do not export deleted classifieds, caches or arbitrary files.
export async function mediaPaths(db: Client): Promise<string[]> {
  const { rows } = await db.query(`SELECT "imagePath" AS path FROM public."Product"
    UNION SELECT "imagePath" FROM public."ProductUnit"
    UNION SELECT icon FROM public."Category"
    UNION SELECT "logoPath" FROM public."PartnerStore"
    UNION SELECT i.path FROM public."ClassifiedImage" i
      JOIN public."ClassifiedPost" p ON p.id=i."postId"
      WHERE i."deletedAt" IS NULL AND p."deletedAt" IS NULL`);
  const paths = rows.map((r) => r.path as string).filter((p) => p && /^\/?uploads\//.test(p));
  return [...new Set(paths.map((p) => p.replace(/^\/?uploads\//, '')))].sort();
}

function checkedFile(root: string, path: string) {
  const file = resolve(root, path);
  if (realpathSync(file) !== resolve(realpathSync(root), path) || !lstatSync(file).isFile())
    throw new Error('Đường dẫn ảnh không an toàn: ' + path);
  return file;
}

export async function mediaHashes(paths: string[], options: { source?: string; copyTo?: string } = {}) {
  const roots: Record<string, string[]> = {
    products: productRoots().readRoots,
    categories: [categoryRoot()],
    classifieds: [classifiedRoot()],
  };
  const hashes: Record<string, string> = {};
  for (const path of paths) {
    if (
      !/^(products|categories|classifieds)\/(?:[\w&.-]+\/)*[\w&.-]+\.(?:png|webp|jpe?g)$/i.test(path) ||
      path.split('/').some((part) => part.startsWith('.'))
    )
      throw new Error('Tên ảnh không hợp lệ: ' + path);
    const [kind, ...rest] = path.split('/');
    const filename = rest.join('/');
    const root = options.source || roots[kind]?.find((dir) => existsSync(join(dir, filename)));
    if (!root) throw new Error('Thiếu ảnh: ' + path);
    const source = checkedFile(root, options.source ? path : filename);
    hashes[path] = await digest(source);
    if (options.copyTo) {
      const dest = join(options.copyTo, path);
      mkdirSync(dirname(dest), { recursive: true, mode: 0o700 });
      copyFileSync(source, dest, constants.COPYFILE_EXCL);
    }
  }
  return hashes;
}

export async function verifyMedia(expected: Record<string, string>, source?: string) {
  const actual = await mediaHashes(Object.keys(expected), { source });
  const changed = Object.keys(expected).filter((path) => actual[path] !== expected[path]);
  if (changed.length) throw new Error('Ảnh sai SHA-256: ' + changed.join(', '));
}
