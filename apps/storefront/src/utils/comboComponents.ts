import type { Product } from '../types';

export interface ComboDefinition {
  id: string;
  name: string;
  comboPrice: number;
  isActive?: boolean;
  items?: { productId: string; qty: number }[];
  // GET /combos resolves the latest component artwork from the product records.
  itemsResolved?: { productId: string; imageData?: string | null; artType?: string; name?: string }[];
}

export interface ComboComponentLine { product: Product; quantity: number }

/** Resolve a purchasable combo SKU to its current component products and artwork. */
export function resolveComboComposition(products: readonly Product[], definitions: readonly ComboDefinition[]) {
  const result = new Map<string, ComboComponentLine[]>();
  const byId = new Map(products.map(product => [product.id, product]));
  const active = definitions.filter(combo => combo.isActive !== false);

  for (const comboProduct of products) {
    if (comboProduct.category !== 'combo') continue;

    // /products exposes a synthetic SKU ID (combo:<Combo.id>), while /combos
    // exposes the underlying Combo.id. Prefer that stable relation over price.
    const canonicalId = comboProduct.id.startsWith('combo:')
      ? comboProduct.id.slice('combo:'.length)
      : comboProduct.id;
    const idMatches = active.filter(combo => combo.id === canonicalId || combo.id === comboProduct.id);
    const nameMatches = active.filter(combo => combo.name.trim() === comboProduct.name.trim());

    let definition: ComboDefinition | undefined;
    if (idMatches.length === 1) {
      definition = idMatches[0];
    } else if (idMatches.length === 0 && nameMatches.length === 1 &&
      products.filter(product => product.category === 'combo' && product.name.trim() === comboProduct.name.trim()).length === 1) {
      definition = nameMatches[0];
    }

    // A matched API definition is authoritative. The /products comboItems field
    // is only a compatibility snapshot and may be stale or incomplete.
    const items = definition?.items?.length ? definition.items : comboProduct.comboItems ?? [];
    if (items.length < 2 || new Set(items.map(item => item.productId)).size !== items.length ||
      items.some(item => !Number.isSafeInteger(item.qty) || item.qty <= 0)) continue;

    const resolvedById = new Map((definition?.itemsResolved ?? []).map(item => [item.productId, item]));
    const components = items.map(item => {
      const catalogProduct = byId.get(item.productId);
      const resolved = resolvedById.get(item.productId);
      if (!catalogProduct || catalogProduct.category === 'combo') return { product: undefined, quantity: item.qty };
      // Keep the product's metadata, but take the current image/name returned by
      // /combos so the catalog card matches the detail page even with stale cache.
      const currentProduct = resolved ? {
        ...catalogProduct,
        ...(resolved.imageData !== undefined ? { imageData: resolved.imageData } : {}),
        ...(resolved.artType ? { artType: resolved.artType } : {}),
        ...(resolved.name ? { name: resolved.name } : {}),
      } : catalogProduct;
      return { product: currentProduct, quantity: item.qty };
    });

    if (components.every((line): line is ComboComponentLine => !!line.product)) {
      result.set(comboProduct.id, components);
    }
  }
  return result;
}

export function resolveComboComponents(products: readonly Product[], definitions: readonly ComboDefinition[]) {
  return new Map([...resolveComboComposition(products, definitions)].map(([id, lines]) => [id, lines.map(line => line.product)]));
}
