import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createTestAccountCredentials } from '../prisma/test-account-credentials.ts';

test('local test accounts receive unique, freshly generated passwords', () => {
  const first = createTestAccountCredentials();
  const second = createTestAccountCredentials();

  assert.equal(first.length, 9);
  assert.equal(new Set(first.filter(a => a.kind === 'staff').map(a => a.role)).size, 6);
  assert.equal(new Set(first.map(account => account.email)).size, first.length);
  assert.equal(new Set(first.map(account => account.password)).size, first.length);

  for (const [index, account] of first.entries()) {
    assert.match(account.password, /^[A-Za-z0-9_-]{43}$/);
    assert.notEqual(account.password, second[index].password);
  }
});
