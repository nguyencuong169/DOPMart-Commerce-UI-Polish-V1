import { productPhotoSize } from '../../../product-photo-size';
import { resolveProductImageUrl } from './productArtwork';

// Share the audited optical footprint. Do not create floating shadows for
// placeholder images or unaudited artwork with unknown transparent padding.
export function productFloorStyle(imagePath?: string | null) {
  const photo = productPhotoSize(resolveProductImageUrl(imagePath));
  return photo ? { '--product-floor-position': `${50 + 42 * photo.edge}%` } : undefined;
}
