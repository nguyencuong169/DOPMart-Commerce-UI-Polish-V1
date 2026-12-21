/** Visual-only packshots; never use the bounded result for purchase or stock. */
export function comboCardPackshots<T>(lines: readonly { product: T; quantity: number }[]) {
  const valid = lines.filter(({ quantity }) => Number.isSafeInteger(quantity) && quantity > 0);
  const count = valid.reduce((sum, { quantity }) => sum + quantity, 0);
  const visible = valid.slice(0, 4);
  let spare = 4 - visible.length;
  const items = visible.flatMap(({ product, quantity }) => {
    const additional = Math.min(spare, quantity - 1);
    spare -= additional;
    return Array.from({ length: 1 + additional }, () => product);
  });
  return { items, remaining: count - items.length };
}
