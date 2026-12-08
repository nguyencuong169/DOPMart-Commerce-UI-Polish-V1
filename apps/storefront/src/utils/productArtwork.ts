import type { Product } from '../types';

/** Resolve the API-hosted relative image path. Missing/invalid paths intentionally render no image. */
export function resolveProductImageUrl(imagePath?: string | null): string {
  const path = typeof imagePath === 'string' ? imagePath.trim() : '';
  if (!path || !path.startsWith('/uploads/products/') || path.includes('\\') || path.split('/').includes('..')) return '';
  const apiBase = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000/api').replace(/\\/+$/, '');
  const origin = apiBase.replace(/\\/api$/i, '');
  return origin + path;
}

export const NO_PRODUCT_ARTWORK = '';

export function makeProductSvgDataUrl(_artType: string): string {
  return '';
}

export function getProductArtwork(product?: Pick<Product, 'imagePath'> | null): string {
  return resolveProductImageUrl(product?.imagePath);
}

export function compactProductArtwork(source: string): string {
  return source;
}

export function getProductThumbnail(product?: Pick<Product, 'imagePath'> | null): string {
  return getProductArtwork(product);
}

export function makeProductThumbnailUrl(_artType: string): string {
  return '';
}
