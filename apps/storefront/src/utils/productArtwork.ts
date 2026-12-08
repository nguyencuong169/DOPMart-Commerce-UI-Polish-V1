import type { Product } from '../types';

const PRODUCT_IMAGE_PATH = /^\/uploads\/products\/[a-f0-9]{32}\/[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}\.(?:jpg|png|webp)$/i;

function productImageUrl(path: string): string {
  const apiBase = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000/api';
  const apiOrigin = apiBase.replace(/\/api\/?$/i, '').replace(/\/$/, '');
  return apiOrigin + path;
}

/** Product image source is exclusively a validated API-managed Product.imagePath. */
export function getProductArtwork(product?: Pick<Product, 'imagePath'> | null): string | null {
  const path = product?.imagePath?.trim();
  if (!path || !PRODUCT_IMAGE_PATH.test(path)) return null;
  return productImageUrl(path);
}
