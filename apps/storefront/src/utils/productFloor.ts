import { productPhotoSize } from '../../../product-photo-size';
import { resolveProductImageUrl } from './productArtwork';

// Share the audited optical footprint. Do not create floating shadows for
// placeholder images or unaudited artwork with unknown transparent padding.
export function productFloorStyle(imagePath?: string | null) {
  const photo = productPhotoSize(resolveProductImageUrl(imagePath));
  return photo ? {
    '--product-floor-position': `${50 + 42 * photo.edge}%`,
    // V1 showroom uses the same measured optical foot and width as detail.
    '--product-floor-foot-ratio': photo.scale / 2 - photo.foot,
    '--product-floor-width-ratio': photo.width,
  } : undefined;
}

export type DetailPhotoBox = {
  left: number;
  top: number;
  width: number;
  height: number;
  naturalWidth: number;
  naturalHeight: number;
};

/** Project the audited square-contain footprint into the resting detail photo. */
export function detailProductFloor(src: string, box: DetailPhotoBox) {
  const photo = productPhotoSize(src);
  const { left, top, width, height, naturalWidth, naturalHeight } = box;
  if (!photo || ![width, height, naturalWidth, naturalHeight].every(n => Number.isFinite(n) && n > 0)) return;
  const contain = Math.min(width / naturalWidth, height / naturalHeight);
  const edge = Math.max(naturalWidth, naturalHeight) * contain;
  const shadowWidth = Math.min(width * .95, edge * photo.width * 1.40);
  // The contain sample is centred. Foot measures clear padding below the visible base.
  const base = top + height / 2 + edge * (photo.scale / 2 - photo.foot);
  const px = (value: number) => `${value.toFixed(2)}px`;
  return {
    '--detail-floor-left': px(left + width / 2),
    '--detail-floor-top': px(base + 2),
    '--detail-floor-width': px(shadowWidth),
    '--detail-floor-height': px(Math.max(7, Math.min(22, shadowWidth * 0.13))),
  };
}
