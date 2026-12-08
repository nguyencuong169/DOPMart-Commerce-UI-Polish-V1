import type { Product } from '../types';

export interface ComboDefinition {
  id: string;
  name: string;
  comboPrice: number;
  isActive?: boolean;
  items?: { productId: string; qty: number }[];
  // The API resolves current component product data (including imagePath).
  itemsResolved?: { productId: string; imagePath?: string | null; name?: string }[];
}

export interface ComboComponentLine { product: Product; quantity: number }

/** Metadata can decorate an existing purchasable SKU but cannot create one. */
export function resolveComboComposition(products: readonly Product[], definitions: readonly ComboDefinition[]) {
  const result = new Map<string, ComboComponentLine[]>();
  const byId = new Map(products.map(p => [p.id, p]));
  for (const product of products) {
    if (product.category !== 'combo') continue;

    // Managed offers use "combo:<Combo.id>" as their purchasable product ID,
    // while /combos returns the underlying Combo.id without that prefix.
    const managedId = product.id.startsWith('combo:') ? product.id.slice('combo:'.length) : product.id;
    const active = definitions.filter(c => c.isActive !== false);
    const idMatches = active.filter(c => c.id === managedId || c.id === product.id);
    const nameMatches = active.filter(c => c.name.trim() === product.name.trim());

    // Prefer the stable managed ID. Name matching is only a safe fallback
    // when exactly one definition and one catalog SKU share that name.
    let definition: ComboDefinition | undefined;
    if (idMatches.length === 1) definition = idMatches[0];
    else if (idMatches.length === 0 && nameMatches.length === 1 &&
      products.filter(p => p.category === 'combo' && p.name.trim() === product.name.trim()).length === 1) {
      definition = nameMatches[0];
    }

    // A matched /combos definition is authoritative. comboItems on /products
    // is a compatibility snapshot and can be stale or incomplete.
    const items = definition?.items?.length ? definition.items : product.comboItems ?? [];
    if (items.length < 2 || new Set(items.map(item => item.productId)).size !== items.length ||
      items.some(item => !Number.isSafeInteger(item.qty) || item.qty <= 0)) continue;

    const resolvedById = new Map((definition?.itemsResolved ?? []).map(item => [item.productId, item]));
    const components = items.map(item => {
      const catalogProduct = byId.get(item.productId);
      const resolved = resolvedById.get(item.productId);
      if (!catalogProduct || catalogProduct.category === 'combo') return { product: undefined, quantity: item.qty };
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
  return new Map([...resolveComboComposition(products, definitions)].map(([id, lines]) => [id, lines.map(line => line.product)]));
}
