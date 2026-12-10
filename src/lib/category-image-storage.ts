import { createHash, randomUUID } from 'node:crypto';
import { lstat, mkdir, realpath, rename, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { Request } from 'express';

const MAX_BYTES = 5 * 1024 * 1024;
const MAX_MULTIPART_BYTES = MAX_BYTES + 64 * 1024;
const UPLOADED_CATEGORY_IMAGE_RE = /^uploads\/categories\/[a-f0-9]{32}\/[a-f0-9-]+\.(?:jpg|png|webp)$/i;

export class InvalidImageError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InvalidImageError';
  }
}

export function detectImageExtension(buffer: Buffer): 'jpg' | 'png' | 'webp' {
  if (
    buffer.length >= 4 &&
    buffer[0] === 0xff &&
    buffer[1] === 0xd8 &&
    buffer[2] === 0xff &&
    buffer[buffer.length - 2] === 0xff &&
    buffer[buffer.length - 1] === 0xd9
  ) {
    return 'jpg';
  }
  if (
    buffer.length >= 45 &&
    buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) &&
    buffer.readUInt32BE(8) === 13 &&
    buffer.toString('ascii', 12, 16) === 'IHDR' &&
    buffer.readUInt32BE(16) > 0 &&
    buffer.readUInt32BE(16) <= 10000 &&
    buffer.readUInt32BE(20) > 0 &&
    buffer.readUInt32BE(20) <= 10000 &&
    buffer.toString('ascii', buffer.length - 8, buffer.length - 4) === 'IEND'
  ) {
    return 'png';
  }
  if (
    buffer.length >= 30 &&
    buffer.toString('ascii', 0, 4) === 'RIFF' &&
    buffer.toString('ascii', 8, 12) === 'WEBP' &&
    buffer.readUInt32LE(4) + 8 === buffer.length &&
    ['VP8 ', 'VP8L', 'VP8X'].includes(buffer.toString('ascii', 12, 16))
  ) {
    return 'webp';
  }
  throw new InvalidImageError('Only valid JPEG, PNG or WebP images are supported');
}

export function extractMultipartFile(rawBody: Buffer, contentType: string, fieldName = 'file'): Buffer | null {
  const match = /boundary=(?:"([^"]+)"|([^;\s]+))/i.exec(contentType);
  if (!match) return null;
  const boundary = match[1] || match[2];
  const delimiter = Buffer.from(`--${boundary}`);
  const headerSep = Buffer.from('\r\n\r\n');

  let pos = rawBody.indexOf(delimiter);
  while (pos !== -1) {
    const start = pos + delimiter.length;
    if (rawBody.subarray(start, start + 2).equals(Buffer.from('--'))) break;
    const partStart = rawBody.subarray(start, start + 2).equals(Buffer.from('\r\n')) ? start + 2 : start;
    const nextPos = rawBody.indexOf(delimiter, partStart);
    if (nextPos === -1) break;

    const part = rawBody.subarray(partStart, nextPos);
    const sepIdx = part.indexOf(headerSep);
    if (sepIdx !== -1) {
      const headers = part.subarray(0, sepIdx).toString('utf8');
      const dispRe = new RegExp(`name="${fieldName}"`, 'i');
      if (dispRe.test(headers)) {
        let contentEnd = part.length;
        if (contentEnd >= 2 && part[contentEnd - 2] === 0x0d && part[contentEnd - 1] === 0x0a) {
          contentEnd -= 2;
        }
        return part.subarray(sepIdx + headerSep.length, contentEnd);
      }
    }
    pos = nextPos;
  }
  return null;
}

export function readMultipartFile(req: Request, fieldName = 'file'): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const contentType = String(req.headers['content-type'] || '');
    if (!contentType.toLowerCase().includes('multipart/form-data')) {
      reject(new InvalidImageError('Expected multipart/form-data upload'));
      return;
    }
    const chunks: Buffer[] = [];
    let total = 0;
    req.on('data', (chunk: Buffer) => {
      total += chunk.length;
      if (total > MAX_MULTIPART_BYTES) {
        reject(new InvalidImageError('Image exceeds maximum 5 MB size'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      const file = extractMultipartFile(Buffer.concat(chunks), contentType, fieldName);
      if (!file || file.length === 0) {
        reject(new InvalidImageError('Image file is required'));
        return;
      }
      if (file.length > MAX_BYTES) {
        reject(new InvalidImageError('Image must be between 1 byte and 5 MB'));
        return;
      }
      resolve(file);
    });
    req.on('error', (err) => reject(err));
  });
}

export class ExpressCategoryImageStorage {
  readonly root: string;

  constructor(rootDir?: string) {
    this.root = path.resolve(rootDir || process.env.CATEGORY_IMAGES_ROOT || 'apps/api/uploads/categories');
  }

  async save(categoryId: string, buffer: Buffer): Promise<string> {
    if (typeof categoryId !== 'string' || !categoryId.trim() || categoryId.length > 200) {
      throw new InvalidImageError('Invalid category id');
    }
    if (!Buffer.isBuffer(buffer) || buffer.length === 0 || buffer.length > MAX_BYTES) {
      throw new InvalidImageError('Image must be between 1 byte and 5 MB');
    }
    const extension = detectImageExtension(buffer);
    const folderKey = createHash('sha256').update(categoryId).digest('hex').slice(0, 32);
    await mkdir(this.root, { recursive: true });
    const rootReal = await realpath(this.root);
    const folder = path.resolve(rootReal, folderKey);
    await mkdir(folder, { recursive: true });
    const folderInfo = await lstat(folder);
    const folderReal = await realpath(folder);
    if (folderInfo.isSymbolicLink() || !folderInfo.isDirectory() || !folderReal.startsWith(rootReal + path.sep)) {
      throw new InvalidImageError('Invalid image storage directory');
    }
    const filename = `${randomUUID()}.${extension}`;
    const destination = path.resolve(folderReal, filename);
    const temporary = `${destination}.tmp`;
    try {
      await writeFile(temporary, buffer, { flag: 'wx' });
      await rename(temporary, destination);
    } catch (error) {
      await unlink(temporary).catch(() => {});
      throw error;
    }
    return `uploads/categories/${folderKey}/${filename}`;
  }

  async removeUploaded(iconPath?: string | null): Promise<void> {
    if (!iconPath || iconPath.includes('\\')) return;
    const normalized = iconPath.startsWith('/uploads/categories/') ? iconPath.slice(1) : iconPath;
    if (!UPLOADED_CATEGORY_IMAGE_RE.test(normalized)) return;
    const relative = normalized.slice('uploads/categories/'.length);
    const target = path.resolve(this.root, relative);
    if (!target.startsWith(this.root + path.sep)) return;
    try {
      const rootReal = await realpath(this.root);
      const info = await lstat(target);
      const targetReal = await realpath(target);
      if (info.isSymbolicLink() || !info.isFile() || !targetReal.startsWith(rootReal + path.sep)) return;
      await unlink(target);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    }
  }
}
