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

/** Historical unit references must not borrow artwork from a different pack.
 * Catalog images can change; this is the matching current photo, not a sale-time snapshot. */
export function recordedUnitArtwork(product: Product, row: {
  unitId?: string | null; unitName?: string | null; unitMultiplier?: number | null;
  unavailableUnit?: boolean;
}): Product {
  if (product.category === 'combo') return product;
  const units = product.units ?? [];
  const sizeMatches = (unit: ProductUnit) => row.unitMultiplier == null || unit.multiplier === row.unitMultiplier;
  const matches = row.unitId
    ? units.filter(unit => unit.id === row.unitId && sizeMatches(unit))
    : units.filter(unit => !!row.unitName && unit.name === row.unitName && sizeMatches(unit));
  const legacyBase = !row.unitId && units.length === 0 && (row.unitMultiplier ?? 1) === 1;
  return { ...product, imagePath: row.unavailableUnit ? null
    : matches.length === 1 ? imageForSaleUnit(product, matches[0])
    : legacyBase ? product.imagePath : null };
}

/** Site illustrations outside the homepage campaign hero are served by the API. */
export function contentArtwork(file: 'premium-snack-mobile.webp' | 'group-order-team.jpg'): string {
  return apiOrigin() + '/uploads/content/' + file;
}
