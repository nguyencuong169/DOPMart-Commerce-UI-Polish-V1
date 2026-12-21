import { randomUUID, createHash } from 'node:crypto';
import { mkdir, writeFile, unlink, rename, lstat, realpath, readFile } from 'node:fs/promises';
import { resolve, sep } from 'node:path';
import { BadRequestException } from '@nestjs/common';

const MAX_BYTES = 5 * 1024 * 1024;
const UPLOADED_CATEGORY_IMAGE_RE = /^uploads\/categories\/[a-f0-9]{32}\/[a-f0-9-]+\.(?:jpg|png|webp)$/i;

export function detectImage(buffer: Buffer): { extension: string } {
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

export class CategoryImageStorage {
  readonly root = resolve(process.env.CATEGORY_IMAGES_ROOT || 'uploads/categories');

  async save(categoryId: string, buffer: Buffer): Promise<string> {
    if (typeof categoryId !== 'string' || !categoryId.trim() || categoryId.length > 200)
      throw new BadRequestException('Invalid category id');
    if (!Buffer.isBuffer(buffer) || buffer.length === 0 || buffer.length > MAX_BYTES)
      throw new BadRequestException('Image must be between 1 byte and 5 MB');
    const image = detectImage(buffer);
    const folderKey = createHash('sha256').update(categoryId).digest('hex').slice(0, 32);
    await mkdir(this.root, { recursive: true });
    const rootReal = await realpath(this.root);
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
    return 'uploads/categories/' + folderKey + '/' + filename;
  }

  private async safeFile(path?: string | null): Promise<string | null> {
    if (!path || path.includes('\\')) return null;
    const normalized = path.startsWith('/uploads/categories/') ? path.slice(1) : path;
    if (!normalized.startsWith('uploads/categories/')) return null;
    const relative = normalized.slice('uploads/categories/'.length);
    const target = resolve(this.root, relative);
    if (!target.startsWith(this.root + sep)) return null;
    try {
      const rootReal = await realpath(this.root);
      const info = await lstat(target);
      const targetReal = await realpath(target);
      if (info.isSymbolicLink() || !info.isFile() || !targetReal.startsWith(rootReal + sep)) return null;
      return target;
    } catch { return null; }
  }

  async exists(path?: string | null): Promise<boolean> {
    const target = await this.safeFile(path);
    if (!target) return false;
    try {
      detectImage(await readFile(target));
      return true;
    } catch {
      return false;
    }
  }

  uploadedPath(path?: string | null): string | null {
    const relative = path?.trim().replace(/^\//, '');
    if (!relative?.startsWith('uploads/categories/')) return null;
    let normalized: string;
    try {
      // Treat cache-query and URL-encoded aliases as references to the same file.
      normalized = decodeURIComponent(relative.split(/[?#]/, 1)[0]).replace(/\/{2,}/g, '/');
    } catch {
      return null;
    }
    // Canonical seed images (uploads/categories/<id>.webp) are not uploads.
    return UPLOADED_CATEGORY_IMAGE_RE.test(normalized) ? normalized : null;
  }

  async removeUploaded(path?: string | null): Promise<void> {
    const normalized = this.uploadedPath(path);
    if (!normalized) return;
    const target = await this.safeFile(normalized);
    if (!target) return;
    await unlink(target).catch(error => {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    });
  }
}
