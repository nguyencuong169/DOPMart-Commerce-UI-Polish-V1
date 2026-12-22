import { expect, test } from '@playwright/test';
import type { Classified, ClassifiedComment } from '../../src/services/classifieds';

test('recent-author rail stays local and photo-thread actions remain inside the viewport', async ({ page }) => {
  const now = Date.now();
  const comment: ClassifiedComment = {
    id: 'first', author: 'Hà Linh', own: false, body: 'Cho mình xem thêm ảnh nhé.',
    created: now, parentId: null, likeCount: 0, liked: false,
  };
  const entries: Classified[] = Array.from({ length: 8 }, (_, i) => ({
    id: `listing-${i}`, author: i ? `Đồng nghiệp ${i}` : 'Minh Anh',
    title: i ? `Tin thử ${i}` : 'Bàn phím cơ còn mới', type: 'Cần bán',
    body: 'Có thể xem tại văn phòng.', contact: 'Nhắn mình', detail: '250.000đ',
    created: now - i * 60_000, until: now + 86_400_000, own: false, ended: false, expired: false, version: 1,
    likeCount: 0, commentCount: 1, liked: false, reaction: null,
    reactions: { heart: 0, haha: 0, wow: 0, sad: 0 },
    images: i ? [] : [0, 1].map(n => ({ id: `photo-${n}`, url: `/uploads/qa-rao/${n}.svg` })),
  }));
  const submitted: unknown[] = [];
  await page.addInitScript(() => localStorage.setItem('dop_customer_access_token', 'mock-browser-test'));
  await page.route('**/api/**', async route => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    if (/\/uploads\/qa-rao\/[01]\.svg$/.test(path)) return route.fulfill({
      contentType: 'image/svg+xml',
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="800"><rect width="1200" height="800"/></svg>',
    });
    if (path.endsWith('/listing-0/comments')) {
      if (req.method() === 'POST') {
        const payload = req.postDataJSON();
        submitted.push(payload);
        return route.fulfill({ json: { ...comment, id: 'sent', body: payload.body, own: true, author: 'Khánh Vy' } });
      }
      return route.fulfill({ json: { comments: [comment] } });
    }
    if (req.method() !== 'GET') return route.fulfill({ status: 405, json: {} });
    const json = path.endsWith('/classifieds') ? { entries, mine: [], hiddenCount: 0 }
      : path.endsWith('/profile') ? { id: 'qa', name: 'Khánh Vy', email: 'preview@example.test' }
        : path.endsWith('/notifications') ? { items: [], unreadCount: 0 } : [];
    return route.fulfill({ json });
  });

  await page.goto('/rao-vat');
  const feed = page.locator('.cf-feed');
  const post = feed.locator('.cf-post').filter({ hasText: 'Bàn phím cơ còn mới' });
  const rail = page.locator('.cf-stories ul');
  await expect(rail.locator('li')).toHaveCount(8);
  await expect(post.locator('.cf-gallery img')).toHaveCount(2);
  await post.locator('.cf-gallery img').evaluateAll(images =>
    Promise.all(images.map(image => (image as HTMLImageElement).decode())));
  const railSize = await rail.evaluate(el => ({ width: el.clientWidth, scroll: el.scrollWidth, vw: innerWidth }));
  if (railSize.vw <= 390) expect(railSize.scroll).toBeGreaterThan(railSize.width);

  await post.getByRole('button', { name: 'Bình luận', exact: true }).click();
  const input = post.locator('.cf-reply input');
  await input.fill('@ha');
  await expect(post.getByRole('option', { name: 'Hà Linh' })).toBeVisible();
  const send = post.getByRole('button', { name: 'Gửi bình luận', exact: true });
  expect(await send.evaluate(button => {
    const box = button.getBoundingClientRect();
    const card = button.closest('.cf-post')!.getBoundingClientRect();
    return document.documentElement.scrollWidth <= innerWidth && card.left >= -0.5 &&
      card.right <= innerWidth + 0.5 && box.left >= card.left && box.right <= card.right;
  })).toBe(true);
  await input.fill('Bình luận kiểm thử');
  await send.click();
  await expect(post.getByText('Bình luận kiểm thử', { exact: true })).toBeVisible();
  expect(submitted).toEqual([{ body: 'Bình luận kiểm thử' }]);
});
