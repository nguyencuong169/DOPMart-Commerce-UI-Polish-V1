import type { Product } from '../types';

/** Product image paths are relative API paths; invalid and missing values have no artwork. */
export function resolveProductImageUrl(imagePath?: string | null): string {
  const path = typeof imagePath === 'string' ? imagePath.trim() : '';
  if (!path.startsWith('uploads/products/') || path.includes('\\') || path.split('/').includes('..')) return '';
  let apiBase = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000/api';
  while (apiBase.endsWith('/')) apiBase = apiBase.slice(0, -1);
  const origin = apiBase.toLowerCase().endsWith('/api') ? apiBase.slice(0, -4) : apiBase;
  return origin + '/' + path;
}

export const NO_PRODUCT_ARTWORK = '';
export function makeProductSvgDataUrl(_artType: string): string { return ''; }
export function getProductArtwork(product?: Pick<Product, 'imagePath'> | null): string {
  return resolveProductImageUrl(product?.imagePath);
}
export function compactProductArtwork(source: string): string { return source; }
export function getProductThumbnail(product?: Pick<Product, 'imagePath'> | null): string {
  return getProductArtwork(product);
}
export function makeProductThumbnailUrl(_artType: string): string { return ''; }
