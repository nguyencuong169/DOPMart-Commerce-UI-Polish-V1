import type { Product, ProductUnit } from '../types';
import { resolveApiBaseUrl } from './apiBase';
import { revisedProductImageUrl } from '../../../product-image-revision';

function apiOrigin(): string {
  return resolveApiBaseUrl(import.meta.env.VITE_API_BASE_URL).replace(/\/api$/i, '');
}

/** Product image paths are relative API paths; invalid and missing values have no artwork. */
export function resolveProductImageUrl(imagePath?: string | null): string {
  const path = typeof imagePath === 'string' ? imagePath.trim() : '';
  if (!path.startsWith('uploads/products/') || path.includes('\\') || path.split('/').includes('..')) return '';
  return revisedProductImageUrl(apiOrigin() + '/' + path,path);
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

/** Never show another pack's artwork when an explicit unit has no photo. */
export function imageForSaleUnit(
  product: Pick<Product, 'imagePath'>,
  unit?: Pick<ProductUnit, 'imagePath'> | null,
): string | null {
  return (unit ? unit.imagePath : product.imagePath) ?? null;
}

/** Site illustrations outside the homepage campaign hero are served by the API. */
export function contentArtwork(file: 'premium-snack-mobile.webp' | 'group-order-team.jpg'): string {
  return apiOrigin() + '/uploads/content/' + file;
}
