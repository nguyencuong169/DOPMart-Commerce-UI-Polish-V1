// The seeded four-pack and its transparent cover show the same TH 180 ml product.
// Only alias the original JPEG at render time. Admin uploads retain their own URL.
export function productDisplayPath(path: string): string {
  return path === 'uploads/products/sku-00355/pack.jpg'
    ? 'uploads/products/sku-00355/packshot.webp'
    : path;
}
