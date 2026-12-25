import { randomUUID, createHash } from 'node:crypto';
import { mkdir, writeFile, unlink, rename, lstat, realpath, readFile } from 'node:fs/promises';
import { dirname, resolve, sep } from 'node:path';
import { BadRequestException } from '@nestjs/common';

const MAX_BYTES = 5 * 1024 * 1024;

function detectImage(buffer: Buffer): { extension: string } {
  if (buffer.length >= 4 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff &&
      buffer[buffer.length - 2] === 0xff && buffer[buffer.length - 1] === 0xd9)
    return { extension: 'jpg' };
  if (buffer.length >= 45 &&
      buffer.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10])) &&
      buffer.readUInt32BE(8) === 13 && buffer.toString('ascii', 12, 16) === 'IHDR' &&
      buffer.readUInt32BE(16) > 0 && buffer.readUInt32BE(16) <= 10000 &&
      buffer.readUInt32BE(20) > 0 && buffer.readUInt32BE(20) <= 10000 &&
      buffer.toString('ascii', buffer.length - 8, buffer.length - 4) === 'IEND')
    return { extension: 'png' };
  if (buffer.length >= 30 && buffer.toString('ascii', 0, 4) === 'RIFF' &&
      buffer.toString('ascii', 8, 12) === 'WEBP' && buffer.readUInt32LE(4) + 8 === buffer.length &&
      ['VP8 ', 'VP8L', 'VP8X'].includes(buffer.toString('ascii', 12, 16)))
    return { extension: 'webp' };
  throw new BadRequestException('Only valid JPEG, PNG or WebP images are supported');
}

export class ProductImageStorage {
  readonly root: string;
  readonly bundledRoot: string;
  readonly readRoots: readonly string[];

  constructor(configuredRoot = process.env.PRODUCT_IMAGES_ROOT, bundledRoot = resolve('uploads/products')) {
    this.bundledRoot = resolve(bundledRoot);
    const configured = resolve(configuredRoot?.trim() || this.bundledRoot);
    // Preserve the old public URL and previously stored files, but never write
    // new uploads into the tracked seed/studio artwork directory.
    this.root = configured === this.bundledRoot
      ? resolve(dirname(this.bundledRoot), 'runtime-products')
      : configured;
    this.readRoots = [...new Set([this.root, this.bundledRoot])];
  }

  async save(productId: string, buffer: Buffer): Promise<string> {
    if (typeof productId !== 'string' || !productId.trim() || productId.length > 200) throw new BadRequestException('Invalid product id');
    if (!Buffer.isBuffer(buffer) || buffer.length === 0 || buffer.length > MAX_BYTES)
      throw new BadRequestException('Image must be between 1 byte and 5 MB');
    const image = detectImage(buffer);
    const folderKey = createHash('sha256').update(productId).digest('hex').slice(0, 32);
    if (this.root.startsWith(this.bundledRoot + sep))
      throw new BadRequestException('Configure a writable product image directory outside bundled artwork');
    await mkdir(this.root, { recursive: true });
    const rootReal = await realpath(this.root);
    const bundledReal = await realpath(this.bundledRoot).catch(() => this.bundledRoot);
    if (rootReal === bundledReal || rootReal.startsWith(bundledReal + sep))
      throw new BadRequestException('Configure a writable product image directory outside bundled artwork');
    const folder = resolve(rootReal, folderKey);
    await mkdir(folder, { recursive: true });
    const folderInfo = await lstat(folder);
    const folderReal = await realpath(folder);
    if (folderInfo.isSymbolicLink() || !folderInfo.isDirectory() || !folderReal.startsWith(rootReal + sep))
      throw new BadRequestException('Invalid image storage directory');
    const filename = randomUUID() + '.' + image.extension;
    const destination = resolve(folderReal, filename);
    const temporary = destination + '.tmp';
    try {
      await writeFile(temporary, buffer, { flag: 'wx' });
      await rename(temporary, destination);
    } catch (error) {
      await unlink(temporary).catch(() => {});
      throw error;
    }
    return 'uploads/products/' + folderKey + '/' + filename;
  }

  private async safeFile(path?: string | null, root = this.root): Promise<string | null> {
    if (!path || path.includes('\\')) return null;
    const normalized = path.startsWith('/uploads/products/') ? path.slice(1) : path;
    if (!normalized.startsWith('uploads/products/')) return null;
    const relative = normalized.slice('uploads/products/'.length);
    if (relative.split('/').some(part => !part || part === '.' || part === '..')) return null;
    const target = resolve(root, relative);
    if (!target.startsWith(root + sep)) return null;
    try {
      const rootReal = await realpath(root);
      const info = await lstat(target);
      const targetReal = await realpath(target);
      if (info.isSymbolicLink() || !info.isFile() || !targetReal.startsWith(rootReal + sep)) return null;
      return target;
    } catch { return null; }
  }

  async exists(path?: string | null): Promise<boolean> {
    for (const root of this.readRoots) {
      const target = await this.safeFile(path, root);
      if (!target) continue;
      try {
        detectImage(await readFile(target));
        return true;
      } catch {
        // A damaged file in the writable root shadows the legacy file in HTTP.
        return false;
      }
    }
    return false;
  }

  async remove(path?: string | null): Promise<void> {
    const rootReal = await realpath(this.root).catch(() => null);
    const bundledReal = await realpath(this.bundledRoot).catch(() => this.bundledRoot);
    if (!rootReal || rootReal === bundledReal || rootReal.startsWith(bundledReal + sep)) return;
    const target = await this.safeFile(path);
    if (!target) return;
    await unlink(target).catch(error => {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    });
  }
}
