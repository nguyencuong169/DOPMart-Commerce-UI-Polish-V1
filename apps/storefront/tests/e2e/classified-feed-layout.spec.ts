import { expect, test } from '@playwright/test';
import type { Classified, ClassifiedComment } from '../../src/services/classifieds';

test('classifieds keep optional community content, photo-thread actions and field feedback usable', async ({ page }) => {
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
  entries[1]!.own = true;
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
    const json = path.endsWith('/classifieds') ? { entries, mine: [entries[1]], hiddenCount: 0 }
      : path.endsWith('/profile') ? { id: 'qa', name: 'Khánh Vy', email: 'preview@example.test' }
        : path.endsWith('/notifications') ? { items: [], unreadCount: 0 } : [];
    return route.fulfill({ json });
  });

  await page.goto('/rao-vat');
  const feed = page.locator('.cf-feed');
  const post = feed.locator('.cf-post').filter({ hasText: 'Bàn phím cơ còn mới' });
  const mobile = (page.viewportSize()?.width ?? 1440) <= 767;
  const community = page.getByRole('button', { name: 'Góc DOP', exact: true });
  const authors = page.getByRole('region', { name: 'Đồng nghiệp vừa đăng bài' });
  if (mobile) {
    await expect(community).toHaveAttribute('aria-expanded', 'false');
    await expect(authors).toHaveCount(0);
    await community.click();
    await expect(community).toHaveAttribute('aria-expanded', 'true');
  }
  await expect(authors.getByRole('button')).toHaveCount(8);
  if (mobile) {
    await authors.getByRole('button', { name: 'Xem bài của Minh Anh' }).click();
    const clear = page.getByRole('button', { name: 'Bỏ lọc Minh Anh' });
    await expect(clear).toBeFocused();
    await expect(community).toHaveCount(0);
    await clear.click();
  }
  await expect(post.locator('.cf-gallery img')).toHaveCount(2);
  await post.locator('.cf-gallery img').evaluateAll(images =>
    Promise.all(images.map(image => (image as HTMLImageElement).decode())));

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

  await post.getByRole('button', { name: 'Báo cáo', exact: true }).click();
  await expect(post.getByText('Báo cáo được gửi để xem xét. Tin chỉ ẩn với tài khoản của bạn.')).toBeVisible();

  const compose = page.getByRole('button', { name: 'Đăng bài', exact: true });
  await expect(compose.locator('span')).toBeVisible();
  await expect(page.locator('.cf-composer-prompt')).toHaveCount(0);
  await compose.click();
  const form = page.locator('.cf-form');
  const title = form.getByRole('textbox', { name: /Tiêu đề/ });
  await form.getByRole('button', { name: 'Đăng bài', exact: true }).click();
  await expect(title).toBeFocused();
  await expect(title).toHaveAccessibleDescription('Nhập tiêu đề.');
  await title.fill('Tin thử');
  await expect(title).not.toHaveAttribute('aria-invalid', 'true');
  await form.getByRole('button', { name: 'Đăng bài', exact: true }).click();
  await expect(form.getByRole('textbox', { name: /Nội dung/ })).toBeFocused();
  await form.getByRole('button', { name: 'Hủy', exact: true }).click();
  await expect(compose).toBeFocused();
  const search = page.getByRole('searchbox', { name: 'Tìm bài rao vặt' });
  await search.fill('bàn phím');
  await compose.click();
  await form.getByRole('button', { name: 'Hủy', exact: true }).click();
  await expect(compose).toBeFocused();
  await search.fill('');
  await page.getByRole('button', { name: /^Của tôi/ }).click();
  const edit = feed.locator('.cf-post').filter({ hasText: 'Tin thử 1' }).getByRole('button', { name: 'Sửa', exact: true });
  await edit.click();
  await expect(form.getByRole('textbox', { name: /Tiêu đề/ })).toBeFocused();
  await form.getByRole('button', { name: 'Hủy', exact: true }).click();
  await expect(edit).toBeFocused();
});

test('V3 photo tiles show complete portrait and landscape images for each album size', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('dop_customer_access_token', 'mock-browser-test'));
  await page.route('**/api/**', async route => {
    const path = new URL(route.request().url()).pathname;
    const photo = path.match(/\/uploads\/qa-gallery\/(portrait|landscape)\.svg$/);
    if (photo) {
      const [w, h] = photo[1] === 'portrait' ? [400, 1200] : [1600, 400];
      return route.fulfill({ contentType: 'image/svg+xml', body:
        `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="${w}" height="${h}" fill="white" stroke="red" stroke-width="24"/></svg>` });
    }
    const created = Date.now();
    const entries: Classified[] = [1, 2, 3, 4].map(count => ({
      id: `album-${count}`, title: `Album ${count}`, author: 'Minh Anh', type: 'Cần bán',
      body: 'Ảnh kiểm thử', contact: 'Nhắn mình', detail: '100.000đ',
      created: created - count * 60_000, until: created + 86_400_000,
      own: false, ended: false, expired: false, version: 1, likeCount: 0, commentCount: 0,
      liked: false, reaction: null, reactions: { heart: 0, haha: 0, wow: 0, sad: 0 },
      images: Array.from({ length: count }, (_, i) => ({
        id: `album-${count}-photo-${i}`, url: `/uploads/qa-gallery/${i % 2 ? 'landscape' : 'portrait'}.svg`,
      })),
    }));
    return route.fulfill({ json: path.endsWith('/classifieds') ? { entries, mine: [], hiddenCount: 0 }
      : path.endsWith('/profile') ? { id: 'qa', name: 'Khánh Vy', email: 'preview@example.test' }
        : path.endsWith('/notifications') ? { items: [], unreadCount: 0 } : [] });
  });
  await page.goto('/rao-vat');
  const galleries = page.locator('.v3-classifieds .cf-feed .cf-gallery');
  test.skip(!await page.locator('.v3-classifieds').count(), 'V3-only styling');
  await expect(galleries).toHaveCount(4);
  for (const count of [1, 2, 3, 4]) {
    const gallery = galleries.and(page.locator(`[data-count="${count}"]`));
    const photos = gallery.locator('.cf-shot img');
    await expect(photos).toHaveCount(count);
    for (const img of await photos.all()) {
      await img.scrollIntoViewIfNeeded();
      await img.evaluate(image => (image as HTMLImageElement).decode());
      expect(await img.evaluate(node => {
        const image = node as HTMLImageElement;
        const { width, height, left, right, top, bottom } = image.getBoundingClientRect();
        const gallery = image.closest('.cf-gallery')!.getBoundingClientRect();
        return getComputedStyle(image).objectFit === 'contain' && width > 0 && height > 0 &&
          left >= gallery.left - 0.5 && right <= gallery.right + 0.5 &&
          top >= gallery.top - 0.5 && bottom <= gallery.bottom + 0.5 &&
          document.documentElement.scrollWidth <= innerWidth;
      })).toBe(true);
    }
  }
  const opener = galleries.first().locator('.cf-shot').first();
  const source = await opener.locator('img').getAttribute('src');
  await opener.focus();
  await opener.press('Enter');
  const lightbox = page.getByRole('dialog', { name: 'Xem ảnh' });
  await expect(lightbox).toBeVisible();
  await expect(lightbox.locator('img')).toHaveAttribute('src', source!);
  await page.keyboard.press('Escape');
  await expect(lightbox).not.toBeVisible();
  await expect(opener).toBeFocused();
});
