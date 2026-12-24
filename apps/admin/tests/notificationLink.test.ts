import { describe, expect, it } from 'vitest';
import { notificationOrderRoute, notificationPrepaidRoute } from '../src/utils/notificationLink';

describe('Admin notification order links', () => {
  it('opens an exact order independently of search and period parameters', () => {
    expect(notificationOrderRoute('/orders?order=DM%200123&period=week')).toEqual({
      path: '/orders', query: { order: 'DM 0123' },
    });
    expect(notificationOrderRoute('/orders')).toEqual({ path: '/orders' });
  });

  it('does not allow navigation outside the supported admin order route', () => {
    for (const href of [
      null, '//third-party.example/orders', 'https://third-party.example/orders',
      '/orders-archive?order=a', '/staff', '/orders?order=', '/orders?order=a&order=b',
      '/orders?order=' + 'x'.repeat(201), '/orders?next=https://third-party.example',
    ]) expect(notificationOrderRoute(href)).toBeNull();
  });
});


it('links only an exact prepaid purchase target', () => {
  expect(notificationPrepaidRoute('/prepaid?purchase=p-42')).toEqual({path:'/prepaid',query:{purchase:'p-42'}});
  for (const href of ['/prepaid','/prepaid?purchase=','/prepaid?purchase=x&purchase=y','/prepaid?purchase=x&claim=secret','/prepaid?card=x','/prepaid?purchase=a%2Fb']) expect(notificationPrepaidRoute(href)).toBeNull();
});
