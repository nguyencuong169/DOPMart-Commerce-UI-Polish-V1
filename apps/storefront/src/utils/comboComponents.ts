import type { Product } from '../types';

export interface ComboDefinition {
  id: string;
  name: string;
  comboPrice: number;
  isActive?: boolean;
  items?: { productId: string; qty: number }[];
  // The API resolves current component product data (including imagePath).
  // Prefer this snapshot over a possibly cached /products catalog record.
  itemsResolved?: { productId: string; imagePath?: string | null; name?: string }[];
}

export interface ComboComponentLine { product: Product; quantity: number }

/** Metadata can decorate an existing purchasable SKU but cannot create one. */
export function resolveComboComposition(products: readonly Product[], definitions: readonly ComboDefinition[]) {
  const result = new Map<string, ComboComponentLine[]>();
  const byId = new Map(products.map(p => [p.id, p]));
  for (const product of products) {
    if (product.category !== 'combo') continue;
    // The catalog SKU price can differ from Combo.comboPrice (e.g. a
    // promotion/price snapshot). Match the offer by stable ID or unique name;
    // requiring price equality prevents itemsResolved from being applied.
    const matches = definitions.filter(c => c.isActive !== false &&
      (c.id === product.id || c.name.trim() === product.name.trim()));
    if (!product.comboItems && matches.length !== 1) continue;
    const definition = matches[0];
    // Ambiguous name matches across actual SKUs must not imply shared contents.
    if (!product.comboItems && definition.id !== product.id &&
      products.filter(p => p.category === 'combo' && p.name.trim() === product.name.trim()).length !== 1) continue;
    const items = product.comboItems ?? definition?.items ?? [];
    if (items.length < 2 || new Set(items.map(item=>item.productId)).size !== items.length ||
      items.some(item=>!Number.isSafeInteger(item.qty)||item.qty<=0)) continue;

    const resolvedById = new Map((definition?.itemsResolved ?? []).map(item => [item.productId, item]));
    const components = items.map(item => {
      const catalogProduct = byId.get(item.productId);
      const resolved = resolvedById.get(item.productId);
      if (!catalogProduct || catalogProduct.category === 'combo') return { product: undefined, quantity: item.qty };
      // /combos returns current imagePath values from each ComboItem.product.
      // This prevents a stale catalog snapshot from dropping one member's artwork.
      const currentProduct = resolved
        ? { ...catalogProduct, imagePath: resolved.imagePath ?? null, name: resolved.name || catalogProduct.name }
        : catalogProduct;
      return { product: currentProduct, quantity: item.qty };
    });
    if (components.every((line): line is ComboComponentLine => !!line.product)) {
      result.set(product.id, components);
    }
  }
  return result;
}

export function resolveComboComponents(products: readonly Product[], definitions: readonly ComboDefinition[]) {
  return new Map([...resolveComboComposition(products, definitions)].map(([id,lines])=>[id,lines.map(line=>line.product)]));
}
