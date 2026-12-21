import { randomUUID, createHash } from 'node:crypto';
import { mkdir, writeFile, unlink, rename, lstat, realpath, readFile } from 'node:fs/promises';
import { resolve, sep } from 'node:path';
import { BadRequestException } from '@nestjs/common';
import { detectImage } from './category-image-storage';

export const CLASSIFIED_IMAGE_MAX_BYTES = 5 * 1024 * 1024;
const STORED_RE = /^uploads\/classifieds\/[a-f0-9]{32}\/[a-f0-9-]{36}\.(?:jpg|png|webp)$/;
const TYPES: Record<string, string> = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };

/**
 * Photos on office board posts. Unlike product art they are never served as static files:
 * every read goes through the classifieds controller, which checks the post is still online.
 */
export class ClassifiedImageStorage {
  readonly root = resolve(process.env.CLASSIFIED_IMAGES_ROOT || 'uploads/classifieds');

  async save(postId: string, buffer: Buffer): Promise<string> {
    if (typeof postId !== 'string' || !postId.trim() || postId.length > 200) throw new BadRequestException('Invalid post id');
    if (!Buffer.isBuffer(buffer) || buffer.length === 0 || buffer.length > CLASSIFIED_IMAGE_MAX_BYTES)
      throw new BadRequestException('Image must be between 1 byte and 5 MB');
    const image = detectImage(buffer);
    const folderKey = createHash('sha256').update(postId).digest('hex').slice(0, 32);
    await mkdir(this.root, { recursive: true });
    const rootReal = await realpath(this.root);
    const folder = resolve(rootReal, folderKey);
    await mkdir(folder, { recursive: true });
    const info = await lstat(folder), folderReal = await realpath(folder);
    if (info.isSymbolicLink() || !info.isDirectory() || !folderReal.startsWith(rootReal + sep))
      throw new BadRequestException('Invalid image storage directory');
    const filename = randomUUID() + '.' + image.extension;
    const destination = resolve(folderReal, filename), temporary = destination + '.tmp';
    try {
      await writeFile(temporary, buffer, { flag: 'wx' });
      await rename(temporary, destination);
    } catch (error) {
      await unlink(temporary).catch(() => {});
      throw error;
    }
    return 'uploads/classifieds/' + folderKey + '/' + filename;
  }

  private async safeFile(path: string): Promise<string | null> {
    if (!STORED_RE.test(path)) return null;
    const target = resolve(this.root, path.slice('uploads/classifieds/'.length));
    if (!target.startsWith(this.root + sep)) return null;
    try {
      const rootReal = await realpath(this.root), info = await lstat(target), real = await realpath(target);
      return !info.isSymbolicLink() && info.isFile() && real.startsWith(rootReal + sep) ? target : null;
    } catch { return null; }
  }

  async read(path: string): Promise<{ buffer: Buffer; type: string } | null> {
    const target = await this.safeFile(path);
    if (!target) return null;
    try {
      const buffer = await readFile(target);
      return { buffer, type: TYPES[detectImage(buffer).extension]! };
    } catch { return null; }
  }

  async remove(path: string): Promise<void> {
    const target = await this.safeFile(path);
    if (target) await unlink(target).catch(error => { if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error; });
  }
}
