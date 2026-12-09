import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const root = resolve(process.cwd(), '../..');
const read = path => readFile(resolve(root, path), 'utf8');

test('community feed supports all lifecycle status filters and expires stale active posts', async () => {
  const api = await read('apps/api/src/community.controller.ts');
  assert.match(api, /allowedStatuses\s*=\s*\["ALL",\s*"ACTIVE",\s*"CLOSED",\s*"EXPIRED"\]/);
  assert.match(api, /status:\s*"ACTIVE",\s*expiresAt:\s*\{\s*lte:\s*now\s*\}/);
  assert.match(api, /status:\s*\{\s*in:\s*statuses\s*\}/);
  assert.match(api, /post\.status === "HIDDEN" && post\.authorId !== customerId/);
  assert.match(api, /status:\s*\{\s*in:\s*statuses\s*\}/);
  assert.match(api, /Invalid status/);
  assert.match(api, /new RateLimiter\(5, 24 \* 60 \* 60_000\)/);
  assert.match(api, /new RateLimiter\(20, 60 \* 60_000\)/);
  assert.match(api, /new RateLimiter\(30, 60_000\)/);
  assert.doesNotMatch(api, /status:\s*"HIDDEN"[^\n]*public/i);
});

test('community interactions enforce read-only lifecycle states on the server', async () => {
  const api = await read('apps/api/src/community.controller.ts');
  for (const action of ['uploadImage', 'comment', 'react', 'save']) {
    const start = api.indexOf('async ' + action + '(');
    assert.notEqual(start, -1, action + ' handler exists');
    const end = api.indexOf('\n  }', start);
    const handler = api.slice(start, end);
    assert.match(handler, /status !== "ACTIVE"/, action + ' rejects non-active posts');
  }
  const deleteStart = api.indexOf('async deleteComment(');
  const deleteEnd = api.indexOf('\n  }', deleteStart);
  assert.match(api.slice(deleteStart, deleteEnd), /comment\.post\.status !== "ACTIVE"/);
  assert.match(api, /comment\.authorId !== customerId && comment\.post\.authorId !== customerId/);
});

test('community frontend exposes status, category, mine and saved views', async () => {
  const page = await read('apps/storefront/src/pages/CommunityPage.vue');
  for (const label of ['Cộng đồng', 'Tin của tôi', 'Tin đã lưu', 'Đang hoạt động', 'Đã đóng', 'Đã hết hạn']) {
    assert.ok(page.includes(label), 'missing UI label: ' + label);
  }
  assert.match(page, /\/community\/mine/);
  assert.match(page, /\/community\/saved/);
  assert.match(page, /params\.set\("status",\s*status\.value\)/);
  assert.match(page, /cursor\.value=normalized\.at\(-1\)/);
  assert.match(page, /Tải thêm tin/);\n  assert.match(api, /async mine\([\\s\\S]*?take: 20/);\n  assert.match(api, /async saved\([\\s\\S]*?take: 20/);
});

test('community detail keeps closed and expired posts read-only and supports comment ownership', async () => {
  const page = await read('apps/storefront/src/pages/CommunityDetailPage.vue');
  assert.match(page, /v-if="post\.status==='ACTIVE'"/);
  assert.match(page, /item\.isMine \|\| post\.isOwner/);
  assert.match(page, /Chia sẻ liên kết/);
  assert.match(page, /Bài đăng đã đóng hoặc hết hạn/);
});

test('community image upload enforces four images and server-side file size/signature checks', async () => {
  const api = await read('apps/api/src/community.controller.ts');
  const storage = await read('apps/api/src/product-image-storage.ts');
  const page = await read('apps/storefront/src/pages/CommunityPage.vue');
  assert.match(api, /fileSize:\s*5\s*\*\s*1024\s*\*\s*1024/);
  assert.match(api, /count >= 4/);
  assert.match(api, /isolationLevel: "Serializable"/);
  assert.match(storage, /Only valid JPEG, PNG or WebP images are supported/);
  assert.match(api, /@Get\("images\/:id"\)/);
  assert.match(api, /async image\(@Headers\("authorization"\)/);
  assert.doesNotMatch(await read('apps/api/src/main.ts'), /uploads\/community\/.*prefix/);
  assert.match(page, /selected\.length>4/);
});
