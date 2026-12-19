/** Server-supplied links can only open an order inside this Admin app. */
export function notificationOrderRoute(href: string | null): { path: '/orders'; query?: { order: string } } | null {
  if (!href || (href !== '/orders' && !href.startsWith('/orders?'))) return null;

  const query = new URLSearchParams(href.slice('/orders'.length + 1));
  const order = query.get('order');
  if (order === null) return href === '/orders' ? { path: '/orders' } : null;
  if (!order.trim() || order.length > 200 || query.getAll('order').length !== 1) return null;
  return { path: '/orders', query: { order } };
}
