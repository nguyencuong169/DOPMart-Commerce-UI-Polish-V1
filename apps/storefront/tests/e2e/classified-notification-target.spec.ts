import { expect, test } from '@playwright/test';

test('a notification opens a comment beyond the shown feed, with an unavailable-post fallback', async ({ page }) => {
  const now = Date.now();
  const post = { id: 'older', type: 'Cần bán', title: 'Bàn phím cơ', body: 'Bài viết cũ', contact: 'Nhắn mình',
    detail: '250.000đ', own: false, created: now - 100_000, until: now + 600_000, ended: false,
    expired: false, version: 1, author: 'Minh Anh', likeCount: 1, liked: false, commentCount: 2,
    reaction: null, reactions: { heart: 1, haha: 0, wow: 0, sad: 0 }, images: [] };
  const comment = { id: 'old-comment', author: 'Hà Linh', own: false, body: 'Cần bạn xác nhận',
    created: now - 80_000, parentId: null, likeCount: 0, liked: false };
  const notice = { id: 'mention', kind: 'classified_mention', title: 'Bạn được nhắc tên',
    body: 'Bình luận cũ', href: '/rao-vat?post=older&comment=old-comment',
    createdAt: new Date(now).toISOString(), readAt: null };
  let removed = false;
  let requestedComment = false;
  await page.addInitScript(() => localStorage.setItem('dop_customer_access_token', 'mock-browser-test'));
  await page.route('**/api/**', route => {
    const { pathname, searchParams } = new URL(route.request().url());
    if (pathname.endsWith('/notifications/events')) return route.fulfill({ contentType: 'text/event-stream', body: ': idle\n\n' });
    if (pathname.endsWith('/mention/read')) return route.fulfill({ status: 503, json: {} });
    if (pathname.endsWith('/classifieds/older')) return route.fulfill({ status: removed ? 404 : 200, json: removed ? {} : post });
    if (pathname.endsWith('/older/comments')) {
      requestedComment = searchParams.get('focus') === comment.id;
      return route.fulfill({ json: { comments: [comment, { ...comment, id: 'other', author: 'Hà Lan' }] } });
    }
    if (pathname.endsWith('/older/reactions')) return route.fulfill({ json: {
      reactions: [{ author: 'Quỳnh Mai', reaction: 'heart', own: false }],
    } });
    return route.fulfill({ json: pathname.endsWith('/profile') ? { id: 'qa', name: 'Khánh Vy' }
      : pathname.endsWith('/notifications') ? { items: [notice], unreadCount: 1 }
        : pathname.endsWith('/classifieds') ? { entries: [], mine: [], hiddenCount: 0 } : [] });
  });

  await page.goto('/');
  await page.getByRole('button', { name: /^Thông báo(?:,|$)/ }).click();
  await page.getByRole('link', { name: 'Xem bình luận: Bạn được nhắc tên' }).click();
  const focused = page.locator('#cf-comment-old-comment');
  await expect(focused).toBeFocused();
  await expect(focused).toBeInViewport();
  expect(requestedComment).toBe(true);
  await page.reload();
  await expect(focused).toBeFocused();

  const composer = page.getByRole('combobox', { name: 'Viết bình luận' });
  await composer.fill('@quynh');
  await expect(page.getByRole('option', { name: /Quỳnh Mai/ })).toBeVisible();
  await composer.fill('@ha');
  await composer.press('ArrowDown');
  const highlighted = page.locator('[role=option][aria-selected=true]');
  await expect(composer).toHaveAttribute('aria-activedescendant', (await highlighted.getAttribute('id'))!);
  await composer.press('Tab');
  await expect(composer).not.toBeFocused();
  await expect(composer).toHaveValue('@ha');
  await composer.fill('@hal');
  await composer.press('Escape');
  await expect(composer).toHaveValue('@hal');
  await expect(page.getByRole('listbox')).toHaveCount(0);

  removed = true;
  await page.reload();
  await expect(page.getByText('Tin này không còn hiển thị hoặc bạn đã ẩn tin.', { exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: post.title })).toHaveCount(0);
});
