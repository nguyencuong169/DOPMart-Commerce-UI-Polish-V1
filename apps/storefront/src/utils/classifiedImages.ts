// Photo handling for board posts: check a pick before upload and shrink big phone photos so they upload fast.
export const CLASSIFIED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export const CLASSIFIED_IMAGE_MAX = 4;
export const CLASSIFIED_IMAGE_BYTES = 5 * 1024 * 1024;
/** Longest side after shrinking; plenty for a feed card and the full-screen view. */
export const CLASSIFIED_IMAGE_EDGE = 1600;
const SHRINK_ABOVE_BYTES = 1_500_000;

/** A Vietnamese message when the file cannot be used, otherwise ''. */
export function imageProblem(file: Pick<File, 'type' | 'size' | 'name'>): string {
  if (!(CLASSIFIED_IMAGE_TYPES as readonly string[]).includes(file.type)) return 'Chỉ nhận ảnh JPG, PNG hoặc WebP.';
  if (file.size <= 0) return 'Ảnh bị rỗng.';
  return '';
}

/** Scale (w, h) down so the longest side is at most `edge`; never enlarges. */
export function fitWithin(width: number, height: number, edge = CLASSIFIED_IMAGE_EDGE) {
  const scale = Math.min(1, edge / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

/**
 * Returns a file the API will accept. Large or oversized photos are redrawn as WebP (JPEG where WebP is unavailable); small ones pass through.
 * Throws a Vietnamese message when the photo cannot be read or is still too big.
 */
export async function prepareImage(file: File): Promise<File> {
  const problem = imageProblem(file);
  if (problem) throw new Error(problem);
  let bitmap: ImageBitmap | null = null;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    if (file.size <= CLASSIFIED_IMAGE_BYTES) return file;
    throw new Error('Không đọc được ảnh này.');
  }
  try {
    const { width, height } = fitWithin(bitmap.width, bitmap.height);
    if (file.size <= SHRINK_ABOVE_BYTES && width === bitmap.width && height === bitmap.height) return file;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Không xử lý được ảnh này.');
    ctx.drawImage(bitmap, 0, 0, width, height);
    // WebP keeps transparency; a browser that cannot encode it hands back PNG, so ask for JPEG then.
    let blob = await new Promise<Blob | null>(done => canvas.toBlob(done, 'image/webp', 0.85));
    if (blob?.type !== 'image/webp') blob = await new Promise<Blob | null>(done => canvas.toBlob(done, 'image/jpeg', 0.85));
    if (!blob || blob.size === 0) throw new Error('Không xử lý được ảnh này.');
    if (blob.size > CLASSIFIED_IMAGE_BYTES) throw new Error('Ảnh quá lớn, hãy chọn ảnh nhỏ hơn.');
    return new File([blob], file.name.replace(/\.[^.]+$/, '') + (blob.type === 'image/webp' ? '.webp' : '.jpg'), { type: blob.type });
  } finally {
    bitmap.close();
  }
}
