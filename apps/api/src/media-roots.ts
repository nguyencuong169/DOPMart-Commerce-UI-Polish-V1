import { dirname, resolve } from 'node:path';

// Keep backup resolution identical to the HTTP server, including bundled SKU fallback.
export function productRoots(configured = process.env.PRODUCT_IMAGES_ROOT, bundled = resolve('uploads/products')) {
  const bundledRoot = resolve(bundled);
  const selected = resolve(configured?.trim() || bundledRoot);
  const root = selected === bundledRoot ? resolve(dirname(bundledRoot), 'runtime-products') : selected;
  return { root, bundledRoot, readRoots: [root, bundledRoot] };
}

export const categoryRoot = () => resolve(process.env.CATEGORY_IMAGES_ROOT || 'uploads/categories');
export const classifiedRoot = () => resolve(process.env.CLASSIFIED_IMAGES_ROOT || 'uploads/classifieds');
