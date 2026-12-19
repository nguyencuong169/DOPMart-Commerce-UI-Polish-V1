import { describe, expect, it } from 'vitest';
import { notificationDestination } from '../src/utils/notificationDestination';

describe('Storefront notification destination', () => {
  it('links only to supported order and group views and the deals page', () => {
    expect(notificationDestination('/deals')).toBe('/deals');
    expect(notificationDestination('/orders?order=order-123')).toBe('/orders?order=order-123');
    expect(notificationDestination('/orders?order=order%3A123')).toBe('/orders?order=order%3A123');
    expect(notificationDestination('/group-order/Office_1-new')).toBe('/group-order/Office_1-new');
  });
  it.each([
    null, {}, '', '/deals?outside=1', '/deals#details', '/deals\n', 'https://example.com/orders?order=1', '//example.com/path',
    '/\\example.com/orders?order=1', '/orders?order=1&rebuy=1', '/orders?order=1#order',
    '/orders?order=a%0A', '/orders?order=a%2F..', '/orders?order=x%', '/orders?order=',
    '/orders?order=1\n', '/group-order/ABC\n', '/group-order/ABC?ignored=1', '/account',
  ])('rejects invalid or unrelated destination %s', href => expect(notificationDestination(href)).toBeNull());
});
