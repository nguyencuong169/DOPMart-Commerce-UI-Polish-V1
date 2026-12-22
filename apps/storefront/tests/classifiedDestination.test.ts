import { describe, expect, it } from 'vitest';
import { classifiedDestination, notificationDestination } from '../src/utils/notificationDestination';

describe('classified notification targets', () => {
  it('accepts a post, a focused comment and old board-only notices', () => {
    const post = '/rao-vat?post=old-post';
    const reply = post + '&comment=old-comment';
    expect(classifiedDestination(post)).toEqual({ postId: 'old-post' });
    expect(classifiedDestination(reply)).toEqual({ postId: 'old-post', commentId: 'old-comment' });
    for (const url of ['/rao-vat', post, reply]) expect(notificationDestination(url)).toBe(url);
  });

  it.each([
    'https://example.test/rao-vat?post=p', '//example.test/rao-vat?post=p',
    '/rao-vat?post=p&post=second', '/rao-vat?post=p&comment=yes&next=https://example.test',
    '/rao-vat?post=p&comment=', '/rao-vat?post=p#fragment', '/rao-vat?post=%2Forders',
    '/rao-vat?post=p\n', '/rao-vat?comment=c', '/rao-vat?post=' + 'a'.repeat(101),
  ])('rejects a malformed target %j', url => {
    expect(classifiedDestination(url)).toBeNull();
    expect(notificationDestination(url)).toBeNull();
  });
});
