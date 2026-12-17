import { productDisplayPath } from '../../../product-image-path';
import type { Product, ProductUnit } from '../types';
import { resolveApiBaseUrl } from './apiBase';

function apiOrigin(): string {
  return resolveApiBaseUrl(import.meta.env.VITE_API_BASE_URL).replace(/\/api$/i, '');
}

/** Product image paths are relative API paths; invalid and missing values have no artwork. */
export function resolveProductImageUrl(imagePath?: string | null): string {
  const path = typeof imagePath === 'string' ? imagePath.trim() : '';
  if (!path.startsWith('uploads/products/') || path.includes('\\') || path.split('/').includes('..')) return '';
  return apiOrigin() + '/' + productDisplayPath(path);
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

/** A legacy cover may represent the default pack, not a different unit. */
export function imageForSaleUnit(
  product: Pick<Product, 'imagePath' | 'units'>,
  unit?: Pick<ProductUnit, 'imagePath' | 'isDefault'> | null,
): string | null {
  if (unit?.imagePath) return unit.imagePath;
  if (!unit || unit.isDefault || product.units?.length === 1) return product.imagePath ?? null;
  return null;
}

/** Site illustrations outside the homepage campaign hero are served by the API. */
export function contentArtwork(file: 'premium-snack-mobile.webp' | 'group-order-team.jpg'): string {
  return apiOrigin() + '/uploads/content/' + file;
}
