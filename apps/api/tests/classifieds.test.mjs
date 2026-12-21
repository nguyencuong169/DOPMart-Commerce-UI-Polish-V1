import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { classifiedDraft, classifiedCommentBody, CLASSIFIED_TYPES, classifiedExpiry, classifiedMutationVersion, classifiedReason, classifiedRequestId, isClassifiedActive, classifiedStatus, classifiedLimitReached, MAX_ACTIVE_CLASSIFIEDS, removedByManagement } from '../src/classifieds-domain.ts';

const draft = { type: 'Cần bán', title: ' Bàn phím ', body: ' Còn mới ', contact: ' Hà - tầng 3 ' };
const key = 'request_1234567890123456789012';
test('validates, normalizes and rejects forged owner, expiry and status', () => {
  assert.deepEqual(classifiedDraft({ ...draft, requestId: key }, true), { type: 'Cần bán', title: 'Bàn phím', body: 'Còn mới', contact: 'Hà - tầng 3' });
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
  for (const type of CLASSIFIED_TYPES) assert.equal(classifiedDraft({ ...draft, type, requestId: key }, true).type, type);
  assert.match(readFileSync(new URL('../prisma/ddl.sql', import.meta.url), 'utf8'), /'Tìm đồ thất lạc', 'Âm nhạc', 'Ăn uống'\)/);
});
test('comment text is trimmed, bounded and accepts nothing else', () => {
  assert.equal(classifiedCommentBody({ body: '  Mình lấy nhé  ' }), 'Mình lấy nhé');
  for (const bad of [{ body: ' ' }, { body: 'a'.repeat(301) }, { body: 'a\0b' }, { body: 'ok', authorId: 'fake' }, {}, null])
    assert.throws(() => classifiedCommentBody(bad));
});
