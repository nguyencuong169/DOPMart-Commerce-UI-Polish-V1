import type { Product } from '../types';
import { resolveCardSpec } from './productCardDisplay';

export interface SearchCardTitle {
  main: string;
  variant: string;
}

type SearchTitleProduct = Pick<Product, 'id' | 'name' | 'brand' | 'category' | 'unit' | 'price' | 'units'>;

const normalized = (value: string) => value.normalize('NFC').trim().replace(/\s+/g, ' ');
const compare = (value: string) => normalized(value).toLocaleLowerCase('vi');
const escapeRx = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function extract(product: SearchTitleProduct) {
  if (product.category === 'combo') return;
  const name = normalized(product.name);
  // Only explicit wording from the product name, never infer sugar content.
  const match = /^(.+?)[\s,·–—-]+(không thêm đường|không đường|ít đường|có đường)$/iu.exec(name);
  if (!match) return;
  const main = match[1].trim();
  const variant = match[2];
  const brand = normalized(product.brand ?? '');
  const canonicalBrand = brand
    ? new RegExp(`(?:^|[^\\p{L}\\p{N}])(${escapeRx(brand)})(?=$|[^\\p{L}\\p{N}])`, 'iu').exec(main)?.[1]
    : undefined;
  // A brand alone is enough for fresh milk; keep “Sữa chua” on yogurt so the
  // same brand and sugar option don't make different product families look alike.
  const compact = canonicalBrand && /^sữa chua\s/iu.test(main)
    ? `Sữa chua ${canonicalBrand}`
    : canonicalBrand && /^sữa tươi\s/iu.test(main) ? canonicalBrand : main;
  return { id: product.id, main, compact, variant, spec: compare(resolveCardSpec(product)), original: compare(name) };
}

export function buildSearchCardTitles(products: readonly SearchTitleProduct[]): ReadonlyMap<string, SearchCardTitle> {
  const entries = products.map(extract).filter((entry) => entry !== undefined);
  const originalNames = new Map<string, Set<string>>();
  const key = (entry: (typeof entries)[number]) => compare(`${entry.compact} ${entry.variant}`) + '\0' + entry.spec;
  for (const entry of entries) {
    const group = originalNames.get(key(entry)) ?? new Set<string>();
    group.add(entry.original);
    originalNames.set(key(entry), group);
  }
  return new Map(entries.map(entry => [
    entry.id,
    // Don't merge different names when both the short label and visible size match.
    { main: originalNames.get(key(entry))?.size === 1 ? entry.compact : entry.main, variant: entry.variant },
  ]));
}
