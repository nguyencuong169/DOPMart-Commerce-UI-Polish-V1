/** Compact text for product-card badges already marked with a storefront icon. */
export function cardSellerLabel(name: string): string {
  const label = name.trim();
  const compact = label.normalize('NFC').replace(/^quầy(?=$|[\s:–—-])[\s:–—-]*/iu, '');
  return compact || label;
}
