/** Neighbors in the supplied catalog order. Never navigate from a combo to a regular SKU. */
export function adjacentComboIds(
  items: readonly { id: string; category: string }[],
  currentId: string,
): { previous: string | undefined; next: string | undefined } {
  const ids = [...new Set(items.filter(item => item.category === 'combo').map(item => item.id))];
  const index = ids.indexOf(currentId);
  if (index < 0) return { previous: undefined, next: undefined };
  return { previous: ids[index - 1], next: ids[index + 1] };
}
