import type { Product } from '../types';
import { productPhotoSize } from '../../../product-photo-size';
import { stageWord } from './stageMerchandising';
import { packPaint, packPaintFamily, stageTone, type StagePaint } from './packTone';

type PackProduct = Pick<Product, 'id' | 'name' | 'category' | 'imagePath'>;
// Each theme corresponds to a packaging visual (not the store or catalog position).
export type PackMotif = 'sky'|'berry'|'lime'|'strawberry'|'gold'|'extra'|'rice'|'pumpkin'|'cheese'|'ocean'|'ice'|'jelly'|'flame'|'milk-silk'|'grape'|'corn'|
  'poca-coconut'|'poca-squid'|'peach'|'pillows-cookies'|'pillows-milk'|'pinattsu-bbq'|'pinattsu-coconut'|'poca-cheese'|'lays-shrimp'|'lays-texas'|'vifon-black'|'vifon-red'|
  'ponnie'|'crab'|'corn-white'|'shrimp-special'|'an-seaweed'|'haohao'|'milo'|'cool-air';

// Validated against the actual printed package. An uploaded/replacing photo
// uses a UUID path rather than a calibrated asset; it must not inherit art.
// The same exact photo may be legitimately used by a separate seller SKU.
const motifs: Readonly<Record<string, PackMotif>> = {
  'sku-00058':'sky', 'sku-00355':'sky', 'sku-00362':'sky', 'sku-07156':'sky',
  'sku-00334':'berry', 'sku-00341':'lime', 'sku-00358':'lime', 'sku-00457':'strawberry',
  'sku-04990':'gold', 'sku-07617':'extra',
  'sku-09943':'rice', 'sku-12880':'pumpkin', 'sku-26122':'cheese', 'sku-29031':'ocean',
  'sku-20219':'ice', 'sku-80022':'cool-air', 'sku-03188':'jelly',
  'sku-27990':'strawberry', 'sku-12255':'flame', 'sku-23352':'corn',
  'sku-27983':'grape', 'sku-27976':'peach', 'sku-05823':'milk-silk', 'sku-13828':'milk-silk',
  'sku-22348':'poca-coconut', 'sku-23291':'poca-squid',
  'sku-54590':'pillows-cookies', 'sku-44171':'pillows-milk', 'sku-64384':'pinattsu-bbq',
  'sku-23732':'pinattsu-coconut', 'sku-22331':'poca-cheese',
  'sku-24229':'lays-shrimp', 'sku-21761':'lays-texas',
  'sku-52719':'vifon-black', 'sku-52023':'vifon-red',
  'sku-75708':'ponnie', 'sku-24908':'crab', 'sku-26078':'corn-white',
  'sku-42276':'shrimp-special', 'sku-26191':'an-seaweed', 'sku-51138':'haohao', 'sku-27591':'milo',
};

export function packCardMotif(product?: PackProduct | null): PackMotif | undefined {
  if (!product || product.category === 'combo') return;
  const path = product.imagePath;
  const imageSku = path?.match(/^uploads\/products\/(sku-\d+)\/[\w-]+\.webp$/)?.[1];
  if (!path || !imageSku || !productPhotoSize(path) || /carton/i.test(path)) return;
  return motifs[imageSku];
}

// Lower print fields measured from the reviewed background plates in OKLCH.
// Preserve the secondary color when it is part of the printed package
// (e.g. Poca's blue/purple footer band), and calculate contrast-safe ink ground.
const plateColors: Partial<Record<PackMotif, readonly [number, number]>> = {
  'berry': [331, 67],
  'lime': [149, 72],
  'strawberry': [5, 71],
  'gold': [90, 86],
  'extra': [62, 75],
  'ice': [260, 49],
  'poca-coconut': [253, 56],
  'poca-squid': [320, 44],
  'ocean': [257, 49],
  'pillows-cookies': [234, 72],
  'pillows-milk': [133, 75],
  'pinattsu-bbq': [26, 40],
  'pinattsu-coconut': [132, 65],
  'poca-cheese': [74, 78],
  'lays-shrimp': [254, 51],
  'lays-texas': [27, 49],
  'vifon-red': [25, 44],
  'ponnie': [29, 48],
  'crab': [242, 55],
  'corn-white': [195, 83],
  'shrimp-special': [31, 48],
  'an-seaweed': [77, 84],
  'haohao': [27, 72],
  'milo': [141, 58],
  'cool-air': [250, 59],
  'rice': [29, 55],
  'pumpkin': [32, 57],
  'cheese': [49, 71],
  'flame': [28, 54],
  'corn': [174, 66],
  'peach': [226, 77],
  'grape': [121, 86],
  'jelly': [100, 90],
};

export function packCardPaint(product?: PackProduct | null, source?: StagePaint): StagePaint {
  const paint = source ?? stageTone(product);
  const motif = packCardMotif(product);
  if (!motif) return paint;
  if (motif === 'vifon-black') {
    // A black label belongs to a charcoal stage, not a colored ingredient.
    return { ...paint, '--v3-tone-base': 'var(--commerce-ink)' };
  }
  const plate = plateColors[motif];
  if (!plate) return paint; // TH sky and milk silk retain their measured pack color.
  const sampled = packPaint({ hue: plate[0], light: plate[1] });
  // The sampled pack paper, if available, remains authoritative. The
  // contrast-safe background base matches the visible expanded print.
  return { ...sampled, ...paint, '--v3-tone-base': sampled['--v3-tone-base'] };
}

export function packCardWord(product?: PackProduct | null, motif = packCardMotif(product)): string | undefined {
  if (!product || product.category === 'combo' || !product.imagePath) return;
  // Only print a factual attribute if explicitly present in the product title.
  const sugar = product.name.match(/(?:không|ít|có) đường/i)?.[0];
  if (sugar) return sugar.toLocaleUpperCase('vi');
  // Unknown packaging gets no speculative graphic or decorative product claim.
  if (!motif) return;
  const word = stageWord(product);
  return word === 'MỚI' ? undefined : word;
}


/** Continue every visible combo panel into the detail background on narrow screens.
 * Use the real resolved pack grounds, never the combo SKU's placeholder image. */
export function packComboStagePaint(items: readonly PackProduct[]): StagePaint & { '--v3-combo-ground'?: string; '--v3-combo-tail'?: string } {
  const visible = items.slice(0, 4);
  if (!visible.length) return {};
  const bases = visible.map(item => packCardPaint(item)['--v3-tone-base'] ?? 'var(--v2-stage-cream)');
  const stops = bases.map((base, index) => `${base} ${index * 100 / bases.length}% ${(index + 1) * 100 / bases.length}%`);
  return { '--v3-tone-base': bases[bases.length - 1], '--v3-combo-ground': `linear-gradient(90deg,${stops.join(',')})`,
    ...(bases.length === 4 ? { '--v3-combo-tail': `linear-gradient(90deg,${bases[2]} 0% 50%,${bases[3]} 50% 100%)` } : {}) };
}

/** Presentation only. Keep every occurrence and its original paint together;
 * minimize same-color edges, then minimize index displacement. With at most
 * four visible packs there are only 24 permutations. No random reordering. */
export function arrangeComboCardPacks<T extends PackProduct>(items: readonly T[]): T[] {
  const visible = items.slice(0,4);
  const count = visible.length;
  if (count < 3) return [...items];
  const families = visible.map(item => packPaintFamily(packCardPaint(item)));
  const edges = count === 4 ? [[0,1],[0,2],[1,3],[2,3]] : [[0,1],[1,2]];
  let best = visible.map((_, index) => index);
  let bestCost = Infinity;
  function visit(order: number[], remaining: number[]) {
    if (remaining.length) {
      for (const index of remaining) visit([...order,index],remaining.filter(i => i !== index));
      return;
    }
    const collisions = edges.filter(([a,b]) => families[order[a!]!] === families[order[b!]!]).length;
    const displacement = order.reduce((sum,index,position) => sum+Math.abs(index-position),0);
    const cost = collisions * 16 + displacement;
    if (cost < bestCost) { best=order; bestCost=cost; }
  }
  visit([],best);
  return [...best.map(index => visible[index]!), ...items.slice(4)];
}
