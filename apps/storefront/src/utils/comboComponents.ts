import type { Product } from '../types';

export interface ComboDefinition {
  id: string;
  name: string;
  comboPrice: number;
  offerSignature?:string;
  isActive?: boolean;
  status?: string;
  items?: { productId: string; qty: number }[];
  // API-resolved current product artwork; imagePath is the only supported image source.
  itemsResolved?: { productId: string; imagePath?: string | null; name?: string }[];
}

export interface ComboComponentLine { product: Product; quantity: number }

/** Resolve a purchasable combo SKU to its current component products and server artwork paths. */
export function resolveComboComposition(products: readonly Product[], definitions: readonly ComboDefinition[]) {
  const result = new Map<string, ComboComponentLine[]>();
  const byId = new Map(products.map(product => [product.id, product]));
  const active = definitions.filter(combo => combo.isActive !== false);

  for (const comboProduct of products) {
    if (comboProduct.category !== 'combo') continue;
    const canonicalId = comboProduct.id.startsWith('combo:') ? comboProduct.id.slice('combo:'.length) : comboProduct.id;
    const idMatches = active.filter(combo => combo.id === canonicalId || combo.id === comboProduct.id);
    const nameMatches = active.filter(combo => combo.name.trim() === comboProduct.name.trim());
    let definition: ComboDefinition | undefined;
    if (idMatches.length === 1) definition = idMatches[0];
    else if (idMatches.length === 0 && nameMatches.length === 1 &&
      products.filter(product => product.category === 'combo' && product.name.trim() === comboProduct.name.trim()).length === 1) definition = nameMatches[0];

    const items = definition ? definition.items ?? [] : comboProduct.comboItems ?? [];
    if (items.length < 2 || new Set(items.map(item => item.productId)).size !== items.length ||
      items.some(item => !Number.isSafeInteger(item.qty) || item.qty <= 0)) continue;

    const resolvedById = new Map((definition?.itemsResolved ?? []).map(item => [item.productId, item]));
    const components = items.map(item => {
      const catalogProduct = byId.get(item.productId);
      const resolved = resolvedById.get(item.productId);
      if (!catalogProduct || catalogProduct.category === 'combo') return { product: undefined, quantity: item.qty };
      const currentProduct: Product = definition?.itemsResolved !== undefined ? {
        ...catalogProduct,
        // A resolved API definition is authoritative, including an explicit missing path.
        imagePath: resolved?.imagePath ?? null,
        ...(resolved?.name ? { name: resolved.name } : {}),
      } : catalogProduct;
      return { product: currentProduct, quantity: item.qty };
    });
    if (components.every((line): line is ComboComponentLine => !!line.product)) result.set(comboProduct.id, components);
  }
  return result;
}

export function resolveComboComponents(products: readonly Product[], definitions: readonly ComboDefinition[]) {
  return new Map([...resolveComboComposition(products, definitions)].map(([id, lines]) => [id, lines.map(line => line.product)]));
}

export function comboRetailLines(lines:readonly ComboComponentLine[]) {
  return lines.map(({product,quantity})=>{
    const sale = product.units?.find(u=>u.isDefault) ?? product.units?.find(u=>u.multiplier===1);
    return {name:product.name,quantity,unit:sale?.name??product.unit,unitPrice:sale?.price??product.price};
  });
}

// Map by product ID rather than visual index: repeated packs and V3's
// reordering must still display the price of their own sale unit.
export function comboRetailByProduct(lines:readonly ComboComponentLine[]) {
  return new Map(comboRetailLines(lines).map((retail,i)=>[lines[i].product.id,retail]));
}
