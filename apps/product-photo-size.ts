// Optical size of the longest visible edge in a square product slot.
// Relative to snack bags, not a conversion from grams or ml to length.
const sizes = {
  milk180: 0.76,
  milk110: 0.6,
  milkPack180: 0.92,
  milkPack110: 0.81,
  milkCase: 0.97,
  gumJar: 0.55,
  gumJarLarge: 0.68,
  noodleCup: 0.8,
  can: 0.68,
  sixPack: 0.92,
  canCase: 0.97,
  yogurtCup: 0.5,
  yogurtPack: 0.84,
  smallCandy: 0.71,
  jelly: 0.8,
  // These are upright retail bags, like the 60–68 g snack pouches.
  peanuts: 0.9,
  snack: 0.9,
  riceCrackers: 0.91,
  sausages: 0.85,
} as const;

// Longest visible span (alpha >= 12) in a 192px contain sample.
// Compensate for padding before first paint on the main storefront.
// Restrict the calibration to audited paths so new uploads keep native sizing.
// The last two numbers are the clear space under the pack and its visible width,
// so packs of different shapes can share one floor and one row scale.
const photos: Record<string, [keyof typeof sizes, number, number, number]> = {
  'sku-00058/box.webp': ['milk180', 187, 3, 92],
  'sku-00355/box.webp': ['milk180', 186, 4, 90],
  'sku-00362/box.webp': ['milk110', 172, 11, 106],
  'sku-00058/pack.webp': ['milkPack180', 172, 45, 172],
  'sku-00058/packshot.webp': ['milkPack180', 172, 45, 172],
  'sku-00355/packshot.webp': ['milkPack180', 172, 41, 172],
  'sku-00362/packshot.webp': ['milkPack110', 178, 50, 178],
  'sku-00058/studio-carton.webp': ['milkCase', 168, 18, 166],
  'sku-00355/studio-carton.webp': ['milkCase', 168, 18, 166],
  'sku-00334/studio-product.webp': ['gumJar', 173, 10, 108],
  'sku-00341/studio-product.webp': ['gumJar', 173, 10, 108],
  'sku-00457/studio-product.webp': ['gumJar', 175, 10, 108],
  'sku-20219/studio-product.webp': ['gumJar', 180, 6, 114],
  'sku-80022/studio-product.webp': ['gumJar', 180, 7, 110],
  'sku-80022/packshot.webp': ['gumJar', 172, 10, 96],
  'sku-04990/can.webp': ['can', 166, 14, 110],
  'sku-07617/can.webp': ['can', 186, 4, 132],
  'sku-07617/packshot.webp': ['can', 186, 4, 132],
  'sku-04990/pack.webp': ['sixPack', 172, 35, 172],
  'sku-04990/packshot.webp': ['sixPack', 172, 35, 172],
  'sku-07617/studio-pack.webp': ['sixPack', 166, 37, 179],
  'sku-07617/pack.webp': ['sixPack', 172, 37, 179],
  'sku-07617/studio-carton.webp': ['canCase', 166, 18, 166],
  'sku-05823/studio-cup.webp': ['yogurtCup', 166, 5, 166],
  'sku-13828/studio-cup.webp': ['yogurtCup', 172, 8, 167],
  'sku-05823/studio-product.webp': ['yogurtPack', 173, 8, 172],
  'sku-13828/studio-product.webp': ['yogurtPack', 160, 19, 151],
  'sku-05823/packshot.webp': ['yogurtPack', 173, 8, 172],
  'sku-13828/packshot.webp': ['yogurtPack', 172, 8, 167],
  'sku-27976/studio-product.webp': ['smallCandy', 182, 5, 140],
  'sku-27983/studio-product.webp': ['smallCandy', 180, 6, 142],
  'sku-27990/studio-product.webp': ['smallCandy', 180, 6, 142],
  'sku-03188/packshot.webp': ['jelly', 178, 7, 134],
  'sku-22348/packshot.webp': ['peanuts', 180, 6, 142],
  'sku-23291/packshot.webp': ['peanuts', 180, 6, 144],
  'sku-12255/packshot.webp': ['snack', 182, 6, 158],
  'sku-12880/packshot.webp': ['snack', 187, 3, 140],
  'sku-23352/packshot.webp': ['snack', 187, 3, 140],
  'sku-24908/packshot.webp': ['snack', 176, 8, 144],
  'sku-26078/packshot.webp': ['snack', 176, 8, 141],
  'sku-26122/packshot.webp': ['snack', 184, 4, 136],
  'sku-29031/packshot.webp': ['snack', 182, 5, 134],
  'sku-42276/packshot.webp': ['snack', 180, 6, 146],
  'sku-09943/studio-product.webp': ['riceCrackers', 180, 6, 132],
  'sku-26191/packshot.webp': ['riceCrackers', 180, 6, 134],
  'sku-75708/packshot.webp': ['sausages', 181, 6, 94],
  // Production pilot catalog (13 new SKUs, 14 transparent .webp assets)
  'sku-07156/box.webp': ['milk180', 185, 4, 90],
  'sku-07156/packshot.webp': ['milkPack180', 172, 46, 172],
  'sku-00358/studio-product.webp': ['gumJarLarge', 180, 6, 128],
  'sku-27591/packshot.webp': ['smallCandy', 180, 6, 127],
  'sku-52719/packshot.webp': ['noodleCup', 180, 6, 152],
  'sku-52023/packshot.webp': ['noodleCup', 180, 6, 150],
  'sku-51138/packshot.webp': ['noodleCup', 178, 8, 140],
  'sku-64384/packshot.webp': ['peanuts', 180, 6, 128],
  'sku-23732/packshot.webp': ['peanuts', 180, 6, 128],
  'sku-22331/packshot.webp': ['peanuts', 180, 6, 143],
  'sku-54590/packshot.webp': ['snack', 180, 6, 122],
  'sku-44171/packshot.webp': ['snack', 180, 6, 132],
  'sku-24229/packshot.webp': ['snack', 180, 6, 118],
  'sku-21761/packshot.webp': ['snack', 180, 6, 122],
};

export function productPhotoSize(src?: string) {
  const key = src?.match(/(?:^|\/)uploads\/products\/(sku-\d+\/[\w-]+\.webp)(?:[?#].*)?$/)?.[1];
  const photo = key && photos[key];
  if (!photo) return;
  const [group, span, foot, width] = photo;
  const edge = sizes[group];
  const scale = edge * 192 / span;
  return { edge, scale, foot: scale * foot / 192, width: scale * width / 192, bag: group === 'snack' || group === 'peanuts' || group === 'riceCrackers' };
}


// Compact rows share the catalogue ratios, with a readability floor for
// small tubs and jars and enough gutter for wide multi-packs.
export function compactProductPhotoSize(src?: string) {
  const photo = productPhotoSize(src);
  if (!photo) return;
  const edge = Math.max(.64, Math.min(.98, photo.edge * 1.18));
  return { edge, scale: photo.scale * edge / photo.edge };
}
