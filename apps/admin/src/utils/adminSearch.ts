function normalizeSearchText(value: unknown): string {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('vi')
    .replace(/đ/g, 'd')
    .trim();
}

export function matchesAdminSearch(query: string, ...values: unknown[]): boolean {
  const normalizedQuery = normalizeSearchText(query);
  const searchableText = values
    .flatMap((value) => Array.isArray(value) ? value : [value])
    .map(normalizeSearchText)
    .join(' ');
  return !normalizedQuery || searchableText.includes(normalizedQuery);
}
