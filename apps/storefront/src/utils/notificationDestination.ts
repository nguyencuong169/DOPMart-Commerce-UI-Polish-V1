/** The notification API may link only to existing Storefront order views or the deals page. */
export function notificationDestination(href: unknown): string | null {
  if (typeof href !== 'string' || href.length > 512) return null;
  if (href === '/deals') return href;

  const group = /^\/group-order\/([a-z\d_-]+)$/i.exec(href);
  if (group && group[0] === href) return `/group-order/${group[1]}`;

  const order = /^\/orders\?order=([a-z\d:%_-]+)$/i.exec(href);
  if (!order || order[0] !== href) return null;
  try {
    const id = decodeURIComponent(order[1]);
    return /^[a-z\d:_-]+$/i.test(id) && !/\s/.test(id)
      ? `/orders?order=${encodeURIComponent(id)}`
      : null;
  } catch {
    return null;
  }
}
