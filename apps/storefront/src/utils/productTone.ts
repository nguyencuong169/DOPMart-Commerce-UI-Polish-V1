import type { InjectionKey, Ref } from 'vue';

export type ProductTone = 'blue' | 'sky' | 'teal' | 'green' | 'amber' | 'orange' | 'rose' | 'violet' | 'slate';
export const productToneKey: InjectionKey<Ref<ProductTone>> = Symbol('studioProductTone');

const ranges: readonly [ProductTone, number][] = [
  ['rose', 0], ['orange', 27], ['amber', 53], ['green', 119], ['teal', 170],
  ['sky', 199], ['blue', 231], ['violet', 283], ['rose', 332],
];

/** Map an artwork's strongest colour family onto the Studio token set.
 * Transparent pixels, near-white photo backdrops and dark shadows are not part of the packaging.
 */
export function productToneFromPixels(pixels: Uint8ClampedArray): ProductTone {
  const scores = new Map<ProductTone, number>();
  let opaque = 0;
  for (let i = 0; i + 3 < pixels.length; i += 4) {
    if (pixels[i + 3] < 128) continue;
    opaque++;
    const [r, g, b] = [pixels[i], pixels[i + 1], pixels[i + 2]];
    const hi = Math.max(r,g,b), lo = Math.min(r,g,b), spread = hi - lo;
    if (spread < 25 || hi < 72) continue;
    const hue = ((hi === r ? (g-b)/spread : hi === g ? 2+(b-r)/spread : 4+(r-g)/spread) * 60 + 360) % 360;
    const distance = (center: number) => Math.min(Math.abs(center-hue), 360-Math.abs(center-hue));
    const [tone] = ranges.reduce((a,b) => distance(a[1]) <= distance(b[1]) ? a : b);
    scores.set(tone, (scores.get(tone) ?? 0) + Math.sqrt(spread / 255));
  }
  const best = [...scores.entries()].sort((a,b) => b[1]-a[1])[0];
  if (!opaque) return 'blue';
  return best && best[1] >= opaque * .038 ? best[0] : 'slate';
}

const cache = new Map<string, ProductTone>();
/** No image is uploaded or rewritten; read a 48px sample from an authorized image in the browser. */
export function sampleProductTone(src: string, signal: AbortSignal): Promise<ProductTone> {
  const saved = cache.get(src);
  if (!src || signal.aborted) return Promise.resolve('blue');
  if (saved) return Promise.resolve(saved);
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    function done(tone: ProductTone) {
      img.onload = img.onerror = null;
      signal.removeEventListener('abort', abort);
      resolve(tone);
    }
    function abort() { done('blue'); }
    signal.addEventListener('abort', abort, { once: true });
    img.onerror = () => done('blue');
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        const size = 48;
        canvas.width = canvas.height = size;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx || !img.naturalWidth || !img.naturalHeight) return done('blue');
        const scale = size / Math.max(img.naturalWidth,img.naturalHeight);
        const w = img.naturalWidth*scale, h = img.naturalHeight*scale;
        ctx.drawImage(img,(size-w)/2,(size-h)/2,w,h);
        const tone = productToneFromPixels(ctx.getImageData(0,0,size,size).data);
        if (cache.size >= 120) cache.delete(cache.keys().next().value ?? '');
        cache.set(src,tone);
        done(tone);
      } catch {
        done('blue'); // Keep actual artwork and the neutral Studio base if reading is unavailable.
      }
    };
    img.src = src;
  });
}
