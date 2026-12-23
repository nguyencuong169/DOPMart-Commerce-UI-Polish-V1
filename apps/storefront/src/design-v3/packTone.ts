import { reactive } from 'vue';
import type { Product } from '../types';
import { productPhotoSize } from '../../../product-photo-size';
import { resolveProductImageUrl } from '../utils/productArtwork';

/**
 * The card ground is the pack's own printed colour. A photo gives a hue and a lightness (OKLCH);
 * the paper keeps that hue and takes nearly all the colour a screen can show for it.
 * These are measurements of product photos, not palette swatches: interface colours stay in tokens.
 */
export interface PackColor { hue: number; light: number }
/** Inline paint properties. Missing or colourless photos use CSS fallback tokens. */
export type StagePaint = {
  '--v2-tone-paper'?: string; '--v2-tone-ink'?: string; '--v2-tone-glow'?: string; '--v2-pack-width'?: string;
  '--v3-tone-base'?: string; '--v3-tone-light'?: string;
};

const toLinear = (value: number) => value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4;
const toGamma = (value: number) => value <= .0031308 ? value * 12.92 : 1.055 * value ** (1 / 2.4) - .055;
const turn = (degrees: number) => ((degrees + 180) % 360 + 360) % 360 - 180;

function toOklch(red: number, green: number, blue: number) {
  const r = toLinear(red / 255), g = toLinear(green / 255), b = toLinear(blue / 255);
  const l = Math.cbrt(.4122214708 * r + .5363325363 * g + .0514459929 * b);
  const m = Math.cbrt(.2119034982 * r + .6806995451 * g + .1073969566 * b);
  const s = Math.cbrt(.0883024619 * r + .2817188376 * g + .6299787005 * b);
  const a = 1.9779984951 * l - 2.428592205 * m + .4505937099 * s;
  const bb = .0259040371 * l + .7827717662 * m - .808675766 * s;
  return {
    light: .2104542553 * l + .793617785 * m - .0040720468 * s,
    chroma: Math.hypot(a, bb),
    hue: (Math.atan2(bb, a) * 180 / Math.PI + 360) % 360,
  };
}
function toLinearRgb(light: number, chroma: number, hue: number) {
  const a = chroma * Math.cos(hue * Math.PI / 180), b = chroma * Math.sin(hue * Math.PI / 180);
  const l = (light + .3963377774 * a + .2158037573 * b) ** 3;
  const m = (light - .1055613458 * a - .0638541728 * b) ** 3;
  const s = (light - .0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + .2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - .3413193965 * s,
    -.0041960863 * l - .7034186147 * m + 1.707614701 * s,
  ] as const;
}
/** Strongest chroma an sRGB screen can show for this hue and lightness. */
function fullChroma(light: number, hue: number) {
  let low = 0, high = .4;
  for (let i = 0; i < 18; i++) {
    const middle = (low + high) / 2;
    if (toLinearRgb(light, middle, hue).every(channel => channel >= 0 && channel <= 1)) low = middle;
    else high = middle;
  }
  return low;
}

/** Dominant printed colour of an RGBA sample, or undefined for a pack without one. */
export function packColorFromPixels(rgba: ArrayLike<number>): PackColor | undefined {
  // 24 hue sectors, weighted by chroma so white lids, logos and shadows do not outvote the print.
  const sectors = new Array<number>(24).fill(0);
  const printed: ReturnType<typeof toOklch>[] = [];
  let visible = 0;
  for (let i = 0; i + 3 < rgba.length; i += 4) {
    if (rgba[i + 3]! < 128) continue;
    visible++;
    const color = toOklch(rgba[i]!, rgba[i + 1]!, rgba[i + 2]!);
    if (color.chroma < .05) continue;
    printed.push(color);
    sectors[Math.floor(color.hue / 15) % 24]! += color.chroma;
  }
  if (!visible || printed.length / visible < .04) return undefined;
  const smooth = sectors.map((weight, i) => weight + .6 * (sectors[(i + 23) % 24]! + sectors[(i + 1) % 24]!));
  const centre = smooth.indexOf(Math.max(...smooth)) * 15 + 7.5;
  let weight = 0, offset = 0, strength = 0, light = 0;
  for (const color of printed) {
    const distance = turn(color.hue - centre);
    if (Math.abs(distance) > 22) continue;
    weight += color.chroma; offset += color.chroma * distance;
    strength += color.chroma ** 2; light += color.light * color.chroma ** 2;
  }
  return { hue: (Math.round(centre + offset / weight) + 360) % 360, light: Math.round(light / strength * 100) };
}

// Measured with packColorFromPixels, so known packs paint their colour on the first frame.
// One entry covers every photo of a product unless one of them shows another colour: [hue, lightness %].
const audited: Record<string, readonly [number, number]> = {
  'sku-00058': [236, 76], 'sku-00334': [336, 54], 'sku-00341': [149, 65], 'sku-00355': [236, 76], 'sku-00362': [236, 76],
  'sku-00457': [13, 60], 'sku-03188': [104, 89], 'sku-04990': [87, 81], 'sku-05823': [180, 64], 'sku-07617': [86, 83],
  'sku-09943': [31, 58], 'sku-12255': [33, 62], 'sku-12880': [35, 59], 'sku-13828': [240, 64], 'sku-20219': [264, 43],
  'sku-22348': [84, 79], 'sku-23291': [71, 75], 'sku-23352': [171, 65], 'sku-24908': [145, 65], 'sku-26078': [97, 82],
  'sku-26122': [50, 69], 'sku-26191': [74, 80], 'sku-27976': [223, 74], 'sku-27983': [114, 85], 'sku-27990': [28, 59],
  'sku-29031': [255, 51], 'sku-42276': [29, 52], 'sku-75708': [28, 54], 'sku-80022': [260, 51],
  // The grass on this lid outweighs the printed blue band, and this carton is kraft with a blue base.
  'sku-05823/studio-cup.webp': [240, 66], 'sku-07617/studio-carton.webp': [262, 45],
};
const sampled = reactive(new Map<string, PackColor | null>());
const sampling = new Set<string>();

/** Read the colour of a photo the table does not know, such as a new Admin upload. */
function sample(src: string) {
  if (sampling.has(src) || typeof Image === 'undefined') return;
  sampling.add(src);
  const photo = new Image();
  photo.crossOrigin = 'anonymous';
  photo.onerror = () => { sampled.set(src, null); };
  photo.onload = () => {
    let color: PackColor | undefined;
    try {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 48;
      const context = canvas.getContext('2d', { willReadFrequently: true });
      if (context) {
        context.drawImage(photo, 0, 0, 48, 48);
        color = packColorFromPixels(context.getImageData(0, 0, 48, 48).data);
      }
    } catch { /* A photo the browser may not read keeps the neutral paper. */ }
    sampled.set(src, color ?? null);
  };
  photo.src = src;
}

type Pictured = Pick<Product, 'imagePath'>;
export function packColor(product?: Pictured | null): PackColor | undefined {
  const src = resolveProductImageUrl(product?.imagePath);
  if (!src) return undefined;
  const [, file = '', folder = ''] = /uploads\/products\/((sku-\d+)\/[\w-]+\.webp)$/.exec(src) ?? [];
  const known = audited[file] ?? (productPhotoSize(src) ? audited[folder] : undefined);
  if (known) return { hue: known[0], light: known[1] };
  const read = sampled.get(src);
  if (read === undefined) sample(src);
  return read ?? undefined;
}

// Upper hue bound of each family, for picking a varied row. Reds wrap around zero.
const families: readonly [number, string][] = [
  [40, 'red'], [65, 'orange'], [106, 'yellow'], [200, 'green'], [285, 'blue'], [345, 'purple'], [360, 'red'],
];
function hueFamily(hue: number): string {
  return families.find(([limit]) => hue <= limit)![1];
}
export function packFamily(product?: Pictured | null): string {
  const color = packColor(product);
  return color ? hueFamily(color.hue) : 'neutral';
}

/** Group the actual painted ground, after any motif-specific color correction. */
export function packPaintFamily(paint: StagePaint): string {
  const base = paint['--v3-tone-base'];
  if (!base || !/^#[0-9a-f]{6}$/i.test(base)) return 'neutral';
  const rgb = [1,3,5].map(offset => parseInt(base.slice(offset, offset+2),16));
  const {hue,chroma} = toOklch(rgb[0]!,rgb[1]!,rgb[2]!);
  return chroma < .045 ? 'neutral' : hueFamily(hue);
}

/** Channels 0-255 of the fullest colour this hue has at one lightness. */
function fullColor(light: number, hue: number) {
  return toLinearRgb(light, Math.min(.215, fullChroma(light, hue) * .97), hue)
    .map(channel => Math.round(toGamma(Math.min(1, Math.max(0, channel))) * 255));
}
const toHex = (rgb: readonly number[]) => '#' + rgb.map(channel => channel.toString(16).padStart(2, '0')).join('');
/** The brightest saturated tone that still gives white copy a small contrast
 * margin. Search lightness, not a mix with black/brown: the hue stays intact. */
function whiteInkStage(hue: number, light: number) {
  let low = .32, high = .78;
  let base = fullColor(low, hue);
  for (let i = 0; i < 11; i++) {
    const middle = (low + high) / 2;
    const candidate = fullColor(middle, hue);
    const y = candidate.reduce((sum, channel, i) => sum + toLinear(channel / 255) * [.2126, .7152, .0722][i]!, 0);
    if (y > .164) high = middle;
    else { low = middle; base = candidate; }
  }
  return {
    '--v3-tone-base': toHex(base),
    '--v3-tone-light': toHex(fullColor(Math.min(.91, Math.max(.73, light / 100 + .08)), hue)),
  };
}
const paints = new Map<string, StagePaint>();
/** Full-colour paper for one hue, with white or pepper ink, whichever clears 4.5:1. */
export function packPaint({ hue, light }: PackColor): StagePaint {
  const key = `${hue}/${light}`;
  const known = paints.get(key);
  if (known) return known;
  // The lightness where this hue is strongest. Stay near it, so dark print does not turn muddy.
  let peak = .4;
  for (let l = .4; l < .97; l += .02) if (fullChroma(l, hue) > fullChroma(peak, hue)) peak = l;
  // Below their peak, orange and yellow turn brick and mustard, so they may not go darker.
  const floor = hue > 31 && hue < 125 ? .03 : .12;
  let lightness = Math.min(.92, Math.max(.46, Math.max(peak - floor, Math.min(peak + .06, light / 100))));
  for (;;) {
    const rgb = fullColor(lightness, hue);
    const [r, g, b] = rgb.map(channel => toLinear(channel / 255)) as [number, number, number];
    const luminance = .2126 * r + .7152 * g + .0722 * b;
    const white = 1.05 / (luminance + .05), pepper = (luminance + .05) / .0594;
    if (white < 5 && pepper < 5) { lightness -= .01; continue; }
    const paint: StagePaint = {
      '--v2-tone-paper': toHex(rgb),
      // The stage light is a brighter step of the same hue, not white, so the ground never greys out.
      '--v2-tone-glow': toHex(fullColor(Math.min(.95, lightness + (lightness > .74 ? .07 : .12)), hue)),
      '--v2-tone-ink': white >= 5 ? 'white' : 'var(--v2-stage-pepper)',
      ...whiteInkStage(hue, light),
    };
    paints.set(key, paint);
    return paint;
  }
}

/** Visible width of the pack, so its floor shadow is as wide as the pack and not as the photo. */
function withWidth(product: Pictured | null | undefined, color: PackColor | undefined): StagePaint {
  const width = productPhotoSize(resolveProductImageUrl(product?.imagePath))?.width;
  return { ...(color && packPaint(color)), ...(width && { '--v2-pack-width': width.toFixed(2) }) };
}
export function stageTone(product?: Pictured | null): StagePaint {
  return withWidth(product, packColor(product));
}
/** Same rule for a row. Two neighbours of one colour keep their hue; the second takes another lightness. */
export function stageTones(products: readonly Pictured[]): StagePaint[] {
  let previous: PackColor | undefined;
  return products.map(product => {
    const color = packColor(product);
    const alike = color && previous && Math.abs(turn(color.hue - previous.hue)) < 14 && Math.abs(color.light - previous.light) < 9;
    previous = alike ? { hue: color.hue, light: previous!.light + (previous!.light < 64 ? 9 : -9) } : color;
    return withWidth(product, previous);
  });
}
