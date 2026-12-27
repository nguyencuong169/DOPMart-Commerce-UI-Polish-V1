import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { classifiedMentions, classifiedReaction, classifiedReactionCounts, classifiedImageLink, verifyClassifiedImageLink, MAX_CLASSIFIED_IMAGES, classifiedDraft, classifiedCommentBody, classifiedCommentRequestId, classifiedCommentParent, classifiedThreadRoot, CLASSIFIED_DETAIL, CLASSIFIED_TYPES, classifiedExpiry, classifiedMutationVersion, classifiedReason, classifiedRequestId, isClassifiedActive, classifiedStatus, classifiedLimitReached, MAX_ACTIVE_CLASSIFIEDS, removedByManagement } from '../src/classifieds-domain.ts';

const draft = { type: 'Cần bán', title: ' Bàn phím ', body: ' Còn mới ', contact: ' Hà - tầng 3 ', detail: ' 150.000đ ' };
const key = 'request_1234567890123456789012';
test('validates, normalizes and rejects forged owner, expiry and status', () => {
  assert.deepEqual(classifiedDraft({ ...draft, requestId: key }, true), { type: 'Cần bán', title: 'Bàn phím', body: 'Còn mới', contact: 'Hà - tầng 3', detail: '150.000đ' });
  for (const change of [{ownerId:'someone'}, {expiresAt:Date.now()}, {endedAt:null}, {contact:' '}, {title:'a'.repeat(71)}, {body:'a'.repeat(501)}, {type:'unknown'}, {contact:'a\0b'}])
    assert.throws(() => classifiedDraft({...draft, requestId:key, ...change}, true));
  assert.equal(classifiedRequestId({requestId:key}), key);
  assert.throws(() => classifiedRequestId({requestId:'short'}));
});
test('server deadline is exactly seven days and boundary is exclusive', () => {
  const now = new Date('2026-12-20T12:00:00Z'), expiresAt = classifiedExpiry(now);
  assert.equal(expiresAt.toISOString(), '2026-12-27T12:00:00.000Z');
  const post = {expiresAt, endedAt:null, deletedAt:null};
  assert.equal(isClassifiedActive(post, new Date(+expiresAt-1)), true);
  assert.equal(isClassifiedActive(post, expiresAt), false);
  assert.equal(isClassifiedActive({...post, endedAt:now}, now), false);
  assert.equal(isClassifiedActive({...post, deletedAt:now}, now), false);
});
test('strict version and report reason validation', () => {
  assert.equal(classifiedMutationVersion({version:1}), 1);
  for (const version of [0, -1, 1.5, '1', undefined, Infinity]) assert.throws(() => classifiedMutationVersion({version}));
  assert.throws(() => classifiedMutationVersion({version:1, ownerId:'fake'}));
  assert.equal(classifiedReason({reason:'Tin trùng lặp'}), 'Tin trùng lặp');
  assert.throws(() => classifiedReason({reason:'foo'}));
  assert.throws(() => classifiedReason({reason:'Tin trùng lặp',reporterId:'fake'}));
});
test('baseline DDL defines the board tables with their guards', () => {
  const ddl = readFileSync(new URL('../prisma/ddl.sql', import.meta.url), 'utf8');
  assert.match(ddl, /CREATE TABLE "ClassifiedPost"/);
  assert.match(ddl, /CREATE TABLE "ClassifiedReport"/);
  assert.match(ddl, /PRIMARY KEY \("postId", "reporterId"\)/);
  assert.match(ddl, /UNIQUE INDEX "ClassifiedPost_ownerId_requestId_key"/);
});
test('moderation status separates removed, ended, expired and active listings', () => {
  const now = new Date('2026-12-20T12:00:00Z'), later = new Date('2026-12-27T12:00:00Z'), post = { expiresAt: later, endedAt: null, deletedAt: null };
  assert.equal(classifiedStatus(post, now), 'active');
  assert.equal(classifiedStatus({ ...post, expiresAt: now }, now), 'expired');
  assert.equal(classifiedStatus({ ...post, endedAt: now }, now), 'ended');
  assert.equal(classifiedStatus({ ...post, endedAt: now, deletedAt: now }, now), 'removed');
});
test('one account cannot keep more than the allowed number of visible listings', () => {
  assert.equal(classifiedLimitReached(MAX_ACTIVE_CLASSIFIEDS - 1), false);
  assert.equal(classifiedLimitReached(MAX_ACTIVE_CLASSIFIEDS), true);
});
test('only the newest moderation record decides whether management holds a listing offline', () => {
  const removed = 'CLASSIFIED_REMOVED:a', restored = 'CLASSIFIED_RESTORED:a';
  assert.equal(removedByManagement([], 'a'), false);
  assert.equal(removedByManagement([removed], 'a'), true);
  assert.equal(removedByManagement([restored, removed], 'a'), false);
  assert.equal(removedByManagement([removed, restored, removed], 'a'), true);
  assert.equal(removedByManagement([removed], 'b'), false);
});

test('board has the eight categories and accepts every one of them', () => {
  assert.deepEqual([...CLASSIFIED_TYPES], ['Cần bán', 'Cần mua', 'Trao đổi', 'Tặng đồ', 'Chia sẻ', 'Tìm đồ thất lạc', 'Âm nhạc', 'Ăn uống']);
  for (const type of CLASSIFIED_TYPES) assert.equal(classifiedDraft({ ...draft, type, detail: type === 'Chia sẻ' ? undefined : 'Chi tiết', requestId: key }, true).type, type);
  assert.match(readFileSync(new URL('../prisma/ddl.sql', import.meta.url), 'utf8'), /'Tìm đồ thất lạc', 'Âm nhạc', 'Ăn uống'\)/);
});
test('comment text is trimmed, bounded and accepts nothing else', () => {
  assert.equal(classifiedCommentBody({ body: '  Mình lấy nhé  ' }), 'Mình lấy nhé');
  assert.equal(classifiedCommentBody({ body: 'ok', requestId: key }), 'ok');
  assert.equal(classifiedCommentRequestId({ body: 'ok' }), undefined);
  assert.equal(classifiedCommentRequestId({ body: 'ok', requestId: key }), key);
  for (const requestId of [null, '', 'short', 'x'.repeat(65), 'a'.repeat(24)+' %', {}])
    assert.throws(() => classifiedCommentRequestId({ body: 'ok', requestId }));
  for (const bad of [{ body: ' ' }, { body: 'a'.repeat(301) }, { body: 'a\0b' }, { body: 'ok', authorId: 'fake' }, {}, null])
    assert.throws(() => classifiedCommentBody(bad));
});

test('each category decides whether it needs its own detail line', () => {
  const need = (type, detail) => classifiedDraft({ ...draft, type, detail, requestId: key }, true).detail;
  for (const type of ['Cần bán', 'Trao đổi', 'Tìm đồ thất lạc']) {
    assert.throws(() => need(type, undefined), type);
    assert.throws(() => need(type, '  '), type);
    assert.equal(need(type, ' ok '), 'ok');
  }
  for (const type of ['Cần mua', 'Tặng đồ', 'Âm nhạc', 'Ăn uống']) {
    assert.equal(need(type, undefined), null);
    assert.equal(need(type, ''), null);
    assert.equal(need(type, null), null);
    assert.equal(need(type, 'Tầng 3'), 'Tầng 3');
  }
  assert.equal(need('Chia sẻ', undefined), null);
  assert.throws(() => need('Chia sẻ', 'giá 1 triệu'));
  assert.throws(() => need('Cần bán', 'x'.repeat(81)));
  assert.throws(() => need('Cần bán', 'a\0b'));
  assert.deepEqual(Object.keys(CLASSIFIED_DETAIL).sort(), CLASSIFIED_TYPES.filter(t => t !== 'Chia sẻ').sort());
});
test('replies name a parent comment and stay one level deep', () => {
  assert.equal(classifiedCommentParent({ body: 'x' }), null);
  assert.equal(classifiedCommentParent({ body: 'x', parentId: null }), null);
  assert.equal(classifiedCommentParent({ body: 'x', parentId: 'abc_123-XYZ' }), 'abc_123-XYZ');
  for (const parentId of ['', 'a b', {}, 5, 'x'.repeat(65)]) assert.throws(() => classifiedCommentParent({ body: 'x', parentId }));
  assert.equal(classifiedCommentBody({ body: ' hi ', parentId: 'abc' }), 'hi');
  assert.equal(classifiedThreadRoot({ id: 'top', parentId: null }), 'top');
  assert.equal(classifiedThreadRoot({ id: 'reply', parentId: 'top' }), 'top');
});
test('baseline DDL stores the detail line, reply parent and comment likes', () => {
  const ddl = readFileSync(new URL('../prisma/ddl.sql', import.meta.url), 'utf8');
  assert.match(ddl, /"detail" TEXT CHECK/);
  assert.match(ddl, /"parentId" TEXT REFERENCES "ClassifiedComment"\("id"\)/);
  assert.match(ddl, /CREATE TABLE "ClassifiedCommentLike"[\s\S]*PRIMARY KEY \("commentId", "customerId"\)/);
});

test('photo links are bound to the image, the viewer and a one-hour window', () => {
  const secret = 'unit-test-secret-unit-test-secret-1234', now = new Date('2026-12-21T10:30:00Z');
  const url = new URL('http://x' + classifiedImageLink(secret, 'img1', 'cust1', now)), q = Object.fromEntries(url.searchParams);
  assert.equal(url.pathname, '/commerce/classifieds/images/img1');
  assert.equal(classifiedImageLink(secret, 'img1', 'cust1', new Date(+now + 600_000)), url.pathname + url.search, 'stable within the hour');
  assert.equal(verifyClassifiedImageLink(secret, 'img1', q, now), true);
  assert.equal(verifyClassifiedImageLink(secret, 'img1', q, new Date(+now + 3_600_000)), true, 'still valid in the next hour');
  assert.equal(verifyClassifiedImageLink(secret, 'img1', q, new Date(+now + 2 * 3_600_000)), false, 'expires after that');
  assert.equal(verifyClassifiedImageLink(secret, 'img1', q, new Date(+now - 3_600_000)), false, 'not valid before it was made');
  assert.equal(verifyClassifiedImageLink(secret, 'img2', q, now), false);
  assert.equal(verifyClassifiedImageLink(secret, 'img1', { ...q, c: 'cust2' }, now), false);
  assert.equal(verifyClassifiedImageLink('other-secret-other-secret-other-secret', 'img1', q, now), false);
  for (const bad of [{}, { ...q, s: undefined }, { ...q, b: '-1' }, { ...q, b: 'x' }, { ...q, s: 'x'.repeat(65) }, { ...q, c: ['a'] }]) assert.equal(verifyClassifiedImageLink(secret, 'img1', bad, now), false);
  assert.equal(MAX_CLASSIFIED_IMAGES, 4);
});
test('baseline DDL stores photo paths with a strict shape', () => {
  const ddl = readFileSync(new URL('../prisma/ddl.sql', import.meta.url), 'utf8');
  assert.match(ddl, /CREATE TABLE "ClassifiedImage"/);
  assert.match(ddl, /uploads\/classifieds\/\[a-f0-9\]\{32\}/);
});

test('reactions default to heart, accept the four kinds and count per kind', () => {
  assert.equal(classifiedReaction(undefined), 'heart');
  for (const kind of ['heart', 'haha', 'wow', 'sad']) assert.equal(classifiedReaction(kind), kind);
  for (const bad of ['angry', '', 5, {}, ['haha']]) assert.throws(() => classifiedReaction(bad));
  assert.deepEqual(classifiedReactionCounts([{ reaction: 'haha' }, { reaction: 'haha' }, { reaction: 'sad' }, { reaction: 'other' }]), { heart: 0, haha: 2, wow: 0, sad: 1 });
});

test('mentions are read as @[Full name], deduplicated and capped at three', () => {
  assert.deepEqual(classifiedMentions('Chào @[Khách hàng 01] và @[Khách hàng 01], nhờ @[An] @[Bình] @[Chi] @[Dũng]'), ['Khách hàng 01', 'An', 'Bình']);
  assert.deepEqual(classifiedMentions('@Khách hàng không có ngoặc, @[] trống, @[a\nb] xuống dòng'), []);
});
