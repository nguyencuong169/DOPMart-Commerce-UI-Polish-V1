import { randomUUID, createHash } from 'node:crypto';
import { mkdir, writeFile, unlink, rename, access } from 'node:fs/promises';
import { resolve, sep } from 'node:path';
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
  readonly root = resolve(process.env.PRODUCT_IMAGES_ROOT || 'uploads/products');

  async save(productId: string, buffer: Buffer): Promise<string> {
    if (typeof productId !== 'string' || !productId.trim() || productId.length > 200) throw new BadRequestException('Invalid product id');
    if (!Buffer.isBuffer(buffer) || buffer.length === 0 || buffer.length > MAX_BYTES)
      throw new BadRequestException('Image must be between 1 byte and 5 MB');
    const image = detectImage(buffer);
    const folderKey = createHash('sha256').update(productId).digest('hex').slice(0, 32);
    const folder = resolve(this.root, folderKey);
    const filename = randomUUID() + '.' + image.extension;
    const destination = resolve(folder, filename);
    if (!destination.startsWith(this.root + sep)) throw new BadRequestException('Invalid image path');
    await mkdir(folder, { recursive: true });
    const temporary = destination + '.tmp';
    try {
      await writeFile(temporary, buffer, { flag: 'wx' });
      await rename(temporary, destination);
    } catch (error) {
      await unlink(temporary).catch(() => {});
      throw error;
    }
    return '/uploads/products/' + folderKey + '/' + filename;
  }

  async exists(path?: string | null): Promise<boolean> {
    if (!path || !path.startsWith('/uploads/products/')) return false;
    const target = resolve(this.root, path.slice('/uploads/products/'.length));
    if (!target.startsWith(this.root + sep)) return false;
    try { await access(target); return true; } catch { return false; }
  }

  async remove(path?: string | null): Promise<void> {
    if (!path || !path.startsWith('/uploads/products/')) return;
    const relative = path.slice('/uploads/products/'.length);
    const target = resolve(this.root, relative);
    if (!target.startsWith(this.root + sep)) return;
    await unlink(target).catch(error => {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    });
  }
}
