/**
 * Order combo cards so that full rows come first. A card is as many columns wide as it has products,
 * so a row of six takes 2 + 4, 3 + 3 or 2 + 2 + 2. Cards keep their order wherever they can.
 */
export function fillComboRows<T>(items: readonly T[], sizeOf: (item: T) => number, columns: number): T[] {
  const left = [...items], ordered: T[] = [];
  const span = (item: T) => Math.min(columns, Math.max(2, sizeOf(item)));
  while (left.length) {
    const row = [left.shift()!];
    let room = columns - span(row[0]!);
    while (room >= 2) {
      // Prefer the card that closes the row, then one that leaves space for another pair.
      let next = left.findIndex(item => span(item) === room);
      if (next < 0) next = left.findIndex(item => room - span(item) >= 2);
      if (next < 0) next = left.findIndex(item => span(item) < room);
      if (next < 0) break;
      const [card] = left.splice(next, 1);
      row.push(card!); room -= span(card!);
    }
    ordered.push(...row);
  }
  return ordered;
}
