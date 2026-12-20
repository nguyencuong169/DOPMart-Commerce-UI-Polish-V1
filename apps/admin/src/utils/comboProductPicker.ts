import type { AdminProduct } from '../domain';

export type ComboPickerProduct = Pick<AdminProduct, 'id' | 'sku' | 'name' | 'unit' | 'variantLabel' | 'stock'>
  & { catalogUnit?: string; availableStock?: number; stockUnit?: string; multiplier?: number };

export function comboProductPackage(product: ComboPickerProduct) {
  const saleUnit = product.unit?.trim();
  const original = product.catalogUnit?.trim();
  if (original && (!saleUnit || original.toLocaleLowerCase('vi').startsWith(saleUnit.toLocaleLowerCase('vi') + ' '))) return original;
  return saleUnit || product.variantLabel || '';
}

export function comboProductCaption(product: ComboPickerProduct) {
  const variant = product.variantLabel?.trim() || comboProductPackage(product).match(/\d+(?:[.,]\d+)?\s*(?:ml|cl|l|kg|g)\b/i)?.[0];
  return variant && !product.name.toLocaleLowerCase('vi').replace(/\s/g, '').includes(variant.toLocaleLowerCase('vi').replace(/\s/g, ''))
    ? `${product.name} · ${variant}`
    : product.name;
}

export function comboProductSearchText(product: ComboPickerProduct) {
  const caption = comboProductCaption(product);
  const pack = comboProductPackage(product);
  const compactMeasure = pack.match(/\d+(?:[.,]\d+)?\s*(?:ml|cl|l|kg|g)\b/i)?.[0];
  const measure = compactMeasure?.match(/^(\d+(?:[.,]\d+)?)\s*([a-z]+)$/i);
  return [caption, pack, product.sku, product.id, measure?.slice(1).join(''), measure?.slice(1).join(' ')].filter(Boolean).join(' ');
}
