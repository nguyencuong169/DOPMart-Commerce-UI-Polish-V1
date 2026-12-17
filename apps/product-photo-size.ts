// Optical size of the longest visible edge in a square product slot.
// Relative to snack bags, not a conversion from grams or ml to length.
const sizes = {
  milk180: 0.76,
  milk110: 0.6,
  milkPack180: 0.92,
  milkPack110: 0.81,
  milkCase: 0.97,
  gumJar: 0.55,
  can: 0.68,
  sixPack: 0.92,
  canCase: 0.97,
  yogurtCup: 0.5,
  yogurtPack: 0.84,
  smallCandy: 0.71,
  jelly: 0.8,
  peanuts: 0.76,
  snack: 0.9,
  riceCrackers: 0.91,
  sausages: 0.85,
} as const;

// Longest visible span (alpha >= 12) in a 192px contain sample.
// Compensate for padding before first paint on the main storefront.
// Restrict the calibration to audited paths so new uploads keep native sizing.
const photos: Record<string, [keyof typeof sizes, number]> = {
  'sku-00058/box.webp': ['milk180', 187],
  'sku-00355/box.webp': ['milk180', 186],
  'sku-00362/box.webp': ['milk110', 172],
  'sku-00058/pack.webp': ['milkPack180', 178],
  'sku-00058/packshot.webp': ['milkPack180', 178],
  'sku-00355/packshot.webp': ['milkPack180', 172],
  'sku-00362/packshot.webp': ['milkPack110', 178],
  'sku-00058/studio-carton.webp': ['milkCase', 168],
  'sku-00355/studio-carton.webp': ['milkCase', 168],
  'sku-00334/studio-product.webp': ['gumJar', 173],
  'sku-00341/studio-product.webp': ['gumJar', 173],
  'sku-00457/studio-product.webp': ['gumJar', 175],
  'sku-20219/studio-product.webp': ['gumJar', 186],
  'sku-80022/studio-product.webp': ['gumJar', 180],
  'sku-80022/packshot.webp': ['gumJar', 172],
  'sku-04990/can.webp': ['can', 166],
  'sku-07617/can.webp': ['can', 186],
  'sku-07617/packshot.webp': ['can', 186],
  'sku-04990/pack.webp': ['sixPack', 172],
  'sku-04990/packshot.webp': ['sixPack', 172],
  'sku-07617/studio-pack.webp': ['sixPack', 166],
  'sku-07617/pack.webp': ['sixPack', 172],
  'sku-07617/studio-carton.webp': ['canCase', 166],
  'sku-05823/studio-cup.webp': ['yogurtCup', 166],
  'sku-13828/studio-cup.webp': ['yogurtCup', 172],
  'sku-05823/studio-product.webp': ['yogurtPack', 173],
  'sku-13828/studio-product.webp': ['yogurtPack', 160],
  'sku-05823/packshot.webp': ['yogurtPack', 173],
  'sku-13828/packshot.webp': ['yogurtPack', 172],
  'sku-27976/studio-product.webp': ['smallCandy', 182],
  'sku-27983/studio-product.webp': ['smallCandy', 180],
  'sku-27990/studio-product.webp': ['smallCandy', 180],
  'sku-03188/packshot.webp': ['jelly', 178],
  'sku-22348/packshot.webp': ['peanuts', 180],
  'sku-23291/packshot.webp': ['peanuts', 180],
  'sku-12255/packshot.webp': ['snack', 182],
  'sku-12880/packshot.webp': ['snack', 187],
  'sku-23352/packshot.webp': ['snack', 187],
  'sku-24908/packshot.webp': ['snack', 176],
  'sku-26078/packshot.webp': ['snack', 177],
  'sku-26122/packshot.webp': ['snack', 185],
  'sku-29031/packshot.webp': ['snack', 184],
  'sku-42276/packshot.webp': ['snack', 180],
  'sku-09943/studio-product.webp': ['riceCrackers', 182],
  'sku-26191/packshot.webp': ['riceCrackers', 180],
  'sku-75708/packshot.webp': ['sausages', 181],
};

export function productPhotoSize(src?: string) {
  const key = src?.match(/(?:^|\/)uploads\/products\/(sku-\d+\/[\w-]+\.webp)(?:[?#].*)?$/)?.[1];
  const photo = key && photos[key];
  if (!photo) return;
  const [group, span] = photo;
  const edge = sizes[group];
  return { edge, scale: edge * 192 / span };
}


// Compact rows share the catalogue ratios, with a readability floor for
// small tubs and jars and enough gutter for wide multi-packs.
export function compactProductPhotoSize(src?: string) {
  const photo = productPhotoSize(src);
  if (!photo) return;
  const edge = Math.max(.64, Math.min(.98, photo.edge * 1.18));
  return { edge, scale: photo.scale * edge / photo.edge };
}
