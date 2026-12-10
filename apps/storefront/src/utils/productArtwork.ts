import type { Product } from '../types';
import { resolveApiBaseUrl } from './apiBase';

function apiOrigin(): string {
  let apiBase = resolveApiBaseUrl(import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000/api');
  while (apiBase.endsWith('/')) apiBase = apiBase.slice(0, -1);
  return apiBase.toLowerCase().endsWith('/api') ? apiBase.slice(0, -4) : apiBase;
}

/** Product image paths are relative API paths; invalid and missing values have no artwork. */
export function resolveProductImageUrl(imagePath?: string | null): string {
  const path = typeof imagePath === 'string' ? imagePath.trim() : '';
  if (!path.startsWith('uploads/products/') || path.includes('\\') || path.split('/').includes('..')) return '';
  return apiOrigin() + '/' + path;
}

/** Category image paths are relative API paths; invalid, emoji, and missing values return empty. */
export function resolveCategoryImageUrl(iconPath?: string | null): string {
  const path = typeof iconPath === 'string' ? iconPath.trim() : '';
  if (!path.startsWith('uploads/categories/') || path.includes('\\') || path.split('/').includes('..')) return '';
  return apiOrigin() + '/' + path;
}

export const NO_PRODUCT_ARTWORK = '';
export function getProductArtwork(product?: Pick<Product, 'imagePath'> | null): string {
  return resolveProductImageUrl(product?.imagePath);
}
