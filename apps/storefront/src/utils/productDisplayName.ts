import type { Product } from '../types';

type DisplayProduct = Pick<Product, 'id' | 'name' | 'unit' | 'category'>;
const sizePattern = /(\d+(?:[.,]\d+)?)\s*(ml|kg|mg|g|l)$/iu;
const packageCount = /^(?:lốc|lô|bộ)\s+(\d+)\s*(?:(?:hộp|lon|chai|gói|hũ|cây)\s+)?/iu;
const trailingPack = /\s+gói\s+(\d+)\s+(?:cây|gói|hộp)\s*(?:[x×]\s*)?$/iu;

function sizeLabel(value: string) {
  const match = value.trim().match(sizePattern);
  return match ? `${match[1]} ${match[2].toLowerCase()}` : '';
}

function compactName(product: DisplayProduct) {
  const full = product.name.trim();
  if (product.category === 'combo') return { title: full, size: '' };
  const size = sizeLabel(full) || sizeLabel(product.unit ?? '');
  const trimmed = full.replace(sizePattern, '').trim();
  const pack = trimmed.match(packageCount)?.[1] ?? trimmed.match(trailingPack)?.[1]
    ?? product.unit?.trim().match(packageCount)?.[1];
  let title = trimmed
    .replace(packageCount, '')
    .replace(trailingPack, '')
    .replace(/\s+(?:lon|hũ|hộp|chai|gói)$/iu, '')
    .replace(/^nước tăng lực\s+(?=Red Bull)/iu, '')
    .replace(/^sữa\s+TH true Milk/iu, 'Sữa TH')
    .replace(/^kẹo gum\s+(?:không đường\s+)?Lotte\s+Xylitol\s*(?:hương\s+)?/iu, 'Xylitol ')
    .replace(/^snack\s+(?=Oishi|Marine Boy|Poca|Lay[’']?s)/iu, '')
    .replace(/^kẹo dẻo\s+(?=Zoo Jelly|Boom)/iu, '')
    .replace(/^xúc xích tiệt trùng\s+(?=Ponnie)/iu, 'Xúc xích ')
    .trim();
  if (!title) return { title: full, size: '' };
  title = title.charAt(0).toLocaleUpperCase('vi') + title.slice(1);
  return { title: pack && Number(pack) > 1 ? `${title} · ×${pack}` : title, size };
}

const keyOf = (title: string) => title.normalize('NFC').toLocaleLowerCase('vi').replace(/\s+/g, ' ');

/** Presentation only: search, API, checkout, detail and accessible full names remain unchanged. */
export function buildProductDisplayNames(items: readonly DisplayProduct[]) {
  const rows = items.map(product => ({ product, ...compactName(product) }));
  const occurrences = new Map<string, number>();
  const count = (key: string) => occurrences.set(key, (occurrences.get(key) ?? 0) + 1);
  const collisionKey = (row: (typeof rows)[number]) => keyOf(row.title) + '\0' + row.size;
  rows.forEach(row => count(keyOf(row.title)));
  rows.forEach(row => count(collisionKey(row)));
  return new Map(rows.map(row => {
    let name = row.title;
    if ((occurrences.get(keyOf(row.title)) ?? 0) > 1) {
      name = row.size && occurrences.get(collisionKey(row)) === 1
        ? `${row.title} · ${row.size}`
        : row.product.name;
    }
    return [row.product.id, name];
  }));
}
