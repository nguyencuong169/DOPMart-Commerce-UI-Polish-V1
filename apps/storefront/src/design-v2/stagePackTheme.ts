import type { Product } from '../types';

const auditedPacks: Readonly<Record<string, string>> = {
  'sku-07617': 'can-gold', 'sku-04990': 'can-gold', 'sku-75708': 'tomato',
  'sku-13828': 'dairy-blue', 'sku-05823': 'dairy-blue', 'sku-26191': 'olive',
  'sku-03188': 'zoo-blue', 'sku-26078': 'corn', 'sku-12880': 'pumpkin',
  'sku-23352': 'emerald', 'sku-23291': 'squid', 'sku-27976': 'peach',
  'sku-27990': 'strawberry', 'sku-27983': 'grape', 'sku-26122': 'cheese',
  'sku-29031': 'nori', 'sku-20219': 'cobalt', 'sku-09943': 'rice',
};
const cloudPacks: Readonly<Record<string, string>> = {
  'sku-00058': 'zero', 'sku-00355': 'regular', 'sku-00362': 'small',
};

export function stageCloud(product: Pick<Product, 'id' | 'imagePath'>): string | undefined {
  // Apply the approved sky only to the three audited TH front images, not the whole drinks category.
  return product.imagePath === `uploads/products/${product.id}/box.webp` ? cloudPacks[product.id] : undefined;
}

export function stagePackTone(product: Pick<Product, 'id'|'imagePath'>): string | undefined {
  if (!product.imagePath?.startsWith(`uploads/products/${product.id}/`)) return undefined;
  return stageCloud(product) ? 'milk' : auditedPacks[product.id];
}

const hues: ReadonlyArray<readonly [number, string]> = [
  [0, 'tomato'], [19, 'pumpkin'], [37, 'can-gold'], [53, 'cheese'],
  [82, 'corn'], [101, 'olive'], [151, 'emerald'], [182, 'nori'],
  [200, 'zoo-blue'], [225, 'cobalt'], [281, 'grape'], [335, 'strawberry'],
];

/** Estimate a packaging tone without mistaking the backdrop for a wrapper. */
export function stageToneFromPixels(pixels: ArrayLike<number>): string | undefined {
  const buckets = new Float64Array(hues.length);
  let votes = 0;
  for (let i = 0; i + 3 < pixels.length; i += 4) {
    if (pixels[i + 3]! < 224) continue;
    const r = pixels[i]! / 255, g = pixels[i + 1]! / 255, b = pixels[i + 2]! / 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b), chroma = max - min;
    if (chroma < .17 || max < .28 || min > .83) continue;
    const offset = max === r ? (g - b) / chroma : max === g ? 2 + (b - r) / chroma : 4 + (r - g) / chroma;
    const hue = (60 * offset + 360) % 360;
    let best = 0, distance = Infinity;
    for (let j = 0; j < hues.length; j++) {
      const delta = Math.abs(hue - hues[j]![0]);
      if (Math.min(delta, 360 - delta) < distance) {
        distance = Math.min(delta, 360 - delta);
        best = j;
      }
    }
    buckets[best]! += chroma;
    votes += chroma;
  }
  if (votes < Math.max(4, pixels.length / 4 * .026)) return undefined;
  let strongest = 0;
  for (let i = 1; i < buckets.length; i++) if (buckets[i]! > buckets[strongest]!) strongest = i;
  // A busy pack without a dominant color stays neutral.
  return buckets[strongest]! / votes >= .3 ? hues[strongest]?.[1] : undefined;
}

const toneBySource = new Map<string, string | undefined>();
export function stageToneFromImage(image: HTMLImageElement): string | undefined {
  const src = image.currentSrc || image.src;
  if (!src || !image.naturalWidth || !image.naturalHeight) return undefined;
  if (toneBySource.has(src)) return toneBySource.get(src);
  let tone: string | undefined;
  try {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 36;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (context) {
      const scale = 36 / Math.max(image.naturalWidth, image.naturalHeight);
      const width = image.naturalWidth * scale, height = image.naturalHeight * scale;
      context.drawImage(image, (36 - width) / 2, (36 - height) / 2, width, height);
      tone = stageToneFromPixels(context.getImageData(0, 0, 36, 36).data);
    }
  } catch {
    // Cross-origin or unreadable artwork must not block catalog rendering.
  }
  if (toneBySource.size >= 96) toneBySource.delete(toneBySource.keys().next().value!);
  toneBySource.set(src, tone);
  return tone;
}
