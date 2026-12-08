import type { Product } from '../types';

export interface ComboDefinition {
  id: string;
  name: string;
  comboPrice: number;
  isActive?: boolean;
  items?: { productId: string; qty: number }[];
}

export interface ComboComponentLine { product: Product; quantity: number }

/** Metadata can decorate an existing purchasable SKU but cannot create one. */
export function resolveComboComposition(products: readonly Product[], definitions: readonly ComboDefinition[]) {
  const result = new Map<string, ComboComponentLine[]>();
  const byId = new Map(products.map(p => [p.id, p]));
  for (const product of products) {
    if (product.category !== 'combo') continue;
    const matches = definitions.filter(c => c.isActive !== false && c.comboPrice === product.price &&
      (c.id === product.id || c.name.trim() === product.name.trim()));
    if (!product.comboItems && matches.length !== 1) continue;
    const definition = matches[0];
    // Ambiguous name matches across actual SKUs must not imply shared contents.
    if (!product.comboItems && definition.id !== product.id && products.filter(p => p.category === 'combo' && p.name.trim() === product.name.trim() && p.price === product.price).length !== 1) continue;
    const items = product.comboItems ?? definition?.items ?? [];
    if (items.length < 2 || new Set(items.map(item=>item.productId)).size !== items.length ||
      items.some(item=>!Number.isSafeInteger(item.qty)||item.qty<=0)) continue;
    const components = items.map(item=>({product:byId.get(item.productId),quantity:item.qty}));
    if (components.every((line): line is ComboComponentLine => !!line.product && line.product.category !== 'combo')) {
      result.set(product.id, components);
    }
  }
  return result;
}

export function resolveComboComponents(products: readonly Product[], definitions: readonly ComboDefinition[]) {
  return new Map([...resolveComboComposition(products, definitions)].map(([id,lines])=>[id,lines.map(line=>line.product)]));
}
