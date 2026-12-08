/** Strip the legacy Base64 payload from every runtime product API response. */
export function withoutLegacyImageData<T extends object>(row: T): Omit<T, 'imageData'> {
  const result: Record<string, unknown> = { ...row };
  delete result.imageData;
  return result as Omit<T, 'imageData'>;
}
