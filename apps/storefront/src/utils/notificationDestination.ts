export type ClassifiedDestination = { postId: string; commentId?: string };

export function classifiedDestination(value: unknown): ClassifiedDestination | null {
  if (typeof value !== 'string') return null;
  const match = /^\/rao-vat\?post=([a-zA-Z0-9_-]{1,100})(?:&comment=([a-zA-Z0-9_-]{1,100}))?$/.exec(value);
  if (!match || match[0] !== value) return null;
  return { postId: match[1]!, ...(match[2] ? { commentId: match[2] } : {}) };
}

/** The local route may carry the storefront selector; notification hrefs stay canonical. */
export function classifiedPageDestination(value: unknown): ClassifiedDestination | null {
  const canonical = classifiedDestination(value);
  if (canonical || typeof value !== 'string') return canonical;
  const first = value.replace(/^\/rao-vat\?ui=v[123]&/, '/rao-vat?');
  return classifiedDestination(first !== value ? first : value.replace(/&ui=v[123]$/, ''));
}

/** Strictly validate the seller suborder ID, not the customer order ID. */
export function sellerOrderLinkId(value: unknown): string | null {
  return typeof value === 'string' && /^[a-z0-9_-]{1,100}$/i.test(value) && !/\s/.test(value)
    ? value : null;
}

export function sellerOrderFromSearch(query: string | undefined): string | null {
  const search = new URLSearchParams(query);
  const values = search.getAll('order');
  return values.length === 1 && [...search].length === 1 ? sellerOrderLinkId(values[0]) : null;
}

export function sellerOrderNotificationId(href: unknown): string | null {
  if (typeof href !== 'string') return null;
  const match = /^\/my-store\?order=([a-z0-9_-]{1,100})$/i.exec(href);
  return match?.[0] === href && href.startsWith('/my-store?order=') ? match[1] : null;
}

/** Only exact, same-origin prepaid targets. No claim token is accepted here. */
export function prepaidDestination(value: unknown): { kind: 'purchase' | 'card'; id: string } | null {
  if (typeof value !== 'string') return null;
  const match = /^\/prepaid\?(purchase|card)=([a-zA-Z0-9_-]{1,100})$/.exec(value);
  return match && match[0] === value ? { kind: match[1] as 'purchase' | 'card', id: match[2]! } : null;
}

/** A page may also carry the storefront's explicit UI selector. Keep the notification
 * allow-list strict; this helper is only for the already-open local route. */
export function prepaidPageDestination(value: unknown): ReturnType<typeof prepaidDestination> {
  // Dedicated V1 wallet accepts the same exact row targets locally. This does
  // not broaden the separate notification href allow-list or accept claim codes.
  const local = typeof value === 'string' ? value.replace(/^\/account\/prepaid\?/, '/prepaid?') : value;
  const canonical = prepaidDestination(local);
  if (canonical || typeof local !== 'string') return canonical;
  const match = /^\/prepaid\?(?:(purchase|card)=([a-zA-Z0-9_-]{1,100})&ui=v[123]|ui=v[123]&(purchase|card)=([a-zA-Z0-9_-]{1,100}))$/.exec(local);
  if (!match || match[0] !== local) return null;
  return prepaidDestination('/prepaid?' + (match[1] ?? match[3]) + '=' + (match[2] ?? match[4]));
}

export function voucherWalletDestination(href:unknown): boolean {
  if(href==='/account?tab=vouchers')return true;
  if(typeof href!=='string')return false;
  const match=/^\/account\?tab=vouchers&partnerVoucher=[a-zA-Z0-9_-]{1,200}$/.exec(href);
  return match?.[0]===href;
}

/** The notification API may link only to supported first-party order views, the deals page, the prepaid card page or the classifieds board. */
export function notificationDestination(href: unknown, supportsSellerOrders = true): string | null {
  if (typeof href !== 'string' || href.length > 512) return null;
  if(voucherWalletDestination(href))return href;
  if (href === '/deals' || href === '/rao-vat' || href === '/prepaid' || prepaidDestination(href) || classifiedDestination(href)) return href;
  if (supportsSellerOrders && sellerOrderNotificationId(href)) return href;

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
