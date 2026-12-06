import type { Product } from '../types';

export interface ComboDefinition {
  id: string;
  name: string;
  comboPrice: number;
  isActive?: boolean;
  items?: { productId: string; qty: number }[];
}

/** Metadata can decorate an existing purchasable SKU but cannot create one. */
export function resolveComboComponents(products: readonly Product[], definitions: readonly ComboDefinition[]) {
  const result = new Map<string, Product[]>();
  const byId = new Map(products.map(p => [p.id, p]));
  for (const product of products) {
    if (product.category !== 'combo') continue;
    const matches = definitions.filter(c => c.isActive !== false && c.comboPrice === product.price &&
      (c.id === product.id || c.name.trim() === product.name.trim()));
    if (matches.length !== 1) continue;
    const definition = matches[0];
    // Ambiguous name matches across actual SKUs must not imply shared contents.
    if (definition.id !== product.id && products.filter(p => p.category === 'combo' && p.name.trim() === product.name.trim() && p.price === product.price).length !== 1) continue;
    const ids = [...new Set((definition.items ?? []).map(item => item.productId))];
    const components = ids.map(id => byId.get(id));
    if (components.length >= 2 && components.every((p): p is Product => !!p && p.category !== 'combo')) {
      result.set(product.id, components);
    }
  }
  return result;
}
