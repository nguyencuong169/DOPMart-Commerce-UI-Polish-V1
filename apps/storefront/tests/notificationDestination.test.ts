import { describe, expect, it } from 'vitest';
import { classifiedPageDestination, notificationDestination, prepaidPageDestination, sellerOrderFromSearch, sellerOrderLinkId } from '../src/utils/notificationDestination';

describe('Storefront notification destination', () => {
  it('links only to supported order and group views and the deals page', () => {
    expect(notificationDestination('/deals')).toBe('/deals');
    expect(notificationDestination('/rao-vat')).toBe('/rao-vat');
    expect(notificationDestination('/orders?order=order-123')).toBe('/orders?order=order-123');
    expect(notificationDestination('/orders?order=order%3A123')).toBe('/orders?order=order%3A123');
    expect(notificationDestination('/group-order/Office_1-new')).toBe('/group-order/Office_1-new');
  });
  it('allows the canonical seller destination only on versions with seller workspace support',()=>{
    const path='/my-store?order=seller-part_42';
    expect(notificationDestination(path)).toBe(path);
    expect(notificationDestination(path,false)).toBeNull();
    expect(sellerOrderFromSearch('order=seller-part_42')).toBe('seller-part_42');
    expect(sellerOrderFromSearch('order=a&order=b')).toBeNull();
    expect(sellerOrderFromSearch('order=a&next=a')).toBeNull();
    expect(sellerOrderLinkId(['part1'])).toBeNull();
  });
  it.each([
    null, {}, '', '/deals?outside=1', '/deals#details', '/deals\n', 'https://example.com/orders?order=1', '//example.com/path',
    '/\\example.com/orders?order=1', '/orders?order=1&rebuy=1', '/orders?order=1#order',
    '/orders?order=a%0A', '/orders?order=a%2F..', '/orders?order=x%', '/orders?order=',
    '/orders?order=1\n', '/group-order/ABC\n', '/group-order/ABC?ignored=1', '/account',
    '/my-store', '/my-store?order=', '/my-store?order=a&order=b', '/my-store?order=a#seller',
    '/my-store?order=a%2Fb', '/my-store?order=a%0A', '/my-store?order=a\n', '/my-store?order='+'a'.repeat(101),
  ])('rejects invalid or unrelated destination %s', href => expect(notificationDestination(href)).toBeNull());
});


it('allows only exact prepaid request/card destinations, never claim codes', () => {
  for (const url of ['/prepaid', '/prepaid?purchase=qa-purchase_1', '/prepaid?card=qa-card_1']) expect(notificationDestination(url)).toBe(url);
  for (const url of ['/prepaid?purchase=x&card=y', '/prepaid?purchase=x&claim=secret', '/prepaid?card=', '/prepaid?card=a%2Fb', '/prepaid#claim=secret', '/prepaid?card=x&card=y', '/prepaid?card=x\n']) expect(notificationDestination(url)).toBeNull();
});

it('opens an exact prepaid target with an explicit version without relaxing notification safety', () => {
  for (const version of ['v1', 'v2', 'v3']) {
    for (const kind of ['purchase', 'card']) {
      for (const url of [`/prepaid?${kind}=gift_1&ui=${version}`, `/prepaid?ui=${version}&${kind}=gift_1`]) {
        expect(prepaidPageDestination(url)).toEqual({ kind, id: 'gift_1' });
        expect(notificationDestination(url)).toBeNull();
      }
    }
  }
  for (const url of ['/prepaid?purchase=x&ui=v1&claim=secret', '/prepaid?purchase=x&ui=v1&ui=v3', '/prepaid?purchase=x&ui=v4',
    '/prepaid?purchase=x&card=y&ui=v1', '/prepaid?purchase=x&ui=v1#claim=secret', '/prepaid?purchase=x&ui=v1\n',
    '//example.com/prepaid?purchase=x&ui=v1', '/prepaid?purchase=x%2Fy&ui=v1']) {
    expect(prepaidPageDestination(url)).toBeNull();
  }
});

it('voucher reminders open only the exact issuer-qualified wallet target',()=>{
 expect(notificationDestination('/account?tab=vouchers')).toBe('/account?tab=vouchers');
 expect(notificationDestination('/account?tab=vouchers&partnerVoucher=voucher-a')).toBe('/account?tab=vouchers&partnerVoucher=voucher-a');
 for(const url of ['/account?tab=vouchers&partnerVoucher=','/account?tab=vouchers&partnerVoucher=x&redirect=https://example.com','/account?tab=vouchers&partnerVoucher=a%2Fb','/account?tab=vouchers&partnerVoucher=a\n'])expect(notificationDestination(url)).toBeNull();
});


it('opens an exact classified target with an explicit version without accepting extra notification params', () => {
  for (const version of ['v1','v2','v3']) {
    for (const target of ['post=post_1','post=post_1&comment=reply-2']) {
      const expected = target.includes('comment') ? {postId:'post_1',commentId:'reply-2'} : {postId:'post_1',commentId:undefined};
      for (const url of [`/rao-vat?ui=${version}&${target}`, `/rao-vat?${target}&ui=${version}`]) {
        expect(classifiedPageDestination(url)).toEqual(expected);
        expect(notificationDestination(url)).toBeNull();
      }
    }
  }
  for (const url of ['/rao-vat?ui=v1&post=x&ui=v2','/rao-vat?post=x&comment=y&ui=v4','/rao-vat?post=x&comment=y&redirect=z&ui=v1',
    '/rao-vat?post=x%2Fy&ui=v1','/rao-vat?ui=v1&post=x#y','//example.com/rao-vat?post=x&ui=v1']) expect(classifiedPageDestination(url)).toBeNull();
});

it('W01 accepts exact local wallet row links without widening the notification allow-list',()=>{
  expect(prepaidPageDestination('/account/prepaid?card=gift_1')).toEqual({kind:'card',id:'gift_1'});
  expect(prepaidPageDestination('/account/prepaid?ui=v1&purchase=req_1')).toEqual({kind:'purchase',id:'req_1'});
  expect(prepaidPageDestination('/account/prepaid?card=gift_1&claim=secret')).toBeNull();
  expect(notificationDestination('/account/prepaid?card=gift_1')).toBeNull();
});
