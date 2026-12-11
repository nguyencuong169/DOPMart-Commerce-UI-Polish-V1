type Fit = { scale: number; x: number; y: number };
export const naturalPackshotFit: Fit = { scale: 1, x: 0, y: 0 };

/** Fit the visible subject inside a square without altering or replacing the original asset. */
export function framePackshotAlpha(pixels: Uint8ClampedArray, side: number): Fit {
  if (!Number.isInteger(side) || side < 2 || pixels.length !== side * side * 4) return naturalPackshotFit;
  const rows = new Uint16Array(side);
  const cols = new Uint16Array(side);
  for (let y = 0; y < side; y++) for (let x = 0; x < side; x++) {
    if (pixels[(y * side + x) * 4 + 3] >= 128) { rows[y]++; cols[x]++; }
  }
  const minHits = Math.max(2, Math.round(side * .035));
  const x0 = cols.findIndex(n => n >= minHits);
  const last = (counts: Uint16Array) => {
    for (let i = counts.length - 1; i >= 0; i--) if (counts[i] >= minHits) return i;
    return -1;
  };
  const x1 = last(cols);
  const y0 = rows.findIndex(n => n >= minHits);
  const y1 = last(rows);
  if (x0 < 0 || y0 < 0) return naturalPackshotFit;
  const width = (x1 + 1 - x0) / side;
  const height = (y1 + 1 - y0) / side;
  const longest = Math.max(width, height);
  if (longest < .25) return naturalPackshotFit;
  const scale = Math.min(1.5, .88 / longest);
  return {
    scale,
    x: 100 * (.5 - (x0 + (x1 + 1 - x0) / 2) / side) * scale,
    y: 100 * (.5 - (y0 + (y1 + 1 - y0) / 2) / side) * scale,
  };
}

const fitCache = new Map<string, Fit>();
export function measurePackshot(img: HTMLImageElement) {
  const id = img.currentSrc || img.src;
  const cached = fitCache.get(id);
  if (cached) return cached;
  if (!img.naturalWidth || !img.naturalHeight) return naturalPackshotFit;
  const side = 64;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = side;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) return naturalPackshotFit;
  const ratio = side / Math.max(img.naturalWidth, img.naturalHeight);
  const w = img.naturalWidth * ratio, h = img.naturalHeight * ratio;
  try {
    context.drawImage(img, (side - w) / 2, (side - h) / 2, w, h);
    const fit = framePackshotAlpha(context.getImageData(0, 0, side, side).data, side);
    if (fitCache.size >= 256) fitCache.delete(fitCache.keys().next().value ?? '');
    fitCache.set(id, fit);
    return fit;
  } catch {
    // A non-CORS image still renders normally in the fixed contain frame.
    return naturalPackshotFit;
  }
}
