type CatalogUnit = { id: string; name: string; multiplier: number; imagePath: string | null };

export function orderItemImage(item: {
  unitId: string | null;
  unitName: string | null;
  unitMultiplier: number;
  product: { imagePath: string | null; units: CatalogUnit[] };
}) {
  const { unitId, unitName, unitMultiplier, product } = item;
  const namedUnits = product.units.filter(u => u.multiplier === unitMultiplier && u.name === unitName);
  const unit = unitId
    ? product.units.find(u => u.id === unitId && u.multiplier === unitMultiplier)
    : namedUnits.length === 1 ? namedUnits[0] : undefined;
  // Never pair e.g. a single box with the product's default multipack artwork.
  // Old products without a unit catalog can only safely use their base image.
  return unit?.imagePath || (!unitId && !product.units.length && unitMultiplier === 1
    ? product.imagePath : null);
}
