import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const root = resolve(process.cwd(), '../..');
const read = path => readFile(resolve(root, path), 'utf8');

test('community feed and owner/saved views validate filters and paginate deterministically', async () => {
  const api = await read('apps/api/src/community.controller.ts');
  const page = await read('apps/storefront/src/pages/CommunityPage.vue');
  assert.match(api, /allowedStatuses\s*=\s*\["ALL",\s*"ACTIVE",\s*"CLOSED",\s*"EXPIRED"\]/);
  assert.match(api, /status:\s*"ACTIVE",\s*expiresAt:\s*\{\s*lte:\s*now\s*\}/);
  assert.match(api, /orderBy: sort === "expiring"[\s\S]*?\{ id: "asc" \}/);
  assert.match(api, /orderBy: sort === "recent"[\s\S]*?\{ id: "desc" \}/);
  assert.match(api, /async mine\([\s\S]*?take: 20/);
  assert.match(api, /async saved\([\s\S]*?take: 20/);
  assert.match(api, /postId_customerId: \{ postId: cursor, customerId \}/);
  assert.match(api, /post: \{ is: \{ status: \{ in: statuses \}/);
  assert.match(api, /post\.status === "HIDDEN" && post\.authorId !== customerId/);
  assert.match(page, /params\.set\("status",\s*status\.value\)/);
  assert.match(page, /cursor\.value=normalized\.at\(-1\)/);
  assert.match(page, /Tải thêm tin/);
  assert.match(page, /Unavailable · Không còn khả dụng/);
  assert.match(page, /sequence!==loadSequence/);
  assert.match(page, /value!=='mine'&&status\.value==='HIDDEN'/);
});

test('community mutations enforce read-only states and ownership on the server', async () => {
  const api = await read('apps/api/src/community.controller.ts');
  for (const action of ['uploadImage', 'comment', 'react', 'save']) {
    const start = api.indexOf('async ' + action + '(');
    assert.notEqual(start, -1, action + ' handler exists');
    const end = api.indexOf('\n  }', start);
    assert.match(api.slice(start, end), /status !== "ACTIVE"/, action + ' rejects non-active posts');
  }
  const deleteStart = api.indexOf('async deleteComment(');
  const deleteEnd = api.indexOf('\n  }', deleteStart);
  assert.match(api.slice(deleteStart, deleteEnd), /comment\.post\.status !== "ACTIVE"/);
  assert.match(api, /comment\.authorId !== customerId && comment\.post\.authorId !== customerId/);
  assert.match(api, /updateMany\(\{ where: \{ id, authorId, status: "ACTIVE"/);
});

test('community rate limits use bounded per-customer windows', async () => {
  const api = await read('apps/api/src/community.controller.ts');
  assert.match(api, /new RateLimiter\(5, 24 \* 60 \* 60_000\)/);
  assert.match(api, /new RateLimiter\(20, 60 \* 60_000\)/);
  assert.match(api, /new RateLimiter\(30, 60_000\)/);
  assert.match(api, /new RateLimiter\(8, 60_000\)/);
  assert.match(api, /HttpStatus\.TOO_MANY_REQUESTS/);
});

test('community detail keeps unavailable posts read-only and exposes ownership actions only', async () => {
  const page = await read('apps/storefront/src/pages/CommunityDetailPage.vue');
  assert.match(page, /v-if="post\.status==='ACTIVE'"/);
  assert.match(page, /item\.isMine \|\| post\.isOwner/);
  assert.match(page, /Chia sẻ liên kết/);
  assert.match(page, /Bài đăng đã đóng hoặc hết hạn/);
  assert.match(page, /watch\(\(\)=>route\.params\.id/);
  assert.match(page, /const sequence=\+\+loadSequence/);
  assert.match(page, /Đã ẩn bởi quản trị viên/);
});

test('community image uploads validate file size, signature, count and authenticated reads', async () => {
  const api = await read('apps/api/src/community.controller.ts');
  const storage = await read('apps/api/src/product-image-storage.ts');
  const main = await read('apps/api/src/main.ts');
  const page = await read('apps/storefront/src/pages/CommunityPage.vue');
  assert.match(api, /fileSize:\s*5\s*\*\s*1024\s*\*\s*1024/);
  assert.match(api, /count >= 4/);
  assert.match(api, /@Get\("images\/:id"\)/);
  assert.match(api, /async image\(@Headers\("authorization"\)/);
  assert.match(storage, /Only valid JPEG, PNG or WebP images are supported/);
  assert.match(storage, /async read\(path\?: string \| null\)/);
  assert.doesNotMatch(main, /uploads\/community\/.*prefix/);
  assert.match(page, /selected\.length>4/);
  const service = await read('apps/storefront/src/services/customer.ts');
  const imageComponent = await read('apps/storefront/src/components/community/CommunityImage.vue');
  const detail = await read('apps/storefront/src/pages/CommunityDetailPage.vue');
  assert.match(service, /Authorization:'Bearer '\+token/);
  assert.match(imageComponent, /loadCommunityImage\(props\.imageId\)/);
  assert.match(page, /CommunityImage v-for/);
  assert.match(detail, /CommunityImage v-for/);
});

test('image upload and social interactions recheck lifecycle state transactionally', async () => {
  const api = await read('apps/api/src/community.controller.ts');
  assert.match(api, /isolationLevel: "Serializable"/);
  assert.match(api, /tx\.communityComment\.create/);
  assert.match(api, /tx\.communityReaction\.upsert/);
  assert.match(api, /tx\.communitySavedPost\.upsert/);
});
