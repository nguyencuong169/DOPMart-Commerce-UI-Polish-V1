import type { Product } from '../types';

function productImageUrl(path: string): string {
  if (/^https?:\\/\\//i.test(path)) return path;
  const apiBase = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000/api';
  const apiOrigin = apiBase.replace(/\\/api\\/?$/i, '').replace(/\\/$/, '');
  return apiOrigin + (path.startsWith('/') ? path : '/' + path);
}

/** Product image source is exclusively the server-managed imagePath. */
export function getProductArtwork(product?: Pick<Product, 'imagePath'> | null): string | null {
  const path = product?.imagePath?.trim();
  if (!path || !path.startsWith('/uploads/products/')) return null;
  return productImageUrl(path);
}
