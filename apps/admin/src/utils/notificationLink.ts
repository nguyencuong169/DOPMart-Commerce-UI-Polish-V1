/** Server-supplied links can only open an order inside this Admin app. */
export function notificationOrderRoute(href: string | null): { path: '/orders'; query?: { order: string } } | null {
  if (!href || (href !== '/orders' && !href.startsWith('/orders?'))) return null;

  const query = new URLSearchParams(href.slice('/orders'.length + 1));
  const order = query.get('order');
  if (order === null) return href === '/orders' ? { path: '/orders' } : null;
  if (!order.trim() || order.length > 200 || query.getAll('order').length !== 1) return null;
  return { path: '/orders', query: { order } };
}

/** Prepaid notifications are exact request targets, not payment authorizations. */
export function notificationPrepaidRoute(href: string | null): { path: '/prepaid'; query: { purchase: string } } | null {
  if (!href) return null;
  const match = /^\/prepaid\?purchase=([a-zA-Z0-9_-]{1,100})$/.exec(href);
  return match?.[0] === href ? { path: '/prepaid', query: { purchase: match[1]! } } : null;
}
