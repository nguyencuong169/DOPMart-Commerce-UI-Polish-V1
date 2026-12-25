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

  await page.goto(process.env.QA_UI ? `/rao-vat?ui=${process.env.QA_UI}` : '/rao-vat');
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
  // One photo stands for the album; the viewer holds the rest.
  await expect(post.locator('.cf-cover img')).toHaveCount(1);
  await expect(post.locator('.cf-cover')).toContainText('1/2');
  await post.locator('.cf-cover img').evaluate(image => (image as HTMLImageElement).decode());

  // The comment button carries its own total, so there is no separate counts row.
  await expect(post.locator('.cf-counts')).toHaveCount(0);
  await post.getByRole('button', { name: /^Bình luận\s*1$/ }).click();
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

  await post.getByRole('button', { name: 'Thêm thao tác' }).click();
  await post.getByRole('button', { name: 'Báo cáo', exact: true }).click();
  await expect(post.getByText('Báo cáo được gửi để xem xét. Tin chỉ ẩn với tài khoản của bạn.')).toBeVisible();
  if(process.env.QA_UI!=='v3'){
    const reason=post.getByRole('button',{name:/^Lý do báo cáo:/});
    await expect(reason).toBeFocused();
    await reason.click();
    const list=post.getByRole('listbox',{name:'Lý do báo cáo'});
    await expect(list).toBeVisible();
    const target=list.getByRole('option').last();
    const label=await target.textContent();
    await target.click();
    await expect(reason).toHaveAccessibleName(new RegExp(label!.trim()));
    await expect(reason).toBeFocused();
    await reason.click();await page.keyboard.press('Escape');
    await expect(list).toHaveCount(0);
    await expect(reason).toBeFocused();
    await post.getByRole('button',{name:'Hủy',exact:true}).click();
  }

  const compose = page.getByRole('button', { name: 'Đăng bài', exact: true });
  await expect(compose.locator('span')).toBeVisible();
  // V1 opens the feed with the colleague's own prompt; V3 keeps the bar button only.
  await expect(page.locator('.cf-composer-prompt')).toHaveCount(process.env.QA_UI === 'v3' ? 0 : 1);
  await compose.click();
  const form = page.locator('.cf-form');
  const title = form.getByRole('textbox', { name: /Tiêu đề/ });
  // No chuyên mục is assumed: a sale must not go out as "Chia sẻ" by accident.
  await form.getByRole('button', { name: 'Đăng bài', exact: true }).click();
  await expect(form.getByText('Chọn loại tin.')).toBeVisible();
  await form.getByRole('button', { name: 'Chia sẻ', exact: true }).click();
  await form.getByRole('button', { name: 'Đăng bài', exact: true }).click();
  await expect(title).toBeFocused();
  await expect(title).toHaveAccessibleDescription('Nhập tiêu đề.');
  await title.fill('Tin thử');
  await expect(title).not.toHaveAttribute('aria-invalid', 'true');
  await form.getByRole('button', { name: 'Đăng bài', exact: true }).click();
  await expect(form.getByRole('textbox', { name: /Nội dung/ })).toBeFocused();
  await form.getByRole('button', { name: 'Lưu nháp và đóng', exact: true }).click();
  await expect(compose).toBeFocused();
  // The draft survives closing and a reload, and can be thrown away.
  await page.reload();
  await compose.click();
  await expect(title).toHaveValue('Tin thử');
  await form.getByRole('button', { name: 'Xóa nháp' }).click();
  await expect(title).toHaveValue('');
  await form.getByRole('button', { name: 'Hủy', exact: true }).click();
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

test('the photo viewer shows complete portrait and landscape images for each album size', async ({ page }) => {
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
  await page.goto(process.env.QA_UI ? `/rao-vat?ui=${process.env.QA_UI}` : '/rao-vat');
  const covers = page.locator('.cf-feed .cf-cover');
  await expect(covers).toHaveCount(4);
  const lightbox = page.getByRole('dialog', { name: 'Xem ảnh' });
  for (const count of [1, 2, 3, 4]) {
    const cover = page.locator(`#cf-post-album-${count} .cf-cover`);
    await cover.focus();
    await cover.press('Enter');
    await expect(lightbox).toBeVisible();
    for (let n = 1; n <= count; n++) {
      if (count > 1) await expect(lightbox.getByRole('status')).toHaveText(`${n} / ${count}`);
      const photo = lightbox.locator('img');
      await photo.evaluate(image => (image as HTMLImageElement).decode());
      expect(await photo.evaluate(image => {
        const { width, height, left, right, top, bottom } = image.getBoundingClientRect();
        return getComputedStyle(image).objectFit === 'contain' && width > 0 && height > 0
          && left >= -0.5 && right <= innerWidth + 0.5 && top >= -0.5 && bottom <= innerHeight + 0.5;
      })).toBe(true);
      if (n < count) await page.keyboard.press('ArrowRight');
    }
    await page.keyboard.press('Escape');
    await expect(lightbox).not.toBeVisible();
    await expect(cover).toBeFocused();
  }
});

for (const ui of ['v1', 'v3']) {
  test(`${ui}: a #tag filter is visible, the price leads the post and uneven posts leave no hole`, async ({ page }) => {
    const now = Date.now();
    const entries: Classified[] = Array.from({ length: 5 }, (_, i) => ({
      id: `flow-${i}`, author: `Đồng nghiệp ${i + 1}`, title: `Tin số ${i}`, type: 'Cần bán',
      body: `${'Mô tả món đồ. '.repeat(i % 2 ? 30 : 1)}#the${i} #chung`, contact: 'Nhắn mình', detail: '100.000đ',
      created: now - i * 60_000, until: now + 86_400_000, own: false, ended: false, expired: false, version: 1,
      likeCount: 3, commentCount: 2, liked: false, reaction: null, reactions: { heart: 3, haha: 0, wow: 0, sad: 0 }, images: [],
    }));
    await page.addInitScript(() => localStorage.setItem('dop_customer_access_token', 'mock-browser-test'));
    await page.route('**/api/**', route => {
      const path = new URL(route.request().url()).pathname;
      return route.fulfill({ json: path.endsWith('/classifieds') ? { entries, mine: [], hiddenCount: 0 }
        : path.endsWith('/profile') ? { id: 'qa', name: 'Khánh Vy', email: 'preview@example.test' }
          : path.endsWith('/notifications') ? { items: [], unreadCount: 0 } : [] });
    });
    await page.goto(`/rao-vat?ui=${ui}`);
    const posts = page.locator('.cf-feed .cf-post');
    await expect(posts).toHaveCount(5);

    // Cards keep their own height and never overlap; vertical gaps inside a column stay small.
    await expect.poll(() => posts.evaluateAll(cards => {
      const boxes = cards.map(card => card.getBoundingClientRect());
      const inner = cards.every(card => card.getBoundingClientRect().height - card.querySelector('article')!.getBoundingClientRect().height < 4);
      const gaps = boxes.flatMap(a => boxes.filter(b => b !== a && Math.abs(b.left - a.left) < 2 && b.top >= a.top)
        .map(b => b.top - a.bottom).sort((x, y) => x - y).slice(0, 1));
      return inner && gaps.every(gap => gap > -2 && gap < 24);
    })).toBe(true);

    const first = posts.first();
    expect(await first.evaluate(card => !!(card.querySelector('.cf-detail')!
      .compareDocumentPosition(card.querySelector('.cf-body')!) & Node.DOCUMENT_POSITION_FOLLOWING))).toBe(true);
    await expect(first.getByRole('button', { name: 'Thả tim, 3 cảm xúc' })).toBeVisible();
    await expect(first.getByRole('button', { name: 'Hỏi mua' })).toBeVisible();
    const rows = await first.locator('.cf-actions button').evaluateAll(all => new Set(all.map(b => {
      const { top, height } = b.getBoundingClientRect(); return Math.round((top + height / 2) / 8);
    })).size);
    expect(rows).toBe(1);

    // A long description is folded, and opening it reveals the tag at its end.
    await posts.nth(3).getByRole('button', { name: 'Xem thêm' }).click();
    await posts.nth(3).getByRole('button', { name: '#the3' }).click();
    await expect(posts).toHaveCount(1);
    const chip = page.getByRole('button', { name: 'Bỏ lọc #the3' });
    await expect(chip).toBeInViewport({ ratio: 1 });
    const all = page.locator('.cf-cat[data-kind=all]');
    await expect(all).toHaveAttribute('aria-pressed', 'false');
    await expect(page).toHaveURL(/[?&]the=the3/);
    await page.reload();
    await expect(posts).toHaveCount(1);
    await all.click();
    await expect(chip).toHaveCount(0);
    await expect(posts).toHaveCount(5);

    // Phones get the hot topics above the feed, because Góc DOP sits below it.
    const hot = page.getByRole('group', { name: 'Chủ đề đang hot' });
    if (page.viewportSize()!.width <= 767) {
      await hot.getByRole('button', { name: '#chung, 5 bài' }).click();
      await expect(page.getByRole('button', { name: 'Bỏ lọc #chung' })).toBeInViewport({ ratio: 1 });
      await expect(hot.getByRole('button', { name: '#chung, 5 bài' })).toHaveAttribute('aria-pressed', 'true');
    } else {
      await expect(hot).toBeHidden();
    }
  });

  test(`${ui}: full bleed board releases the entire rail track when collapsed`, async ({ page }) => {
    const now = Date.now();
    const entries: Classified[] = [0, 1, 2].map(i => ({
      id: `wide-${i}`, author: `Đồng nghiệp ${i + 1}`,
      title: ['Bàn phím cơ còn mới', 'Tìm sách tiếng Anh', 'Rủ gọi đồ ăn chiều'][i]!,
      type: i === 1 ? 'Cần mua' : 'Cần bán', body: 'Trao đổi cùng đồng nghiệp tại văn phòng. #congdong',
      contact: 'Nhắn mình', detail: '100.000đ', created: now - i * 60000, until: now + 86400000,
      own: i === 0, ended: false, expired: false, version: 1, likeCount: 0, commentCount: 0,
      liked: false, reaction: null, reactions: { heart: 0, haha: 0, wow: 0, sad: 0 }, images: [],
    }));
    await page.addInitScript(() => localStorage.setItem('dop_customer_access_token', 'mock-browser-test'));
    await page.route('**/api/**', route => {
      const path = new URL(route.request().url()).pathname;
      return route.fulfill({ json: path.endsWith('/classifieds') ? { entries, mine: [entries[0]], hiddenCount: 0 }
        : path.endsWith('/profile') ? { id: 'qa', name: 'Khánh Vy', email: 'preview@example.test' }
          : path.endsWith('/notifications') ? { items: [], unreadCount: 0 } : [] });
    });
    await page.goto(`/rao-vat?ui=${ui}`);
    await expect(page.locator(ui === 'v3' ? '.v3-classifieds' : '.cf-page')).toBeVisible();
    await expect(page.locator('.cf-feed .cf-post')).toHaveCount(3);
    const width = page.viewportSize()!.width;
    const toggle = page.locator('.cf-rail-toggle');
    const rail = page.locator('#cf-rail');
    const metrics = () => page.locator('.cf-layout').evaluate(layout => {
      const rect = (selector: string) => document.querySelector(selector)!.getBoundingClientRect();
      const l = layout.getBoundingClientRect(), bar = rect('.cf-bar'), main = rect('.cf-main'), feed = rect('.cf-feed');
      const shell = rect('.storefront-content');
      return { left:l.left, right:l.right, width:l.width, barLeft:bar.left, barRight:bar.right,
        mainWidth:main.width, mainRight:main.right, feedWidth:feed.width, scroll:document.documentElement.scrollWidth, viewport:document.documentElement.clientWidth, shellLeft:shell.left, shellRight:shell.right };
    });
    // From 1280px V1 turns the bar into a channel sidebar beside the feed; elsewhere the bar spans the layout.
    const sidebar = ui === 'v1' && width >= 1280;
    // V1 shares the storefront page gutter (3vw, 56px at most); V3 keeps its own 2vw stage gutter.
    const gutter = ui === 'v1' ? 57 : 33;
    // Full bleed up to the board's measure (V1 1440px, V3 1376px); wider monitors centre it.
    const assertFullBleed = async () => {
      const m = await metrics();
      expect((sidebar ? m.barLeft : m.left) - m.shellLeft).toBeLessThanOrEqual(gutter);
      expect(m.shellRight - m.right).toBeLessThanOrEqual(gutter);
      expect(m.shellRight - m.shellLeft).toBeGreaterThanOrEqual(m.viewport - 16);
      if (sidebar) {
        expect(m.barRight).toBeLessThanOrEqual(m.left);
        expect(m.barRight - m.barLeft).toBeLessThan(260);
      } else {
        expect(Math.abs(m.left-m.barLeft)).toBeLessThan(2);
        expect(Math.abs(m.right-m.barRight)).toBeLessThan(2);
      }
      expect(m.scroll).toBeLessThanOrEqual(m.viewport + 1);
      return m;
    };
    const before = await assertFullBleed();
    if (width >= 768) {
      await expect(rail).toBeVisible();
      if (width >= 1000) expect(before.mainWidth).toBeLessThan(before.width - 220);
      if (process.env.CF_PREVIEW_DIR && width >= 1440) await page.screenshot({path:`${process.env.CF_PREVIEW_DIR}/${ui}-${width}-open.png`});
      await toggle.focus();
      await toggle.press('Enter');
      await expect(toggle).toHaveAttribute('aria-pressed', 'false');
      await expect(rail).toBeHidden();
      const after = await assertFullBleed();
      expect(Math.abs(after.width-after.mainWidth)).toBeLessThan(2);
      expect(Math.abs(after.width-after.feedWidth)).toBeLessThan(2);
      if (process.env.CF_PREVIEW_DIR && width >= 1440) await page.screenshot({path:`${process.env.CF_PREVIEW_DIR}/${ui}-${width}-closed.png`});
      await page.getByRole('button', { name: 'Cần mua', exact: true }).click();
      const sole = page.locator('.cf-feed .cf-post');
      await expect(sole).toHaveCount(1);
      expect(await sole.evaluate(post => Math.abs(post.getBoundingClientRect().width - post.parentElement!.getBoundingClientRect().width))).toBeLessThan(2);
      await page.reload();
      await expect(toggle).toHaveAttribute('aria-pressed', 'false');
      // The chosen chuyên mục lives in the address, so a reload keeps it.
      await expect(sole).toHaveCount(1);
      await page.getByRole('button', { name: /^Tất cả/ }).first().click();
      await expect(sole).toHaveCount(3);
      await expect(rail).toBeHidden();
      await toggle.click();
      await expect(rail).toBeVisible();
    } else {
      await expect(rail).toBeHidden();
      expect(Math.abs(before.width-before.mainWidth)).toBeLessThan(2);
      const mobileToggle = page.getByRole('button', { name: 'Góc DOP', exact: true });
      await mobileToggle.click();
      await expect(rail).toBeVisible();
      await mobileToggle.click();
      await expect(rail).toBeHidden();
      await assertFullBleed();
      if (width <= 479) {
        const actions = page.locator('#cf-post-wide-1 .cf-actions');
        const controls = actions.locator('.cf-like-main, .cf-like-pick, .cf-act--comment, .cf-step, .cf-overflow > button');
        await expect(controls).toHaveCount(5);
        const geometry = await controls.evaluateAll(buttons => buttons.map(button => {
          const { width, height, top, left, right } = button.getBoundingClientRect();
          return { width, height, top, left, right };
        }));
        expect(geometry.every(b => b.width >= 43.5 && b.height >= 43.5)).toBe(true);
        expect(Math.max(...geometry.map(b => b.top)) - Math.min(...geometry.map(b => b.top))).toBeLessThan(2);
        await expect(actions.getByRole('button', { name: 'Bình luận', exact: true })).toBeVisible();
        await expect(actions.getByRole('button', { name: 'Có món này', exact: true })).toBeVisible();
      }
      if (process.env.CF_PREVIEW_DIR && width === 390) {
        await page.screenshot({path:`${process.env.CF_PREVIEW_DIR}/${ui}-${width}-closed.png`});
        await page.evaluate(() => window.scrollTo({top:0, behavior:'instant'}));
        await page.screenshot({path:`${process.env.CF_PREVIEW_DIR}/${ui}-${width}-top.png`});
      }
    }
  });
}

test('a refresh keeps the post being read in place and offers the new ones', async ({ page }) => {
  await page.clock.install();
  const now = Date.now();
  const make = (id: string, i: number): Classified => ({
    id, author: `Đồng nghiệp ${i}`, title: `Tin ${id}`, type: 'Tặng đồ', body: 'Ai cần thì nhận.', contact: 'Nhắn trong bình luận', detail: 'Tầng 2',
    created: now - i * 60_000, until: now + 86_400_000, own: false, ended: false, expired: false, version: 1,
    likeCount: 0, commentCount: 0, liked: false, reaction: null, reactions: { heart: 0, haha: 0, wow: 0, sad: 0 }, images: [],
  });
  let entries = Array.from({ length: 7 }, (_, i) => make(`cu-${i}`, i + 1));
  await page.addInitScript(() => localStorage.setItem('dop_customer_access_token', 'mock-browser-test'));
  await page.route('**/api/**', route => {
    const path = new URL(route.request().url()).pathname;
    return route.fulfill({ json: path.endsWith('/classifieds') ? { entries, mine: [], hiddenCount: 0 }
      : path.endsWith('/profile') ? { id: 'qa', name: 'Khánh Vy', email: 'preview@example.test' }
        : path.endsWith('/notifications') ? { items: [], unreadCount: 0 } : [] });
  });
  await page.goto(process.env.QA_UI ? `/rao-vat?ui=${process.env.QA_UI}` : '/rao-vat');
  const reading = page.locator('#cf-post-cu-4');
  await expect(reading).toBeVisible();
  await reading.evaluate(post => post.scrollIntoView({ block: 'center', behavior: 'instant' }));
  const top = () => reading.evaluate(post => Math.round(post.getBoundingClientRect().top));
  const before = await top();
  entries = [make('moi', 0), ...entries.map(p => ({ ...p, likeCount: 5, reactions: { ...p.reactions, heart: 5 } }))];
  await page.clock.runFor(11_000);
  const pill = page.getByRole('button', { name: '1 bài mới' });
  await expect(pill).toBeVisible();
  await expect(reading.getByRole('button', { name: 'Thả tim, 5 cảm xúc' })).toBeVisible();
  expect(Math.abs(await top() - before)).toBeLessThanOrEqual(1);
  await expect(page.locator('#cf-post-moi')).toHaveCount(0);
  await pill.click();
  await expect(page.locator('#cf-post-title-moi')).toBeFocused();
  await expect(page.locator('#cf-post-moi')).toBeInViewport();
  await expect(pill).toHaveCount(0);
});
